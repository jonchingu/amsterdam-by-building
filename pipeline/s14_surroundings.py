"""What surrounds the buildings: greenery, trees, paths, houseboats, cafes and other places, and running routes.

Source: Overture Maps (s00_fetch_overture). Local frame as in s03_tiles. Files, little-endian, in web/data/:

  ground.bin   the layout of water.bin (s04_water), then u8 kind[nPoly]: index into GROUND
  trees.bin    u32 n, nMapped; i16 xz[2n], half metres. The first nMapped are trees on the map; the rest are
               drawn inside wooded areas, whose single trees nobody has mapped.
  ways.bin     u32 nWay, nPt; u8 kind[nWay] (index into WAYS) | 128 on a bridge, padded to 4; u16 count[nWay], padded;
               f32 start[2*nWay]; i16 step[2*(nPt-nWay)], decimetres from the previous point
  boats.bin    u32 n; per houseboat f32 x, z, length, width, angle (radians from +x towards +z)
  walk.bin     the walkable network (pack_walk)
  surroundings.json  places by kind (places.py), street furniture by kind, routes, counts, date of the permit register
"""
import heapq
import json
import math
import os
import struct
import time
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
import shapely.ops
from scipy.spatial import cKDTree

from . import places as P
from .routes import ROUTES
from .s00_fetch_overture import OUT as RAW, RELEASE
from .s03_tiles import DAM, pad4, to_local
from .s04_water import polygons

OUT = Path("web/data")
GROUND = ["park", "grass", "wood", "sand", "sport", "plaza"]
WAYS = ["path", "cycle", "steps", "street", "main", "motorway", "rail", "tram"]
WAY_OF = dict(footway="path", path="path", pedestrian="path", track="path", bridleway="path", cycleway="cycle", steps="steps",
              residential="street", living_street="street", unclassified="street", tertiary="main", secondary="main",
              primary="main", trunk="motorway", motorway="motorway", standard_gauge="rail", subway="rail", tram="tram")
PROPS = dict(bench="bench", drinking_water="tap", toilets="toilet", artwork="art", viewpoint="view", street_lamp="lamp",
             fountain="fountain")
WOOD_SPACING = 13.0


def read(kind, columns=("geometry",)):
    t = pd.read_parquet(RAW / f"{kind}.parquet", columns=list(columns))
    g = gpd.GeoDataFrame(t, geometry=shapely.from_wkb(t.geometry), crs=4326).to_crs(28992)
    return g


def name_of(v):
    return (v or {}).get("primary") if isinstance(v, dict) else None


def boundary():
    """The city's own boundary when the building pipeline has fetched it, else Overture's. CITY_RADIUS=3300 in the
    environment keeps only that many metres around the Dam: a small city, for working on the page."""
    own = Path("data/raw/boundary.json")
    if own.exists():
        city = gpd.read_file(own).set_crs(28992, allow_override=True).union_all()
    else:
        d = read("division_area", ("geometry", "names", "subtype"))
        city = d[(d.names.map(name_of) == "Amsterdam") & (d.subtype == "county")].union_all()
    radius = float(os.environ.get("CITY_RADIUS", 0))
    return city.intersection(shapely.Point(DAM).buffer(radius)) if radius else city


def clip(g, city):
    """Intersection with the city, cutting only what crosses its edge: a hundred times faster than cutting everything."""
    shapely.prepare(city)
    g = g[shapely.intersects(city, g)]
    inside = shapely.contains(city, g)
    return np.concatenate([g[inside], shapely.intersection(g[~inside], city)])


def local(geom):
    return to_local(shapely.get_coordinates(geom))


def pack_polygons(rows):
    """[(kind index, polygon)] in the layout of water.bin, plus the kinds."""
    ring_start, vert_start, verts = [0], [0], []
    for _, poly in rows:
        for ring in [poly.exterior, *poly.interiors]:
            c = local(ring)[:-1]
            verts.append(c.astype("<f4")); vert_start.append(vert_start[-1] + len(c))
        ring_start.append(len(vert_start) - 1)
    V = np.concatenate(verts)
    return (struct.pack("<3I", len(rows), len(vert_start) - 1, len(V)) + np.array(ring_start, "<u4").tobytes()
            + np.array(vert_start, "<u4").tobytes() + V.tobytes() + pad4(np.array([k for k, _ in rows], "u1").tobytes()))


