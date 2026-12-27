# Data, sources and methods

Trail Atlas separates **presentation** (Next.js components under `src/`) from **data** (files under `public/data/`). Every route is an independent dataset built by scripts in `scripts/` from open sources, so new routes can be added without touching the UI.

## 1. Route geometry

| Route | OSM relation(s) | Direction in atlas | Notes |
| --- | --- | --- | --- |
| GR 11 · Senda Pirenaica | FEEC stage relations E01–E37 (`10603074`, `10603073`, … `10605304`) + 15 variants | West → east (Cabo de Higuer → Cap de Creus) | Stage relations assembled individually, reversed and renumbered 1–37. Official FEEC code kept as `officialCode` (E37 → E01). |
| Tour du Mont Blanc | `9678362` (Itinéraire principal) + 7 variant relations | Circular, Chamonix valley → Aosta Valley → Valais | Alternative variants from the TMB superroute `124456`. |
| GR 20 | `12484370` (GR 20 Principale) + `1771390`, `9627013` variants | Calenzana → Conca | |
| Alta Via 1 | `177743` (ways with roles *alternative / approach / excursion* excluded) | Lago di Braies → Belluno | Relation geometry digitised south → north; reversed to the classic direction. |
| Alta Via 2 | `404914` | Bressanone → Feltre | |
| Machame Route · Kilimanjaro | `8737224` | Machame Gate → Uhuru Peak | Two mapped sections joined by one 1.4 km straight connector. |
| John Muir Trail | `1244828` | Yosemite Valley → Mount Whitney | |
| Inca Trail | `15703494` (Camino Inca a Machu Picchu) | Sacred Valley → Machu Picchu | Ways with roles *alternative / approach* excluded. |
| O Circuit · Torres del Paine | `7705906` (Circuito O) | Circular | One *excursion* member excluded. |

Planned-only (links, no geometry): **Laugavegur** (`1225037`) and **Lycian Way** (`51855`). Their OpenStreetMap relations are currently fragmented (Laugavegur is split by a missing ~11 km middle section; Lycian Way resolves into many disconnected pieces with unmapped links), so no reliable continuous line and elevation profile can be calculated yet. They remain referenced in the World Explorer roadmap.

Assembly (`scripts/lib/geo.mjs` → `assembleRelation`):

1. Member ways' endpoints within 20 m are merged into graph nodes.
2. Only the largest connected component is kept; detached side segments are ignored (recorded as `droppedLengthM`).
3. The component is traversed with Hierholzer's algorithm; extra odd-degree nodes are paired with duplicated shortest paths so the polyline stays continuous.
- Assembly skips way members with variant roles (`alternative`, `approach`, `excursion`, `variant`, `link`, `connection`) so approaches and excursions do not pollute the main line (e.g. Alta Via 1 drops from ~250 km to 118 km, Inca Trail from 41 km to 36 km).
4. The direction is anchored to the first member's start point. The GR 11 stages are reversed to follow the atlas west → east direction; Alta Via 1 is reversed to Lago di Braies → Belluno.
5. Display geometry is simplified with Douglas–Peucker (8 m tolerance for route lines, 25–60 m for rivers/protected areas).

**Data quality note (GR 11):** stage E36 (Elizondo → Bera) contains detached shortcut segments in OSM (~210 m) which are not drawn; a few variants have unmapped gaps (e.g. GR 11.1) — their uncovered length is reported in the interface.

**Connector gaps:** the Machame Route relation is mapped as two sections (lower forest and summit area) joined in the atlas by a 1.4 km straight connector, included in the 39.8 km distance.

## 2. Elevation

| Dataset | Routes | Resolution | Provider | Licence |
| --- | --- | --- | --- | --- |
| EU-DEM v1.1 | GR 11, TMB, GR 20, Alta Via 1, Alta Via 2 | 25 m | OpenTopoData public API | © European Union, Copernicus Land Monitoring Service (EEA) |
| SRTM 90 m (NASA/USGS) | Machame Route, John Muir Trail, Inca Trail, O Circuit | 90 m | OpenTopoData public API | NASA / USGS (public domain) |

Method:

- The line is resampled every **100 m** using haversine distances (WGS84 sphere, R = 6,371,008.8 m).
- Elevations are fetched per point (batches of 100) and cached in `data/raw/extra-elev-*.json`. Missing/nodata values (14 in the GR 11) are linearly interpolated between neighbours.
- Display/profile values use a **3-sample (300 m) centred moving average**.
- Ascent and descent are summed on a **5-sample (500 m) centred moving average** and rounded to 10 m, to limit DEM noise on steep terrain.
- `minElevationM`, `maxElevationM`, `avgElevationM` refer to the sampled profile.
- Estimated walking times use **Naismith's rule**: `minutes = distance_km / 4 × 60 + ascent_m / 600 × 60` (no rests, terrain or weather allowance). Difficulty levels (1–5) are derived from that time and labelled *calculated* everywhere in the UI.
- Route endpoints may fall at sea level or on DEM grid cells with small negative/zero values; values are clamped at 0 m for display.

**These are reproducible estimates, not official federation figures.** Guides and federations publish different values because of different DEMs, smoothing and whether variants are included.

