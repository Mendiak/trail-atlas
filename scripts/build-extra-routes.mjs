// Build route.json + profile.json + pois.geojson for every additional OSM
// route configured in scripts/routes.config.mjs (everything except the
// flagship GR 11, which has its own richer pipeline in build-data.mjs).
//
// Stages: every route is split into day sections. The stopovers come from
// `stagesPlan.stops` in the config (an editorial list of recognised stage
// towns, refuges or huts); each stopover is snapped, in order, to the nearest
// point of the assembled route, and every distance, ascent, time and stage
// geometry is then calculated from the route geometry + elevation profile.
//
// Usage: node scripts/build-extra-routes.mjs [slug ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assembleRelation, bbox, haversine, lineLength, round, resample, simplify, sliceByDistance,
  shortestPathInRelation,
} from "./lib/geo.mjs";
import { DATASET_LABELS, ROUTE_ORDER, ROUTES, cleanVariantName } from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "data", "raw");
const extraDir = path.join(rawDir, "extra");
const poisDir = path.join(rawDir, "pois");
const interDir = path.join(root, "data", "intermediate");
const publicDir = path.join(root, "public", "data", "routes");
fs.mkdirSync(interDir, { recursive: true });

const SPACING = 100;
const SNAP_LIMIT_M = 20;
const GEOMETRY_ONLY = process.env.GEOMETRY_ONLY === "1";
const ELEV_ONLY = process.env.ELEV_ONLY === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DIFFICULTY_LABEL = { 1: "Easy", 2: "Moderate", 3: "Demanding", 4: "Very demanding", 5: "Severe" };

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

function estimateMinutes(distM, ascentM) {
  // Naismith's rule: 4 km/h + 1 h per 600 m of ascent.
  return Math.round((distM / 1000 / 4) * 60 + (ascentM / 600) * 60);
}

function difficultyLevel(distM, ascentM) {
  const hours = estimateMinutes(distM, ascentM) / 60;
  if (hours < 3.5) return 1;
  if (hours < 5.5) return 2;
  if (hours < 7.5) return 3;
  if (hours < 9.5) return 4;
  return 5;
}

// ---------------------------------------------------------------- geometry

function loadRelation(file) {
  const f = path.join(extraDir, `${file}.json`);
  if (!fs.existsSync(f)) return null;
  const raw = JSON.parse(fs.readFileSync(f, "utf8"));
  return raw.elements.find((e) => e.type === "relation") || null;
}

function loadWay(file) {
  const f = path.join(extraDir, `${file}.json`);
  if (!fs.existsSync(f)) return null;
  const raw = JSON.parse(fs.readFileSync(f, "utf8"));
  return raw.elements.find((e) => e.type === "way") || null;
}

/** Assemble the main line of a route from one relation, its components or several relations. */
function assembleMain(cfg) {
  const parts = cfg.mainParts || [{ file: cfg.mainFile, reverse: cfg.reverse === true }];
  const coords = [];
  const gaps = [];
  const rels = [];
  const partInfo = [];
  let droppedLengthM = 0, duplicatedEdges = 0, memberCount = 0;
  for (const part of parts) {
    let rel, a;
    if (part.synthetic) {
      // Synthetic straight connector (e.g. a required ferry link) defined in
      // the route config as { synthetic: "id", coords: [[lon, lat], ...] }.
      const syn = part.synthetic;
      rel = {
        id: `synthetic-${syn.id || "link"}`,
        way: true,
        synthetic: true,
        tags: {
          name: syn.name || "Connector",
          from: part.label?.from || syn.from || "",
          to: part.label?.to || syn.to || "",
        },
      };
      a = {
        coords: (syn.coords || []).map((c) => [c[0], c[1]]),
        droppedLengthM: 0, duplicatedEdges: 0, memberCount: 0,
      };
    } else if (part.way) {
      // A single member way fetched on its own (appended as an extra trail leg).
      const w = loadWay(part.file);
      if (!w) {
        if (cfg.mainParts) throw new Error(`missing way file ${part.file}.json`);
        return null;
      }
      rel = { id: w.id, tags: w.tags, way: true };
      a = { coords: w.geometry.map((p) => [p.lon, p.lat]), droppedLengthM: 0, duplicatedEdges: 0, memberCount: 1 };
    } else {
      rel = loadRelation(part.file);
      if (!rel) {
        if (cfg.mainParts) throw new Error(`missing relation file ${part.file}.json`);
        return null;
      }
      if (cfg.pathExtract && !part.chain) {
        const pe = cfg.pathExtract;
        const extracted = shortestPathInRelation(
          rel,
          pe.waypoints || [pe.from, pe.to],
          { snapM: pe.snapM || 60 },
        );
        a = {
          coords: extracted.coords,
          droppedLengthM: 0,
          duplicatedEdges: 0,
          memberCount: extracted.memberCount,
          gaps: [],
        };
      } else {
        a = assembleRelation(rel, {
          joinComponents: part.joinComponents ?? (cfg.joinComponents === true),
          chain: part.chain || cfg.mainChain || null,
          pruneSpurs: part.pruneSpurs ?? (cfg.pruneSpurs === true),
        });
      }
    }
    rels.push(rel);
    if (part.reverse) a.coords.reverse();
    if (a.coords.length) {
      partInfo.push({
        start: a.coords[0],
        end: a.coords[a.coords.length - 1],
        rel,
        part,
        droppedLengthM: a.droppedLengthM || 0,
      });
    }
    if (Array.isArray(a.gaps)) {
      for (const g of a.gaps) {
        gaps.push(part.reverse ? { fromCoord: g.toCoord, toCoord: g.fromCoord, distanceM: g.distanceM } : g);
      }
    }
    if (coords.length && a.coords.length) {
      const tail = coords[coords.length - 1], head = a.coords[0];
      const d = haversine(tail, head);
      if (d > SNAP_LIMIT_M) gaps.push({ fromCoord: tail, toCoord: head, distanceM: d });
    }
    for (const c of a.coords) {
      const last = coords[coords.length - 1];
      if (last && last[0] === c[0] && last[1] === c[1]) continue;
      coords.push(c);
    }
    droppedLengthM += a.droppedLengthM || 0;
    duplicatedEdges += a.duplicatedEdges || 0;
    memberCount += a.memberCount || 0;
  }
  return { coords, gaps, droppedLengthM, duplicatedEdges, memberCount, rels, partInfo };
}