def ground(city, water):
    land, use = read("land", ("geometry", "subtype", "class")), read("land_use", ("geometry", "subtype", "class"))
    pick = lambda d, col, vals: d[d[col].isin(vals) & d.geom_type.isin(["Polygon", "MultiPolygon"])].geometry.values
    layers = {
        "park": pick(use, "class", ["park", "cemetery", "nature_reserve", "allotments", "recreation_ground", "golf_course"]),
        "grass": np.concatenate([pick(use, "class", ["grass", "meadow", "dog_park", "flowerbed", "fairway", "green"]),
                                 pick(land, "subtype", ["grass", "shrub", "wetland"])]),
        "wood": pick(land, "subtype", ["forest"]),
        "sand": np.concatenate([pick(land, "subtype", ["sand"]), pick(use, "class", ["bunker"])]),
        "sport": pick(use, "class", ["pitch", "playground", "track"]),
        "plaza": pick(use, "subtype", ["pedestrian"]),
    }
    rows, woods = [], []
    for k, name in enumerate(GROUND):
        g = shapely.make_valid(layers[name])
        g = clip(g, city)
        merged = shapely.union_all(g, grid_size=0.1)
        # Parks are drawn around their ponds.
        if name in ("park", "grass"):
            merged = merged.difference(water)
        for p in polygons(shapely.simplify(merged, 0.8)) if merged.geom_type != "GeometryCollection" else \
                [q for m in merged.geoms for q in polygons(shapely.simplify(m, 0.8))]:
            if p.area > 40:
                rows.append((k, p))
                if name == "wood":
                    woods.append(p)
    return rows, woods


def trees(city, woods, keep_off):
    land = read("land", ("geometry", "subtype", "class"))
    t = land[(land["class"] == "tree") & (land.geom_type == "Point")].geometry.values
    shapely.prepare(city)
    mapped = shapely.get_coordinates(t[shapely.contains(city, t)])
    rows = land[land["class"] == "tree_row"].geometry.values
    along = [shapely.get_coordinates(shapely.line_interpolate_point(g, np.arange(4, g.length, 9))) for g in rows
             if g.geom_type == "LineString" and city.contains(g)]
    mapped = np.concatenate([mapped, *along])
    # Fill the woods on a jittered grid, away from mapped trees, paths and water. Seeded: reruns draw the same wood.
    rng, fill = np.random.default_rng(1275), []
    for p in woods:
        x0, y0, x1, y1 = p.bounds
        gx, gy = np.meshgrid(np.arange(x0, x1, WOOD_SPACING), np.arange(y0, y1, WOOD_SPACING))
        c = np.c_[gx.ravel(), gy.ravel()] + rng.uniform(0, WOOD_SPACING, (gx.size, 2))
        fill.append(c[shapely.contains_xy(p, c)])
    fill = np.concatenate(fill)
    near, _ = cKDTree(mapped).query(fill, distance_upper_bound=7)
    fill = fill[~np.isfinite(near)]
    fill = fill[~np.isfinite(keep_off.query(fill, distance_upper_bound=3.5)[0])]
    return mapped, fill


def ways(city):
    s = read("segment", ("id", "geometry", "class", "subclass", "road_flags", "connectors", "names"))
    s = s[s["class"].isin(WAY_OF) & shapely.intersects(city, s.geometry.values)].reset_index(drop=True)
    flat = lambda v: {f for r in (v if v is not None else []) for f in (r.get("values") if r.get("values") is not None else [])}
    s["marks"] = s.road_flags.map(flat)
    s = s[~s.marks.map(lambda f: "is_tunnel" in f) & (s["class"] != "subway")].reset_index(drop=True)
    return s


def pack_ways(s, city):
    kinds, counts, starts, steps = [], [], [], []
    for r, cls in zip(s.itertuples(), s["class"]):
        if r.subclass in ("sidewalk", "crosswalk"):
            continue
        inside = r.geometry if city.contains(r.geometry) else r.geometry.intersection(city)
        for g in getattr(inside, "geoms", [inside]):
            if g.geom_type != "LineString" or g.length < 2:
                continue
            c = np.round(local(g.simplify(0.4)) * 10).astype(np.int64)
            step = np.diff(c, axis=0)
            if np.abs(step).max() > 32000:
                continue
            kinds.append(WAYS.index(WAY_OF[cls]) | (128 if "is_bridge" in r.marks else 0))
            counts.append(len(c)); starts.append(c[0] / 10); steps.append(step.astype("<i2"))
    return (struct.pack("<2I", len(kinds), sum(counts)) + pad4(np.array(kinds, "u1").tobytes()) + pad4(np.array(counts, "<u2").tobytes())
            + np.array(starts, "<f4").tobytes() + pad4(np.concatenate(steps).tobytes()), len(kinds))


def boats(city):
    b = read("building", ("geometry", "class"))
    b = b[(b["class"] == "houseboat") & shapely.intersects(city, b.geometry.values)]
    out = []
    for g in b.geometry:
        c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))[:4]
        e1, e2 = c[1] - c[0], c[2] - c[1]
        long, short = (e1, e2) if np.hypot(*e1) >= np.hypot(*e2) else (e2, e1)
        x, z = local(g.centroid)[0]
        out.append((x, z, np.hypot(*long), np.hypot(*short), math.atan2(-long[1], long[0])))
    return struct.pack("<I", len(out)) + np.array(out, "<f4").tobytes(), len(out)


