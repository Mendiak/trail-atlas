// Fetch the points of interest around every non-GR11 route in the atlas.
// Source: OpenStreetMap contributors (ODbL 1.0) via the Overpass API.
//
// Three bbox extracts per route are stored in data/raw/pois/<slug>/:
//   points.json     peaks, passes, huts & campsites, accommodation, villages,
//                   lakes, water sources and transport stops (with centers)
//   rivers.json     named-able river ways with geometry
//   protected.json  protected areas (boundary=protected_area / national_park,
//                   leisure=nature_reserve) with geometry
// The builder snaps every element to the nearest point of the route and keeps
// only those within each layer's corridor radius.
//
// Usage: node scripts/fetch-extra-pois.mjs [slug ...] [--force] [--only=points,rivers,protected]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTE_ORDER, ROUTES } from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extraDir = path.join(root, "data", "raw", "extra");
const outRoot = path.join(root, "data", "raw", "pois");
fs.mkdirSync(outRoot, { recursive: true });

const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "TrailAtlasData/0.3 (multi-route hiking atlas; POI extract)";
const EP_OFFSET = Number(process.env.POI_ENDPOINT_OFFSET || 0) % ENDPOINTS.length;

async function overpass(query, { retries = 24, timeoutMs = 300000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    const endpoint = ENDPOINTS[(attempt + EP_OFFSET) % ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(Math.min(timeoutMs, 120000)),
      });
      const text = await res.text();
      if (res.status === 200 && text.trim().startsWith("{")) return JSON.parse(text);
      lastErr = new Error(`${endpoint.split("/")[2]} HTTP ${res.status}: ${text.slice(0, 80).replace(/\s+/g, " ")}`);
      if (res.status === 429 || res.status === 504) {
        await sleep(Math.min(8, 1 + attempt * 0.5) * 1000);
        continue;
      }
    } catch (err) {
      lastErr = err;
    }
    console.warn(`  retry ${attempt + 1}/${retries}: ${lastErr.message}`);
    await sleep(Math.min(15, 1.5 + attempt * 0.5) * 1000);
  }
  throw lastErr;
}

/** [s, w, n, e] bbox and all member coordinates of the route's relation files. */
function routeGeometry(slug) {
  const cfg = ROUTES[slug];
  const files = cfg.mainParts ? cfg.mainParts.map((p) => p.file) : [cfg.mainFile];
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const points = [];
  for (const f of files) {
    const p = path.join(extraDir, `${f}.json`);
    if (!fs.existsSync(p)) continue;
    const raw = JSON.parse(fs.readFileSync(p, "utf8"));
    const rel = raw.elements.find((x) => x.type === "relation");
    for (const m of rel?.members || []) {
      for (const pt of m.geometry || []) {
        if (pt.lon < w) w = pt.lon;
        if (pt.lon > e) e = pt.lon;
        if (pt.lat < s) s = pt.lat;
        if (pt.lat > n) n = pt.lat;
        points.push([pt.lon, pt.lat]);
      }
    }
  }
  if (!Number.isFinite(w)) return null;
  const pad = 0.02;
  return { bb: [s - pad, w - pad, n + pad, e + pad], points }; // Overpass order: south, west, north, east
}

/** Split a [s, w, n, e] bbox into tiles no wider/taller than maxSpan degrees,
 *  keeping only tiles that contain (or are close to) the route geometry so
 *  long routes do not query entire empty bounding boxes. */
function bboxTiles(bb, points, maxSpan = 1.5) {
  if (!bb) return [];
  const [s, w, n, e] = bb;
  const nx = Math.max(1, Math.ceil((e - w) / maxSpan));
  const ny = Math.max(1, Math.ceil((n - s) / maxSpan));
  const dx = (e - w) / nx, dy = (n - s) / ny;
  const pad = 0.005;
  const out = [];
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const tile = [s + iy * dy - pad, w + ix * dx - pad, s + (iy + 1) * dy + pad, w + (ix + 1) * dx + pad];
      if (!points || points.length === 0) { out.push(tile); continue; }
      // Include the tile when any route vertex is inside it (with a small
      // margin so POIs within the corridor just across a tile edge are found).
      let hit = false;
      const cs = tile[0] + pad - 0.05, cw = tile[1] + pad - 0.05, cn = tile[2] - pad + 0.05, ce = tile[3] - pad + 0.05;
      for (const [lon, lat] of points) {
        if (lon >= cw && lon <= ce && lat >= cs && lat <= cn) { hit = true; break; }
      }
      if (hit) out.push(tile);
    }
  }
  return out;
}