// ---------------------------------------------------------------- elevation

async function fetchElevations(slug, dataset, samples, spacingM = SPACING) {
  const cacheFile = path.join(rawDir, `extra-elev-${slug}-${dataset}-${spacingM}m.json`);
  const cacheKey = `${slug}:${dataset}:${spacingM}:${samples.length}:${samples[0].lon.toFixed(3)},${samples[0].lat.toFixed(3)}`;
  let cache = { key: cacheKey, dataset, spacingM, count: samples.length, elevations: [] };
  if (fs.existsSync(cacheFile)) {
    const prev = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    if (prev.key === cacheKey) cache = prev;
    else console.log(`  elevation cache mismatch for ${slug} - refetching`);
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
          headers: { "User-Agent": "TrailAtlas/0.3 (multi-route build script)" },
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

// ------------------------------------------------------------------- stages

/**
 * Split the route into stages at the configured stopovers.
 * Stops are snapped in order to the route samples (so loops resolve to the
 * occurrence that follows the previous stop); the first and last boundary are
 * always the route start and end.
 */
function parsePartLabel(rel, plan, index, part = null) {
  const explicit = part?.label;
  if (explicit) return { from: explicit.from || null, to: explicit.to || null, name: explicit.name || null };
  const t = rel?.tags || {};
  let from = t.from || null;
  let to = t.to || null;
  if (!from || !to) {
    const name = t.name || "";
    // Shikoku Henro relations: 四国遍路 1番札所霊山寺~2番札所極楽寺
    let m = name.match(/(\d+)番札所(.+?)~(\d+)番札所(.+)/);
    if (m) {
      from = from || `${m[1]}. ${m[2]}`;
      to = to || `${m[3]}. ${m[4]}`;
    } else {
      // Te Araroa leaf relations: "Te Araroa - 01 Northland - a Cape Reinga to Ahipara"
      m = name.match(/ - [a-z] (.+?) to (.+)$/);
      if (m) {
        from = from || m[1].trim();
        to = to || m[2].trim();
      }
    }
  }
  return { from, to, name: null };
}

function buildStages(cfg, ctx) {
  const plan = cfg.stagesPlan;
  if (!plan) return null;
  const partsMode = plan.mode === "parts";
  if (!partsMode && (!Array.isArray(plan.stops) || plan.stops.length < 2)) return null;
  const { slug, samples, eleDisplay, eleSmooth5, coords, rels, partInfo } = ctx;
  const n = samples.length;
  let stops;
  let partLabels = null;
  if (partsMode) {
    if (!partInfo || partInfo.length < 1) return null;
    const baseLabels = partInfo.map((p, i) => parsePartLabel(p.rel, plan, i, p.part));
    const groupSizes = Array.isArray(plan.groupSizes) ? plan.groupSizes : partInfo.map(() => 1);
    const groupSum = groupSizes.reduce((a, b) => a + b, 0);
    if (groupSum !== partInfo.length) {
      throw new Error(`stagesPlan.groupSizes sums to ${groupSum} but main route has ${partInfo.length} parts`);
    }
    partLabels = [];
    const groupRanges = [];
    let pi = 0;
    for (let g = 0; g < groupSizes.length; g++) {
      const size = groupSizes[g];
      const start = pi, end = pi + size - 1;
      groupRanges.push([start, end]);
      const explicit = plan.partLabels?.[g];
      let label;
      if (explicit) {
        label = {
          from: explicit.from || null,
          to: explicit.to || null,
          name: explicit.name || plan.partNames?.[g] || null,
        };
      } else {
        label = {
          from: baseLabels[start].from,
          to: baseLabels[end].to,
          name: plan.partNames?.[g] || (size === 1 ? baseLabels[start].name : null),
        };
      }
      const override = plan.partLabelOverrides?.[g + 1];
      if (override) {
        if (override.from) label.from = override.from;
        if (override.to) label.to = override.to;
        if (override.name) label.name = override.name;
      }
      partLabels.push(label);
      pi += size;
    }
    const planStops = plan.stopNames || [];
    stops = [];
    for (let g = 0; g < groupRanges.length; g++) {
      const [start, end] = groupRanges[g];
      const label = partLabels[g];
      const fromName = label.from || planStops[g] || `Part ${start + 1} start`;
      const toName = label.to || planStops[g + 1] || `Part ${end + 1} end`;
      if (g === 0) stops.push({ name: fromName, at: partInfo[start].start });
      stops.push({ name: toName, at: partInfo[end].end });
    }
  } else {
    stops = plan.stops;
  }
  const total = samples[n - 1].dist;

  const boundary = [0];
  let prev = 0;
  for (let k = 1; k < stops.length - 1; k++) {
    const [lon, lat] = stops[k].at;
    let best = Infinity, bi = prev;
    for (let i = prev; i < n; i++) {
      const dx = (samples[i].lon - lon) * Math.cos((lat * Math.PI) / 180) * 111320;
      const dy = (samples[i].lat - lat) * 110540;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; bi = i; }
    }
    const offM = Math.sqrt(best);
    if (offM > 1500) console.warn(`  ! ${slug}: stop "${stops[k].name}" is ${(offM / 1000).toFixed(2)} km from the route`);
    if (bi <= boundary[boundary.length - 1]) bi = Math.min(n - 2, boundary[boundary.length - 1] + 1);
    boundary.push(bi);
    prev = bi;
  }
  boundary.push(n - 1);

  // sanity: first / last stop should match the route ends
  const firstStop = stops[0], lastStop = stops[stops.length - 1];
  if (Array.isArray(firstStop.at)) {
    const d = haversine(firstStop.at, [samples[0].lon, samples[0].lat]);
    if (d > 2000) console.warn(`  ! ${slug}: first stop "${firstStop.name}" is ${(d / 1000).toFixed(2)} km from the route start`);
  }
  if (Array.isArray(lastStop.at)) {
    const d = haversine(lastStop.at, [samples[n - 1].lon, samples[n - 1].lat]);
    if (d > 2000) console.warn(`  ! ${slug}: last stop "${lastStop.name}" is ${(d / 1000).toFixed(2)} km from the route end`);
  }

  const nStages = stops.length - 1;
  const sampleStage = new Array(n).fill(nStages);
  for (let k = 0; k < nStages; k++) for (let i = boundary[k]; i < boundary[k + 1]; i++) sampleStage[i] = k + 1;

  const regions = plan.regions || [];
  const regionFor = (num) => {
    const r = regions.find((x) => num <= x.to);
    return r || { region: cfg.countries[0], label: cfg.countries.join(" · ") };
  };
  const relLabel =
    rels.length > 8
      ? `${rels.length} mapped relation sections${cfg.osmRootId ? ` of superroute ${cfg.osmRootId}` : ""}`
      : rels.map((r) => (r.way ? `way ${r.id}` : `relation ${r.id}`)).join(", ");
  const stageSource =
    plan.source === "osm-relations"
      ? `OpenStreetMap (ODbL) - mapped stage relations${rels.length > 8 ? ` (${rels.length} sections${cfg.osmRootId ? ` of superroute ${cfg.osmRootId}` : ""})` : ` ${rels.map((r) => r.id).join(", ")}`}`
      : `OpenStreetMap (ODbL) - ${relLabel}`;

  const stages = [];
  for (let k = 0; k < nStages; k++) {
    const i0 = boundary[k], i1 = boundary[k + 1];
    const s0 = samples[i0], s1 = samples[i1];
    const eleK = eleDisplay.slice(i0, i1 + 1);
    const gl = gainLoss(eleSmooth5.slice(i0, i1 + 1));
    const distM = Math.round(s1.dist - s0.dist);
    const ascentM = Math.round(gl.gain / 10) * 10;
    const descentM = Math.round(gl.loss / 10) * 10;
    const minutes = estimateMinutes(distM, ascentM);
    const lvl = difficultyLevel(distM, ascentM);
    const stageCoords = sliceByDistance(coords, s0.dist, s1.dist);
    const region = regionFor(k + 1);
    if (distM < 800) console.warn(`  ! ${slug}: stage ${k + 1} is only ${distM} m long`);
    let fromName = stops[k].name;
    let toName = stops[k + 1].name;
    let stageName = `${fromName} → ${toName}`;
    if (partsMode && partLabels?.[k]) {
      const label = partLabels[k];
      fromName = label.from || fromName;
      toName = label.to || toName;
      stageName = label.name || `${fromName} → ${toName}`;
    }
    stages.push({
      id: `${slug}-stage-${String(k + 1).padStart(2, "0")}`,
      routeId: slug,
      number: k + 1,
      officialCode: stops[k + 1]?.code || "",
      name: stageName,
      from: fromName,
      to: toName,
      region: region.region,
      regionLabel: region.label,
      start: [round(s0.lon, 5), round(s0.lat, 5)],
      end: [round(s1.lon, 5), round(s1.lat, 5)],
      distanceM: distM,
      ascentM,
      descentM,
      minElevationM: Math.round(Math.min(...eleK)),
      maxElevationM: Math.round(Math.max(...eleK)),
      avgElevationM: Math.round(eleK.reduce((a, v) => a + v, 0) / eleK.length),
      startElevationM: Math.round(eleDisplay[i0]),
      endElevationM: Math.round(eleDisplay[i1]),
      estimatedMinutes: minutes,
      difficulty: { level: lvl, label: DIFFICULTY_LABEL[lvl], basis: "calculated: Naismith's rule from distance & ascent" },
      startDistM: Math.round(s0.dist),
      endDistM: Math.round(s1.dist),
      bbox: bbox(stageCoords),
      coords: simplify(stageCoords, 8).map(([lon, lat]) => [round(lon, 5), round(lat, 5)]),
      sources: [
        stageSource,
        plan.source === "osm-relations"
          ? "Stage boundaries from the mapped stage relations; distances and elevation calculated from the assembled route profile"
          : "Stopovers are an editorial selection of recognised stage towns, refuges or huts, snapped to the nearest point of the mapped route; distances and elevation calculated from the route profile",
      ],
      dataQuality: { calculated: true, droppedLengthM: 0, duplicatedEdges: 0 },
    });
  }

  const stageBounds = stages.map((s) => ({ stage: s.number, startM: s.startDistM, endM: s.endDistM }));
  // Landmark per boundary stopover (start of each stage + final arrival).
  const stopLandmarks = stops.map((st, k) => {
    const idx = boundary[k];
    return {
      name: st.shortName || st.name,
      category: "stop",
      distM: Math.round(samples[idx].dist),
      elevationM: Math.round(eleDisplay[idx]),
      stage: sampleStage[idx],
      lon: round(samples[idx].lon, 5),
      lat: round(samples[idx].lat, 5),
      offsetM: 0,
    };
  });
  console.log(`  stages: ${stages.length} · ${stages.map((s) => `${(s.distanceM / 1000).toFixed(1)}km/+${s.ascentM}`).join(" ")}`);
  return { stages, sampleStage, stageBounds, stopLandmarks, total };
}

// --------------------------------------------------------------------- POIs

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

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Turn the raw Overpass extracts in data/raw/pois/<slug>/ into the POI
 * GeoJSON consumed by the map. Points are attached to the nearest route
 * sample (distance along the route, offset, stage).
 */
/**
 * Turn the raw Overpass extracts in data/raw/pois/<slug>/ (points.json,
 * rivers.json, protected.json) into the POI GeoJSON consumed by the map.
 * Elements are classified by their OSM tags, snapped to the nearest route
 * sample (distance along the route, offset, stage) and kept only within the
 * corridor radius of their layer.
 */
function buildPois(slug, { samples, sampleStage, hasStages, eleDisplay }) {
  const dir = path.join(poisDir, slug);
  const empty = { type: "FeatureCollection", features: [] };
  if (!fs.existsSync(dir)) return { pois: empty, poiCounts: {}, passLandmarks: [] };
  const read = (name) => {
    const f = path.join(dir, `${name}.json`);
    if (!fs.existsSync(f)) return [];
    try {
      return JSON.parse(fs.readFileSync(f, "utf8")).elements || [];
    } catch {
      return [];
    }
  };
  const tag = (el, ...keys) => {
    for (const k of keys) if (el.tags && el.tags[k]) return el.tags[k];
    return null;
  };

  // Corridor radius (metres) kept for each POI category.
  const MAX_OFFSET = {
    peak: 2500, pass: 2500, refuge: 1500, accommodation: 1200, village: 1500,
    lake: 2000, water: 300, transport: 1500, river: 1500,
  };

  // Spatial hash of the route samples (~2 km cells). Points farther than the
  // widest corridor radius (2.5 km) are rejected without scanning every sample,
  // which keeps POI building fast on multi-thousand-kilometre routes.
  const GRID = 0.02;
  const grid = new Map();
  for (let i = 0; i < samples.length; i++) {
    const key = `${Math.floor(samples[i].lon / GRID)},${Math.floor(samples[i].lat / GRID)}`;
    let arr = grid.get(key);
    if (!arr) { arr = []; grid.set(key, arr); }
    arr.push(i);
  }
  function nearestSample(lon, lat, full = false) {
    let best = Infinity, bi = -1;
    const kx = Math.cos((lat * Math.PI) / 180) * 111320;
    const ky = 110540;
    const gx = Math.floor(lon / GRID), gy = Math.floor(lat / GRID);
    const R = 2500; // widest MAX_OFFSET below
    const rLat = Math.max(1, Math.ceil(R / (GRID * ky)));
    const rLon = Math.max(1, Math.ceil(R / (GRID * kx)));
    for (let dy = -rLat; dy <= rLat; dy++) {
      for (let dx = -rLon; dx <= rLon; dx++) {
        const arr = grid.get(`${gx + dx},${gy + dy}`);
        if (!arr) continue;
        for (const i of arr) {
          const ddx = (samples[i].lon - lon) * kx;
          const ddy = (samples[i].lat - lat) * ky;
          const d = ddx * ddx + ddy * ddy;
          if (d < best) { best = d; bi = i; }
        }
      }
    }
    if (bi < 0 && full) {
      for (let i = 0; i < samples.length; i++) {
        const ddx = (samples[i].lon - lon) * kx;
        const ddy = (samples[i].lat - lat) * ky;
        const d = ddx * ddx + ddy * ddy;
        if (d < best) { best = d; bi = i; }
      }
    }
    if (bi < 0) return { index: -1, distanceM: Infinity, distM: 0, stage: 0 };
    return {
      index: bi,
      distanceM: Math.sqrt(best),
      distM: samples[bi].dist,
      stage: hasStages ? sampleStage[bi] : 0,
    };
  }

  const features = [];
  const counts = {};
  const passLandmarks = [];
  const seen = new Set();

  function pushPoint(name, category, subcategory, el, extra = {}) {
    const c = featureCenter(el);
    if (!c || !name) return;
    const id = `osm-${el.type}-${el.id}`;
    if (seen.has(id)) return;
    const ns = nearestSample(c[0], c[1]);
    if (ns.distanceM > MAX_OFFSET[category]) return;
    seen.add(id);
    const ele = parseEle(el.tags?.ele) ?? extra.elevationM ?? null;
    features.push({
      type: "Feature",
      id,
      geometry: { type: "Point", coordinates: [round(c[0], 6), round(c[1], 6)] },
      properties: {
        id, name, category, subcategory: subcategory || null,
        elevationM: ele,
        routeId: slug,
        stage: ns.stage,
        distM: Math.round(ns.distM),
        offsetM: Math.round(ns.distanceM),
        description: extra.description || tag(el, "description") || null,
        osm: `${el.type}/${el.id}`,
        ref: el.tags?.ref || null,
        wikidata: el.tags?.wikidata || null,
        wikipedia: el.tags?.wikipedia || null,
        website: el.tags?.website || null,
        ...extra.props,
      },
    });
    counts[category] = (counts[category] || 0) + 1;
    if (category === "pass" && ns.distanceM <= 1200) {
      passLandmarks.push({
        name,
        category: "pass",
        distM: Math.round(ns.distM),
        elevationM: ele ?? Math.round(eleDisplay[ns.index] ?? 0),
        stage: ns.stage,
        lon: round(c[0], 5),
        lat: round(c[1], 5),
        offsetM: Math.round(ns.distanceM),
      });
    }
  }

  const REFUGE_TYPES = new Set(["alpine_hut", "wilderness_hut", "camp_site"]);
  const STAY_TYPES = new Set(["hotel", "guest_house", "hostel", "chalet", "apartment", "motel", "bed_and_breakfast"]);

  // Classify every point-like element of points.json by its OSM tags.
  for (const el of read("points")) {
    const t = el.tags || {};
    const name = tag(el, "name");
    if (!name) continue;
    if (t.natural === "peak") { pushPoint(name, "peak", "summit", el); continue; }
    if (t.natural === "saddle" || t.mountain_pass === "yes") {
      pushPoint(name, "pass", t.mountain_pass === "yes" || t.natural === "saddle" ? "pass" : "saddle", el);
      continue;
    }
    if (REFUGE_TYPES.has(t.tourism)) {
      pushPoint(name, "refuge", t.tourism, el, {
        props: { operator: tag(el, "operator"), capacity: tag(el, "capacity"), openingHours: tag(el, "opening_hours") },
      });
      continue;
    }
    if (STAY_TYPES.has(t.tourism)) { pushPoint(name, "accommodation", t.tourism, el); continue; }
    if (t.place === "village" || t.place === "town" || t.place === "hamlet") {
      pushPoint(name, "village", t.place, el, { props: { population: tag(el, "population") } });
      continue;
    }
    if ((t.natural === "water" && ["lake", "reservoir", "pond"].includes(t.water)) || t.landuse === "reservoir") {
      pushPoint(name, "lake", t.water || "reservoir", el);
      continue;
    }
    if (t.natural === "spring" || t.amenity === "drinking_water" || t.man_made === "water_tap") {
      const type = t.natural === "spring" ? "spring" : t.amenity === "drinking_water" ? "drinking_water" : "water_tap";
      pushPoint(tag(el, "name") || (type === "spring" ? "Spring" : type === "drinking_water" ? "Drinking water" : "Water tap"), "water", type, el);
      continue;
    }
    if (["station", "halt"].includes(t.railway) || t.amenity === "bus_station" || t.highway === "bus_stop" || ["station", "cable_car", "gondola"].includes(t.aerialway)) {
      const sub = t.railway || t.aerialway || t.amenity || t.highway || "stop";
      pushPoint(name, "transport", sub, el);
    }
  }

  // Rivers (lines)
  for (const el of read("rivers")) {
    if (!Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    const name = tag(el, "name");
    if (!name) continue;
    const id = `osm-way-${el.id}`;
    if (seen.has(id)) continue;
    const coords = el.geometry.map((p) => [round(p.lon, 5), round(p.lat, 5)]);
    const mid = coords[Math.floor(coords.length / 2)];
    const ns = nearestSample(mid[0], mid[1]);
    if (ns.distanceM > MAX_OFFSET.river) continue;
    seen.add(id);
    features.push({
      type: "Feature",
      id,
      geometry: { type: "LineString", coordinates: simplify(coords, 25) },
      properties: {
        id, name, category: "river", subcategory: tag(el, "intermittent") === "yes" ? "intermittent" : "river",
        elevationM: null, routeId: slug, stage: ns.stage, distM: Math.round(ns.distM), offsetM: Math.round(ns.distanceM),
        description: null, osm: `way/${el.id}`, ref: null, wikidata: null, wikipedia: null, website: null,
      },
    });
    counts.river = (counts.river || 0) + 1;
  }

  // Protected areas (polygons kept only when they touch or contain the route)
  let rbW = Infinity, rbS = Infinity, rbE = -Infinity, rbN = -Infinity;
  for (const s of samples) {
    if (s.lon < rbW) rbW = s.lon;
    if (s.lon > rbE) rbE = s.lon;
    if (s.lat < rbS) rbS = s.lat;
    if (s.lat > rbN) rbN = s.lat;
  }
  for (const el of read("protected")) {
    const name = tag(el, "name");
    if (!name) continue;
    const rings = assembleProtected(el);
    if (!rings) continue;
    const outer = rings.map((r) => r[0]);
    let touches = false;
    for (const ring of outer) {
      let rW = Infinity, rS = Infinity, rE = -Infinity, rN = -Infinity;
      for (const [lon, lat] of ring) {
        if (lon < rW) rW = lon;
        if (lon > rE) rE = lon;
        if (lat < rS) rS = lat;
        if (lat > rN) rN = lat;
      }
      if (rE < rbW - 0.03 || rW > rbE + 0.03 || rN < rbS - 0.03 || rS > rbN + 0.03) continue;
      for (let i = 0; i < samples.length && !touches; i += 8) {
        const s = samples[i];
        if (s.lon < rW || s.lon > rE || s.lat < rS || s.lat > rN) continue;
        if (pointInRing(s.lon, s.lat, ring)) touches = true;
      }
      if (!touches) {
        const thin = simplify(ring, 60);
        for (const v of thin) {
          if (v[0] < rW || v[0] > rE || v[1] < rS || v[1] > rN) continue;
          const ns = nearestSample(v[0], v[1]);
          if (ns.distanceM <= 1500) { touches = true; break; }
        }
      }
      if (touches) break;
    }
    if (!touches) continue;
    const allCoords = outer.flat();
    const c = featureCenter({ ...el, center: undefined, geometry: allCoords.map(([lon, lat]) => ({ lon, lat })) });
    if (!c) continue;
    const ns = nearestSample(c[0], c[1], true);
    const id = `osm-${el.type}-${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const cleanRings = outer.map((r) => simplify(r, 60).map(([lon, lat]) => [round(lon, 5), round(lat, 5)]));
    const closed = cleanRings.map((r) => {
      const k = (p) => `${p[0]},${p[1]}`;
      return k(r[0]) === k(r[r.length - 1]) ? r : [...r, r[0]];
    });
    features.push({
      type: "Feature",
      id,
      geometry: { type: "MultiPolygon", coordinates: closed.map((r) => [r]) },
      properties: {
        id, name, category: "protected",
        subcategory: tag(el, "boundary", "leisure", "protection_title") || "protected_area",
        protectionTitle: tag(el, "protection_title"),
        elevationM: null, routeId: slug, stage: ns.stage, distM: Math.round(ns.distM), offsetM: Math.round(ns.distanceM),
        description: null, osm: `${el.type}/${el.id}`, ref: null, wikidata: tag(el, "wikidata"), wikipedia: tag(el, "wikipedia"), website: null,
      },
    });
    counts.protected = (counts.protected || 0) + 1;
  }

  return { pois: { type: "FeatureCollection", features }, poiCounts: counts, passLandmarks };
}


// ------------------------------------------------------------------- build

async function buildRoute(slug) {
  const cfg = ROUTES[slug];
  if (!cfg) {
    console.log(`- ${slug}: not in routes.config.mjs - skipped`);
    return false;
  }
  const ds = DATASET_LABELS[cfg.dataset];
  const assembled = assembleMain(cfg);
  if (!assembled) {
    console.log(`- ${slug}: missing ${cfg.mainFile}.json - skipped`);
    return false;
  }
  const { coords, gaps, rels, partInfo } = assembled;
  const rel = rels[0];
  console.log(`Building ${slug}: ${rel.tags?.name || cfg.name}`);
  const lengthKm = lineLength(coords) / 1000;
  console.log(
    `  geometry: ${lengthKm.toFixed(1)} km, ${assembled.memberCount} ways, dropped ${(assembled.droppedLengthM / 1000).toFixed(2)} km, duplicated edges ${assembled.duplicatedEdges}, gaps ${gaps.length} (${gaps.reduce((s, g) => s + g.distanceM, 0).toFixed(0)} m)`,
  );
  console.log(
    `  from [${coords[0][1].toFixed(4)}, ${coords[0][0].toFixed(4)}] → to [${coords[coords.length - 1][1].toFixed(4)}, ${coords[coords.length - 1][0].toFixed(4)}]`,
  );

  const spacingM = cfg.spacingM || SPACING;
  const { samples } = resample(coords, spacingM);
  const rawEle = GEOMETRY_ONLY ? samples.map(() => 0) : await fetchElevations(slug, cfg.dataset, samples, spacingM);
  if (ELEV_ONLY) {
    console.log(`  [elevation cached] ${slug}: ${samples.length} samples at ${spacingM} m`);
    return true;
  }
  // Synthetic connector parts (e.g. a required ferry crossing) are not
  // walked: force their sampled elevation to 0 m so they contribute no climb.
  for (const p of partInfo || []) {
    if (!p.rel?.synthetic) continue;
    const nearestIdx = ([lon, lat]) => {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < samples.length; i++) {
        const dx = (samples[i].lon - lon) * Math.cos((lat * Math.PI) / 180) * 111320;
        const dy = (samples[i].lat - lat) * 110540;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; bi = i; }
      }
      return bi;
    };
    const i0 = nearestIdx(p.start), i1 = nearestIdx(p.end);
    for (let i = Math.min(i0, i1); i <= Math.max(i0, i1); i++) rawEle[i] = 0;
  }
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
  const smoothW = Math.max(3, Math.round(500 / spacingM) | 1);
  const eleS5 = rough(clean, smoothW);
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
    const vrel = loadRelation(v.file);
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
      sources: [`OpenStreetMap (ODbL) - relation ${vrel.id}`],
    });
  }

  // Stages
  const stageCtx = { slug, samples, eleDisplay, eleSmooth5: eleS5, coords, rels, partInfo };
  const built = buildStages(cfg, stageCtx);
  const stages = built ? built.stages : [];
  const sampleStage = built ? built.sampleStage : new Array(samples.length).fill(0);
  const hasStages = stages.length > 0;

  // POIs + profile landmarks
  const { pois, poiCounts, passLandmarks } = buildPois(slug, { samples, sampleStage, hasStages, eleDisplay });
  const landmarks = [];
  {
    const seenLm = new Set();
    for (const lm of passLandmarks) {
      if (lm.elevationM == null) lm.elevationM = Math.round(eleDisplay[Math.min(samples.length - 1, Math.round(lm.distM / spacingM))] ?? 0);
      const k = `${lm.name}@${lm.distM}`;
      if (!seenLm.has(k)) { seenLm.add(k); landmarks.push(lm); }
    }
    landmarks.sort((a, b) => a.distM - b.distM);
    // thin passes that lie within 1500 m of each other (keep the higher)
    const thinned = [];
    for (const lm of landmarks) {
      const prev = thinned[thinned.length - 1];
      if (prev && lm.distM - prev.distM < 1500) {
        if (lm.elevationM > prev.elevationM) thinned[thinned.length - 1] = lm;
      } else thinned.push(lm);
    }
    landmarks.length = 0;
    landmarks.push(...thinned);
    if (built) {
      for (const sl of built.stopLandmarks) landmarks.push(sl);
      landmarks.sort((a, b) => a.distM - b.distM);
    }
  }

  const stageNumberingNote =
    cfg.stagesPlan?.note ||
    (hasStages ? "Stages are editorial sections; distances and elevation are calculated from the mapped route." : "");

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
    highestPoint: {
      elevationM: Math.round(eleDisplay[maxIdx]),
      distM: Math.round(samples[maxIdx].dist),
      stage: hasStages ? sampleStage[maxIdx] : null,
      lon: round(samples[maxIdx].lon, 5),
      lat: round(samples[maxIdx].lat, 5),
    },
    lowestPoint: {
      elevationM: Math.round(eleDisplay[minIdx]),
      distM: Math.round(samples[minIdx].dist),
      stage: hasStages ? sampleStage[minIdx] : null,
      lon: round(samples[minIdx].lon, 5),
      lat: round(samples[minIdx].lat, 5),
    },
    stageCount: stages.length,
    variantCount: variants.length,
    stats: {
      distanceByStage: stages.map((s) => ({ stage: s.number, value: s.distanceM })),
      ascentByStage: stages.map((s) => ({ stage: s.number, value: s.ascentM })),
      aboveThresholdPct,
      thresholdNote: "share of the 100 m route samples at or above each elevation",
      byRegion: [],
    },
    valueType: "calculated",
    valueNote: `Distance is calculated from OpenStreetMap route geometry. Elevation gain, loss and extrema are calculated from ${ds.short} sampled every ${spacingM} m and smoothed over ${Math.round(spacingM * smoothW)} m; they are estimates, not official figures.`,
    sources: [
      {
        name: `OpenStreetMap - ${cfg.osmName || rel.tags?.name || cfg.name} (${
          rels.length > 8 || cfg.osmRootId
            ? `${rels.length} mapped relation section${rels.length === 1 ? "" : "s"}${cfg.osmRootId ? ` of superroute ${cfg.osmRootId}` : ""}`
            : rels.map((r) => (r.way ? `way ${r.id}` : `relation ${r.id}`)).join(", ")
        })`,
        url: `https://www.openstreetmap.org/${rel.way ? "way" : "relation"}/${cfg.osmRootId || rel.id}`,
        license: "ODbL 1.0",
        accessed: new Date().toISOString().slice(0, 10),
      },
      { name: `${ds.short} elevation model via OpenTopoData`, url: ds.url, license: ds.license, accessed: new Date().toISOString().slice(0, 10) },
    ],
    links: cfg.links,
    lastVerified: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
    direction: cfg.direction || "",
    stageNumberingNote,
  };

  // Aggregates by region
  if (hasStages) {
    const order = [];
    const acc = new Map();
    for (const s of stages) {
      if (!acc.has(s.region)) { acc.set(s.region, { region: s.region, label: s.regionLabel, distanceM: 0, ascentM: 0 }); order.push(s.region); }
      const a = acc.get(s.region);
      a.distanceM += s.distanceM;
      a.ascentM += s.ascentM;
    }
    summary.stats.byRegion = order.map((r) => acc.get(r));
  }

  const route = { ...summary, stages, variants, poiCounts };

  const profile = {
    routeId: slug,
    spacingM,
    ascentSmoothingM: Math.round(spacingM * smoothW),
    totalDistanceM: Math.round(totalDistM),
    elevationSource: ds.full,
    smoothing: `3-sample moving average for display, ${smoothW}-sample (${Math.round(spacingM * smoothW)} m) for ascent/descent`,
    samples: samples.map((sm, i) => [Math.round(sm.dist), Math.round(eleDisplay[i]), sampleStage[i], round(sm.lon, 4), round(sm.lat, 4)]),
    stageBounds: built ? built.stageBounds : [],
    landmarks,
  };

  if (GEOMETRY_ONLY) {
    console.log(
      `  [geometry only] ${slug}: ${(route.distanceM / 1000).toFixed(1)} km · ${stages.length} stages · ${variants.length} variants · start [${route.start.join(", ")}] end [${route.end.join(", ")}]`,
    );
    if (gaps.length) {
      console.log(`  connector gaps: ${gaps.length}, total ${(gaps.reduce((s, g) => s + g.distanceM, 0) / 1000).toFixed(2)} km`);
      for (const g of gaps) console.log(`    gap ${(g.distanceM / 1000).toFixed(2)} km from [${g.fromCoord[1].toFixed(3)}, ${g.fromCoord[0].toFixed(3)}] to [${g.toCoord[1].toFixed(3)}, ${g.toCoord[0].toFixed(3)}]`);
    }
    const sampleStages = stages.slice(0, 3).map((s) => `${s.name} (${(s.distanceM / 1000).toFixed(1)}km)`);
    if (sampleStages.length) console.log(`    first stages: ${sampleStages.join(" | ")}`);
    return true;
  }
  const outDir = path.join(publicDir, slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "route.json"), JSON.stringify(route));
  fs.writeFileSync(path.join(outDir, "profile.json"), JSON.stringify(profile));
  fs.writeFileSync(path.join(outDir, "pois.geojson"), JSON.stringify(pois));
  fs.writeFileSync(path.join(interDir, `summary-${slug}.json`), JSON.stringify(summary));
  console.log(
    `  built ${slug}: ${(route.distanceM / 1000).toFixed(1)} km · +${route.ascentM} m · −${route.descentM} m · ${route.minElevationM}-${route.maxElevationM} m · ${stages.length} stages · ${variants.length} variants · ${pois.features.length} POIs`,
  );
  if (gaps.length) {
    console.log(`  connector gaps (straight links between mapped pieces): ${gaps.length}, total ${(gaps.reduce((s, g) => s + g.distanceM, 0) / 1000).toFixed(1)} km`);
    for (const g of gaps) {
      if (g.distanceM > 500) console.log(`    gap ${(g.distanceM / 1000).toFixed(1)} km from [${g.fromCoord[1].toFixed(3)}, ${g.fromCoord[0].toFixed(3)}] to [${g.toCoord[1].toFixed(3)}, ${g.toCoord[0].toFixed(3)}]`);
    }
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
