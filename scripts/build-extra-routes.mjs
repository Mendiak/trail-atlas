// Build route.json + profile.json for every additional OSM route configured
// in scripts/routes.config.mjs (everything except the flagship GR 11, which
// has its own richer pipeline in build-data.mjs).
// Usage: node scripts/build-extra-routes.mjs [slug ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assembleRelation, bbox, round, resample, simplify } from "./lib/geo.mjs";
import {
  DATASET_LABELS, ROUTE_ORDER, ROUTES, cleanVariantName,
} from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "data", "raw");
const extraDir = path.join(rawDir, "extra");
const interDir = path.join(root, "data", "intermediate");
const publicDir = path.join(root, "public", "data", "routes");
fs.mkdirSync(interDir, { recursive: true });

const SPACING = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const wanted = process.argv.slice(2);
const slugs = ROUTE_ORDER.filter((s) => s !== "gr11" && (wanted.length === 0 || wanted.includes(s)));

function rough(arr, w) {
  const half = Math.floor(w / 2);
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let sum = 0, n = 0;
    for (let k = -half; k <= half; k++) {
      const j = Math.min(arr.length - 1, Math.max(0, i + k));
      sum += arr[j];
      n++;
    }
    out[i] = sum / n;
  }
  return out;
}

function gainLoss(arr) {
  let gain = 0, loss = 0;
  for (let i = 1; i < arr.length; i++) {
    const d = arr[i] - arr[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  return { gain, loss };
}

async function fetchElevations(slug, dataset, samples) {
  const cacheFile = path.join(rawDir, `extra-elev-${slug}-${dataset}-${SPACING}m.json`);
  const cacheKey = `${slug}:${dataset}:${SPACING}:${samples.length}:${samples[0].lon.toFixed(3)},${samples[0].lat.toFixed(3)}`;
  let cache = { key: cacheKey, dataset, spacingM: SPACING, count: samples.length, elevations: [] };
  if (fs.existsSync(cacheFile)) {
    const prev = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    if (prev.key === cacheKey) cache = prev;
    else console.log(`  elevation cache mismatch for ${slug} — refetching`);
  }
  const BATCH = 100;
  while (cache.elevations.length < samples.length) {
    const start = cache.elevations.length;
    const batch = samples.slice(start, start + BATCH);
    const locations = batch.map((s) => `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`).join("|");
    const url = `https://api.opentopodata.org/v1/${dataset}?locations=${encodeURIComponent(locations)}`;
    let ok = false;
    for (let attempt = 0; attempt < 8 && !ok; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { "User-Agent": "TrailAtlas/0.2 (multi-route build script)" },
          signal: AbortSignal.timeout(60000),
        });
        if (res.ok) {
          const j = await res.json();
          if (Array.isArray(j.results) && j.results.length === batch.length) {
            cache.elevations.push(...j.results.map((r) => (typeof r.elevation === "number" ? r.elevation : null)));
            ok = true;
            break;
          }
          throw new Error("unexpected payload");
        }
        if (res.status === 429 || res.status === 503) {
          console.warn(`  rate limited (HTTP ${res.status}), waiting 20s…`);
          await sleep(20000);
          continue;
        }
        throw new Error(`HTTP ${res.status}`);
      } catch (err) {
        console.warn(`  ${slug}: batch at ${batch[0].dist}m failed (attempt ${attempt + 1}): ${err.message}`);
        await sleep(3000 * (attempt + 1));
      }
    }
    if (!ok) throw new Error(`elevation batch failed for ${slug} at ${start}`);
    console.log(`  ${slug}: ${cache.elevations.length}/${samples.length} elevation samples`);
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
    await sleep(1250);
  }
  return cache.elevations;
}

