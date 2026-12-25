"""Cafes, bars, restaurants, shops and stops, from two sources that each know something the other does not.

The city's permit register (s00_fetch_permits) says which cafes, bars and restaurants are licensed, where, and until when they
may be open. Overture Maps knows trade names, websites and everything that needs no permit. A permit always counts; an
Overture entry is merged into the permit it matches, dropped when a permit with another name holds its address, and otherwise
kept with the note that it is not in the register, at the point the national address register (PDOK) gives for its address.
"""
import datetime
from concurrent.futures import ThreadPoolExecutor
import json
import re
import unicodedata
from pathlib import Path

import numpy as np
import requests
import shapely
from scipy.spatial import cKDTree

PERMITS = Path("data/raw/horeca.json")
ADDRESSES = Path("data/raw/addresses.json")   # what the address register answered, so a rerun asks only for new ones
LOCATE = "https://api.pdok.nl/bzk/locatieserver/search/v3_1/free"
MIN_CONFIDENCE = 0.8     # Overture's own estimate that a place exists
NEAR = 75                # metres between two records of one place
# Overture's taxonomy → the kinds on the map.
PLACE_OF = dict(coffee_shop="cafe", cafe="cafe", tea_room="cafe", bakery="bakery", ice_cream_shop="bakery", pub="bar", bar="bar",
                wine_bar="bar", beer_bar="bar", cocktail_bar="bar", museum="museum", art_museum="museum", history_museum="museum",
                bookstore="books", art_gallery="gallery", music_venue="music", restaurant="food", grocery_store="grocery",
                supermarket="grocery", pharmacy="pharmacy", library="library", movie_theater="cinema", theatre_venue="cinema")
# The register's own types → kinds. Canteens, clubhouses and halls are not places one drops in on, and a Dutch "coffeeshop"
# sells cannabis, not coffee: neither is on the map.
PERMIT_OF = {**dict.fromkeys(["Lunchroom", "Koffiehuis", "Tearoom"], "cafe"), "IJssalon": "bakery",
             **dict.fromkeys(["Café", "Eetcafé", "Eetcafe", "Café met zaalverhuur", "Nachtclub", "Discotheek"], "bar"),
             **dict.fromkeys(["Restaurant", "Restaurant met zaalverhuur", "Eethuis", "Snackbar", "Fastfood", "Fastfood restaurant",
                              "Broodjeszaak", "Afhaalrestaurant", "Cafetaria", "Grillroom"], "food")}
EAT = {"cafe", "bakery", "bar", "food"}
COMMON = set("cafe restaurant bar de het the amsterdam bv vof eetcafe coffee koffie lunchroom hotel van in en and la le".split())
LEGAL = re.compile(r"\s*\b(b\.?v\.?|v\.?o\.?f\.?|n\.?v\.?)(?=\W|$)\.?", re.I)


def words(s):
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode().replace("'", "")
    return [w for w in re.sub(r"[^a-z0-9]", " ", s).split() if w not in COMMON and len(w) > 1]


def same_name(a, b):
    A, B, ja, jb = set(a), set(b), "".join(a), "".join(b)
    return bool(A & B and len(A & B) / min(len(A), len(B)) >= 0.6) or (min(len(ja), len(jb)) > 3 and (ja in jb or jb in ja))


def address(s):
    """'Beethovenstraat 56-H Amsterdam' → ('beethovenstraat', '56')"""
    m = re.match(r"\s*(.+?)\s+(\d+)", s or "")
    return (re.sub(r"[^a-z]", "", m[1].lower()), m[2]) if m else None


def clock(v):
    m = re.fullmatch(r"(\d\d)[.:](\d\d)", v or "")
    return f"{m[1]}:{m[2]}" if m else None


