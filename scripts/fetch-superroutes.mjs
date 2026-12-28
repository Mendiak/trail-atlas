// Fetch the geometry of OSM superroutes used by the atlas (PCT, AT, GR 10,
// Shikoku Henro, Great Divide Trail, Te Araroa North and South Islands).
//
// OSM stores these as nested route relations: the top-level superroute has no
// way members of its own, only child relations (sometimes several levels deep).
// This script resolves the hierarchy through the OSM API (metadata only, in the
// member order of each parent), keeps the ordered leaf relations, and downloads
// every leaf relation with way geometry from the Overpass API in batches.
//
// Each leaf is stored in data/raw/extra/<file>.json in the same format as the
// other relation files ({ elements: [relation] }), and a manifest with the
// ordered leaves (id, name, from/to, role, file) is written next to it as
// <key>-manifest.json.
//
// Usage: node scripts/fetch-superroutes.mjs [key ...] [--force]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "data", "raw", "extra");
const metaDir = path.join(outDir, "meta");
fs.mkdirSync(metaDir, { recursive: true });

export const SUPERROUTES = {
  // Pacific Crest Trail - 29 official PCTA sections (A-L California, B-G Oregon, H-L Washington)
  pct: 1225378,
  // Appalachian Trail - 12 state-section relations in NOBO order
  at: 156553,
  // GR 10 - 9 consecutive sections (plus 2 mapped alternatives, 1 excursion skipped)
  gr10: 7411272,
  // Shikoku Henrou - 88 temple-to-temple relations (the 88th is the closing 88 -> 1 leg)
  shikoku: 13653655,
  // Great Divide Trail - 7 sections -> 34 leaf relations (A Waterton ... G Kakwa)
  gdt: 8139599,
  // Te Araroa North Island - 5 regional superroutes -> 51 leaf relations
  "ta-north": 8518624,
  // Te Araroa South Island - 5 regional sections -> 14 leaf relations
  "ta-south": 8518626,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "TrailAtlasData/0.4 (superroute extract)";
const args = process.argv.slice(2);
const force = args.includes("--force");
const wantedKeys = args.filter((a) => !a.startsWith("--"));

async function getMeta(id) {
  const cached = path.join(metaDir, `rel-${id}.json`);
  if (fs.existsSync(cached)) return JSON.parse(fs.readFileSync(cached, "utf8"));
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(`https://api.openstreetmap.org/api/0.6/relation/${id}.json`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(45000),
      });
      if (res.ok) {
        const j = await res.json();
        const rel = j.elements?.find((e) => e.type === "relation");
        if (rel) {
          fs.writeFileSync(cached, JSON.stringify(rel));
          await sleep(220);
          return rel;
        }
      } else if (res.status === 429) {
        await sleep(5000 + attempt * 3000);
        continue;
      }
    } catch {
      // retry
    }
    await sleep(1500 * (attempt + 1));
  }
  throw new Error(`OSM API metadata failed for relation ${id}`);
}

const VARIANT_ROLES = new Set(["alternative", "excursion", "connection", "approach", "variant", "link"]);
const SKIP_ROLES = new Set(["excursion", "connection", "approach"]);

async function collectLeaves(relId, parentRole, parentPath, out, seen) {
  const rel = await getMeta(relId);
  const tags = rel.tags || {};
  const childRels = (rel.members || []).filter((m) => m.type === "relation");
  const wayMembers = (rel.members || []).filter((m) => m.type === "way");
  const roleL = String(parentRole || "").trim().toLowerCase();
  if (childRels.length === 0) {
    const entry = {
      id: relId,
      name: tags.name || "",
      ref: tags.ref || "",
      from: tags.from || "",
      to: tags.to || "",
      route: tags.route || "",
      type: tags.type || "",
      role: parentRole || "",
      parent: parentPath[parentPath.length - 1]?.name || "",
      path: parentPath.map((p) => p.name || p.id),
    };
    if (VARIANT_ROLES.has(roleL) && !SKIP_ROLES.has(roleL)) out.variants.push(entry);
    else if (!SKIP_ROLES.has(roleL)) out.leaves.push(entry);
    return;
  }
  const here = { id: relId, name: tags.name || `relation ${relId}`, ref: tags.ref || "" };
  for (const m of childRels) {
    const role = String(m.role || "").trim().toLowerCase();
    if (SKIP_ROLES.has(role)) continue;
    if (seen.has(m.ref) && !VARIANT_ROLES.has(role)) continue;
    if (!VARIANT_ROLES.has(role)) seen.add(m.ref);
    await collectLeaves(m.ref, m.role || "", [...parentPath, here], out, seen);
  }
}