def props(city):
    i = read("infrastructure", ("geometry", "class", "names"))
    i = i[i["class"].isin(PROPS) & shapely.intersects(city, i.geometry.values)]
    out, named = {}, {}
    for r, cls in zip(i.itertuples(), i["class"]):
        x, z = local(r.geometry.centroid)[0]
        out.setdefault(PROPS[cls], []).extend([round(float(x)), round(float(z))])
    use = read("land_use", ("geometry", "class", "names"))
    for cls, kind in (("park", "park"), ("playground", "playground")):
        for r in use[(use["class"] == cls) & shapely.contains(city, use.geometry.values)].itertuples():
            n = name_of(r.names)
            if n:
                x, z = local(r.geometry.representative_point())[0]
                named.setdefault(kind, []).append([n, round(float(x), 1), round(float(z), 1)])
    return out, named


# ---------- running routes ----------
PLEASANT = dict(path=1.0, cycle=1.1, street=1.35, main=2.2, steps=4.0)


class Network:
    """The walkable network as a graph: nodes are Overture connectors, edges the stretches between them."""

    def __init__(self, s, green):
        self.adj, self.at, self.name = {}, {}, [name_of(v) for v in s.names]
        for i, (geom, cls, conns) in enumerate(zip(s.geometry, s["class"], s.connectors)):
            kind = WAY_OF[cls]
            if kind not in PLEASANT:
                continue
            c = sorted((float(k["at"]), k["connector_id"]) for k in conns)
            for (a, n0), (b, n1) in zip(c, c[1:]):
                line = shapely.ops.substring(geom, a, b, normalized=True)
                if line.length < 0.1:
                    continue
                cost = line.length * PLEASANT[kind] * (0.8 if green.contains(line) else 1)
                xy = shapely.get_coordinates(line)
                self.at[n0], self.at[n1] = xy[0], xy[-1]
                self.adj.setdefault(n0, []).append((n1, cost, xy, (i, a)))
                self.adj.setdefault(n1, []).append((n0, cost, xy[::-1], (i, a)))
        # Snap to the main component only: a courtyard path leads nowhere.
        best, left = set(), set(self.adj)
        while left:
            comp, todo = set(), [next(iter(left))]
            while todo:
                n = todo.pop()
                if n not in comp:
                    comp.add(n); todo += [m for m, *_ in self.adj[n] if m not in comp]
            left -= comp
            best = max(best, comp, key=len)
        self.nodes = list(best)
        self.tree = cKDTree([self.at[n] for n in self.nodes])

    def snap(self, xy):
        d, i = self.tree.query(xy)
        return self.nodes[i], d

    def path(self, a, b, used, along):
        """Dijkstra; ground already covered costs triple, so a loop does not double back."""
        dist, prev, heap = {a: 0}, {}, [(0, a)]
        while heap:
            d, n = heapq.heappop(heap)
            if n == b:
                break
            if d > dist[n]:
                continue
            for m, c, xy, e in self.adj[n]:
                nd = d + c * (3 if e in used else 1) * (0.4 if self.name[e[0]] in along else 1)
                if nd < dist.get(m, 1e18):
                    dist[m] = nd; prev[m] = (n, xy, e); heapq.heappush(heap, (nd, m))
        legs = []
        while b != a:
            end = b
            b, xy, e = prev[b]
            legs.append((end, xy, self.name[e[0]])); used.add(e)
        return legs[::-1]


def without_spurs(legs, limit=450):
    """A waypoint beside the route pulls it into a dead end and back. Cut every detour that returns to the same
    corner within `limit` metres. `legs` is [(node reached, coordinates, street)]."""
    out = []
    for leg in legs:
        node = leg[0]
        out.append(leg)
        back = 0
        for i in range(len(out) - 1, 0, -1):
            back += np.hypot(*np.diff(out[i][1], axis=0).T).sum()
            if back > limit:
                break
            if out[i - 1][0] == node:
                del out[i:]
                break
    return out


