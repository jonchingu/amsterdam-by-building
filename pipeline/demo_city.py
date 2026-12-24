"""A stand-in city for working on the page without the 3D BAG download: writes web/data/ from Overture alone.

Footprints are real (OpenStreetMap, which imported them from BAG). Heights are real where Overture has one and guessed
from neighbours elsewhere. CONSTRUCTION YEARS AND ENERGY LABELS ARE INVENTED, from the distance to the Dam, so the
colours look plausible and mean nothing. The page shows a notice when config.demo is set. Never deploy this output.

With CITY_RADIUS=3300 set, only the inner city: enough for most work on the page, and quick to load.

  uv run python -m pipeline.s00_fetch_overture && uv run python -m pipeline.s14_surroundings && uv run python -m pipeline.demo_city
"""
import json

import numpy as np
import pandas as pd
import shapely
from scipy.spatial import cKDTree

from .periods import PERIODS, period_index
from .quests import QUESTS
from .s03_tiles import DAM, ENERGY, OUT, TILE, pack_tile, to_local
from .s04_water import pack, polygons
from .s14_surroundings import boundary, clip, name_of, read


def main():
    rng = np.random.default_rng(1275)
    city = boundary().simplify(5)
    shapely.prepare(city)
    b = read("building", ("id", "geometry", "names", "height", "num_floors", "class", "is_underground"))
    b = b[(b["class"] != "houseboat") & (b.is_underground != True) & b.geom_type.isin(["Polygon", "MultiPolygon"])]  # noqa: E712
    b["geometry"] = shapely.simplify(shapely.force_2d(b.geometry.values), 0.25)
    b = b[shapely.contains(city, shapely.centroid(b.geometry.values))].sort_values("id").reset_index(drop=True)
    c = to_local(shapely.get_coordinates(shapely.centroid(b.geometry.values)))
    area = shapely.area(b.geometry.values)
    r = np.hypot(c[:, 0], c[:, 1])
    known = b.height.notna().to_numpy()
    _, nn = cKDTree(c[known]).query(c, k=5)
    guess = np.median(b.height[known].to_numpy()[nn], axis=1) * rng.uniform(0.85, 1.15, len(b))
    inner = (r < 2200) & (area > 45)
    guess[inner] = np.clip(guess[inner], 11, 17)
    guess[area < 25] = 2.8
    h = np.clip(np.where(known, b.height.fillna(0), guess), 2.5, 160)
    # Invented years: rings of growth, varied by the block rather than by the house.
    block = np.sin(c[:, 0] / 210) + np.cos(c[:, 1] / 170) + rng.normal(0, 0.35, len(b))
    base = np.interp(r, [0, 500, 900, 1500, 2300, 3300, 4800, 7000, 14000], [1580, 1625, 1660, 1760, 1890, 1925, 1958, 1978, 1996])
    year = np.clip(base + block * np.interp(r, [0, 2000, 3500, 9000], [55, 28, 14, 16]), 1450, 2025).astype(int)
    floors = np.clip(np.where(b.num_floors.notna(), b.num_floors.fillna(1), np.round(h / 3.2)), 1, 60).astype(int)
    energy = np.where(area > 40, rng.integers(0, 9, len(b)), 0)
    named = {}
    for i, n in enumerate([name_of(v) for v in b.names]):
        if n and area[i] > 60:
            named[i] = n
    print(len(b), "buildings,", len(named), "named")

    OUT.mkdir(parents=True, exist_ok=True)
    index, blobs = [], []
    tx, tz = np.floor(c[:, 0] / TILE).astype(int), np.floor(c[:, 1] / TILE).astype(int)
    for (x, z), rows in pd.DataFrame(dict(tx=tx, tz=tz)).groupby(["tx", "tz"]).groups.items():
        origin = np.array([x * TILE, z * TILE])
        blob = pack_tile(origin, [dict(gid=i, year=year[i], flag=0, period=period_index(year[i]), floors=floors[i],
                                       lay0=1 if i in named else 0, lay1=0, energy=energy[i], parts=[(h[i], b.geometry[i])]) for i in rows])
        index.append(dict(file=f"{x}_{z}.bin", tx=int(x), tz=int(z), n=len(rows), bytes=len(blob),
                          dist=round(float(np.hypot(*(origin + TILE / 2)))), blob=blob))
    index.sort(key=lambda t: t["dist"])
    packs, per = [], -(-len(index) // 8)
    for k in range(0, len(index), per):
        name, data = f"pack{len(packs)}.bin", bytearray()
        for t in index[k:k + per]:
            t.update(pack=name, offset=len(data), length=t["bytes"]); data += t.pop("blob")
        (OUT / name).write_bytes(data); packs.append(name)

    a = np.zeros(len(b), dtype=[("bag", "<f8"), ("h", "<u2"), ("fsrc", "u1"), ("flag", "u1"), ("year", "<i2"), ("orig", "<i2"), ("mon", "<u4"),
                                ("lay0", "<u4"), ("lay1", "<u4"), ("wk", "<i4"), ("energy", "u1"), ("pad", "u1", 3), ("x", "<f4"), ("z", "<f4")])
    a["bag"] = np.arange(len(b)) + 1
    a["h"] = np.round(h * 10); a["fsrc"] = 1; a["year"] = a["orig"] = year; a["energy"] = energy; a["wk"] = -1
    a["x"], a["z"] = c[:, 0], c[:, 1]
    keys = list(named)
    a["wk"][keys] = np.arange(len(keys)); a["lay0"][keys] = 1
    (OUT / "attrs.bin").write_bytes(a.tobytes())
    (OUT / "wiki.json").write_text(json.dumps([dict(label=named[k]) for k in keys], ensure_ascii=False))
    (OUT / "facts.json").write_text("{}")
    hist = {}
    for y in year:
        hist.setdefault(int(y), [0] * len(PERIODS))[period_index(int(y))] += 1
    (OUT / "amsterdam.json").write_text(json.dumps(dict(
        city="amsterdam", label="Amsterdam", demo=True, tileSize=TILE, origin=DAM,
        home=dict(x=0, z=200, azimuth=200, elevation=38, span=7000),
        periods=[{"key": k, "label": l, "from": f, "to": t, "color": col} for k, l, f, t, col in PERIODS],
        yearMin=int(year.min()), yearMax=int(year.max()), histogram={str(k): v for k, v in sorted(hist.items())},
        attrStride=a.dtype.itemsize, energy=dict(labels=ENERGY, counts=[int((energy == i).sum()) for i in range(len(ENERGY) + 1)]),
        tiles=index, packs=packs, stats=dict(buildings=len(b), floorsBag3d=0, floorsHeight=len(b)))))
    years = {str(y): int(n) for y, n in zip(*np.unique(year[keys], return_counts=True))}
    (OUT / "layers.json").write_text(json.dumps([dict(
        id="named", section="Discover", title="Named buildings", era="All periods", count=len(keys),
        text="Every building that carries a name on OpenStreetMap.", source=dict(label="OpenStreetMap", url="https://www.openstreetmap.org/copyright"),
        groups=[dict(key="named", label="Named building", bit=0, count=len(keys), years=years)], notes={})]))
    labels(city)
    water(city)
    quests(named, year)


def labels(city):
    from .s07_labels import TIER1, placement
    s = read("segment", ("geometry", "class", "names"))
    s["name"] = s.names.map(name_of)
    s = s[s.name.notna() & s["class"].isin(["residential", "living_street", "tertiary", "secondary", "primary", "pedestrian", "unclassified"])]
    s = s[shapely.contains(city, s.geometry.values)]
    out = []
    for name, g in s.groupby("name"):
        pts = [q for l in getattr(shapely.line_merge(shapely.union_all(g.geometry.values)), "geoms", [shapely.line_merge(shapely.union_all(g.geometry.values))])
               if (q := placement(l.buffer(7)))]
        kept = []
        for q in sorted(pts, key=lambda q: -q[3]):
            if all((q[0] - k[0]) ** 2 + (q[1] - k[1]) ** 2 > 350 ** 2 for k in kept):
                kept.append(q)
        if kept:
            out.append(dict(name=name, water=False, tier=1 if name in TIER1 else 2, pts=kept))
    (OUT / "labels.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(len(out), "street names")


def water(city):
    w = read("water", ("geometry",))
    w = w[w.geom_type.isin(["Polygon", "MultiPolygon"])]
    g = shapely.union_all(clip(shapely.make_valid(w.geometry.values), city), grid_size=0.1).buffer(0.5).buffer(-0.5).simplify(1)
    wet = [p for p in polygons(g) if p.area > 30]
    dry = [p for p in polygons(city.difference(shapely.MultiPolygon(wet)).simplify(1)) if p.area > 30]
    (OUT / "water.bin").write_bytes(pack(wet)); (OUT / "land.bin").write_bytes(pack(dry))
    print(len(wet), "water,", len(dry), "land polygons")


def quests(named, year):
    """Quests whose buildings can be found by name. Year questions are left out: the years here are invented."""
    want = {"nl:Station Amsterdam Centraal": "Station Amsterdam Centraal", "nl:Rijksmuseum Amsterdam": "Rijksmuseum", "nl:Westerkerk (Amsterdam)": "Westerkerk"}
    by = {n: i for i, n in reversed(list(named.items()))}
    out = []
    for q in QUESTS:
        steps = []
        for s in q["steps"]:
            ref = s["at"].partition(":")[2]
            title = want.get(ref, ref.partition(":")[2].split(" (")[0])
            if s["at"].startswith("wd:") and title in by and s["kind"] != "year":
                steps.append({**{k: v for k, v in s.items() if k not in ("at", "checks", "clue") and v is not None}, "bags": [str(by[title] + 1).zfill(16)], "sources": []})
        if len(steps) >= 2:
            out.append(dict({k: v for k, v in q.items() if k != "steps"}, steps=steps))
    (OUT / "quests.json").write_text(json.dumps(out, ensure_ascii=False))
    print([(q["id"], len(q["steps"])) for q in out])


if __name__ == "__main__":
    main()
