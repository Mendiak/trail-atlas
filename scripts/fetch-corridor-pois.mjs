// Fetch points of interest for the long superroutes (AT, GDT, Te Araroa)
// using Overpass `around` queries on the mapped route relations instead of
// whole bounding-box tiles. This restricts every query to the trail corridor,
// which is much smaller than the 1.5° bbox tiles used for shorter routes and
// keeps the response sizes manageable on the public Overpass instances.
//
// Each route is split into its mapped sections (leaf relation groups from the
// fetch-superroutes manifests); every section/layer response is cached under
// data/raw/pois/<slug>/corridor/, and the final merged layer files use the
// same format as fetch-extra-pois.mjs (data/raw/pois/<slug>/<layer>.json).
//
// Usage: node scripts/fetch-corridor-pois.mjs [slug ...] [--force]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extraDir = path.join(root, "data", "raw", "extra");
const outRoot = path.join(root, "data", "raw", "pois");

const ROUTES = {
  at: { manifests: ["at"], groupSizes: Array(12).fill(1) },
  gdt: { manifests: ["gdt"], groupSizes: [4, 2, 5, 3, 7, 7, 6] },
  ta: {
    manifests: ["ta-north", "ta-south"],
    groupSizes: [10, 14, 10, 11, 6, 3, 2, 7, 1, 1],
  },
};

const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];
const EP_OFFSET = Number(process.env.POI_ENDPOINT_OFFSET || 0) % ENDPOINTS.length;
const UA = "TrailAtlasData/0.4 (corridor POI extract)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(query, { retries = 30, timeoutMs = 120000 } = {}) {
  let lastErr = new Error("no attempt");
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
      lastErr = new Error(`${endpoint.split("/")[2]} HTTP ${res.status}: ${text.slice(0, 90).replace(/\s+/g, " ")}`);
      if (res.status === 429 || res.status === 504) {
        await sleep(Math.min(12, 2 + attempt * 0.6) * 1000);
        continue;
      }
      if (res.status === 400) throw Object.assign(lastErr, { fatal: true });
    } catch (err) {
      if (err.fatal) throw err;
      lastErr = err;
    }
    if (attempt % 3 === 0) console.warn(`\n  retry ${attempt + 1}/${retries}: ${lastErr.message.slice(0, 100)}`);
    await sleep(Math.min(10, 1.5 + attempt * 0.4) * 1000);
  }
  throw lastErr;
}

function relationSelector(ids) {
  if (ids.length === 1) return `rel(${ids[0]});`;
  return `(\n  ${ids.map((id) => `rel(${id});`).join("\n  ")}\n);`;
}

function layerQuery(layer, selector) {
  const head = `[out:json][timeout:120];\n${selector}\nway(r);\n`;
  if (layer === "points") {
    return (
      head +
      `(
  node["natural"="peak"](around:2500);
  node["natural"="saddle"](around:2500);
  node["mountain_pass"="yes"](around:2500);
  node["tourism"~"^(alpine_hut|wilderness_hut|camp_site|hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"](around:1500);
  way["tourism"~"^(alpine_hut|wilderness_hut|camp_site|hotel|guest_house|hostel|chalet|apartment|motel|bed_and_breakfast)$"](around:1500);
  node["place"~"^(village|town|hamlet)$"](around:1500);
  way["place"~"^(village|town|hamlet)$"](around:1500);
  way["natural"="water"]["water"~"^(lake|reservoir|pond)$"](around:2000);
  relation["natural"="water"]["water"~"^(lake|reservoir)$"](around:2000);
  way["landuse"="reservoir"](around:2000);
  node["natural"="spring"](around:300);
  node["amenity"="drinking_water"](around:300);
  node["man_made"="water_tap"](around:300);
  node["railway"~"^(station|halt)$"](around:1500);
  way["railway"~"^(station|halt)$"](around:1500);
  node["amenity"="bus_station"](around:1500);
  node["highway"="bus_stop"](around:1500);
  node["aerialway"~"^(station|cable_car|gondola)$"](around:1500);
);
out center;`
    );
  }
  if (layer === "rivers") {
    return head + `way["waterway"="river"]["name"](around:1500);\nout geom;`;
  }
  return (
    head +
    `(
  relation["boundary"="protected_area"](around:1500);
  relation["boundary"="national_park"](around:1500);
  relation["leisure"="nature_reserve"](around:1500);
  way["boundary"="protected_area"](around:1500);
  way["boundary"="national_park"](around:1500);
  way["leisure"="nature_reserve"](around:1500);
);
out geom tags;`
  );
}

function loadManifestLeaves(key) {
  const m = JSON.parse(fs.readFileSync(path.join(extraDir, `${key}-manifest.json`), "utf8"));
  return m.leaves.map((e) => ({ id: e.id, name: e.name, ref: e.ref }));
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const wanted = args.filter((a) => !a.startsWith("--"));

for (const [slug, cfg] of Object.entries(ROUTES)) {
  if (wanted.length && !wanted.includes(slug)) continue;
  const dir = path.join(outRoot, slug);
  const cacheDir = path.join(dir, "corridor");
  fs.mkdirSync(cacheDir, { recursive: true });
  // Flatten leaf relations in manifest order and split into configured groups.
  const leaves = [];
  for (const key of cfg.manifests) leaves.push(...loadManifestLeaves(key));
  if (leaves.length !== cfg.groupSizes.reduce((a, b) => a + b, 0)) {
    console.error(`${slug}: ${leaves.length} leaves vs groupSizes sum ${cfg.groupSizes.reduce((a, b) => a + b, 0)}`);
    continue;
  }
  const groups = [];
  let idx = 0;
  for (const size of cfg.groupSizes) {
    const g = leaves.slice(idx, idx + size);
    idx += size;
    groups.push(g);
  }
  console.log(`== ${slug}: ${leaves.length} leaf relations in ${groups.length} corridor group(s)`);
  for (const layer of ["points", "rivers", "protected"]) {
    const file = path.join(dir, `${layer}.json`);
    if (fs.existsSync(file) && !force) {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      console.log(`  ${slug}/${layer}: cached (${j.elements?.length || 0} elements)`);
      continue;
    }
    console.log(`  ${slug}/${layer}:`);
    const merged = new Map();
    let missing = 0;
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const cacheFile = path.join(cacheDir, `${layer}-g${String(gi + 1).padStart(2, "0")}.json`);
      let j;
      if (fs.existsSync(cacheFile) && !force) {
        j = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
      } else {
        const q = layerQuery(layer, relationSelector(g.map((e) => e.id)));
        const t0 = Date.now();
        try {
          j = await overpass(q);
          fs.writeFileSync(cacheFile, JSON.stringify(j));
          console.log(
            `    group ${gi + 1}/${groups.length} (${g.length} rel${g.length === 1 ? "" : "s"}, ${g[0].ref || g[0].id}): ${j.elements?.length || 0} elements in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
          );
        } catch (err) {
          console.warn(
            `    ! group ${gi + 1}/${groups.length} failed: ${err.message.slice(0, 100)}`,
          );
          missing++;
          continue;
        }
        await sleep(300);
      }
      for (const el of j.elements || []) merged.set(`${el.type}/${el.id}`, el);
    }
    if (missing === 0) {
      fs.writeFileSync(file, JSON.stringify({ elements: [...merged.values()] }));
      console.log(`  ${slug}/${layer}: wrote ${merged.size} elements`);
    } else {
      console.log(`  ${slug}/${layer}: incomplete (${missing} missing group(s)); cache kept for a rerun`);
    }
  }
}
console.log("done");
