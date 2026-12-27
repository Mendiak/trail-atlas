// Fetch raw OpenStreetMap data for the GR11 used by the atlas.
// Source: OpenStreetMap contributors (ODbL 1.0) via the Overpass API.
// Usage: node scripts/fetch-osm.mjs [stages|variants|pois|all]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "data", "raw");
fs.mkdirSync(rawDir, { recursive: true });

const UA = "TrekTrailAtlas/0.1 (open-data hiking atlas; build script)";
const ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

export const STAGE_IDS = [
  // FEEC stage relations E01..E37, east (Cap de Creus) → west (Cabo de Higuer)
  10603082, 10603081, 10603080, 10603079, 10603078, 10603077, 10603076, 10603075,
  10603074, 10603073, 10603164, 10603163, 10603162, 10603161, 10603859, 10603858,
  10603857, 10603856, 10603855, 10603860, 10605320, 10605319, 10605318, 10605317,
  10605316, 10605315, 10605314, 10605313, 10605312, 10605311, 10605310, 10605309,
  10605308, 10605307, 10605306, 10605305, 10605304,
];

// Alternative routes (GR 11.x variants) in OpenStreetMap.
export const VARIANT_IDS = [
  2333458, 4474642, 5677073, 6080796, 6955560, 6955604, 9734697, 9734916, 9736306,
  13500275, 13518066, 18902800, 18902849, 19065808, 19065861,
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(query, { retries = 7 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt++) {
    const endpoint = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(90000),
      });
      const text = await res.text();
      if (res.status === 200 && text.trim().startsWith("{")) {
        return JSON.parse(text);
      }
      lastErr = new Error(`Overpass ${endpoint} -> HTTP ${res.status}: ${text.slice(0, 120).replace(/\s+/g, " ")}`);
      if (text.startsWith("# 429") || res.status === 429) {
        // server at capacity: wait longer before retrying
        const wait = Math.min(90, 12 * (attempt + 1));
        console.warn(`  capacity limit, waiting ${wait}s…`);
        await sleep(wait * 1000);
        continue;
      }
    } catch (err) {
      lastErr = err;
    }
    console.warn(`  retry ${attempt + 1}/${retries}: ${lastErr.message}`);
    await sleep(5000 * (attempt + 1));
  }
  throw lastErr;
}

const stageSet = `rel(id:${STAGE_IDS.join(",")});way(r)->.w;`;

async function fetchVariants() {
  console.log("Fetching variants geometry…");
  const q = `[out:json][timeout:180];\nrel(id:${VARIANT_IDS.join(",")});out geom;`;
  const j = await overpass(q);
  fs.writeFileSync(path.join(rawDir, "osm-variants.json"), JSON.stringify(j));
  console.log("  variants:", j.elements.length);
}

// Each entry: [file, overpass statement, radius]
const POI_QUERIES = {
  peaks: `${stageSet}\nnode(around.w:2500)["natural"="peak"];out;`,
  passes: `${stageSet}\n(\n  node(around.w:2500)["natural"="saddle"];\n  node(around.w:2500)["mountain_pass"="yes"];\n  node(around.w:2500)["natural"="saddle"]["name"];\n);out;`,
  refuges: `${stageSet}\n(\n  node(around.w:1500)["tourism"~"^(alpine_hut|wilderness_hut)$"];\n  way(around.w:1500)["tourism"~"^(alpine_hut|wilderness_hut)$"];\n  node(around.w:1500)["tourism"="camp_site"];\n);out center;`,
  accommodation: `${stageSet}\n(\n  node(around.w:1200)["tourism"~"^(hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"];\n  way(around.w:1200)["tourism"~"^(hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"];\n);out center;`,
  villages: `${stageSet}\n(\n  node(around.w:1500)["place"~"^(village|town|hamlet)$"];\n  way(around.w:1500)["place"~"^(village|town|hamlet)$"];\n);out center;`,
  lakes: `${stageSet}\n(\n  way(around.w:2000)["natural"="water"]["water"~"^(lake|reservoir|pond)$"];\n  relation(around.w:2000)["natural"="water"]["water"~"^(lake|reservoir)$"];\n  way(around.w:2000)["landuse"="reservoir"];\n);out center;`,
  rivers: `${stageSet}\nway(around.w:1500)["waterway"="river"];out geom;`,
  water: `${stageSet}\n(\n  node(around.w:300)["natural"="spring"];\n  node(around.w:300)["amenity"="drinking_water"];\n  node(around.w:300)["man_made"="water_tap"];\n);out;`,
  transport: `${stageSet}\n(\n  node(around.w:1500)["railway"~"^(station|halt)$"];\n  way(around.w:1500)["railway"~"^(station|halt)$"];\n  node(around.w:1000)["amenity"="bus_station"];\n  node(around.w:600)["highway"="bus_stop"];\n  node(around.w:1000)["aerialway"~"^(station|cable_car|gondola)$"];\n);out center;`,
};

async function fetchPois() {
  for (const [name, q] of Object.entries(POI_QUERIES)) {
    const file = path.join(rawDir, `osm-${name}.json`);
    if (fs.existsSync(file)) {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      console.log(`  ${name}: cached (${j.elements.length})`);
      continue;
    }
    console.log(`Fetching ${name}…`);
    const j = await overpass(`[out:json][timeout:120];\n${q}`);
    // drop duplicate nodes (passes query repeats saddle)
    const seen = new Set();
    j.elements = j.elements.filter((e) => {
      const k = `${e.type}/${e.id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    fs.writeFileSync(file, JSON.stringify(j));
    console.log(`  ${name}: ${j.elements.length}`);
    await sleep(1500);
  }
}

async function fetchProtectedAreas() {
  const file = path.join(rawDir, "osm-protected.json");
  if (fs.existsSync(file)) {
    console.log("  protected: cached");
    return;
  }
  console.log("Fetching protected areas…");
  // Corridor bbox around the whole GR11 (west Navarra → Cap de Creus).
  const q = `[out:json][timeout:180];
(
  relation["boundary"="protected_area"](42.15,-2.05,43.05,3.45);
  relation["boundary"="national_park"](42.15,-2.05,43.05,3.45);
  relation["leisure"="nature_reserve"](42.15,-2.05,43.05,3.45);
  way["boundary"="protected_area"](42.15,-2.05,43.05,3.45);
  way["leisure"="nature_reserve"](42.15,-2.05,43.05,3.45);
);
out geom tags;`;
  const j = await overpass(q, { retries: 5 });
  fs.writeFileSync(file, JSON.stringify(j));
  console.log("  protected:", j.elements.length);
}

const what = process.argv[2] || "all";
if (what === "variants" || what === "all") await fetchVariants();
if (what === "pois" || what === "all") await fetchPois();
if (what === "protected" || what === "all") await fetchProtectedAreas();
console.log("done");
