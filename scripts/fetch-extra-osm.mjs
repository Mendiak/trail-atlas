// Fetch OSM geometry for the additional routes in the atlas.
// Each relation is stored individually in data/raw/extra/<id>.json (resumable).
// Usage: node scripts/fetch-extra-osm.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "data", "raw", "extra");
fs.mkdirSync(outDir, { recursive: true });

export const EXTRA_RELATIONS = {
  // Tour du Mont Blanc
  9678362: "tmb-main", 9678267: "tmb-var-tricot", 9678296: "tmb-var-fours", 9678375: "tmb-var-bernarda",
  9678380: "tmb-var-arpette", 9678437: "tmb-var-grands", 9678501: "tmb-var-7", 9678726: "tmb-var-8",
  // GR 20
  12484370: "gr20-main", 1771390: "gr20-var-incudine", 9627013: "gr20-var-alpine",
  // Alta Via 1 (Dolomites)
  177743: "av1-main",
  // Lycian Way
  51855: "lycian-main",
  // Inca Trail to Machu Picchu
  15703494: "inca-main",
  // O Circuit / W Trek, Torres del Paine
  7705906: "paine-o",
  // John Muir Trail (Sierra Nevada, USA)
  1244828: "jmt-main",
  // Laugavegur (Iceland)
  1225037: "laugavegur-main",
  // Kilimanjaro — Machame Route (Tanzania)
  8737224: "machame-main",
  // Alta Via 2 (Dolomites)
  404914: "av2-main",
};

const ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "TrailAtlasData/0.2 (multi-route hiking atlas build script)";

async function fetchRelation(id) {
  const q = `[out:json][timeout:120];\nrel(${id});\nout geom;`;
  for (let attempt = 0; attempt < 9; attempt++) {
    const ep = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const res = await fetch(ep, {
        method: "POST",
        body: new URLSearchParams({ data: q }),
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(120000),
      });
      const text = await res.text();
      if (text.trim().startsWith("{")) {
        const j = JSON.parse(text);
        const el = j.elements?.find((e) => e.type === "relation" && e.id === id);
        if (el) return j;
        console.warn(`  rel ${id}: relation not in response`);
      } else {
        console.warn(`  rel ${id}: ${ep.split("/")[2]} -> ${res.status} ${text.slice(0, 50).replace(/\s+/g, " ")}`);
      }
    } catch (err) {
      console.warn(`  rel ${id}: ${ep.split("/")[2]} error ${err.message.slice(0, 50)}`);
    }
    await sleep(5000 + attempt * 2500);
  }
  throw new Error(`failed to fetch relation ${id}`);
}

for (const [id, name] of Object.entries(EXTRA_RELATIONS)) {
  const file = path.join(outDir, `${name}.json`);
  if (fs.existsSync(file)) {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    const ways = (j.elements?.[0]?.members || []).filter((m) => m.type === "way").length;
    console.log(`${name} (${id}): cached, ${ways} ways`);
    continue;
  }
  console.log(`${name} (${id}): fetching…`);
  try {
    const j = await fetchRelation(Number(id));
    fs.writeFileSync(file, JSON.stringify(j));
    const rel = j.elements.find((e) => e.type === "relation");
    const ways = (rel.members || []).filter((m) => m.type === "way" && m.geometry?.length).length;
    console.log(`  saved ${name}: ${ways} ways, tags: ${rel.tags?.name || "?"}`);
  } catch (e) {
    console.error(`  ${name}: ${e.message}`);
  }
  await sleep(3000);
}
console.log("done");
