// Resample the GR11 at a fixed spacing and fetch elevations for every sample
// from the OpenTopoData public API (dataset: EU-DEM v1.1, 25 m resolution).
// The result is cached in data/raw/ and the script is resumable.
// Usage: node scripts/fetch-elevation.mjs [spacingM]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { haversine, resample } from "./lib/geo.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const track = JSON.parse(fs.readFileSync(path.join(root, "data", "intermediate", "track.json"), "utf8"));
const SPACING = Number(process.argv[2] || 100);
const DATASET = "eudem25m";

// Full route polyline (stages are already ordered west → east).
const routeCoords = [];
let cum = 0;
for (const s of track.stages) {
  for (const p of s.coords) {
    const last = routeCoords[routeCoords.length - 1];
    if (last && haversine(last, p) < 1e-6) continue;
    routeCoords.push(p);
  }
  cum += s.lengthM;
}

const { samples } = resample(routeCoords, SPACING);
console.log(`Route: ${(cum / 1000).toFixed(1)} km, ${samples.length} samples @ ${SPACING} m`);

const cacheFile = path.join(root, "data", "raw", `gr11-elevation-${DATASET}-${SPACING}m.json`);
let cache = { dataset: DATASET, spacingM: SPACING, count: samples.length, elevations: [] };
if (fs.existsSync(cacheFile)) {
  const prev = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
  if (prev.dataset === DATASET && prev.count === samples.length) cache = { ...cache, ...prev };
  else console.log("Cache mismatch (route or spacing changed) — starting over.");
  if (cache.elevations.length) console.log(`Resuming: ${cache.elevations.length}/${samples.length} already fetched.`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BATCH = 100;

async function fetchBatch(batch) {
  const locations = batch.map((s) => `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`).join("|");
  const url = `https://api.opentopodata.org/v1/${DATASET}?locations=${encodeURIComponent(locations)}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "TrailAtlas/0.1 (build script)" } });
      if (res.ok) {
        const j = await res.json();
        if (Array.isArray(j.results) && j.results.length === batch.length) {
          return j.results.map((r) => (typeof r.elevation === "number" ? r.elevation : null));
        }
        throw new Error(`unexpected payload: ${JSON.stringify(j).slice(0, 160)}`);
      }
      if (res.status === 429 || res.status === 503) {
        console.warn(`  rate limited (HTTP ${res.status}), waiting 20s…`);
        await sleep(20000);
        continue;
      }
      throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
    } catch (err) {
      console.warn(`  batch at ${batch[0].dist}m failed (attempt ${attempt + 1}): ${err.message}`);
      await sleep(3000 * (attempt + 1));
    }
  }
  throw new Error("elevation batch failed");
}

while (cache.elevations.length < samples.length) {
  const start = cache.elevations.length;
  const batch = samples.slice(start, start + BATCH);
  const els = await fetchBatch(batch);
  cache.elevations.push(...els);
  console.log(`  ${cache.elevations.length}/${samples.length} samples`);
  fs.writeFileSync(cacheFile, JSON.stringify(cache));
  await sleep(1200);
}

const nulls = cache.elevations.filter((e) => e === null).length;
fs.writeFileSync(
  cacheFile,
  JSON.stringify({
    source: "OpenTopoData (https://www.opentopodata.org) — dataset EU-DEM v1.1",
    dataset: DATASET,
    license: "EU-DEM v1.1 © European Union, Copernicus Land Monitoring Service (EEA)",
    resolution: "25 m",
    fetchedAt: new Date().toISOString(),
    spacingM: SPACING,
    count: samples.length,
    elevations: cache.elevations,
  }),
);
console.log(`Saved ${cacheFile} (${nulls} null values)`);
