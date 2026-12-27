// Build the public dataset for the GR11 from raw OSM + elevation data.
// Usage: node scripts/build-data.mjs
// Outputs: public/data/catalog.json
//          public/data/routes/gr11/route.json
//          public/data/routes/gr11/profile.json
//          public/data/routes/gr11/pois.geojson
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  haversine, lineLength, bbox, resample, simplify, round,
} from "./lib/geo.mjs";
import { ROUTES } from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "data", "raw");
const outDir = path.join(root, "public", "data");
const routeOutDir = path.join(outDir, "routes", "gr11");
fs.mkdirSync(routeOutDir, { recursive: true });

const readRaw = (name) => {
  const p = path.join(rawDir, name);
  if (!fs.existsSync(p)) {
    console.warn(`  ! missing ${name} — skipping`);
    return null;
  }
  return JSON.parse(fs.readFileSync(p, "utf8"));
};

const track = JSON.parse(fs.readFileSync(path.join(root, "data", "intermediate", "track.json"), "utf8"));
const elevFile = fs.readdirSync(rawDir).find((f) => /^gr11-elevation-eudem25m-\d+m\.json$/.test(f));
if (!elevFile) throw new Error("Elevation cache not found — run scripts/fetch-elevation.mjs first");
const elevCache = JSON.parse(fs.readFileSync(path.join(rawDir, elevFile), "utf8"));
const SPACING = elevCache.spacingM;

// ---------------------------------------------------------------------------
// 1. Full route + global samples
// ---------------------------------------------------------------------------
const routeCoords = [];
let cumM = 0;
const stageBounds = [];
for (const s of track.stages) {
  const startM = cumM;
  for (const p of s.coords) {
    const last = routeCoords[routeCoords.length - 1];
    if (last && haversine(last, p) < 0.01) continue;
    routeCoords.push(p);
  }
  cumM += s.lengthM;
  stageBounds.push({ number: s.stageNumber, startM, endM: cumM });
}
const { samples } = resample(routeCoords, SPACING);
if (samples.length !== elevCache.count) {
  throw new Error(`Sample count mismatch: ${samples.length} vs cached ${elevCache.count}`);
}

// Clean elevations: interpolate nulls / nodata.
const rawEle = elevCache.elevations.map((e) => (typeof e === "number" && e > -50 && e < 5000 ? e : null));
for (let i = 0; i < rawEle.length; i++) {
  if (rawEle[i] !== null) continue;
  let a = i - 1, b = i + 1;
  while (a >= 0 && rawEle[a] === null) a--;
  while (b < rawEle.length && rawEle[b] === null) b++;
  if (a >= 0 && b < rawEle.length) rawEle[i] = rawEle[a] + ((rawEle[b] - rawEle[a]) * (i - a)) / (b - a);
  else rawEle[i] = a >= 0 ? rawEle[a] : rawEle[b] ?? 0;
}

