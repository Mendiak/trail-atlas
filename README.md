# Trail Atlas

*Interactive cartographic atlas of the world's great mountain trails.*

![Trail Atlas — long-distance trails, one atlas](public/og-image.png)

**Live site:** [trail-atlas.vercel.app](https://trail-atlas.vercel.app) · **Methodology:** [About](https://trail-atlas.vercel.app/about) · **Data notes:** [docs/data.md](docs/data.md)

Trail Atlas is a static, open-data atlas. Every documented trail gets an interactive map, an elevation profile, stage breakdowns, points of interest and calculated statistics. Everything is generated from OpenStreetMap geometry and public elevation models, and every figure can be traced back to its source.

---

## Trails

| Trail | Continent · Countries | Length | Ascent | High point | Stages · Variants |
| --- | --- | ---: | ---: | ---: | :---: |
| **GR 11 · Senda Pirenaica** | Europe · Spain, Andorra, France | 840.8 km | 38,690 m | 2,788 m | 37 · 15 |
| **TMB · Tour du Mont Blanc** | Europe · France, Italy, Switzerland | 167.8 km | 9,130 m | 2,521 m | — · 7 |
| **GR 20 · Corsica** | Europe · France | 184.2 km | 10,710 m | 2,567 m | — · 2 |
| **Alta Via 1 · Dolomites** | Europe · Italy | 118.2 km | 6,450 m | 2,569 m | — |
| **AV2 · Alta Via 2** | Europe · Italy | 178.1 km | 11,850 m | 2,943 m | — |
| **Machame Route · Kilimanjaro** | Africa · Tanzania | 39.8 km | 5,000 m | 5,862 m | — |
| **JMT · John Muir Trail** | North America · United States | 337.0 km | 13,090 m | 4,389 m | — |
| **Inca Trail · Machu Picchu** | South America · Peru | 35.9 km | 2,250 m | 4,199 m | — |
| **O Circuit · Torres del Paine** | South America · Chile | 92.9 km | 2,380 m | 1,176 m | — |

*Distances, ascent and elevation profiles are calculated estimates, not official figures. Ten more iconic routes are listed on the atlas roadmap.*

## What's inside

- **Trail entry** — a guided carousel of documented routes, each framed on the map. Autoplay pauses on hover, focus, hidden tabs and reduced-motion preferences.
- **World Explorer** — every route pinned on one map, with search and filters by continent, country, type and distance.
- **Route Explorer** — a custom minimalist topographic style: hillshade, muted landcover, subtle labels, 3D terrain.
- **Elevation profile** — built with D3 and synchronized with the map: hover to follow the trail, select a stage to zoom in.
- **Stages and statistics** — distance, estimated time, ascent and descent per stage; elevation distribution, regional split, highest and lowest points.
- **Layers** — main trail, variants, stages, refuges, villages, peaks, passes, water sources, transport and protected areas.
- **Light and dark** — a neutral grayscale system where color is reserved for map data and infographics.
- **Open data** — sources, licences and methods are documented in the interface and in [docs/data.md](docs/data.md).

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
npm run data:routes:elevation  # stitch, sample elevations, compute stats
npm run data:catalog           # build catalog.json and previews.json
```

Editorial metadata, links and dataset choice per trail live in [`scripts/routes.config.mjs`](scripts/routes.config.mjs). To add a route: add its OSM relation id to `scripts/fetch-extra-osm.mjs`, describe it in `routes.config.mjs`, run the pipeline and rebuild.

## Deploy

Static export, no server runtime. On Vercel, import the repository with the **Next.js** preset; `out/` is detected automatically. Set `NEXT_PUBLIC_SITE_URL` to the production origin so canonical URLs, Open Graph tags, `robots.txt`, `sitemap.xml` and JSON-LD resolve correctly. No other environment variables are required.

## Credits and licences

- **Route geometry and POIs** — © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/).
- **Elevation** — EU-DEM v1.1, Copernicus Land Monitoring Service (EEA); SRTM 90 m, NASA/USGS. Both via [OpenTopoData](https://www.opentopodata.org).
- **Basemap** — [OpenFreeMap](https://openfreemap.org) / OpenMapTiles. **Terrain tiles** — Mapzen / AWS Terrain Tiles.
- **External links** — official organisations and Wikipedia belong to their respective owners.

Full provenance, calculation methods and limitations: [docs/data.md](docs/data.md).

---

Built and maintained by [Mikel Aramendia](https://mendiak.github.io/portfolio/). Independent project, no advertising or sponsored content. If it is useful to you, you can [buy me a coffee](https://buymeacoffee.com/mendiak).
