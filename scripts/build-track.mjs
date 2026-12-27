// Stitch OSM stage / variant relations into continuous polylines.
// Output: data/intermediate/track.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assembleRelation, bbox, haversine, lineLength, simplify,
} from "./lib/geo.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "data", "raw");
const interDir = path.join(root, "data", "intermediate");
fs.mkdirSync(interDir, { recursive: true });

const NAME_FIXES = {
  "Cape Higuer": "Cabo de Higuer",
  "Bera": "Bera (Vera de Bidasoa)",
};

function titleCase(s) {
  if (!s) return s;
  // Keep Catalan/Spanish articles like "el Port de la Selva" as in OSM tags.
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const stagesRaw = JSON.parse(fs.readFileSync(path.join(rawDir, "osm-stages.json"), "utf8")).elements;

const stages = stagesRaw
  .map((rel) => {
    const stageNo = Number(rel.tags.stage);
    const a = assembleRelation(rel);
    // OSM relations run east → west. Reverse to follow the atlas direction
    // (Cabo de Higuer → Cap de Creus, west → east).
    const coords = a.coords.slice().reverse();
    return {
      osmRelationId: rel.id,
      officialCode: `E${rel.tags.stage}`,
      stageNumber: 38 - stageNo, // display order 1..37, west → east
      from: NAME_FIXES[rel.tags.to] || rel.tags.to,
      to: NAME_FIXES[rel.tags.from] || rel.tags.from,
      lengthM: lineLength(coords),
      memberCount: a.memberCount,
      gaps: [],
      droppedLengthM: a.droppedLengthM,
      duplicatedEdges: a.duplicatedEdges,
      bbox: bbox(coords),
      coords,
    };
  })
  .sort((x, y) => x.stageNumber - y.stageNumber);

console.log("Stage continuity (end of stage n → start of stage n+1):");
let total = 0;
for (let i = 0; i < stages.length; i++) {
  const s = stages[i];
  total += s.lengthM;
  const next = stages[i + 1];
  const gap = next ? haversine(s.coords[s.coords.length - 1], next.coords[0]) : 0;
  const flag = gap > 1500 ? "  <-- check" : "";
  console.log(
    String(s.stageNumber).padStart(2),
    s.officialCode.padEnd(3),
    `${(s.lengthM / 1000).toFixed(1).padStart(5)} km`,
    `${s.from} → ${s.to}`.padEnd(58),
    next ? `link ${(gap / 1000).toFixed(2)} km${flag}` : "END",
    s.droppedLengthM > 1 ? `dropped=${(s.droppedLengthM/1000).toFixed(2)}km` : "", s.duplicatedEdges ? `dup=${s.duplicatedEdges}` : "",
  );
}
console.log(`Total (sum of stages): ${(total / 1000).toFixed(1)} km`);

// Variants
const variantsRaw = JSON.parse(fs.readFileSync(path.join(rawDir, "osm-variants.json"), "utf8")).elements;
const variants = variantsRaw
  .map((rel) => {
    const a = assembleRelation(rel);
    return {
      osmRelationId: rel.id,
      ref: rel.tags.ref || "GR 11",
      name: rel.tags.name || rel.tags["name:ca"] || rel.tags["name:es"] || `Variant ${rel.id}`,
      from: rel.tags.from ? titleCase(rel.tags.from) : null,
      to: rel.tags.to ? titleCase(rel.tags.to) : null,
      operator: rel.tags.operator || null,
      officialDistanceKm: rel.tags.distance ? Number(rel.tags.distance) : null,
      lengthM: a.lengthM,
      memberCount: a.memberCount,
      covered: a.covered,
      droppedLengthM: a.droppedLengthM,
      duplicatedEdges: a.duplicatedEdges,
      bbox: bbox(a.coords),
      coords: a.coords,
    };
  })
  .sort((a, b) => a.ref.localeCompare(b.ref, "en", { numeric: true }));

console.log("\nVariants:");
for (const v of variants) {
  console.log(
    v.ref.padEnd(9),
    `${(v.lengthM / 1000).toFixed(1).padStart(5)} km`,
    `(tag ${v.officialDistanceKm ?? "-"})`,
    `cov ${(v.covered * 100).toFixed(0)}%`,
    v.droppedLengthM > 1 ? `dropped=${(v.droppedLengthM/1000).toFixed(2)}km` : "", v.duplicatedEdges ? `dup=${v.duplicatedEdges}` : "",
    `| ${v.name} | ${v.from ?? "?"} → ${v.to ?? "?"}`,
  );
}

fs.writeFileSync(
  path.join(interDir, "track.json"),
  JSON.stringify({ stages, variants }),
);
console.log("\nWrote data/intermediate/track.json");
