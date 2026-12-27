// Fetch the points of interest around every non-GR11 route in the atlas.
// Source: OpenStreetMap contributors (ODbL 1.0) via the Overpass API.
// One extract per route and layer in data/raw/pois/<slug>/<layer>.json so the
// download is resumable: existing files are skipped unless --force is given.
//
// Usage: node scripts/fetch-extra-pois.mjs [slug ...] [--force] [--only=layer,...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTE_ORDER, ROUTES } from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extraDir = path.join(root, "data", "raw", "extra");
const outRoot = path.join(root, "data", "raw", "pois");
fs.mkdirSync(outRoot, { recursive: true });

// Every OSM relation that makes up the main line of each route.
const POI_RELATIONS = {
  tmb: [9678362],
  gr20: [12484370],
  av1: [177743],
  av2: [404914],
  machame: [8737224],
  jmt: [1244828],
  inca: [15703494],
  paine: [7705906],
  ebc: [20257603, 20257598, 20257597, 20257596],
  annapurna: [1187310],
  kumano: [17094646, 17130940, 17097762, 17097854, 17095001],
  milford: [1385121],
  routeburn: [1385139],
  kepler: [1385141],
  tongariro: [173345],
  overland: [7765187, 7765186, 7765185, 7765184, 7765183, 7765182],
};

const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "TrailAtlasData/0.3 (multi-route hiking atlas; POI extract)";

async function overpass(query, { retries = 8, timeoutMs = 150000 } = {}) {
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
      lastErr = new Error(`${endpoint.split("/")[2]} HTTP ${res.status}: ${text.slice(0, 90).replace(/\s+/g, " ")}`);
      if (res.status === 429 || res.status === 504) {
        const wait = Math.min(20, 4 + attempt * 2);
        console.warn(`  busy (${res.status}), waiting ${wait}s…`);
        await sleep(wait * 1000);
        continue;
      }
    } catch (err) {
      lastErr = err;
    }
    console.warn(`  retry ${attempt + 1}/${retries}: ${lastErr.message}`);
    await sleep(1200 + attempt * 600);
  }
  throw lastErr;
}

/** [w, s, e, n] bbox of every member geometry in the route's relation files. */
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
  const pad = 0.025;
  return [s - pad, w - pad, n + pad, e + pad]; // Overpass order: south, west, north, east
}

function layerQueries(slug) {
  const ids = POI_RELATIONS[slug];
  const rset = `rel(id:${ids.join(",")});\nway(r)->.w;`;
  const bbox = routeBbox(slug);
  const queries = {
    peaks: `${rset}\nnode(around.w:2500)["natural"="peak"];out;`,
    passes: `${rset}\n(\n  node(around.w:2500)["natural"="saddle"];\n  node(around.w:2500)["mountain_pass"="yes"];\n);out;`,
    refuges: `${rset}\n(\n  node(around.w:1500)["tourism"~"^(alpine_hut|wilderness_hut)$"];\n  way(around.w:1500)["tourism"~"^(alpine_hut|wilderness_hut)$"];\n  node(around.w:1500)["tourism"="camp_site"];\n  way(around.w:1500)["tourism"="camp_site"];\n);out center;`,
    accommodation: `${rset}\n(\n  node(around.w:1200)["tourism"~"^(hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"];\n  way(around.w:1200)["tourism"~"^(hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"];\n);out center;`,
    villages: `${rset}\n(\n  node(around.w:1500)["place"~"^(village|town|hamlet)$"];\n  way(around.w:1500)["place"~"^(village|town|hamlet)$"];\n);out center;`,
    lakes: `${rset}\n(\n  way(around.w:2000)["natural"="water"]["water"~"^(lake|reservoir|pond)$"];\n  relation(around.w:2000)["natural"="water"]["water"~"^(lake|reservoir)$"];\n  way(around.w:2000)["landuse"="reservoir"];\n);out center;`,
    rivers: `${rset}\nway(around.w:1500)["waterway"="river"];out geom;`,
    water: `${rset}\n(\n  node(around.w:300)["natural"="spring"];\n  node(around.w:300)["amenity"="drinking_water"];\n  node(around.w:300)["man_made"="water_tap"];\n);out;`,
    transport: `${rset}\n(\n  node(around.w:1500)["railway"~"^(station|halt)$"];\n  way(around.w:1500)["railway"~"^(station|halt)$"];\n  node(around.w:1000)["amenity"="bus_station"];\n  node(around.w:600)["highway"="bus_stop"];\n  node(around.w:1000)["aerialway"~"^(station|cable_car|gondola)$"];\n);out center;`,
  };
  if (bbox) {
    const bb = bbox.join(",");
    queries.protected = `(\n  relation["boundary"="protected_area"](${bb});\n  relation["boundary"="national_park"](${bb});\n  relation["leisure"="nature_reserve"](${bb});\n  way["boundary"="protected_area"](${bb});\n  way["boundary"="national_park"](${bb});\n  way["leisure"="nature_reserve"](${bb});\n);out geom tags;`;
  }
  return queries;
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyArg = args.find((a) => a.startsWith("--only="));
const only = onlyArg ? onlyArg.slice(7).split(",") : null;
const wanted = args.filter((a) => !a.startsWith("--"));
const slugs = ROUTE_ORDER.filter((s) => s !== "gr11" && POI_RELATIONS[s] && (wanted.length === 0 || wanted.includes(s)));

for (const slug of slugs) {
  const dir = path.join(outRoot, slug);
  fs.mkdirSync(dir, { recursive: true });
  const queries = layerQueries(slug);
  for (const [layer, q] of Object.entries(queries)) {
    if (only && !only.includes(layer)) continue;
    const file = path.join(dir, `${layer}.json`);
    if (fs.existsSync(file) && !force) {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      console.log(`${slug}/${layer}: cached (${j.elements.length})`);
      continue;
    }
    try {
      process.stdout.write(`${slug}/${layer}: fetching… `);
      const j = await overpass(`[out:json][timeout:300];\n${q}`);
      if (layer === "passes") {
        const seen = new Set();
        j.elements = j.elements.filter((e) => {
          const k = `${e.type}/${e.id}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
      fs.writeFileSync(file, JSON.stringify(j));
      console.log(`${j.elements.length} elements`);
    } catch (e) {
      console.log(`FAILED ${e.message.slice(0, 120)}`);
    }
    await sleep(700);
  }
}
console.log("done");
