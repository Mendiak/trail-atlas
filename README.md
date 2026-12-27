# Trail Atlas

**Interactive cartographic atlas of the world's great mountain trails.**
Map-first, minimalist, data-driven — built with Next.js, React, TypeScript, Tailwind CSS, MapLibre GL JS and D3.

The atlas is a fully static site: every route is a set of JSON/GeoJSON files under `public/data/routes/<slug>/`, so it can be hosted on Vercel (or any static host) with zero server runtime.

## Routes in the atlas

| Route | Continent · countries | Length\* | Elevation\* | Notes |
| --- | --- | --- | --- | --- |
| **GR 11 · Senda Pirenaica** | Europe · Spain, Andorra, France | 840.8 km | 0 – 2,788 m | 37 stages, 15 variants, 3,200+ POIs, full layer system |
| **TMB · Tour du Mont Blanc** | Europe · France, Italy, Switzerland | 167.8 km | 985 – 2,521 m | Circular route, 7 variants |
| **GR 20 · Corsica** | Europe · France | 184.2 km | 257 – 2,567 m | 2 variants |
| **Alta Via 1 · Dolomites** | Europe · Italy | 118.2 km | 390 – 2,569 m | Lago di Braies → Belluno |
| **Alta Via 2 · Dolomites** | Europe · Italy | 178.1 km | 328 – 2,943 m | Bressanone → Feltre |
| **Machame Route · Kilimanjaro** | Africa · Tanzania | 39.8 km | 1,825 – 5,862 m | Machame Gate → Uhuru Peak |
| **JMT · John Muir Trail** | North America · United States | 337.0 km | 1,241 – 4,389 m | Yosemite Valley → Mount Whitney |
| **Inca Trail · Machu Picchu** | South America · Peru | 35.9 km | 1,997 – 4,199 m | Sacred Valley → Machu Picchu |
| **O Circuit · Torres del Paine** | South America · Chile | 92.9 km | 40 – 1,176 m | Full Paine circuit |

\* Distances, elevation gain/loss and elevation profiles are **calculated** from OpenStreetMap geometry and public digital elevation models — see [docs/data.md](docs/data.md). They are reproducible estimates, not official figures.