def permits(city):
    if not PERMITS.exists():
        return [], None
    data = json.loads(PERMITS.read_text())
    today, out, seen = data["fetched"], [], set()
    for p in sorted(data["rows"], key=lambda p: p["begindatum"] or "", reverse=True):   # the latest permit for an address first
        kind = PERMIT_OF.get(p["zaakSpecificatie"])
        if not kind or not p["locatie"] or p["statusVergunning"] not in ("Verleend", "Deels verleend"):
            continue
        if (p["einddatum"] or "9999") < today or (p["begindatum"] or "") > today:
            continue
        at = p["locatie"]["coordinates"]
        key = (tuple(words(p["zaaknaam"])), address(p["adres"]))
        if key in seen or not city.contains(shapely.Point(at)):
            continue
        seen.add(key)
        hours = [clock(p[f"openingstijden{d}{e}"]) for d in ("ZoDo", "VrZa") for e in ("Van", "Tot")]
        info = dict(a=p["adres"].removesuffix(" Amsterdam"), p=p["zaakSpecificatie"])
        if all(hours):
            info["h"] = hours
        if p["terrasgeometrie"]:
            info["t"] = 1
        out.append(dict(kind=kind, name=LEGAL.sub("", p["zaaknaam"]).strip(" .,") or p["zaaknaam"], legal=bool(LEGAL.search(p["zaaknaam"])), at=at, info=info))
    return out, today


def locate(wanted):
    """The register's own point (RD) for each (street, number, text): a map's pin is often a door off, or in the street."""
    known = json.loads(ADDRESSES.read_text()) if ADDRESSES.exists() else {}

    session = requests.Session()

    def ask(text):
        r = session.get(LOCATE, params=dict(q=text + ", Amsterdam", fq="type:adres", rows=1, fl="straatnaam,huisnummer,centroide_rd"), timeout=30)
        r.raise_for_status()
        d = r.json()["response"]["docs"]
        return text, d and [f'{d[0]["straatnaam"]} {d[0]["huisnummer"]}', *map(float, re.findall(r"[\d.]+", d[0]["centroide_rd"]))] or None

    todo = sorted({t for t in wanted if t not in known})
    with ThreadPoolExecutor(8) as pool:
        for i in range(0, len(todo), 200):      # saved as it goes
            known.update(pool.map(ask, todo[i:i + 200]))
            ADDRESSES.write_text(json.dumps(known, ensure_ascii=False))
            print(f"  addresses {min(i + 200, len(todo))}/{len(todo)}", flush=True)
    return known