function relationFile(key, kind, index) {
  return `${key}-${kind}${String(index + 1).padStart(2, "0")}`;
}

function cachedHasGeometry(file) {
  const p = path.join(outDir, `${file}.json`);
  if (!fs.existsSync(p)) return false;
  try {
    const j = JSON.parse(fs.readFileSync(p, "utf8"));
    const rel = j.elements?.find((e) => e.type === "relation");
    return !!rel?.members?.some((m) => m.type === "way" && Array.isArray(m.geometry) && m.geometry.length > 1);
  } catch {
    return false;
  }
}

/** Download one relation with all member way/node geometry via the OSM API. */
async function fetchRelationFull(id) {
  let lastErr;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(`https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(120000),
      });
      if (res.ok) {
        const j = await res.json();
        const nodeMap = new Map();
        const wayMap = new Map();
        let rel = null;
        for (const e of j.elements || []) {
          if (e.type === "node") nodeMap.set(e.id, [e.lon, e.lat]);
          else if (e.type === "way") wayMap.set(e.id, e);
          else if (e.type === "relation") rel = e;
        }
        if (!rel) throw new Error("no relation in full response");
        for (const m of rel.members || []) {
          if (m.type !== "way") continue;
          const w = wayMap.get(m.ref);
          if (!w) { m.geometry = []; continue; }
          m.geometry = [];
          for (const nid of w.nodes || []) {
            const c = nodeMap.get(nid);
            if (c) m.geometry.push({ lon: c[0], lat: c[1] });
          }
        }
        return rel;
      }
      lastErr = new Error(`HTTP ${res.status}`);
      if (res.status === 429) await sleep(5000 + attempt * 3000);
    } catch (err) {
      lastErr = err;
    }
    await sleep(1500 * (attempt + 1));
  }
  throw lastErr;
}

for (const [key, rootId] of Object.entries(SUPERROUTES)) {
  if (wantedKeys.length && !wantedKeys.includes(key)) continue;
  console.log(`== ${key} (root ${rootId})`);
  const out = { leaves: [], variants: [] };
  const seen = new Set([rootId]);
  await collectLeaves(rootId, "", [], out, seen);
  // Re-number leaves and variants in collection order within their own lists.
  const numbered = [];
  let li = 0, vi = 0;
  for (const e of out.leaves) numbered.push({ ...e, kind: "l", index: li, file: relationFile(key, "l", li++) });
  for (const e of out.variants) numbered.push({ ...e, kind: "v", index: vi, file: relationFile(key, "v", vi++) });
  console.log(`  hierarchy: ${out.leaves.length} main leaf relations, ${out.variants.length} variant relations`);
  const todo = numbered.filter((e) => force || !cachedHasGeometry(e.file));
  console.log(`  cached: ${numbered.length - todo.length}/${numbered.length}`);
  let fetched = 0;
  for (const e of todo) {
    process.stdout.write(`  fetching ${e.file} (${e.id} ${e.name.slice(0, 40)})… `);
    try {
      const rel = await fetchRelationFull(e.id);
      fs.writeFileSync(path.join(outDir, `${e.file}.json`), JSON.stringify({ elements: [rel] }));
      const ways = (rel.members || []).filter((m) => m.type === "way" && m.geometry?.length > 1).length;
      console.log(`${ways} ways`);
      fetched++;
    } catch (err) {
      console.warn(`FAILED: ${err.message.slice(0, 80)}`);
    }
    await sleep(350);
  }
  console.log(`  fetched ${fetched}/${todo.length}`);
  const manifest = {
    key,
    rootId,
    fetchedAt: new Date().toISOString(),
    leaves: numbered.filter((e) => e.kind === "l"),
    variants: numbered.filter((e) => e.kind === "v"),
  };
  fs.writeFileSync(path.join(outDir, `${key}-manifest.json`), JSON.stringify(manifest, null, 1));
  console.log(`  manifest written: ${key}-manifest.json`);
}
console.log("done");