async function buildRoute(slug) {
  const cfg = ROUTES[slug];
  const ds = DATASET_LABELS[cfg.dataset];
  const mainFile = path.join(extraDir, `${cfg.mainFile}.json`);
  if (!fs.existsSync(mainFile)) {
    console.log(`- ${slug}: missing ${cfg.mainFile}.json — skipped`);
    return false;
  }
  const raw = JSON.parse(fs.readFileSync(mainFile, "utf8"));
  const rel = raw.elements.find((e) => e.type === "relation");
  if (!rel) {
    console.log(`- ${slug}: relation not found in ${cfg.mainFile}.json — skipped`);
    return false;
  }
  const a = assembleRelation(rel, { joinComponents: cfg.joinComponents === true });
  if (cfg.reverse) a.coords.reverse();
  const coords = a.coords;
  console.log(`Building ${slug}: ${rel.tags?.name || "?"}`);
  console.log(
    `  geometry: ${(a.lengthM / 1000).toFixed(1)} km, ${a.memberCount} ways, dropped ${(a.droppedLengthM / 1000).toFixed(2)} km, duplicated edges ${a.duplicatedEdges}, gaps ${a.gaps.length} (${a.gaps.reduce((s, g) => s + g.distanceM, 0).toFixed(0)} m)`,
  );
  console.log(
    `  from [${coords[0][1].toFixed(4)}, ${coords[0][0].toFixed(4)}] → to [${coords[coords.length - 1][1].toFixed(4)}, ${coords[coords.length - 1][0].toFixed(4)}]`,
  );

  const { samples } = resample(coords, SPACING);
  const rawEle = await fetchElevations(slug, cfg.dataset, samples);
  // clean
  const clean = rawEle.map((v) => (typeof v === "number" && v > -50 && v < 9000 ? v : null));
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] !== null) continue;
    let a1 = i - 1, b1 = i + 1;
    while (a1 >= 0 && clean[a1] === null) a1--;
    while (b1 < clean.length && clean[b1] === null) b1++;
    if (a1 >= 0 && b1 < clean.length) clean[i] = clean[a1] + ((clean[b1] - clean[a1]) * (i - a1)) / (b1 - a1);
    else clean[i] = a1 >= 0 ? clean[a1] : clean[b1] ?? 0;
  }
  const eleS5 = rough(clean, 5);
  const eleDisplay = rough(clean, 3);
  const gl = gainLoss(eleS5);
  const totalDistM = samples[samples.length - 1].dist;
  const maxIdx = eleDisplay.indexOf(Math.max(...eleDisplay));
  const minIdx = eleDisplay.indexOf(Math.min(...eleDisplay));
  const thresholds = [1000, 1500, 2000, 2500, 3000, 4000];
  const aboveThresholdPct = Object.fromEntries(
    thresholds.map((t) => [t, round((eleDisplay.filter((x) => x >= t).length / eleDisplay.length) * 100, 1)]),
  );

  // Variants
  const variants = [];
  for (const v of cfg.variants || []) {
    const vf = path.join(extraDir, `${v.file}.json`);
    if (!fs.existsSync(vf)) continue;
    const vraw = JSON.parse(fs.readFileSync(vf, "utf8"));
    const vrel = vraw.elements.find((x) => x.type === "relation");
    if (!vrel) continue;
    const va = assembleRelation(vrel);
    if (va.lengthM < 500) continue;
    const osmName = cleanVariantName(vrel.tags?.name || v.name || v.file);
    variants.push({
      id: `${slug}-variant-${String(variants.length + 1).padStart(2, "0")}`,
      routeId: slug,
      ref: vrel.tags?.ref || cfg.shortName,
      name: v.name && v.name !== "Alternative route" ? v.name : osmName,
      from: vrel.tags?.from || null,
      to: vrel.tags?.to || null,
      operator: vrel.tags?.operator || null,
      lengthM: Math.round(va.lengthM),
      officialLengthM: null,
      uncoveredLengthM: Math.round(va.droppedLengthM || 0),
      bbox: bbox(va.coords),
      coords: simplify(va.coords, 8).map(([lon, lat]) => [round(lon, 5), round(lat, 5)]),
      sources: [`OpenStreetMap (ODbL) — relation ${vrel.id}`],
    });
  }

  const summary = {
    id: slug,
    slug,
    name: cfg.name,
    shortName: cfg.shortName,
    altNames: cfg.altNames || [],
    type: cfg.type,
    continent: cfg.continent,
    countries: cfg.countries,
    countryNote: cfg.countryNote || null,
    regions: cfg.regions,
    description: cfg.description,
    startName: cfg.startName,
    endName: cfg.endName,
    start: [round(coords[0][0], 5), round(coords[0][1], 5)],
    end: [round(coords[coords.length - 1][0], 5), round(coords[coords.length - 1][1], 5)],
    bbox: bbox(coords).map((v) => round(v, 4)),
    distanceM: Math.round(totalDistM),
    ascentM: Math.round(gl.gain / 10) * 10,
    descentM: Math.round(gl.loss / 10) * 10,
    minElevationM: Math.round(Math.min(...eleDisplay)),
    maxElevationM: Math.round(Math.max(...eleDisplay)),
    avgElevationM: Math.round(eleDisplay.reduce((x, y) => x + y, 0) / eleDisplay.length),
    highestPoint: { elevationM: Math.round(eleDisplay[maxIdx]), distM: Math.round(samples[maxIdx].dist), stage: null, lon: round(samples[maxIdx].lon, 5), lat: round(samples[maxIdx].lat, 5) },
    lowestPoint: { elevationM: Math.round(eleDisplay[minIdx]), distM: Math.round(samples[minIdx].dist), stage: null, lon: round(samples[minIdx].lon, 5), lat: round(samples[minIdx].lat, 5) },
    stageCount: 0,
    variantCount: variants.length,
    stats: {
      distanceByStage: [],
      ascentByStage: [],
      aboveThresholdPct,
      thresholdNote: "share of the 100 m route samples at or above each elevation",
      byRegion: [],
    },
    valueType: "calculated",
    valueNote: `Distance is calculated from OpenStreetMap route geometry. Elevation gain, loss and extrema are calculated from ${ds.short} sampled every 100 m and smoothed over 500 m; they are estimates, not official figures.`,
    sources: [
      { name: `OpenStreetMap — ${rel.tags?.name || cfg.name} (relation ${rel.id})`, url: `https://www.openstreetmap.org/relation/${rel.id}`, license: "ODbL 1.0", accessed: new Date().toISOString().slice(0, 10) },
      { name: `${ds.short} elevation model via OpenTopoData`, url: ds.url, license: ds.license, accessed: new Date().toISOString().slice(0, 10) },
    ],
    links: cfg.links,
    lastVerified: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
    direction: cfg.direction || "",
    stageNumberingNote: "",
  };

  const route = {
    ...summary,
    stages: [],
    variants,
    poiCounts: {},
  };

  const profile = {
    routeId: slug,
    spacingM: SPACING,
    totalDistanceM: Math.round(totalDistM),
    elevationSource: ds.full,
    smoothing: "3-sample moving average for display, 5-sample (500 m) for ascent/descent",
    samples: samples.map((sm, i) => [Math.round(sm.dist), Math.round(eleDisplay[i]), 0, round(sm.lon, 4), round(sm.lat, 4)]),
    stageBounds: [],
    landmarks: [],
  };

  const outDir = path.join(publicDir, slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "route.json"), JSON.stringify(route));
  fs.writeFileSync(path.join(outDir, "profile.json"), JSON.stringify(profile));
  // Empty POI collection (points of interest are compiled for the GR 11 only).
  fs.writeFileSync(path.join(outDir, "pois.geojson"), JSON.stringify({ type: "FeatureCollection", features: [] }));
  fs.writeFileSync(path.join(interDir, `summary-${slug}.json`), JSON.stringify(summary));
  console.log(`  built ${slug}: ${(route.distanceM / 1000).toFixed(1)} km · +${route.ascentM} m · −${route.descentM} m · ${route.minElevationM}–${route.maxElevationM} m · ${variants.length} variants`);
  if (a.gaps.length) {
    console.log(`  connector gaps (straight links between mapped pieces): ${a.gaps.length}, total ${(a.gaps.reduce((s, g) => s + g.distanceM, 0) / 1000).toFixed(1)} km`);
  }
  return true;
}

for (const slug of slugs) {
  try {
    await buildRoute(slug);
  } catch (err) {
    console.error(`! ${slug}: ${err.message}`);
  }
}
console.log("done");