function smooth(arr, w) {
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
const eleSmooth5 = smooth(rawEle, 5); // 500 m — used for ascent/descent
const eleDisplay = smooth(rawEle, 3); // 300 m — used for chart & min/max

const stageOfDist = (d) => {
  for (const b of stageBounds) if (d >= b.startM - 0.01 && d < b.endM - 0.01) return b.number;
  return stageBounds[stageBounds.length - 1].number;
};
const sampleStage = samples.map((s) => stageOfDist(s.dist));

const gainLoss = (arr) => {
  let gain = 0, loss = 0;
  for (let i = 1; i < arr.length; i++) {
    const d = arr[i] - arr[i - 1];
    if (d > 0) gain += d; else loss -= d;
  }
  return { gain, loss };
};

const totalDistM = samples[samples.length - 1].dist;
const totalGL = gainLoss(eleSmooth5);
const stageExtents = stageBounds.map((b) => {
  const idx = [];
  for (let i = 0; i < samples.length; i++) if (sampleStage[i] === b.number) idx.push(i);
  return { ...b, idx };
});

// Stage stats
function estimateMinutes(distM, ascentM) {
  // Naismith's rule: 4 km/h + 1 h per 600 m of ascent.
  return Math.round((distM / 1000 / 4) * 60 + (ascentM / 600) * 60);
}
function difficultyLabel(distM, ascentM) {
  const hours = estimateMinutes(distM, ascentM) / 60;
  if (hours < 3.5) return 1;
  if (hours < 5.5) return 2;
  if (hours < 7.5) return 3;
  if (hours < 9.5) return 4;
  return 5;
}
const DIFFICULTY_LABEL = { 1: "Easy", 2: "Moderate", 3: "Demanding", 4: "Very demanding", 5: "Severe" };

// Curated administrative region per stage (official Spanish autonomous
// communities / Andorra crossed by the GR11). Verified against stage start/end.
const STAGE_REGION = {
  1: "Basque Country", 2: "Navarre", 3: "Navarre", 4: "Navarre", 5: "Navarre", 6: "Navarre", 7: "Navarre",
  8: "Aragon", 9: "Aragon", 10: "Aragon", 11: "Aragon", 12: "Aragon", 13: "Aragon", 14: "Aragon",
  15: "Aragon", 16: "Aragon", 17: "Aragon",
  18: "Catalonia", 19: "Catalonia", 20: "Catalonia", 21: "Catalonia", 22: "Catalonia", 23: "Catalonia",
  24: "Andorra", 25: "Andorra", 26: "Catalonia", 27: "Catalonia", 28: "Catalonia", 29: "Catalonia",
  30: "Catalonia", 31: "Catalonia", 32: "Catalonia", 33: "Catalonia", 34: "Catalonia", 35: "Catalonia",
  36: "Catalonia", 37: "Catalonia",
};
const STAGE_REGION_LABEL = {
  "Basque Country": "Basque Country (Gipuzkoa)",
  Navarre: "Navarre / Nafarroa",
  Aragon: "Aragon (Huesca)",
  Catalonia: "Catalonia (Girona · Lleida)",
  Andorra: "Andorra",
};

const stages = track.stages.map((s, i) => {
  const b = stageBounds[i];
  const idx = stageExtents[i].idx;
  const stageEles = idx.map((k) => eleDisplay[k]);
  const gl = gainLoss(idx.map((k) => eleSmooth5[k]));
  const minE = Math.min(...stageEles);
  const maxE = Math.max(...stageEles);
  const ascentM = Math.round(gl.gain / 10) * 10;
  const descentM = Math.round(gl.loss / 10) * 10;
  const distM = Math.round(s.lengthM);
  const minutes = estimateMinutes(distM, ascentM);
  const lvl = difficultyLabel(distM, ascentM);
  const coords = s.coords;
  const fromCoord = coords[0], toCoord = coords[coords.length - 1];
  const displayCoords = simplify(coords, 8); // ~8 m tolerance for map display
  return {
    id: `gr11-stage-${String(s.stageNumber).padStart(2, "0")}`,
    routeId: "gr11",
    number: s.stageNumber,
    officialCode: s.officialCode,
    name: `${s.from} → ${s.to}`,
    from: s.from,
    to: s.to,
    region: STAGE_REGION[s.stageNumber],
    regionLabel: STAGE_REGION_LABEL[STAGE_REGION[s.stageNumber]],
    start: [round(fromCoord[0], 5), round(fromCoord[1], 5)],
    end: [round(toCoord[0], 5), round(toCoord[1], 5)],
    distanceM: distM,
    ascentM,
    descentM,
    minElevationM: Math.round(minE),
    maxElevationM: Math.round(maxE),
    avgElevationM: Math.round(stageEles.reduce((a, v) => a + v, 0) / stageEles.length),
    startElevationM: Math.round(eleDisplay[idx[0]]),
    endElevationM: Math.round(eleDisplay[idx[idx.length - 1]]),
    estimatedMinutes: minutes,
    difficulty: { level: lvl, label: DIFFICULTY_LABEL[lvl], basis: "calculated: Naismith's rule from distance & ascent" },
    startDistM: Math.round(b.startM),
    endDistM: Math.round(b.endM),
    bbox: bbox(coords),
    coords: displayCoords.map(([lon, lat]) => [round(lon, 5), round(lat, 5)]),
    sources: ["OpenStreetMap (ODbL) — FEEC stage relation " + s.officialCode + ` (rel ${s.osmRelationId})`],
    dataQuality: {
      calculated: true,
      droppedLengthM: Math.round(s.droppedLengthM || 0),
      duplicatedEdges: s.duplicatedEdges || 0,
    },
  };
});

// ---------------------------------------------------------------------------
// 2. Variants
// ---------------------------------------------------------------------------
const VAR_TAG_DISTANCE = {};
const variants = track.variants.map((v, i) => {
  const nameFix = {
    "Variant el Pont de Suert": "Variant El Pont de Suert",
    "Variant Molló": "Variant Molló",
    "Variant Estanys de la Pera": "Variant Estanys de la Pera",
  };
  const id = `gr11-variant-${String(i + 1).padStart(2, "0")}`;
  return {
    id,
    routeId: "gr11",
    ref: v.ref,
    name: nameFix[v.name] || v.name,
    from: v.from,
    to: v.to,
    operator: v.operator,
    lengthM: Math.round(v.lengthM),
    officialLengthM: v.officialDistanceKm ? Math.round(v.officialDistanceKm * 1000) : null,
    uncoveredLengthM: Math.round(v.droppedLengthM || 0),
    bbox: bbox(v.coords),
    coords: simplify(v.coords, 8).map(([lon, lat]) => [round(lon, 5), round(lat, 5)]),
    sources: [`OpenStreetMap (ODbL) — relation ${v.osmRelationId}`],
  };
});

// ---------------------------------------------------------------------------
// 3. Profile samples
// ---------------------------------------------------------------------------
const profileSamples = samples.map((s, i) => [
  Math.round(s.dist), Math.round(eleDisplay[i]), sampleStage[i], round(s.lon, 4), round(s.lat, 4),
]);

// Build lookup of sample positions for nearest-sample search.
function nearestSample(lon, lat) {
  let best = Infinity, bi = 0;
  for (let i = 0; i < samples.length; i++) {
    const d = haversine([lon, lat], [samples[i].lon, samples[i].lat]);
    if (d < best) { best = d; bi = i; }
  }
  return { index: bi, distanceM: best, distM: samples[bi].dist, stage: sampleStage[bi] };
}

// ---------------------------------------------------------------------------
// 4. POIs
// ---------------------------------------------------------------------------
const POI_ID_PREFIX = "osm";

function parseEle(v) {
  if (v == null) return null;
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n) : null;
}

