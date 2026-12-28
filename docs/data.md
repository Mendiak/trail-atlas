# Data, sources and methods

Trail Atlas separates **presentation** (Next.js components under `src/`) from **data** (files under `public/data/`). Every route is an independent dataset built by scripts in `scripts/` from open sources, so new routes can be added without touching the UI.

## 1. Route geometry

| Route | OSM relation(s) | Direction in atlas | Notes |
| --- | --- | --- | --- |
| GR 11 · Senda Pirenaica | FEEC stage relations E01–E37 (`10603074`, `10603073`, … `10605304`) + 15 variants | West → east (Cabo de Higuer → Cap de Creus) | Stage relations assembled individually, reversed and renumbered 1–37. Official FEEC code kept as `officialCode` (E37 → E01). |
| Tour du Mont Blanc | `9678362` (Itinéraire principal) + 7 variant relations | Circular, La Flégère → Valais → Aosta Valley → Haute-Savoie | Alternative variants from the TMB superroute `124456`. |
| GR 20 | `12484370` (GR 20 Principale) + `1771390`, `9627013` variants | Calenzana → Conca | |
| Alta Via 1 | `177743` (ways with roles *alternative / approach / excursion* excluded) | Lago di Braies → Belluno | Relation geometry digitised south → north; reversed to the classic direction. |
| Alta Via 2 | `404914` (variant roles excluded) | Bressanone → Feltre | The relation traverses the Contrin–Marmolada section twice (out-and-back side paths); the assembled line includes ~8.9 km of duplicated edges (178.1 km total). |
| Machame Route · Kilimanjaro | `8737224` | Machame Gate → Uhuru Peak | Two mapped sections joined by one 1.4 km straight connector. |
| John Muir Trail | `1244828` | Happy Isles (Yosemite Valley) → Mount Whitney | |
| Inca Trail | `15703494` (Camino Inca a Machu Picchu) | Km 82 (Piskacucho) → Machu Picchu | Ways with roles *alternative / approach* excluded. |
| O Circuit · Torres del Paine | `7705906` (Circuito O) | Circular, from the Lago Grey suspension bridge | One *excursion* member excluded. |
| Everest Base Camp Trek | Four stage relations of superroute `1189003`: `20257603` (Lukla–Namche), `20257598` (Namche–Dingboche), `20257597` (Dingboche–Lobuche), `20257596` (Lobuche–EBC) | Lukla → Namche Bazaar → Dingboche → Lobuche → Everest Base Camp | Relations chained in walking order; the first and fourth are reversed to match the direction. |
| Annapurna Circuit | `1187310` | Besisahar → Manang → Thorong La → Muktinath → Jomsom → Tatopani → Nayapul | Mapped as four large pieces plus a 200 m fragment: chained in walking order (two pieces reversed). A **9.8 km straight connector** between Jomsom and south of Marpha bridges an unmapped road section; the piece between Tatopani and Ghorepani contains side paths (~13 km of duplicated out-and-back edges). |
| Kumano Kodo · Nakahechi | `17094646` (Takijiri → Kumano Hongu Taisha) + `17130940` (Dainichigoe) + `17097762` (Yunomine Onsen) + `17097854` (Kokumotorigoe) + `17095001` (Okumotorigoe), chained | Takijiri-oji → Hongu Taisha → Yunomine Onsen → Koguchi → Nachi Station | The four connecting legs are mapped east → west and reversed; a 54 m crossing at Nachi Station is bridged. |
| Milford Track | `1385121` (GW-07) | Glade Wharf → Sandfly Point | |
| Routeburn Track | `1385139` (GW-06) | Routeburn Shelter → The Divide | Mapped The Divide → Routeburn Shelter; reversed to the classic direction. |
| Kepler Track | `1385141` (GW-08) | Kepler Carpark → Rainbow Reach | |
| Tongariro Northern Circuit | `173345` (GW-02) | Circular, Whakapapa Village → Mangatepopo → Oturere → Waihohonu → Whakapapa Village | Mapped via Waihohonu first; reversed to the classic direction. |
| Overland Track | Section relations `7765187` … `7765182` of superroute `1673569` | Ronny Creek (Cradle Mountain) → Cynthia Bay (Lake St Clair) | Six mapped sections chained in walking order; a 185 m crossing at Waterfall Valley is bridged. |
| Laugavegur | `1225037` (four components + member way `166493841`) | Landmannalaugar → Hrafntinnusker → Álftavatn → Emstrur → Þórsmörk | The relation is split into four pieces; it is chained in walking order together with one member way tagged *alternative* that is in fact the connecting leg south of Hvanngil. Two small gaps (234 m and 71 m) are bridged. |
| Kungsleden | STF stage relations `6289365`, `8928539`, `10861495`, `10861494`, `17080095` (Etapp 1–5) and `17080115`, `17085864`, `17085863`, `18864010`, `18864487` … `18864498`, `18709391` … `18709394`, `18707918`, `18707919` (Etapp 10–31) | Abisko → Singi → Kvikkjokk → Jäkkvik → Ammarnäs → Hemavan | 27 stage relations chained in walking order (Etapp 10, 14, 19 and 29 are reversed). Etapp 6–9, the Kebnekaise / Nikkaluokta side trip, are excluded from the main line. The stage relations connect end to end in OSM, so there are no connector gaps. |
| Manaslu Circuit | `1328173` | Arughat Bazaar → Machhakhola → Samagaun → Larkya La → Bimthang → Dharapani | Single relation, 154 ways. The mapped line ends at the Thonche junction 1.4 km north of Dharapani village. |
| Australian Alps Walking Track | `1644959` | Walhalla → Mount Hotham → Mount Kosciuszko → Tharwa | Mapped as two components (Walhalla–Mount Hotham 272.3 km, Mount Hotham–Tharwa 421.0 km) chained in walking order; a 36 m crossing at Mount Hotham is bridged. |
| Kumano Kodo · Kohechi | `17131166` (Koyasan → Sangenjaya) + way `129187142` (*Kumano Kodo Trail* footway down to Hongu Taisha) | Koyasan → Omata → Miura → Hiratani → Kumano Hongu Taisha | Relation `17131166` stops at Sangenjaya; the mapped 1.8 km footway from there to the shrine is appended. A 1.77 km detached side segment of the relation is dropped. |
| Walker's Haute Route | 23 stage relations of superroute `3020521` (WHR1.1–WHR14.2) + 6 alternative route relations (`6447536`, `6447535`, `6483350`, `6483349`, `6633177`, `7380798`) | Chamonix → Argentière → Trient → Champex → Le Châble → Arolla → Zinal → Gruben → Zermatt | Stage relations chained in walking order; WHR1.1 and WHR14.2 are reversed to match the direction. A 25 m connector bridges WHR1.1 and WHR1.2 at Les Tines. 14 editorial day stages combine the split relation sections. |
| Haute Randonnée Pyrénéenne | 41 stage relations (Étape 01–41) of superroute `8386002` + 58 mapped variants from superroute `3330789` | Hendaye → Elizondo → Gavarnie → Parzán → Espitau de Vielha → Alós d'Isil → El Serrat → Banyuls-sur-Mer | Étape relations chained end to end in walking order; Étape 18 and Étape 23 are mapped against the direction and reversed. No connector gaps. |

