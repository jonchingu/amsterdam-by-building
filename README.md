# Amsterdam, building by building

Every building standing in Amsterdam today, 192,000 of them, by age and historical context.
**Live:** https://stop-token.com/lab/amsterdam/

A non-commercial project, made for curiosity and learning. Inspired by Sasha Bogachev's
[Paris, building by building](https://paris.bogachev.fr); the architecture, a data pipeline feeding a three.js city, follows his.

**Want to add a layer?** See [CONTRIBUTING.md](CONTRIBUTING.md). A layer can be a hand-picked list of buildings with a story
each, or a rule over an open dataset.

## This design: Speelstad

A city you play. The model is a toy left out in the sun: bright blocks, real shadows, windows that light up after dark, and
controls that look like Dutch street signs.

- **Ride** (*Ride here*, or `B`): arrows or WASD, Shift to sprint, Space for the bell, Esc to get off; drag on a phone. Walls
  stop you. Ride into a canal and the bike turns into a boat.
- **The stamp card** fills as you pass cafes, bakeries, museums, parks, bookshops, water taps and art. Coffee gives a tailwind.
- **Time trials** run the running routes against the clock, gate by gate. Best times and stamps stay in your browser.
- **The hour of the day** moves the sun, the shadows and the street lamps.

Its files: `web/theme.js`, `web/experience.js`, `web/design.css`, `web/daylight.js`, `web/ground.js`, `web/vehicle.js`.

## How it works

```
open data ──► pipeline/ (Python) ──► web/data/ (binary tiles + JSON) ──► web/ (three.js, no build step)
```

| Step | What it does |
|---|---|
| `s00_fetch_*` | Downloads BGT water, the city's open datasets, energy labels |
| `s01_load` | 3D BAG tiles → buildings and their LoD 1.3 parts |
| `s02_attributes` | Cleans construction years (placeholders, rounded years, monument register), floors, heights |
| `s03_tiles` | Packs 600 m tiles into 8 bundles, writes per-building attributes and the city config |
| `s04_water` | Water and land polygons |
| `s05_layers` | Resolves every context layer to a bit per building; adds Dutch texts |
| `s06_wiki` | Names, photos and extracts from Wikidata, Wikipedia and Commons |
| `s07_labels` | Street and canal names placed along their outlines |
| `s08_curated` | Checks hand-written stories against Wikipedia and geocodes them |
| `s09_residents` | Finds addresses of well-known residents in Dutch Wikipedia |
| `s10_commons` | Finds more building photos on Commons by address in the file name |
| `s11_facts` | Checks the 'Did you know' facts against Wikipedia |
| `s14_surroundings` | Trees, parks, paths, houseboats, cafes and other places from Overture Maps; computes the running routes in `routes.py` |
| `s13_quests` | Resolves the quests (`quests.py`) to buildings and checks every claim |
| `s12_archive` | Up to six archive photos per building from the Stadsarchief beeldbank, via the Amsterdam Time Machine knowledge graph |

## Run it

```bash
uv sync
# raw inputs: see the docstrings of s00_* and s01_load (3D BAG tiles, PDOK boundary, RCE and Wikidata exports)
for s in s01_load s02_attributes s05_layers s03_tiles s04_water s06_wiki s07_labels s12_archive s13_quests s14_surroundings; do uv run python -m pipeline.$s; done
python3 -m http.server 8642 --directory web
```

**No 3D BAG at hand?** This builds a stand-in from Overture alone in about a minute, enough to work on the page. Footprints are
real; construction years and energy labels are invented, and the page says so. Leave out `CITY_RADIUS` for the whole city.

```bash
export CITY_RADIUS=3300
uv run python -m pipeline.s00_fetch_overture && uv run python -m pipeline.s00_fetch_permits && uv run python -m pipeline.s14_surroundings && uv run python -m pipeline.demo_city
```

The page itself: `app.js` (city, cards, quests, timeline), `surroundings.js` (what stands between the buildings), `navigate.js`
(keyboard and search), `nearby.js` (what is in and around a building), `cards.js` (the hover preview, the docked card, the phone sheet), `build.js` (one building or a block going up face by face), `theme.js` (colours and shading), `experience.js` (the way of moving through the city).

Raw downloads (`data/`) and generated output (`web/data/`) are not in the repository: they are large and rebuilt by the pipeline.

**Places and what is near.** `places.py` merges the city's register of hospitality permits (`s00_fetch_permits`: name, address,
type, permitted hours, terrace) with Overture Maps (trade names, websites, shops). The register decides which cafes, bars and
restaurants exist; an Overture entry it does not know is kept and marked so on the card. The hours are what the permit allows,
not the hours on the door. `nearby.js` finds the building each place is in and measures walks over the street network
(`walk.bin`), so a canal counts for as long as the way to its bridge.

**Tile formats.** The viewer reads two. `s03_tiles` here writes 'ABB3', flat-topped LoD 1.3 blocks, and `worker.js` adds a
gable where the roof type or the building's age and size call for one. The live site serves 'ABB4', where a building can carry
its measured LoD 2.2 roof; the step that writes it is not in this repository.

## Data decisions

- **Years.** BAG gives every building a construction year but not always a true one: 729 carry the placeholder 1005,
  and the old centre has ten times more buildings dated 1905 than the years around it. Both are estimated from dated
  neighbours. Round years before 1800 are spread across their rounding step. Where the national monument register (RCE)
  dates a building earlier than BAG, which often records a rebuilding, the register wins (Westerkerk: 1761 → 1627).
- **Stories.** Every hand-written story names its Wikipedia article; `s08_curated` checks that the article contains the
  story's key facts and the address, then geocodes the address to its BAG building. Entries that fail are dropped.
- **Surroundings.** Places come from Overture at a confidence of 80% or more; "coffeeshops", which sell cannabis, are left out
  of the cafes. A running route names the streets its description promises, and `s14_surroundings` stops if the computed path misses one.
- **Drawn, not surveyed.** Windows, and the pitch of roofs whose type 3D BAG does not give, are drawn from height, age and shape.
- **Not included.** The last addresses of Holocaust victims: the only dataset linking the Joods Monument to buildings has
  no open licence.

## Licence

Code: MIT (see [LICENSE](LICENSE)). Data keeps the licence of its source: 3D BAG CC BY 4.0; BAG, BGT, RCE, Wikidata and
most City of Amsterdam data CC0; some city datasets and the street panoramas CC BY 4.0; Wikipedia text CC BY-SA;
trees, paths, parks and houseboats from OpenStreetMap via Overture ODbL; Overture places CDLA Permissive 2.0;
Wikimedia Commons photos each under their own licence, credited in the app. Stadsarchief Amsterdam photos are
shown from the archive's image server and link to their records; the app stores only their identifiers.

## Both designs on one address

`python scripts/build_sites.py web/data` puts Atlas and Speelstad together in `dist/`: `/atlas/` and `/speelstad/`, both reading one
`/data/`. The result is plain files; the `vercel.json` in it is for `vercel deploy dist --prod`.