function featureCenter(el) {
  if (el.type === "node") return [el.lon, el.lat];
  if (el.center) return [el.center.lon, el.center.lat];
  if (el.lon != null) return [el.lon, el.lat];
  if (Array.isArray(el.geometry) && el.geometry.length) {
    const g = el.geometry;
    return [g.reduce((a, p) => a + p.lon, 0) / g.length, g.reduce((a, p) => a + p.lat, 0) / g.length];
  }
  return null;
}

const poiFeatures = [];
const poiCounts = {};
function pushPoint(name, category, subcategory, el, extra = {}) {
  const c = featureCenter(el);
  if (!c) return;
  const ns = nearestSample(c[0], c[1]);
  const id = `${POI_ID_PREFIX}-${el.type}-${el.id}`;
  poiFeatures.push({
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [round(c[0], 6), round(c[1], 6)] },
    properties: {
      id, name, category, subcategory: subcategory || null,
      elevationM: parseEle(el.tags?.ele) ?? extra.elevationM ?? null,
      routeId: "gr11",
      stage: ns.stage,
      distM: Math.round(ns.distM),
      offsetM: Math.round(ns.distanceM),
      description: extra.description || null,
      osm: `${el.type}/${el.id}`,
      ref: el.tags?.ref || null,
      wikidata: el.tags?.wikidata || null,
      wikipedia: el.tags?.wikipedia || null,
      website: el.tags?.website || null,
      ...extra.props,
    },
  });
  poiCounts[category] = (poiCounts[category] || 0) + 1;
}