function queries(bb) {
  if (!bb) return {};
  return {
    points: `[out:json][timeout:300];
(
  node["natural"="peak"](${bb});
  node["natural"="saddle"](${bb});
  node["mountain_pass"="yes"](${bb});
  node["tourism"~"^(alpine_hut|wilderness_hut|camp_site|hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"](${bb});
  way["tourism"~"^(alpine_hut|wilderness_hut|camp_site|hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"](${bb});
  node["place"~"^(village|town|hamlet)$"](${bb});
  way["place"~"^(village|town|hamlet)$"](${bb});
  way["natural"="water"]["water"~"^(lake|reservoir|pond)$"](${bb});
  relation["natural"="water"]["water"~"^(lake|reservoir)$"](${bb});
  way["landuse"="reservoir"](${bb});
  node["natural"="spring"](${bb});
  node["amenity"="drinking_water"](${bb});
  node["man_made"="water_tap"](${bb});
  node["railway"~"^(station|halt)$"](${bb});
  way["railway"~"^(station|halt)$"](${bb});
  node["amenity"="bus_station"](${bb});
  node["highway"="bus_stop"](${bb});
  node["aerialway"~"^(station|cable_car|gondola)$"](${bb});
);
out center;`,
    rivers: `[out:json][timeout:180];
way["waterway"="river"]["name"](${bb});
out geom;`,
    protected: `[out:json][timeout:300];
(
  relation["boundary"="protected_area"](${bb});
  relation["boundary"="national_park"](${bb});
  relation["leisure"="nature_reserve"](${bb});
  way["boundary"="protected_area"](${bb});
  way["boundary"="national_park"](${bb});
  way["leisure"="nature_reserve"](${bb});
);
out geom tags;`,
  };
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyArg = args.find((a) => a.startsWith("--only="));
const only = onlyArg ? onlyArg.slice(7).split(",") : null;
const maxSpanArg = args.find((a) => a.startsWith("--maxspan="));
const maxSpan = maxSpanArg ? Number(maxSpanArg.slice(10)) : 1.5;
const wanted = args.filter((a) => !a.startsWith("--"));
const slugs = ROUTE_ORDER.filter((s) => s !== "gr11" && (wanted.length === 0 || wanted.includes(s)));

for (const slug of slugs) {
  const dir = path.join(outRoot, slug);
  fs.mkdirSync(dir, { recursive: true });
  const geom = routeGeometry(slug);
  const tiles = bboxTiles(geom?.bb, geom?.points, maxSpan);
  if (tiles.length === 0) {
    console.log(`${slug}: no geometry bbox - skipped`);
    continue;
  }
  const layerTemplates = queries("BBOX");
  for (const layer of Object.keys(layerTemplates)) {
    if (only && !only.includes(layer)) continue;
    const file = path.join(dir, `${layer}.json`);
    if (fs.existsSync(file) && !force) {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      console.log(`${slug}/${layer}: cached (${j.elements.length})`);
      continue;
    }
    process.stdout.write(`${slug}/${layer}: fetching ${tiles.length} tile(s)… `);
    try {
      const merged = new Map();
      const tileDir = path.join(dir, "tiles");
      fs.mkdirSync(tileDir, { recursive: true });
      for (let ti = 0; ti < tiles.length; ti++) {
        const tile = tiles[ti];
        const tileFile = path.join(tileDir, `${layer}-${String(ti).padStart(2, "0")}.json`);
        let j;
        if (fs.existsSync(tileFile)) {
          j = JSON.parse(fs.readFileSync(tileFile, "utf8"));
        } else {
          const q = queries(tile.join(","))[layer];
          j = await overpass(q);
          fs.writeFileSync(tileFile, JSON.stringify(j));
          await sleep(400);
        }
        for (const el of j.elements || []) merged.set(`${el.type}/${el.id}`, el);
        process.stdout.write(`${ti + 1} `);
      }
      const out = { elements: [...merged.values()] };
      fs.writeFileSync(file, JSON.stringify(out));
      console.log(`→ ${out.elements.length} elements`);
    } catch (e) {
      console.log(`FAILED ${e.message.slice(0, 100)}`);
    }
    await sleep(500);
  }
}
console.log("done");