def places(p, name_of, city, local):
    """{kind: [[name, x, z, info]]}, best known first. info: a address, w website, and for a permit p type, h hours, t terrace."""
    p = p[p.confidence.notna() & (p.operating_status != "permanently_closed")].copy()
    p["kind"] = p.taxonomy.map(lambda t: PLACE_OF.get((t or {}).get("primary")))
    p["eats"] = p.taxonomy.map(lambda t: "food_and_drink" in list(h if (h := (t or {}).get("hierarchy")) is not None else []))
    p.loc[p.kind.isna() & p.taxonomy.map(lambda t: str((t or {}).get("primary")).endswith("_restaurant")), "kind"] = "food"
    p["name"] = p.names.map(name_of)
    p = p[p.name.notna() & (p.eats | p.kind.notna()) & shapely.contains(city, p.geometry.values)]
    # The source files cannabis coffeeshops under coffee.
    p = p[~p.name.fillna("").str.contains("coffeeshop|coffee shop", case=False)].sort_values("confidence", ascending=False).reset_index(drop=True)
    first = lambda v: v[0] if v is not None and len(v) else None
    site = lambda r: first(r.websites) if str(first(r.websites) or "").startswith("http") else None
    street = lambda r: (first(r.addresses) or {}).get("freeform")
    known = [(words(r.name), address(street(r)), r) for r in p.itertuples()]
    xy = shapely.get_coordinates(p.geometry.values)
    tree = cKDTree(xy)
    out, done, counts = [], set(), dict(both=0, permit=0, overture=0, replaced=0, moved=0)

    licensed, fetched = permits(city)
    for q in licensed:
        w, a = words(q["name"]), address(q["info"]["a"])
        close = sorted((np.hypot(*(xy[i] - q["at"])), i) for i in tree.query_ball_point(q["at"], NEAR) if known[i][2].eats)
        named = [i for _, i in close if same_name(w, known[i][0])]
        there = [i for _, i in close if a and known[i][1] == a and known[i][2].confidence >= MIN_CONFIDENCE]
        r = known[named[0]][2] if named else known[there[0]][2] if q["legal"] and len(there) == 1 else None
        if r is not None:
            if r.kind in ("cafe", "bakery", "bar"):
                q["kind"] = r.kind          # a coffee bar often holds a restaurant permit
            if q["legal"]:
                q["name"] = r.name          # the trade name over the company's
            if site(r):
                q["info"]["w"] = site(r)
        counts["both" if r is not None else "permit"] += 1
        counts["replaced"] += len(set(there) - set(named) - done)
        done.update(named, there)
        out.append((0, q["kind"], q["name"], q["at"], q["info"]))
    rest = [i for i, (_, _, r) in enumerate(known) if i not in done and isinstance(r.kind, str) and r.confidence >= MIN_CONFIDENCE]
    text = {i: f"{m[1]} {m[2]}" for i in rest if (m := re.match(r"\s*([^\d,]+?)\s+(\d+)", street(known[i][2]) or ""))}
    points = locate(text.values())
    for i in rest:
        r, hit = known[i][2], points.get(text.get(i))
        # Only the very address asked for, and only near where the map has it.
        if hit and address(hit[0]) == address(text[i]) and np.hypot(*(xy[i] - hit[1:])) < 250:
            counts["moved"] += 1; xy[i] = hit[1:]
        else:
            hit = None
        counts["overture"] += r.kind in EAT
        info = {k: v for k, v in dict(a=hit[0] if hit and str(street(r)).isupper() else street(r), w=site(r)).items() if v}
        out.append((2 - r.confidence, r.kind, r.name, xy[i], info))

    result, seen = {}, set()
    for _, kind, name, at, info in sorted(out, key=lambda o: o[0]):
        x, z = local(shapely.Point(at))[0]
        key = (kind, name.casefold(), round(x / 60), round(z / 60))
        if key not in seen:
            seen.add(key)
            result.setdefault(kind, []).append([name, round(float(x), 1), round(float(z), 1), info])
    print("  eat and drink:", counts)
    return result, fetched


def stops(i, name_of, city, local):
    """Stations, and tram, bus and ferry stops: the poles and platforms of one stop drawn together to one point."""
    out = {}
    for kind, classes, reach in (("station", ["subway_station", "railway_station", "railway_halt"], 300), ("stop", ["bus_stop", "stop_position"], 160)):
        d = i[i["class"].isin(classes) & shapely.contains(city, i.geometry.centroid.values)]
        groups = {}
        for r in d.itertuples():
            n = (name_of(r.names) or "").removeprefix("Amsterdam, ")
            if not n:
                continue
            c = np.array(shapely.get_coordinates(r.geometry.centroid)[0])
            for g in groups.setdefault(n, []):
                if np.hypot(*(np.mean(g, axis=0) - c)) < reach:
                    g.append(c); break
            else:
                groups[n].append([c])
        for n, gs in groups.items():
            for g in gs:
                x, z = local(shapely.Point(np.mean(g, axis=0)))[0]
                out.setdefault(kind, []).append([n, round(float(x), 1), round(float(z), 1), {}])
    return out


if __name__ == "__main__":
    print(datetime.date.today(), same_name(words("PQNL Beethoven/Le Pain Quotidien"), words("Le Pain Quotidien")), address("Beethovenstraat 56-H Amsterdam"))