const tag = (el, ...keys) => {
  for (const k of keys) if (el.tags && el.tags[k]) return el.tags[k];
  return null;
};

// Peaks
{
  const raw = readRaw("osm-peaks.json");
  if (raw) for (const el of raw.elements) {
    if (el.type !== "node") continue;
    const name = tag(el, "name");
    if (!name) continue;
    pushPoint(name, "peak", "summit", el);
  }
}
// Passes
{
  const raw = readRaw("osm-passes.json");
  if (raw) for (const el of raw.elements) {
    if (el.type !== "node") continue;
    const name = tag(el, "name");
    if (!name) continue;
    const sub = el.tags?.mountain_pass === "yes" || el.tags?.natural === "saddle" ? "pass" : "saddle";
    pushPoint(name, "pass", sub, el);
  }
}
// Refuges (alpine huts, wilderness huts, campsites)
{
  const raw = readRaw("osm-refuges.json");
  if (raw) for (const el of raw.elements) {
    const name = tag(el, "name");
    if (!name) continue;
    const t = el.tags?.tourism;
    pushPoint(name, "refuge", t, el, {
      props: { operator: tag(el, "operator"), capacity: tag(el, "capacity"), openingHours: tag(el, "opening_hours") },
    });
  }
}
// Accommodation
{
  const raw = readRaw("osm-accommodation.json");
  if (raw) for (const el of raw.elements) {
    const name = tag(el, "name");
    if (!name) continue;
    pushPoint(name, "accommodation", el.tags?.tourism, el);
  }
}
// Villages
{
  const raw = readRaw("osm-villages.json");
  if (raw) for (const el of raw.elements) {
    const name = tag(el, "name");
    if (!name) continue;
    pushPoint(name, "village", el.tags?.place, el, { props: { population: tag(el, "population") } });
  }
}
// Lakes
{
  const raw = readRaw("osm-lakes.json");
  if (raw) for (const el of raw.elements) {
    const name = tag(el, "name");
    if (!name) continue;
    pushPoint(name, "lake", el.tags?.water || "lake", el);
  }
}
// Water sources
{
  const raw = readRaw("osm-water.json");
  if (raw) for (const el of raw.elements) {
    const type = el.tags?.natural === "spring" ? "spring" : el.tags?.amenity === "drinking_water" ? "drinking_water" : "water_tap";
    const name = tag(el, "name") || (type === "spring" ? "Spring" : type === "drinking_water" ? "Drinking water" : "Water tap");
    pushPoint(name, "water", type, el);
  }
}
// Transport
{
  const raw = readRaw("osm-transport.json");
  if (raw) for (const el of raw.elements) {
    const name = tag(el, "name");
    if (!name) continue;
    const sub = el.tags?.railway || el.tags?.aerialway || el.tags?.amenity || el.tags?.highway || "stop";
    pushPoint(name, "transport", sub, el);
  }
}
// Rivers (lines)
{
  const raw = readRaw("osm-rivers.json");
  if (raw) for (const el of raw.elements) {
    if (!Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    const name = tag(el, "name");
    if (!name) continue;
    const coords = el.geometry.map((p) => [round(p.lon, 5), round(p.lat, 5)]);
    const mid = coords[Math.floor(coords.length / 2)];
    const ns = nearestSample(mid[0], mid[1]);
    const id = `${POI_ID_PREFIX}-way-${el.id}`;
    poiFeatures.push({
      type: "Feature",
      id,
      geometry: { type: "LineString", coordinates: simplify(coords, 25) },
      properties: {
        id, name, category: "river", subcategory: tag(el, "intermittent") === "yes" ? "intermittent" : "river",
        elevationM: null, routeId: "gr11", stage: ns.stage, distM: Math.round(ns.distM), offsetM: Math.round(ns.distanceM),
        description: null, osm: `way/${el.id}`, ref: null, wikidata: null, wikipedia: null, website: null,
      },
    });
    poiCounts.river = (poiCounts.river || 0) + 1;
  }
}
// Protected areas (polygons assembled from member ways)
function assembleProtected(el) {
  if (el.type === "way" && Array.isArray(el.geometry) && el.geometry.length > 2) {
    return [[el.geometry.map((p) => [round(p.lon, 5), round(p.lat, 5)])]];
  }
  if (el.type !== "relation" || !Array.isArray(el.members)) return null;
  const segs = el.members
    .filter((m) => m.type === "way" && Array.isArray(m.geometry) && m.geometry.length > 1)
    .map((m) => m.geometry.map((p) => [p.lon, p.lat]));
  const rings = [];
  const used = new Set();
  const key = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    let ring = segs[i].slice();
    let progress = true;
    while (progress) {
      progress = false;
      if (key(ring[0]) === key(ring[ring.length - 1]) && ring.length > 3) break;
      for (let j = 0; j < segs.length; j++) {
        if (used.has(j)) continue;
        const s = segs[j];
        const end = key(ring[ring.length - 1]);
        if (key(s[0]) === end) { ring = ring.concat(s.slice(1)); used.add(j); progress = true; }
        else if (key(s[s.length - 1]) === end) { ring = ring.concat(s.slice(0, -1).reverse()); used.add(j); progress = true; }
      }
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings.length ? [rings] : null;
}
{
  const raw = readRaw("osm-protected.json");
  if (raw) for (const el of raw.elements) {
    const name = tag(el, "name");
    if (!name) continue;
    const rings = assembleProtected(el);
    if (!rings) continue;
    const outer = rings.map((r) => r[0]);
    const allCoords = outer.flat();
    const c = featureCenter({ ...el, center: undefined, geometry: allCoords.map(([lon, lat]) => ({ lon, lat })) });
    if (!c) continue;
    const ns = nearestSample(c[0], c[1]);
    const id = `${POI_ID_PREFIX}-${el.type}-${el.id}`;
    const cleanRings = outer.map((r) => simplify(r, 60).map(([lon, lat]) => [round(lon, 5), round(lat, 5)]));
    const closed = cleanRings.map((r) => {
      const k = (p) => `${p[0]},${p[1]}`;
      return k(r[0]) === k(r[r.length - 1]) ? r : [...r, r[0]];
    });
    poiFeatures.push({
      type: "Feature",
      id,
      geometry: { type: "MultiPolygon", coordinates: closed.map((r) => [r]) },
      properties: {
        id, name, category: "protected",
        subcategory: tag(el, "boundary", "leisure", "protection_title") || "protected_area",
        protectionTitle: tag(el, "protection_title"),
        elevationM: null, routeId: "gr11", stage: ns.stage, distM: Math.round(ns.distM), offsetM: Math.round(ns.distanceM),
        description: null, osm: `${el.type}/${el.id}`, ref: null, wikidata: tag(el, "wikidata"), wikipedia: tag(el, "wikipedia"), website: null,
      },
    });
    poiCounts.protected = (poiCounts.protected || 0) + 1;
  }
}

const pois = { type: "FeatureCollection", features: poiFeatures };

// ---------------------------------------------------------------------------
// 5. Pass landmarks along the profile (named passes within 1.2 km of route)
// ---------------------------------------------------------------------------
const landmarks = [];
{
  const raw = readRaw("osm-passes.json");
  if (raw) for (const el of raw.elements) {
    if (el.type !== "node") continue;
    const name = tag(el, "name");
    if (!name) continue;
    const ns = nearestSample(el.lon, el.lat);
    if (ns.distanceM > 1200) continue;
    const ele = parseEle(el.tags?.ele) ?? Math.round(eleDisplay[ns.index]);
    landmarks.push({
      name, category: "pass", distM: Math.round(ns.distM), elevationM: ele,
      stage: ns.stage, lon: round(el.lon, 5), lat: round(el.lat, 5), offsetM: Math.round(ns.distanceM),
    });
  }
  landmarks.sort((a, b) => a.distM - b.distM);
  // Thin out passes that are very close to each other (keep the highest).
  const thinned = [];
  for (const lm of landmarks) {
    const prev = thinned[thinned.length - 1];
    if (prev && lm.distM - prev.distM < 1500) {
      if (lm.elevationM > prev.elevationM) thinned[thinned.length - 1] = lm;
    } else thinned.push(lm);
  }
  landmarks.length = 0;
  landmarks.push(...thinned);
}

const profile = {
  routeId: "gr11",
  spacingM: SPACING,
  totalDistanceM: Math.round(totalDistM),
  elevationSource: "EU-DEM v1.1 (25 m) via OpenTopoData — Copernicus Land Monitoring Service",
  smoothing: "3-sample moving average for display, 5-sample (500 m) for ascent/descent",
  samples: profileSamples,
  stageBounds: stageBounds.map((b) => ({ stage: b.number, startM: Math.round(b.startM), endM: Math.round(b.endM) })),
  landmarks,
};

// ---------------------------------------------------------------------------
// 6. Route summary & stats
// ---------------------------------------------------------------------------
const stageEles = eleDisplay;
const maxIdx = eleDisplay.indexOf(Math.max(...eleDisplay));
const minIdx = eleDisplay.indexOf(Math.min(...eleDisplay));
const thresholds = [1000, 1500, 2000, 2500];
const aboveThreshold = Object.fromEntries(
  thresholds.map((t) => {
    const pct = (eleDisplay.filter((e) => e >= t).length / eleDisplay.length) * 100;
    return [t, Math.round(pct * 10) / 10];
  }),
);
const regionDist = {};
for (const s of stages) regionDist[s.region] = (regionDist[s.region] || 0) + s.distanceM;
const regionAscent = {};
for (const s of stages) regionAscent[s.region] = (regionAscent[s.region] || 0) + s.ascentM;

const routeBbox = bbox(routeCoords);
const GR11 = ROUTES.gr11;
const routeSummary = {
  id: "gr11",
  slug: "gr11",
  name: GR11.name,
  shortName: GR11.shortName,
  altNames: GR11.altNames,
  type: GR11.type,
  continent: GR11.continent,
  countries: GR11.countries,
  countryNote: GR11.countryNote,
  regions: GR11.regions,
  description: GR11.description,
  startName: "Cabo de Higuer",
  endName: "Cap de Creus",
  start: stages[0].start,
  end: stages[stages.length - 1].end,
  bbox: routeBbox.map((v) => Math.round(v * 1e4) / 1e4),
  distanceM: Math.round(totalDistM),
  ascentM: Math.round(totalGL.gain / 10) * 10,
  descentM: Math.round(totalGL.loss / 10) * 10,
  minElevationM: Math.round(Math.min(...stageEles)),
  maxElevationM: Math.round(Math.max(...stageEles)),
  avgElevationM: Math.round(stageEles.reduce((a, e) => a + e, 0) / stageEles.length),
  highestPoint: { elevationM: Math.round(eleDisplay[maxIdx]), distM: Math.round(samples[maxIdx].dist), stage: sampleStage[maxIdx], lon: round(samples[maxIdx].lon, 5), lat: round(samples[maxIdx].lat, 5) },
  lowestPoint: { elevationM: Math.round(eleDisplay[minIdx]), distM: Math.round(samples[minIdx].dist), stage: sampleStage[minIdx], lon: round(samples[minIdx].lon, 5), lat: round(samples[minIdx].lat, 5) },
  stageCount: stages.length,
  variantCount: variants.length,
  stats: {
    distanceByStage: stages.map((s) => ({ stage: s.number, value: s.distanceM })),
    ascentByStage: stages.map((s) => ({ stage: s.number, value: s.ascentM })),
    aboveThresholdPct: aboveThreshold,
    thresholdNote: "share of the 100 m route samples at or above each elevation",
    byRegion: Object.entries(regionDist).map(([region, distanceM]) => ({
      region, label: STAGE_REGION_LABEL[region], distanceM, ascentM: regionAscent[region],
    })),
  },
  valueType: "calculated",
  valueNote:
    "Distance is calculated from OpenStreetMap route geometry. Elevation gain, loss and extrema are calculated from EU-DEM v1.1 (25 m) sampled every 100 m and smoothed over 500 m; they are estimates, not official federation figures.",
  sources: [
    { name: "OpenStreetMap — GR 11 stage relations (FEEC Senda Pirenaica E01–E37 + variants)", url: "https://www.openstreetmap.org/relation/10603082", license: "ODbL 1.0", accessed: new Date().toISOString().slice(0, 10) },
    { name: "EU-DEM v1.1 elevation model via OpenTopoData", url: "https://www.opentopodata.org/datasets/eudem/", license: "Copernicus Land Monitoring Service (EEA)", accessed: new Date().toISOString().slice(0, 10) },
    { name: "FEEC — Sender del Pirineu (GR 11) official stage info", url: "https://senders.feec.cat/gr-11", license: "reference only", accessed: new Date().toISOString().slice(0, 10) },
  ],
  lastVerified: new Date().toISOString().slice(0, 10),
  updatedAt: new Date().toISOString(),
  direction: GR11.direction,
  links: GR11.links,
  stageNumberingNote:
    "Stages are numbered 1–37 in the atlas direction (west → east). The official FEEC stage codes (E37 → E01) are kept in each stage's officialCode field.",
};

const route = {
  ...routeSummary,
  stages,
  variants,
  poiCounts,
};
route.bbox = routeSummary.bbox;

fs.writeFileSync(path.join(routeOutDir, "route.json"), JSON.stringify(route));
fs.writeFileSync(path.join(routeOutDir, "profile.json"), JSON.stringify(profile));
fs.writeFileSync(path.join(routeOutDir, "pois.geojson"), JSON.stringify(pois));
const interDir = path.join(root, "data", "intermediate");
fs.mkdirSync(interDir, { recursive: true });
fs.writeFileSync(path.join(interDir, "summary-gr11.json"), JSON.stringify(routeSummary));

// Human-readable summary
console.log("GR 11 built:");
console.log(`  distance ${ (route.distanceM / 1000).toFixed(1)} km · ascent ${route.ascentM} m · descent ${route.descentM} m`);
console.log(`  min ${route.minElevationM} m · max ${route.maxElevationM} m · avg ${route.avgElevationM} m`);
console.log(`  stages ${route.stageCount} · variants ${route.variantCount} · POIs ${poiFeatures.length}`, poiCounts);
console.log(`  above thresholds %`, aboveThreshold);
console.log(`  regions`, route.stats.byRegion.map((r) => `${r.region} ${(r.distanceM / 1000).toFixed(1)}km`).join(" · "));
console.log(`  landmarks ${landmarks.length}`);
for (const s of stages) {
  console.log(`   ${String(s.number).padStart(2)} ${s.officialCode.padEnd(3)} ${(s.distanceM / 1000).toFixed(1).padStart(5)}km +${String(s.ascentM).padStart(4)} -${String(s.descentM).padStart(4)} ${String(s.minElevationM).padStart(4)}-${String(s.maxElevationM).padStart(4)}m ${Math.floor(s.estimatedMinutes / 60)}h${String(s.estimatedMinutes % 60).padStart(2, "0")} ${s.difficulty.label}`);
}
for (const f of ["route.json", "profile.json", "pois.geojson"]) {
  console.log(`  ${f}: ${(fs.statSync(path.join(routeOutDir, f)).size / 1024).toFixed(0)} KB`);
}
