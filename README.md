# Trail Atlas

*Interactive cartographic atlas of the world's great mountain trails.*

![Trail Atlas - long-distance trails, one atlas](public/og-image.png)

**Live site:** [trailatlas.vercel.app](https://trailatlas.vercel.app) · **Methodology:** [About](https://trailatlas.vercel.app/about) · **Data notes:** [docs/data.md](docs/data.md)

Trail Atlas is a static, open-data atlas. Every documented trail gets an interactive map, an elevation profile, stage breakdowns, points of interest and calculated statistics. Everything is generated from OpenStreetMap geometry and public elevation models, and every figure can be traced back to its source.

---

## Trails

| Trail | Continent · Countries | Length | Ascent | High point | Stages · Variants |
| --- | --- | ---: | ---: | ---: | :---: |
| **GR 11 · Senda Pirenaica** | Europe · Spain, Andorra, France | 840.8 km | 38,690 m | 2,788 m | 37 · 15 |
| **TMB · Tour du Mont Blanc** | Europe · France, Italy, Switzerland | 167.8 km | 9,130 m | 2,521 m | 11 · 7 |
| **GR 20 · Corsica** | Europe · France | 184.2 km | 10,710 m | 2,567 m | 16 · 2 |
| **Alta Via 1 · Dolomites** | Europe · Italy | 118.2 km | 6,450 m | 2,569 m | 8 |
| **AV2 · Alta Via 2** | Europe · Italy | 178.1 km | 11,850 m | 2,943 m | 14 |
| **Walker's Haute Route · Chamonix to Zermatt** | Europe · France, Switzerland | 213.7 km | 12,940 m | 2,954 m | 14 · 6 |
| **HRP · Haute Randonnée Pyrénéenne** | Europe · France, Spain, Andorra | 761.1 km | 40,330 m | 2,954 m | 41 · 58 |
| **GR 10 · Traversée des Pyrénées** | Europe · France | 933.0 km | 48,880 m | 2,702 m | 9 · 2 |
| **Laugavegur · Landmannalaugar to Þórsmörk** | Europe · Iceland | 53.4 km | 1,100 m | 1,042 m | 4 |
| **Kungsleden · King's Trail** | Europe · Sweden | 474.8 km | 9,150 m | 1,128 m | 27 |
| **Machame Route · Kilimanjaro** | Africa · Tanzania | 39.8 km | 5,000 m | 5,862 m | 7 |
| **JMT · John Muir Trail** | North America · United States | 337.0 km | 13,090 m | 4,389 m | 17 |
| **PCT · Pacific Crest Trail** | North America · United States | 4,224.6 km | 106,560 m | 3,978 m | 29 |
| **AT · Appalachian Trail** | North America · United States | 3,399.8 km | 101,550 m | 2,001 m | 12 |
| **GDT · Great Divide Trail** | North America · Canada | 1,133.7 km | 31,460 m | 2,557 m | 7 |
| **West Coast Trail · Pacific Rim** | North America · Canada | 77.3 km | 1,110 m | 214 m | 7 |
| **Sunshine Coast Trail · Powell River** | North America · Canada | 220.9 km | 7,570 m | 1,286 m | 12 |
| **Inca Trail · Machu Picchu** | South America · Peru | 35.9 km | 2,250 m | 4,199 m | 4 |
| **Huayhuash Circuit · Cordillera Huayhuash** | South America · Peru | 98.7 km | 5,200 m | 5,015 m | 9 |
| **Santa Cruz Trek · Cordillera Blanca** | South America · Peru | 45.4 km | 1,370 m | 4,753 m | 4 |
| **Ausangate Circuit · Cordillera Vilcanota** | South America · Peru | 63.4 km | 2,370 m | 5,092 m | 6 |
| **O Circuit · Torres del Paine** | South America · Chile | 92.9 km | 2,380 m | 1,176 m | 10 |
| **Everest Base Camp Trek · Khumbu** | Asia · Nepal | 54.2 km | 3,310 m | 5,308 m | 7 |
| **Annapurna Circuit · Thorong La** | Asia · Nepal | 248.5 km | 13,150 m | 5,406 m | 13 |
| **Lycian Way · Teke Peninsula** | Asia · Turkey | 440.8 km | 15,530 m | 1,773 m | 15 |
| **Shikoku Henro · 88 Temple Pilgrimage** | Asia · Japan | 1,167.4 km | 18,200 m | 894 m | 88 |
| **Kumano Kodo · Nakahechi** | Asia · Japan | 78.6 km | 3,340 m | 860 m | 5 |
| **Kumano Kodo · Kohechi** | Asia · Japan | 66.5 km | 3,070 m | 1,236 m | 4 |
| **Manaslu Circuit · Larkya La** | Asia · Nepal | 147.4 km | 6,990 m | 5,142 m | 11 |
| **Te Araroa · New Zealand** | Oceania · New Zealand | 3,436.0 km | 54,720 m | 1,898 m | 66 |
| **Milford Track · Fiordland** | Oceania · New Zealand | 53.9 km | 1,290 m | 1,112 m | 4 |
| **Routeburn Track · Fiordland** | Oceania · New Zealand | 31.7 km | 1,160 m | 1,298 m | 3 |
| **Kepler Track · Fiordland** | Oceania · New Zealand | 61.9 km | 1,650 m | 1,394 m | 4 |
| **Tongariro Northern Circuit** | Oceania · New Zealand | 44.4 km | 1,240 m | 1,836 m | 4 |
| **Overland Track · Cradle Mountain** | Oceania · Australia | 77.9 km | 1,480 m | 1,266 m | 7 |
| **Australian Alps Walking Track · Walhalla to Tharwa** | Oceania · Australia | 694.2 km | 22,980 m | 2,159 m | 36 |

*Distances, ascent, elevation profiles and stage breakdowns are calculated estimates, not official figures. All 36 routes are fully mapped; the roadmap queue is empty.*

## What's inside

- **Trail entry** - a guided carousel of documented routes, each framed on the map. Autoplay pauses on hover, focus, hidden tabs and reduced-motion preferences.
- **World Explorer** - every route pinned on one map, with search and filters by continent, country, type and distance.
- **Route Explorer** - a custom minimalist topographic style: hillshade, muted landcover, subtle labels, 3D terrain.
- **Elevation profile** - built with D3 and synchronized with the map: hover to follow the trail, select a stage to zoom in.
- **Stages and statistics** — every route is split into stages (88 for the Shikoku Henro, 66 for Te Araroa, 41 for the HRP, 37 for the GR 11, 36 for the Australian Alps Walking Track, 29 for the PCT, 27 for the Kungsleden, 3–17 for the rest) with distance, estimated time, ascent/descent and difficulty (all calculated); elevation distribution, regional split, highest and lowest points.
- **Layers** — main trail, variants, stages, refuges, villages, peaks, passes, lakes, rivers, water sources, transport and protected areas, with points of interest compiled for all 36 routes.
- **A world tour** — Europe (Pyrenees, GR 10, Alps, Chamonix–Zermatt, Corsica, Dolomites, Iceland, Swedish Lapland), Africa (Kilimanjaro), North America (Yosemite, PCT, Appalachian Trail, Great Divide Trail, West Coast and Sunshine Coast trails), South America (Inca Trail, Huayhuash, Santa Cruz, Ausangate, Patagonia), Asia (Nepal, Lycian Way, Japan, Shikoku Henro) and Oceania (Te Araroa, New Zealand Great Walks, Tasmania, Australian Alps).
- **Light and dark** - a neutral grayscale system where color is reserved for map data and infographics.
- **Open data** - sources, licences and methods are documented in the interface and in [docs/data.md](docs/data.md).

## Stack

- [Next.js 16](https://nextjs.org) (App Router, static export) · React 19 · TypeScript
- [Tailwind CSS v4](https://tailwindcss.com) with a small design-token layer
- [MapLibre GL JS v6](https://maplibre.org) with raster-DEM hillshade and 3D terrain
- [D3](https://d3js.org) (`d3-scale`, `d3-shape`) for the elevation profile
- Self-hosted fonts: Instrument Serif and Inter
- No backend: the build outputs a static site to `out/`

## Getting started

Requires Node.js 20+ and npm.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # static export to ./out
npm run lint
```

`predev` and `prebuild` copy MapLibre's self-contained worker bundle into `public/maplibre-gl-worker.mjs`, a workaround for a Next.js/Turbopack worker URL issue (vercel/next.js#99674).

## Project structure

```
src/
  app/                 layout, home, trail pages, about, robots, sitemap
  components/          AtlasApp, MapView, ProfilePanel, EntryCarousel,
                       WorldOverlay, panels, Icons
  lib/                 types, map style, layers, formatting, profile helpers, GPX export
public/
  data/catalog.json    route catalog and roadmap
  data/previews.json   simplified traces for the trail carousel
  data/routes/<slug>/  route.json, profile.json, pois.geojson
  fonts/               self-hosted woff2
scripts/               open-data pipeline (Node ESM, no runtime dependencies)
docs/data.md           sources, licences, methods, limitations
```

## Data pipeline

All published data lives in `public/data`. Raw responses and intermediate files are re-downloadable and not committed.

```bash
npm run data:gr11:osm          # Overpass: GR 11 stage relations, variants, POIs
npm run data:gr11:track        # stitch relations into continuous polylines
npm run data:gr11:elevation    # OpenTopoData EU-DEM 25 m, sampled every 100 m
npm run data:gr11:build        # stats, profile, route.json, POIs
npm run data:routes:osm        # Overpass: relations for the other trails
node scripts/fetch-superroutes.mjs   # OSM API: nested leaf relations of PCT, AT, GR 10, GDT, Te Araroa, Shikoku
npm run data:routes:pois       # Overpass: POI extracts around the other trails
node scripts/fetch-corridor-pois.mjs # Overpass around-queries for AT, GDT and Te Araroa POIs
npm run data:routes:elevation  # stitch, sample elevations, compute stages, stats and POIs
npm run data:catalog           # build catalog.json and previews.json
```

Editorial metadata, links, dataset choice and stage stopovers per trail live in [`scripts/routes.config.mjs`](scripts/routes.config.mjs). To add a route: add its OSM relation id to `scripts/fetch-extra-osm.mjs` (or its superroute id to `scripts/fetch-superroutes.mjs`), describe it in `routes.config.mjs` (including its `stagesPlan`), run the pipeline and rebuild.

## Deploy

Static export, no server runtime. On Vercel, import the repository with the **Next.js** preset; `out/` is detected automatically. Set `NEXT_PUBLIC_SITE_URL` to the production origin so canonical URLs, Open Graph tags, `robots.txt`, `sitemap.xml` and JSON-LD resolve correctly. No other environment variables are required.

## Credits and licences

- **Route geometry and POIs** - © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/).
- **Elevation** - EU-DEM v1.1, Copernicus Land Monitoring Service (EEA); SRTM 90 m, NASA/USGS. Both via [OpenTopoData](https://www.opentopodata.org).
- **Basemap** - [OpenFreeMap](https://openfreemap.org) / OpenMapTiles. **Terrain tiles** - Mapzen / AWS Terrain Tiles.
- **External links** - official organisations and Wikipedia belong to their respective owners.

Full provenance, calculation methods and limitations: [docs/data.md](docs/data.md).

---

Built and maintained by [Mikel Aramendia](https://mendiak.github.io/portfolio/). Independent project, no advertising or sponsored content. If it is useful to you, you can [buy me a coffee](https://buymeacoffee.com/mendiak).