## 3. Points of interest (GR 11)

Collected from OpenStreetMap via Overpass within a corridor of the GR 11 geometry (using `around` on the stage relations):

| Category | OSM selection | Corridor radius |
| --- | --- | --- |
| Peaks | `natural=peak`, named | 2.5 km |
| Mountain passes | `natural=saddle` or `mountain_pass=yes`, named | 2.5 km |
| Refuges | `tourism=alpine_hut / wilderness_hut / camp_site`, named | 1.5 km |
| Accommodation | `tourism=hotel / guest_house / hostel / chalet / apartment / motel / bed_and_breakfast`, named | 1.2 km |
| Villages & towns | `place=village / town / hamlet`, named | 1.5 km |
| Lakes | `natural=water` + `water=lake / reservoir / pond`, `landuse=reservoir`, named | 2.0 km |
| Rivers | `waterway=river`, named (line geometry) | 1.5 km |
| Water sources | `natural=spring`, `amenity=drinking_water`, `man_made=water_tap` | 300 m |
| Transport access | railway station/halt, bus station, bus stop, aerialway station | 0.6 – 1.5 km |
| Protected areas | `boundary=protected_area / national_park`, `leisure=nature_reserve` in the corridor bounding box | bbox, assembled to polygons |

Each feature stores its distance to the nearest 100 m route sample (`distM` from route start, `stage`, `offsetM` from the trail). Elevations from OSM `ele` tags are shown as such; otherwise the DEM value is not substituted for points.

Points of interest are only compiled for the GR 11 in this release. Other routes still have route geometry, variants, elevation profile and statistics.

## 4. Statistics

- **Distance by stage / ascent by stage** — from the GR 11 stage datasets.
- **Elevation distribution** — share of the 100 m route samples at or above thresholds 1,000 / 1,500 / 2,000 / 2,500 / 3,000 / 4,000 m (`aboveThresholdPct`).
- **By region (GR 11)** — stages are assigned to autonomous communities / Andorra; stages crossing a border are attributed to the region where they start. Distances and ascent sum the per-stage values.
- **GR 11 country attribution** — the trail runs through Spain and Andorra, with brief crossings into France: the French enclave of Palau-de-Cerdagne (Cerdanya) and short touches on the border ridge near Pic de l'Infern. Verified against OpenStreetMap boundary containment (`is_in`) and reverse geocoding (OpenStreetMap/Nominatim) in December 2026.

## 5. External links

Every route in `scripts/routes.config.mjs` carries a `links` array. Link targets were checked in December 2026:

- **GR 11** — FEEC Sender del Pirineu (`senders.feec.cat/gr-11`), Wikipedia (EN/ES/CA), OSM superroute.
- **TMB** — Autour du Mont-Blanc (`autourdumontblanc.com`), Wikipedia (EN/FR), OSM superroute `124456`.
- **GR 20** — Parc naturel régional de Corse (`pnr.corsica`), Wikipedia (EN/FR), OSM `12484370`.
- **Alta Via 1** — Wikipedia (EN/IT), Alpenventures AV1 overview, OSM `177743`.
- **Alta Via 2** — Wikipedia (EN/IT), Alpenventures AV2 overview, OSM `404914`.
- **Machame Route · Kilimanjaro** — Wikipedia (Mount Kilimanjaro, Kilimanjaro National Park), TANAPA (official), OSM `8737224`.
- **John Muir Trail** — NPS Yosemite John Muir Trail page, John Muir Trail Foundation, Wikipedia, OSM `1244828`.
- **Inca Trail** — Wikipedia (EN), Machu Picchu official portal (`machupicchu.gob.pe`), OSM `15703494`.
- **O Circuit** — CONAF Torres del Paine, Wikipedia (EN/ES), OSM `7705906`.
- **Roadmap (metadata + links only)** — Pacific Crest Trail, Appalachian Trail, Te Araroa, Haute Route, Kungsleden, Laugavegur, Lycian Way, Everest Base Camp Trek, GR 10, Haute Randonnée Pyrénéenne.

## 6. Basemap & attribution

- Vector tiles and glyphs: **OpenFreeMap** (`tiles.openfreemap.org`, OpenMapTiles schema) — © OpenStreetMap contributors, ODbL.
- Hillshade and 3D terrain: **AWS Terrain Tiles** (Mapzen terrarium) — Mapzen / AWS, public domain dataset.
- Style: custom "Trail Atlas Topo" (`src/lib/mapStyle.ts`).
- Attribution is shown in the interface (world panel footer, map attribution line, and profile/method notes). Do not remove it when reusing the project.

## 7. Known limitations

- DEM smoothing can under-estimate very steep, rocky terrain and misses summits between 100 m samples.
- SRTM 90 m is coarser than EU-DEM 25 m; non-European routes carry larger elevation uncertainty.
- Variants without complete OSM mapping are drawn only where geometry exists.
- POIs are proximity-based (within the corridor) and not an official list of services; opening hours, capacity and operators are shown as tagged in OSM.
- Official figures are not reproduced; cross-check with the linked federations and park authorities before planning.
