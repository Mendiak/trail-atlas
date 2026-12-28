// Fetch OSM geometry for the additional routes in the atlas.
// Each relation is stored individually in data/raw/extra/<id>.json (resumable).
// Usage: node scripts/fetch-extra-osm.mjs [name-prefix ...]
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
  // Walker's Haute Route (Chamonix -> Zermatt) - 23 main stage relations, in walking order
  6447471: "whr-s01", 6447472: "whr-s02", 6447537: "whr-s03", 6447538: "whr-s04",
  6483348: "whr-s05", 6483347: "whr-s06", 6483351: "whr-s07", 6610530: "whr-s08",
  6617041: "whr-s09", 6633178: "whr-s10", 6633179: "whr-s11", 7380793: "whr-s12",
  7380792: "whr-s13", 7380794: "whr-s14", 7383129: "whr-s15", 21035002: "whr-s16",
  21035079: "whr-s17", 21035085: "whr-s18", 21035090: "whr-s19", 21035106: "whr-s20",
  21035175: "whr-s21", 21035126: "whr-s22", 21035143: "whr-s23",
  // Walker's Haute Route - 6 alternative route relations
  6447536: "whr-v01", 6447535: "whr-v02", 6483350: "whr-v03",
  6483349: "whr-v04", 6633177: "whr-v05", 7380798: "whr-v06",
  // Haute Randonnée Pyrénéenne - 41 main stage relations (Étape 01-41), in walking order
  3326074: "hrp-s01", 3326179: "hrp-s02", 3326201: "hrp-s03", 3327266: "hrp-s04",
  3328143: "hrp-s05", 3330037: "hrp-s06", 3330135: "hrp-s07", 3330704: "hrp-s08",
  3330734: "hrp-s09", 3330773: "hrp-s10", 3330819: "hrp-s11", 3330849: "hrp-s12",
  3332299: "hrp-s13", 3332318: "hrp-s14", 3332331: "hrp-s15", 3332347: "hrp-s16",
  3340370: "hrp-s17", 3341100: "hrp-s18", 3341112: "hrp-s19", 3341152: "hrp-s20",
  3341177: "hrp-s21", 3341197: "hrp-s22", 3341805: "hrp-s23", 3341833: "hrp-s24",
  3341946: "hrp-s25", 3341955: "hrp-s26", 3341968: "hrp-s27", 3341980: "hrp-s28",
  3342020: "hrp-s29", 3342037: "hrp-s30", 3360496: "hrp-s31", 3360574: "hrp-s32",
  3362034: "hrp-s33", 3362159: "hrp-s34", 3362173: "hrp-s35", 3362241: "hrp-s36",
  3362256: "hrp-s37", 3362571: "hrp-s38", 3362587: "hrp-s39", 3362595: "hrp-s40",
  3362600: "hrp-s41",
  // Andes (Peru) and Canada candidates
  1112639: "huayhuash-main",
  1732163: "santacruz-main",
  3475867: "ausangate-main",
  6955341: "wct-main",
  7406716: "sct-main",
  // Haute Randonnée Pyrénéenne - 58 mapped variants
  3330795: "hrp-v01", 5843424: "hrp-v02", 5843445: "hrp-v03", 5843553: "hrp-v04",
  5843567: "hrp-v05", 5843814: "hrp-v06", 5846666: "hrp-v07", 5846675: "hrp-v08",
  5846699: "hrp-v09", 5847367: "hrp-v10", 5847418: "hrp-v11", 5847427: "hrp-v12",
  5847436: "hrp-v13", 5852732: "hrp-v14", 5852733: "hrp-v15", 5852756: "hrp-v16",
  5852786: "hrp-v17", 5852790: "hrp-v18", 5852793: "hrp-v19", 5852819: "hrp-v20",
  7086485: "hrp-v21", 7086491: "hrp-v22", 7086509: "hrp-v23", 7086570: "hrp-v24",
  7086637: "hrp-v25", 7924636: "hrp-v26", 7086702: "hrp-v27", 7086737: "hrp-v28",
  7086769: "hrp-v29", 7086860: "hrp-v30", 7086888: "hrp-v31", 7086974: "hrp-v32",
  13244690: "hrp-v33", 7086920: "hrp-v34", 7087006: "hrp-v35", 7086939: "hrp-v36",
  7087034: "hrp-v37", 7087061: "hrp-v38", 7087081: "hrp-v39", 7087343: "hrp-v40",
  7087383: "hrp-v41", 7087389: "hrp-v42", 7087406: "hrp-v43", 7087452: "hrp-v44",
  7091549: "hrp-v45", 7091563: "hrp-v46", 7091567: "hrp-v47", 7091574: "hrp-v48",
  7091760: "hrp-v49", 7091815: "hrp-v50", 7091844: "hrp-v51", 7091893: "hrp-v52",
  7091928: "hrp-v53", 7091970: "hrp-v54", 7092001: "hrp-v55", 7092020: "hrp-v56",
  7092031: "hrp-v57", 7916675: "hrp-v58",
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
const filters = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const wanted = (name) => filters.length === 0 || filters.some((f) => name.startsWith(f));

for (const [id, name] of Object.entries(EXTRA_RELATIONS)) {
  if (!wanted(name)) continue;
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
  if (!wanted(name)) continue;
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