def pack_walk(net):
    """The walkable network for the page, so it can tell how far a place is on foot, bridges and all.
    u32 nodes, edges, points; f32 xz[2*nodes]; u32 from[], to[]; u16 length[] (dm); u16 points[] between the ends; i16 step[2*points] (dm)."""
    index = {n: i for i, n in enumerate(net.nodes)}
    xz = np.round(to_local(np.array([net.at[n] for n in net.nodes])) * 10).astype(np.int64)
    A, B, size, count, steps, seen = [], [], [], [], [], set()
    for n in net.nodes:
        for m, _, xy, e in net.adj[n]:
            a, b = index[n], index[m]
            if e in seen:
                continue
            seen.add(e)
            line = shapely.LineString(xy)
            c = np.round(to_local(shapely.get_coordinates(line.simplify(0.8))) * 10).astype(np.int64)
            step = np.diff(np.concatenate([xz[a][None], c[1:-1]]), axis=0)
            if line.length > 6500 or (len(step) and np.abs(step).max() > 32000):
                continue
            A.append(a); B.append(b); size.append(round(line.length * 10)); count.append(len(step)); steps.append(step.astype("<i2"))
    return (struct.pack("<3I", len(xz), len(A), sum(count)) + (xz / 10).astype("<f4").tobytes() + np.array(A, "<u4").tobytes() + np.array(B, "<u4").tobytes()
            + pad4(np.array(size, "<u2").tobytes()) + pad4(np.array(count, "<u2").tobytes()) + np.concatenate(steps).tobytes(), len(A))


def routes(net, city):
    out = []
    for R in ROUTES:
        if not all(city.contains(shapely.Point(DAM[0] + x, DAM[1] - z)) for x, z in R["via"]):
            continue
        snapped = [net.snap((DAM[0] + x, DAM[1] - z)) for x, z in R["via"]]
        nodes, used, legs = [n for n, _ in snapped], set(), []
        for a, b in zip(nodes, nodes[1:] + nodes[:1]):
            legs += net.path(a, b, used, R.get("along", ()))
        lap = without_spurs(legs)
        half = len(lap) // 2  # start again from the far side, so a spur across the start is cut too
        lap = without_spurs(lap[half:] + lap[:half])
        lap = lap[-half:] + lap[:-half]
        line = shapely.LineString(np.concatenate([xy[1:] if i else xy for i, (_, xy, _) in enumerate(lap)]))
        missed = set(R.get("along", ())) - {street for *_, street in lap}
        assert not missed, f'{R["id"]} does not pass {missed}'
        pts = np.round(local(line.simplify(1.0)), 1)
        out.append(dict(id=R["id"], name=R["name"], text=R["text"], metres=round(line.length), pts=pts.ravel().tolist()))
        print(f'  {R["id"]:12s} {line.length/1000:5.2f} km, farthest snap {max(d for _, d in snapped):.0f} m')
    return out


def main():
    t0 = time.time()
    log = lambda what: print(f"[{time.time() - t0:4.0f} s] {what}", flush=True)
    city = boundary()
    w = read("water", ("geometry", "subtype"))
    shapely.prepare(city)
    w = w[w.geom_type.isin(["Polygon", "MultiPolygon"])]
    water = shapely.union_all(clip(shapely.make_valid(w.geometry.values), city), grid_size=0.1)
    log("water")
    rows, woods = ground(city, water)
    log(f"{len(rows)} ground polygons")
    (OUT / "ground.bin").write_bytes(pack_polygons(rows))
    s = ways(city)
    blob, n_ways = pack_ways(s, city)
    (OUT / "ways.bin").write_bytes(blob)
    log("ways")
    on_way = np.concatenate([shapely.get_coordinates(shapely.segmentize(s.geometry.values, 4))])
    mapped, fill = trees(city, woods, cKDTree(on_way))
    T = np.round(to_local(np.concatenate([mapped, fill])) * 2).astype("<i2")
    (OUT / "trees.bin").write_bytes(struct.pack("<2I", len(T), len(mapped)) + T.tobytes())
    log("trees")
    blob, n_boats = boats(city)
    (OUT / "boats.bin").write_bytes(blob)
    place, permits = P.places(read("place", ("geometry", "names", "confidence", "taxonomy", "operating_status", "websites", "addresses")),
                              name_of, city, local)
    place.update(P.stops(read("infrastructure", ("geometry", "class", "names")), name_of, city, local))
    prop, named = props(city)
    place.update(named)
    green = shapely.union_all([p for k, p in rows if k in (0, 2)])
    shapely.prepare(green)
    log("places")
    net = Network(s, green)
    blob, n_walk = pack_walk(net)
    (OUT / "walk.bin").write_bytes(blob)
    log(f"{n_walk} stretches to walk")
    R = routes(net, city)
    counts = dict(trees=len(mapped), drawnTrees=len(fill), ways=n_ways, boats=n_boats,
                  **{k: len(v) for k, v in place.items()}, **{k: len(v) // 2 for k, v in prop.items()})
    (OUT / "surroundings.json").write_text(json.dumps(
        dict(release=RELEASE, permits=permits, ground=GROUND, ways=WAYS, places=place, props=prop, routes=R, counts=counts),
        ensure_ascii=False, separators=(",", ":")))
    print(counts)
    for f in ("ground.bin", "ways.bin", "trees.bin", "boats.bin", "walk.bin", "surroundings.json"):
        print(f"  {f:18s} {(OUT / f).stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