Planned-only (metadata and links, no geometry): **Pacific Crest Trail**, **Appalachian Trail**, **Te Araroa**, **Lycian Way** (`51855`), **GR 10**, **Shikoku 88 Temple Pilgrimage**. The Lycian Way stays on the roadmap because its OpenStreetMap relation resolves into several large disconnected pieces with a ~36 km unmapped gap near Kaş. GR 10 is mapped as separate local stage relations rather than a complete superroute; the remaining long trails with partially mapped lines are kept on the roadmap until a reliable complete line can be assembled.

Assembly (`scripts/lib/geo.mjs` → `assembleRelation`):

1. Member ways' endpoints within 20 m are merged into graph nodes.
2. Ways with variant roles (`alternative`, `approach`, `excursion`, `variant`, `link`, `connection`) are skipped so approaches and excursions do not pollute the main line (e.g. Alta Via 1 drops from ~250 km to 118 km, Alta Via 2 from 384 km to 178 km, Inca Trail from 41 km to 36 km).
3. By default only the largest connected component is kept; detached side segments are ignored (recorded as `droppedLengthM`).
4. The component is traversed with Hierholzer's algorithm; odd-degree nodes are paired with duplicated shortest paths so the polyline stays continuous (this is what produces the duplicated edges noted for Alta Via 2 and Annapurna).
5. A relation can also be assembled from an explicit `chain` of components (Annapurna; Laugavegur), optionally splicing one specific member way by its reference with `{ wayRef }` (Laugavegur's connecting leg), or from several relations (`mainParts`, used for the Everest Base Camp Trek, Kumano Kodo, Overland Track, Kungsleden and Kohechi). A `mainParts` entry with `way: true` appends a single way fetched on its own (the Kohechi descent to Hongu Taisha). Small gaps between chained pieces are bridged with straight connectors and reported in the build log.
6. The direction is anchored to the first member's start point, then per-route `reverse` flags and `mainParts` orientations give the walking direction listed above.
7. Display geometry is simplified with Douglas–Peucker (8 m tolerance for route lines, 25–60 m for rivers/protected areas).

**Connector gaps (straight lines where the mapping is incomplete, included in distances):** Machame 1.4 km · Annapurna 9.8 km (Jomsom area; ~0.5 km at Thorong La) · Laugavegur 305 m (234 m and 71 m) · Overland 185 m · Kumano 54 m · Australian Alps Walking Track 36 m · Walker's Haute Route 25 m (Les Tines).

**Data quality note (GR 11):** stage E36 (Elizondo → Bera) contains detached shortcut segments in OSM (~210 m) which are not drawn; a few variants have unmapped gaps (e.g. GR 11.1) — their uncovered length is reported in the interface.

## 2. Elevation

| Dataset | Routes | Resolution | Provider | Licence |
| --- | --- | --- | --- | --- |
| EU-DEM v1.1 | GR 11, TMB, GR 20, Alta Via 1, Alta Via 2, Walker's Haute Route, HRP, Laugavegur, Kungsleden | 25 m | OpenTopoData public API | © European Union, Copernicus Land Monitoring Service (EEA) |
| SRTM 90 m (NASA/USGS) | Machame Route, John Muir Trail, Inca Trail, O Circuit, Everest Base Camp Trek, Annapurna Circuit, Manaslu Circuit, Kumano Kodo Nakahechi, Kumano Kodo Kohechi, Milford Track, Routeburn Track, Kepler Track, Tongariro Northern Circuit, Overland Track, Australian Alps Walking Track | 90 m | OpenTopoData public API | NASA / USGS (public domain) |

SRTM has near-global coverage between 60° N and 56° S, which covers every non-European route in the atlas.

Method:

- The line is resampled every **100 m** using haversine distances (WGS84 sphere, R = 6,371,008.8 m).
- Elevations are fetched per point (batches of 100) and cached in `data/raw/extra-elev-*.json` (and `data/raw/gr11-elevation-*.json` for the GR 11). Missing/nodata values are linearly interpolated between neighbours.
- Display/profile values use a **3-sample (300 m) centred moving average**.
- Ascent and descent are summed on a **5-sample (500 m) centred moving average** and rounded to 10 m, to limit DEM noise on steep terrain.
- `minElevationM`, `maxElevationM`, `avgElevationM` refer to the sampled profile.
- Estimated walking times use **Naismith's rule**: `minutes = distance_km / 4 × 60 + ascent_m / 600 × 60` (no rests, terrain or weather allowance). Difficulty levels (1–5) are derived from that time and labelled *calculated* everywhere in the UI.
- Route endpoints may fall at sea level or on DEM grid cells with small negative/zero values; values are clamped at 0 m for display.

**These are reproducible estimates, not official federation figures.** Guides and federations publish different values because of different DEMs, smoothing and whether variants are included. Examples: Thorong La is sampled at ~5,406 m (commonly quoted as 5,416 m); the Everest Base Camp profile peaks at ~5,308 m on the camp area because the 100 m samples and the 500 m smoothing never touch the surrounding summits.

## 3. Stages

Every route is split into day sections. `stageCount`, `stages[]`, `stats.distanceByStage`, `stats.ascentByStage` and `stats.byRegion` in `route.json`, the 3rd value of every `profile.json` sample (`stage`), `stageBounds` and `landmarks` are generated together.

- **GR 11** — 37 stages taken from the official FEEC stage relations (renumbered 1–37 in the atlas west → east direction; FEEC code kept in `officialCode`). Stage statistics come from the same 100 m profile as the whole route.
- **Everest Base Camp Trek** — 7 editorial stages following the classic day sections (Lukla → Phakding → Namche Bazaar → Tengboche → Dingboche → Lobuche → Gorak Shep → Everest Base Camp), refining the four mapped OSM stage relations with the usual overnight villages.
- **Kungsleden** — 27 stages mirroring the mapped STF stage relations (Etapp 1–5 and 10–31): Abisko → Abiskojaure → … → Ammarnäs → … → Hemavan. The Kebnekaise / Nikkaluokta side trip (Etapp 6–9) is not part of the main line.
- **Walker's Haute Route** — 14 classic day sections assembled from 23 mapped OSM stage relations (WHR1.1–WHR14.2), combining split sections between Chamonix, Argentière, Trient, Champex, Le Châble, Arolla, Zinal, Gruben, St. Niklaus and Zermatt.
- **Haute Randonnée Pyrénéenne** — 41 stages mirroring the mapped OSM Étape 01–41 relations of the HRP Principale superroute, from Hendaye to Banyuls-sur-Mer; stage names use the `from`/`to` tags of each relation.
- **The other routes** — day sections defined in `scripts/routes.config.mjs` (`stagesPlan.stops`): a list of recognised stage towns, refuges, huts, passes or lakes in walking order, each with its own coordinates (`at: [lon, lat]`). For the Everest Base Camp Trek and John Muir Trail the stopovers follow the classic day itineraries; for Walker's Haute Route and the HRP they are the endpoints of the mapped OSM stage relations; for the rest they are an editorial selection following the classic itinerary.

How the editorial stages are computed (`buildStages` in `scripts/build-extra-routes.mjs`):

1. Stopovers are snapped **in order** to the nearest 100 m sample of the assembled route (searching forward from the previous stop, so circular routes resolve to the correct occurrence). The first and last stops are anchored to the route start and end.
2. Each stage is the slice of the route between two consecutive boundaries: its geometry is cut from the assembled polyline at those distances, and its distance, ascent/descent (500 m-smoothed), min/max/mean elevation, start/end elevation, Naismith time and difficulty level are calculated from the same profile as the route.
3. Stage figures therefore add up to the route totals (up to per-stage rounding to 10 m).
4. Each stage also gets a region label from `stagesPlan.regions`; `byRegion` aggregates distance and ascent per region.
5. `landmarks` in `profile.json` combine named passes within 1.2 km of the route (from OSM `natural=saddle` / `mountain_pass=yes`, thinned to 1.5 km spacing) with one landmark per stage stopover.

**The editorial stages are suggestions, not official stage lists.** They follow the classic itineraries (e.g. the 16-day GR 20 refuge-to-refuge route, the 8-day Alta Via 1, the 4-day Milford / Kepler / Inca Trail / Laugavegur / Kohechi walks, the classic Tour du Mont Blanc stops, the 7-day Everest Base Camp itinerary and the 17-day John Muir Trail itinerary), but some days are deliberately long (Alta Via 2 Contrin → Fuciade 26.7 km; Kungsleden Sjnultje → Ammarnäs 48 km; Australian Alps Walking Track Buckwong Hut → Tin Mine Hut 55 km and Mackays Hut → Witzes Hut 52 km, the two remote stretches without intermediate mapped stops; Walker's Haute Route Europahütte → Zermatt 27.2 km; John Muir Trail Muir Pass → Lower Palisade Lake 29.7 km). Difficulties are derived only from distance and ascent (no terrain, exposure or altitude factors) and are labelled *calculated*.

Stages by route: GR 11 37 · TMB 11 · GR 20 16 · AV1 8 · AV2 14 · Walker's Haute Route 14 · HRP 41 · Machame 7 · JMT 17 · Inca 4 · O Circuit 10 · Everest Base Camp 7 · Annapurna Circuit 13 · Kumano Kodo Nakahechi 5 · Milford 4 · Routeburn 3 · Kepler 4 · Tongariro 4 · Overland 7 · Laugavegur 4 · Kungsleden 27 · Manaslu Circuit 11 · Australian Alps Walking Track 36 · Kumano Kodo Kohechi 4 (308 stages in total).

## 4. Points of interest

Collected from OpenStreetMap via Overpass API for **all 24 routes**. The GR 11 uses `around` queries on its stage relations (in `data/raw/osm-*.json`); the other routes use bounding-box extracts (`data/raw/pois/<slug>/points.json`, `rivers.json`, `protected.json`), split into tiles no larger than 1.5° and merged for long routes such as the HRP, with elements snapped to the nearest 100 m route sample and kept only inside the corridor radius of their category:

| Category | OSM selection | Corridor radius |
| --- | --- | --- |
| Peaks | `natural=peak`, named | 2.5 km |
| Mountain passes | `natural=saddle` or `mountain_pass=yes`, named | 2.5 km |
| Refuges | `tourism=alpine_hut / wilderness_hut / camp_site`, named | 1.5 km |
| Accommodation | `tourism=hotel / guest_house / hostel / chalet / apartment / motel / bed_and_breakfast`, named | 1.2 km |
| Villages & towns | `place=village / town / hamlet`, named | 1.5 km |
| Lakes | `natural=water` + `water=lake / reservoir / pond`, `landuse=reservoir`, named | 2.0 km |
| Rivers | `waterway=river`, named (line geometry, midpoint distance) | 1.5 km |
| Water sources | `natural=spring`, `amenity=drinking_water`, `man_made=water_tap` | 300 m |
| Transport access | railway station/halt, bus station, bus stop, aerialway station | 0.6 – 1.5 km |
| Protected areas | `boundary=protected_area / national_park`, `leisure=nature_reserve`; kept only if they contain a route sample or come within 1.5 km of it | route corridor |

Each feature stores its distance to the nearest 100 m route sample (`distM` from route start, `stage`, `offsetM` from the trail). Refuges and huts also carry the OSM `operator`, `capacity`, `opening_hours` and `description` tags when mapped; website links from OSM are shown in the point-of-interest detail. Elevations from OSM `ele` tags are shown as such; the DEM value is not substituted for points (only pass landmarks on the profile fall back to the sampled elevation when the OSM tag is missing). Counts per category are stored in `route.json` → `poiCounts`, and the Layers panel only offers layers that exist for the selected route.

OSM completeness varies a lot by region: European routes have rich POI coverage (thousands of features), while remote trails such as the John Muir Trail, Machame or the New Zealand Great Walks have fewer mapped services.

## 5. Statistics

- **Distance / ascent by stage** — from the stage datasets described above.
- **Elevation distribution** — share of the 100 m route samples at or above thresholds 1,000 / 1,500 / 2,000 / 2,500 / 3,000 / 4,000 m (`aboveThresholdPct`).
- **By region** — stages are assigned to a region (`stagesPlan.regions` or the GR 11 region table); stages crossing a border are attributed to the region where they start or end, as labelled (e.g. “France → Switzerland”). Distances and ascent sum the per-stage values.
- **GR 11 country attribution** — the trail runs through Spain and Andorra, with brief crossings into France: the French enclave of Palau-de-Cerdagne (Cerdanya) and short touches on the border ridge near Pic de l'Infern. Verified against OpenStreetMap boundary containment (`is_in`) and reverse geocoding (OpenStreetMap/Nominatim) in December 2026.

## 6. External links

Every route in `scripts/routes.config.mjs` carries a `links` array. Link targets were checked in December 2026:

- **GR 11** — FEEC Sender del Pirineu (`senders.feec.cat/gr-11`), Wikipedia (EN/ES/CA), OSM superroute.
- **TMB** — Autour du Mont-Blanc (`autourdumontblanc.com`), Wikipedia (EN/FR), OSM superroute `124456`.
- **GR 20** — Parc naturel régional de Corse (`pnr.corsica`), Wikipedia (EN/FR), OSM `12484370`.
- **Alta Via 1** — Wikipedia (EN/IT), Alpenventures AV1 overview, OSM `177743`.
- **Alta Via 2** — Wikipedia (EN/IT), Alpenventures AV2 overview, OSM `404914`.
- **Walker's Haute Route** — Wikipedia (Haute Route), Alpenventures UNGUIDED overview, OSM superroute `3020521`.
- **Haute Randonnée Pyrénéenne** — FFRandonnée HRP guide, HRP Topo (`hrp-topo.org`), Wikipedia (EN/FR), OSM superroute `2018553`.
- **Machame Route · Kilimanjaro** — Wikipedia (Mount Kilimanjaro, Kilimanjaro National Park), TANAPA (official), OSM `8737224`.
- **John Muir Trail** — NPS Yosemite John Muir Trail page, John Muir Trail Foundation, Wikipedia, OSM `1244828`.
- **Inca Trail** — Wikipedia (EN), Machu Picchu official portal (`machupicchu.gob.pe`), OSM `15703494`.
- **O Circuit** — CONAF Torres del Paine, Wikipedia (EN/ES), OSM `7705906`.
- **Everest Base Camp Trek** — Nepal Tourism Board (`ntb.gov.np`), Wikipedia (Everest Base Camp, Khumbu), OSM superroute `1189003`.
- **Annapurna Circuit** — NTNC / Annapurna Conservation Area Project (`ntnc.org.np`), Nepal Tourism Board, Wikipedia, OSM `1187310`.
- **Kumano Kodo · Nakahechi** — Tanabe City Kumano Tourism Bureau (`tb-kumano.jp`), Wikipedia, OSM `17094646`.
- **Milford Track** — DOC (Department of Conservation) track page, Wikipedia, OSM `1385121`.
- **Routeburn Track** — DOC track page, Wikipedia, OSM `1385139`.
- **Kepler Track** — DOC track page, Wikipedia, OSM `1385141`.
- **Tongariro Northern Circuit** — DOC track page, Wikipedia (circuit, national park), OSM `173345`.
- **Overland Track** — Parks & Wildlife Service Tasmania, Wikipedia, OSM `1673569`.
- **Laugavegur** — Ferðafélag Íslands (Icelandic Touring Association, huts), Safetravel Iceland, Visit Iceland, Wikipedia, OSM `1225037`.
- **Kungsleden** — Swedish Tourist Association (STF) Kungsleden page, Wikipedia, OSM stage relations (Etapp 1–31; the atlas links to Etapp 1).
- **Manaslu Circuit** — Nepal Tourism Board, NTNC Manaslu Conservation Area Project, Wikipedia (Manaslu, Manaslu Conservation Area), OSM `1328173`.
- **Australian Alps Walking Track** — Parks Victoria, NSW National Parks and Wildlife Service, Wikipedia, OSM `1644959`.
- **Kumano Kodo · Kohechi** — Tanabe City Kumano Tourism Bureau, Wikipedia (Kumano Kodo), OSM `17131166` + way `129187142`.
- **Roadmap (metadata + links only)** — Pacific Crest Trail, Appalachian Trail, Te Araroa, Lycian Way, GR 10, Shikoku 88 Temple Pilgrimage.

Stopover coordinates were resolved once from OpenStreetMap features (huts, campsites, villages, lakes) and Nominatim, then checked by snapping them to the route (offset warnings above 1.5 km fail the build).

## 7. Basemap & attribution

- Vector tiles and glyphs: **OpenFreeMap** (`tiles.openfreemap.org`, OpenMapTiles schema) — © OpenStreetMap contributors, ODbL.
- Hillshade and 3D terrain: **AWS Terrain Tiles** (Mapzen terrarium) — Mapzen / AWS, public domain dataset.
- Style: custom "Trail Atlas Topo" (`src/lib/mapStyle.ts`).
- Attribution is shown in the interface (world panel footer, map attribution line, and profile/method notes). Do not remove it when reusing the project.

## 8. Known limitations

- DEM smoothing can under-estimate very steep, rocky terrain and misses summits between 100 m samples.
- SRTM 90 m is coarser than EU-DEM 25 m; non-European routes carry larger elevation uncertainty.
- Straight connectors bridge unmapped sections (Machame 1.4 km, Annapurna 9.8 km, Laugavegur 305 m, Overland 185 m, Kumano 54 m, Australian Alps Walking Track 36 m, Walker's Haute Route 25 m) and are included in distance and elevation.
- Some OSM relations contain side paths that the traversal covers out and back (Alta Via 2 ~8.9 km near Marmolada/Contrin; Annapurna ~13 km in the Kali Gandaki piece); this is reflected in the published distances.
- **Manaslu Circuit**: the mapped relation measures 147.4 km from Arughat Bazaar to the Thonche junction north of Dharapani; commonly quoted circuit figures (about 177–212 km) include road sections, detours and the descent into Dharapani that are not in the relation. The atlas reports what the mapped line measures.
- **Australian Alps Walking Track**: OSM measures 694 km, close to the 695 km stated in the relation note and above the 655 km quoted by Wikipedia; the difference reflects track alignment and side variants. Two editorial stages (55 km and 52 km) are long because the route crosses remote sections without mapped huts or campsites.
- **Kungsleden**: the mapped STF stage relations connect end to end and exclude the Kebnekaise / Nikkaluokta side trip (Etapp 6–9). Lake crossings and road/bus stretches are not separate stages unless mapped in the relation.
- **Walker's Haute Route**: the mapped main line across the 23 stage relations measures about 214 km, longer than commonly quoted 180–200 km figures because it follows the Fenêtre d'Arpette and mapped variants through the Valais; 6 alternative route relations are included as variants and distances depend on the chosen route.
- **Haute Randonnée Pyrénéenne**: the mapped main line measures about 761 km across 41 stage relations; the HRP has many high-level alternatives (58 mapped variants are included in the atlas) and quoted lengths vary with the passes chosen.
- **Everest Base Camp Trek** and **John Muir Trail**: the stages are editorial day itineraries refined with mapped villages, campsites, lakes and passes, not official federation stage lists.
- Editorial stages are suggestions: some days are long and stopover names follow the mapped feature names.
- Variants without complete OSM mapping are drawn only where geometry exists.
- POIs are proximity-based (within the corridor) and not an official list of services; opening hours, capacity and operators are shown as tagged in OSM.
- Official figures are not reproduced; cross-check with the linked federations and park authorities before planning.