The World Explorer also lists iconic trails on the atlas roadmap (Pacific Crest Trail, Appalachian Trail, Te Araroa, Walker's Haute Route, Kungsleden, Laugavegur, Lycian Way, Everest Base Camp Trek, GR 10, Haute Randonnée Pyrénéenne) with links to their official pages and Wikipedia articles. Laugavegur and the Lycian Way are on the roadmap because their OpenStreetMap relations are currently too fragmented to compute a continuous, reliable line.

## Features

- **World Explorer** — interactive world map with every documented route pinned, search and filters by continent, country, route type and distance.
- **Route Explorer** — full-screen MapLibre map with a custom minimalist topographic style (hillshade, muted landcover, subtle labels), route geometry, alternative routes and variants.
- **3D terrain** — tilt the map (`3D` control) to read the trail against real mountains and valleys; rotate with the on-map buttons, right-drag or two-finger twist; reset the view to flat north-up at any time.
- **Stage Explorer (GR 11)** — 37 stages with distance, estimated time, ascent/descent, min/max elevation, calculated difficulty, refuges, villages, transport, passes, peaks and water sources; per-stage GPX download.
- **Interactive elevation profile (D3)** — synchronised with the map: hover to move a marker along the trail and see distance, elevation and stage; click or pick a stage to zoom the chart.
- **Statistics** — distance & ascent per stage, elevation distribution, regional split, highest/lowest points, method notes.
- **Layer system** — main trail, variants, stages, refuges, accommodation, villages, peaks, passes, lakes, rivers, water sources, transport access and protected areas.
- **Official & reference links** — every route lists official organisations, Wikipedia articles and the source OpenStreetMap relations (checked December 2026).
- **Light & dark** — a calm topographic colour scheme in both modes; map styles, elevation profile and panels follow the active theme.
- **Responsive** — dedicated mobile layout with bottom sheets, compact profile and touch controls.
- **Open data** — every geometry/elevation source and licence is documented in the interface and in [docs/data.md](docs/data.md).

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, static export) · React 19 · TypeScript
- [Tailwind CSS v4](https://tailwindcss.com) + a small design-token layer
- [MapLibre GL JS v6](https://maplibre.org) with terrain (raster-DEM hillshade and 3D terrain)
- [D3](https://d3js.org) (`d3-scale`, `d3-shape`) for the elevation profile
- Self-hosted fonts: Instrument Serif + Inter

Map data: [OpenFreeMap](https://openfreemap.org) vector tiles (OpenMapTiles schema, data © OpenStreetMap contributors, ODbL) and [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen terrarium).

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static export → ./out
npm run lint
```

`predev` / `prebuild` copy MapLibre's self-contained worker bundle into `public/maplibre-gl-worker.mjs` (a workaround for the current Next.js/Turbopack worker URL issue, vercel/next.js#99674).

## Deploy to Vercel from GitHub

1. Create a repository on GitHub and push this folder:
   ```bash
   git init
   git add .
   git commit -m "Trail Atlas"
   git branch -M main
   git remote add origin https://github.com/<you>/trail-atlas.git
   git push -u origin main
   ```
2. In [Vercel](https://vercel.com/new), import the repository. Framework preset: **Next.js**; build command `npm run build`; output directory `out` is detected automatically (`output: "export"`).
3. Deploy — no environment variables or server config are required.

## Project structure

```
src/
  app/                 layout, page, global styles, icon
  components/          AtlasApp (state), MapView (MapLibre + 3D), ProfilePanel (D3),
                       WorldOverlay, panels (overview, stages, stats, POI, layers), Icons
  lib/                 types, layers, map style, formatting, profile helpers, GPX export
public/
  data/catalog.json    route catalog + roadmap entries
  data/routes/<slug>/  route.json, profile.json, pois.geojson
  fonts/               self-hosted woff2
scripts/               open-data pipeline (Node ESM, no runtime deps)
docs/data.md           sources, licences, methods, limitations
```

## Data pipeline

All generated data lives in `public/data`. Raw OSM/JSON responses and intermediate files are re-downloadable and git-ignored.

```bash
npm run data:gr11:osm         # Overpass: GR 11 stage relations, variants, POIs        → data/raw
npm run data:gr11:track       # stitch relations into continuous polylines            → data/intermediate
npm run data:gr11:elevation   # OpenTopoData EU-DEM 25 m, 100 m sampling (GR 11)
npm run data:gr11:build       # stats, profile, route.json, POIs
npm run data:routes:osm       # Overpass: relations for the other routes
npm run data:routes:elevation # stitch + sample elevations (EU-DEM / SRTM) + stats
npm run data:catalog          # merge route summaries + roadmap into catalog.json
```

Editorial metadata, links and dataset choice per route live in [`scripts/routes.config.mjs`](scripts/routes.config.mjs). To add a route: add its OSM relation id to `scripts/fetch-extra-osm.mjs`, describe it in `routes.config.mjs`, run the fetch/build scripts and `build:catalog`.

## Credits & licences

- Route geometry: © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/). The GR 11 stage relations follow the FEEC *Sender del Pirineu* E01–E37 numbering (reversed into the atlas west → east direction).
- Elevations: EU-DEM v1.1 © European Union, Copernicus Land Monitoring Service (EEA); SRTM 90 m (NASA/USGS). Both obtained via [OpenTopoData](https://www.opentopodata.org).
- Basemap tiles: OpenFreeMap / OpenMapTiles; terrain tiles: Mapzen / AWS.
- External links (official bodies, Wikipedia) belong to their respective owners and are provided for reference only.

See [docs/data.md](docs/data.md) for full provenance, calculation methods and limitations.
