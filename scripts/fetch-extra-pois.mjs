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
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "TrailAtlasData/0.3 (multi-route hiking atlas; POI extract)";

async function overpass(query, { retries = 8, timeoutMs = 200000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    const endpoint = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      if (res.status === 200 && text.trim().startsWith("{")) return JSON.parse(text);
      lastErr = new Error(`${endpoint.split("/")[2]} HTTP ${res.status}: ${text.slice(0, 80).replace(/\s+/g, " ")}`);
      if (res.status === 429 || res.status === 504) {
        await sleep(Math.min(20, 4 + attempt * 2) * 1000);
        continue;
      }
    } catch (err) {
      lastErr = err;
    }
    console.warn(`  retry ${attempt + 1}/${retries}: ${lastErr.message}`);
    await sleep(1500 + attempt * 700);
  }
  throw lastErr;
}

/** [s, w, n, e] bbox of every member geometry in the route's relation files, slightly padded. */
function routeBbox(slug) {
  const cfg = ROUTES[slug];
  const files = cfg.mainParts ? cfg.mainParts.map((p) => p.file) : [cfg.mainFile];
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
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
      }
    }
  }
  if (!Number.isFinite(w)) return null;
  const pad = 0.02;
  return [s - pad, w - pad, n + pad, e + pad]; // Overpass order: south, west, north, east
}

function queries(slug) {
  const bb = routeBbox(slug)?.join(",");
  if (!bb) return {};
  return {
    points: `[out:json][timeout:240];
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
    protected: `[out:json][timeout:240];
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
const wanted = args.filter((a) => !a.startsWith("--"));
const slugs = ROUTE_ORDER.filter((s) => s !== "gr11" && (wanted.length === 0 || wanted.includes(s)));

for (const slug of slugs) {
  const dir = path.join(outRoot, slug);
  fs.mkdirSync(dir, { recursive: true });
  const qs = queries(slug);
  for (const [layer, q] of Object.entries(qs)) {
    if (only && !only.includes(layer)) continue;
    const file = path.join(dir, `${layer}.json`);
    if (fs.existsSync(file) && !force) {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      console.log(`${slug}/${layer}: cached (${j.elements.length})`);
      continue;
    }
    process.stdout.write(`${slug}/${layer}: fetching… `);
    try {
      const j = await overpass(q);
      fs.writeFileSync(file, JSON.stringify(j));
      console.log(`${j.elements.length} elements`);
    } catch (e) {
      console.log(`FAILED ${e.message.slice(0, 100)}`);
    }
    await sleep(800);
  }
}
console.log("done");
