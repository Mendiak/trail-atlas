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
  // Kilimanjaro - Machame Route (Tanzania)
  8737224: "machame-main",
  // Alta Via 2 (Dolomites)
  404914: "av2-main",
  // Everest Base Camp Trek (Nepal) - stage relations of superroute 1189003
  20257603: "ebc-1-lukla-namche",
  20257598: "ebc-2-namche-dingboche",
  20257597: "ebc-3-dingboche-lobuche",
  20257596: "ebc-4-lobuche-ebc",
  // Annapurna Circuit (Nepal)
  1187310: "annapurna-main",
  // Kumano Kodo - Nakahechi (Japan), chained in walking order Takijiri → Nachi
  17094646: "kumano-main",
  17130940: "kumano-dainichi",
  17097762: "kumano-yunomine",
  17097854: "kumano-kokumotori",
  17095001: "kumano-okumotori",
  // New Zealand Great Walks
  1385121: "milford-main",
  1385139: "routeburn-main",
  1385141: "kepler-main",
  173345: "tongariro-main",
  // Overland Track (Tasmania) - sections of superroute 1673569, in walking order
  7765187: "overland-s1",
  7765186: "overland-s2",
  7765185: "overland-s3",
  7765184: "overland-s4",
  7765183: "overland-s5",
  7765182: "overland-s6",
  // Manaslu Circuit (Nepal)
  1328173: "manaslu-main",
  // Australian Alps Walking Track (Victoria / ACT, Australia)
  1644959: "aawt-main",
  // Kungsleden (Sweden) - STF stage relations, Abisko -> Hemavan (Etapp 6-9 are
  // the Kebnekaise / Nikkaluokta side trip and are not part of the main line)
  6289365: "kungsleden-s01",
  8928539: "kungsleden-s02",
  10861495: "kungsleden-s03",
  10861494: "kungsleden-s04",
  17080095: "kungsleden-s05",
  17080115: "kungsleden-s10",
  17085864: "kungsleden-s11",
  17085863: "kungsleden-s12",
  18864010: "kungsleden-s13",
  18864487: "kungsleden-s14",
  18864488: "kungsleden-s15",
  18864489: "kungsleden-s16",
  18864490: "kungsleden-s17",
  18864491: "kungsleden-s18",
  18864492: "kungsleden-s19",
  18864493: "kungsleden-s20",
  18864494: "kungsleden-s21",
  18864495: "kungsleden-s22",
  18864496: "kungsleden-s23",
  18864497: "kungsleden-s24",
  18864498: "kungsleden-s25",
  18709391: "kungsleden-s26",
  18709392: "kungsleden-s27",
  18709393: "kungsleden-s28",
  18709394: "kungsleden-s29",
  18707918: "kungsleden-s30",
  18707919: "kungsleden-s31",
  // Kumano Kodo - Kohechi (Japan)
  17131166: "kohechi-main",
};

// Individual member ways fetched on their own (e.g. a trail leg that is mapped
// but is not listed as a member of the route relation).
export const EXTRA_WAYS = {
  // Kumano Kodo descent from Sangenjaya down to Kumano Hongu Taisha, the last
  // 1.8 km of the Kohechi that relation 17131166 leaves out.
  129187142: "kohechi-tail",
};

const ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "TrailAtlasData/0.2 (multi-route hiking atlas build script)";

async function fetchElement(id, kind = "relation") {
  const q = kind === "way" ? `[out:json][timeout:120];\nway(${id});\nout geom;` : `[out:json][timeout:120];\nrel(${id});\nout geom;`;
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
        const el = j.elements?.find((e) => e.type === kind && e.id === id);
        if (el) return j;
        console.warn(`  ${kind} ${id}: not in response`);
      } else {
        console.warn(`  ${kind} ${id}: ${ep.split("/")[2]} -> ${res.status} ${text.slice(0, 50).replace(/\s+/g, " ")}`);
      }
    } catch (err) {
      console.warn(`  ${kind} ${id}: ${ep.split("/")[2]} error ${err.message.slice(0, 50)}`);
    }
    await sleep(5000 + attempt * 2500);
  }
  throw new Error(`failed to fetch ${kind} ${id}`);
}
const fetchRelation = (id) => fetchElement(id, "relation");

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

for (const [id, name] of Object.entries(EXTRA_WAYS)) {
  const file = path.join(outDir, `${name}.json`);
  if (fs.existsSync(file)) {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    const pts = j.elements?.[0]?.geometry?.length || 0;
    console.log(`${name} (way ${id}): cached, ${pts} points`);
    continue;
  }
  console.log(`${name} (way ${id}): fetching…`);
  try {
    const j = await fetchElement(Number(id), "way");
    fs.writeFileSync(file, JSON.stringify(j));
    const way = j.elements.find((e) => e.type === "way");
    console.log(`  saved ${name}: ${way.geometry?.length || 0} points, tags: ${way.tags?.name || "?"}`);
  } catch (e) {
    console.error(`  ${name}: ${e.message}`);
  }
  await sleep(3000);
}
console.log("done");
