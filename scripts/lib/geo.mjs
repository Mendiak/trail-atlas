// Shared geospatial helpers for the Trail Atlas data pipeline.
// Pure JavaScript (no runtime dependencies) so the pipeline stays reproducible.

const R = 6371008.8; // mean Earth radius (m)
const toRad = Math.PI / 180;

export function haversine(a, b) {
  // a, b: [lon, lat]
  const dLat = (b[1] - a[1]) * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function lineLength(coords) {
  let d = 0;
  for (let i = 1; i < coords.length; i++) d += haversine(coords[i - 1], coords[i]);
  return d;
}

export function bbox(coords) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [lon, lat] of coords) {
    if (lon < w) w = lon;
    if (lon > e) e = lon;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return [w, s, e, n];
}

export function bboxesIntersect(a, b) {
  return !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
}

/** OSM member roles that describe variants/approaches rather than the main line. */
export const VARIANT_ROLES = new Set([
  "alternative", "approach", "excursion", "variant", "link", "connection",
]);

/**
 * Assemble an OSM route relation into one continuous polyline.
 *
 * - Way members with variant roles (alternative, approach, excursion, …) are
 *   ignored by default (`excludeRoles`).
 * - Member way endpoints within `snapM` metres are merged into graph nodes.
 * - Each connected component is traversed with Hierholzer's algorithm; extra
 *   odd-degree nodes (spurs) are paired with duplicated shortest paths.
 * - By default the largest component is returned and the rest counted as
 *   `droppedLengthM`. With `joinComponents: true` every component is kept and
 *   chained end-to-end (nearest endpoints), recording the gaps in `gaps`.
 */
export function assembleRelation(
  rel,
  { snapM = 20, excludeRoles = VARIANT_ROLES, joinComponents = false, chain = null, debugComponents = false, pairOddNodes = true, pruneSpurs = false } = {},
) {
  const allMembers = (rel.members || []).filter(
    (m) => m.type === "way" && Array.isArray(m.geometry) && m.geometry.length > 1,
  );
  const members = allMembers.filter(
    (m) => !excludeRoles.has(String(m.role || "").trim().toLowerCase()),
  );
  const ways = members.map((m) => m.geometry.map((p) => [p.lon, p.lat]));
  const n = ways.length;
  if (!n) return { coords: [], gaps: [], lengthM: 0, memberCount: 0, covered: 0, droppedLengthM: 0, duplicatedEdges: 0 };
  // OSM route relations list members roughly from → to: use the first member
  // start as a hint to pick the starting end of the trail.
  const hintStart = ways[0][0];

  // --- union-find over way endpoints (2 per way) ---
  const parent = Array.from({ length: n * 2 }, (_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
  const ep = (i, end) => (end === 0 ? ways[i][0] : ways[i][ways[i].length - 1]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (const a of [0, 1]) for (const b of [0, 1]) {
        if (haversine(ep(i, a), ep(j, b)) <= snapM) union(i * 2 + a, j * 2 + b);
      }
    }
  }
  const nodeOf = (i, end) => find(i * 2 + end);
  const nodeIds = new Map();
  for (let i = 0; i < n * 2; i++) {
    const r = find(i);
    if (!nodeIds.has(r)) nodeIds.set(r, nodeIds.size);
  }
  const nodeCount = nodeIds.size;
  const nodeCoord = new Array(nodeCount);
  for (let i = 0; i < n; i++) for (const end of [0, 1]) {
    nodeCoord[nodeIds.get(nodeOf(i, end))] = ep(i, end);
  }

  // --- connected components over nodes (via ways) ---
  const compParent = Array.from({ length: nodeCount }, (_, i) => i);
  const cfind = (x) => (compParent[x] === x ? x : (compParent[x] = cfind(compParent[x])));
  for (let i = 0; i < n; i++) {
    const a = cfind(nodeIds.get(nodeOf(i, 0))), b = cfind(nodeIds.get(nodeOf(i, 1)));
    if (a !== b) compParent[b] = a;
  }
  const wayLen = ways.map((pts) => lineLength(pts));
  const compWays = new Map();
  for (let i = 0; i < n; i++) {
    const c = cfind(nodeIds.get(nodeOf(i, 0)));
    if (!compWays.has(c)) compWays.set(c, []);
    compWays.get(c).push(i);
  }
  const comps = [...compWays.entries()]
    .map(([c, idxs]) => ({ c, idxs, len: idxs.reduce((s, i) => s + wayLen[i], 0) }))
    .sort((a, b) => b.len - a.len);

  // ---- traverse a single component (Hierholzer + odd-node pairing) ----
  function buildComponent(idxs, { orient = true, pruneSpurs = false, pairOddNodes = true } = {}) {
    let edges = idxs.map((wi) => ({
      a: nodeIds.get(nodeOf(wi, 0)),
      b: nodeIds.get(nodeOf(wi, 1)),
      wi,
    }));
    const baseEdgeCount = edges.length;
    let adj = new Map();
    const addAdj = (eid) => {
      const e = edges[eid];
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(eid);
      adj.get(e.b).push(eid);
    };
    edges.forEach((_, i) => addAdj(i));

    // Optional: strip dangling side branches (spurs) while keeping the main
    // backbone between the two most distant odd-degree endpoints.
    if (pruneSpurs) {
      const deg = new Map();
      for (const e of edges) {
        deg.set(e.a, (deg.get(e.a) || 0) + 1);
        deg.set(e.b, (deg.get(e.b) || 0) + 1);
      }
      const oddNodes = [...deg.entries()].filter(([, d]) => d % 2 === 1).map(([id]) => id);
      let t1 = -1, t2 = -1, bestD = -1;
      for (let i = 0; i < oddNodes.length; i++) {
        // local equirectangular distance is enough for farthest-pair choice
        for (let j = i + 1; j < oddNodes.length; j++) {
          const d = haversine(nodeCoord[oddNodes[i]], nodeCoord[oddNodes[j]]);
          if (d > bestD) { bestD = d; t1 = oddNodes[i]; t2 = oddNodes[j]; }
        }
      }
      if (t1 === -1 && oddNodes.length >= 1) t1 = oddNodes[0];
      const terminals = new Set([t1, t2]);
      const removed = new Uint8Array(edges.length);
      const queue = [];
      for (const [id, d] of deg) if (d === 1 && !terminals.has(id)) queue.push(id);
      while (queue.length) {
        const v = queue.pop();
        if (terminals.has(v) || (deg.get(v) || 0) !== 1) continue;
        const list = adj.get(v) || [];
        const eid = list.find((i) => !removed[i]);
        if (eid === undefined) continue;
        removed[eid] = 1;
        const e = edges[eid];
        const other = e.a === v ? e.b : e.a;
        deg.set(v, 0);
        const nd = (deg.get(other) || 1) - 1;
        deg.set(other, nd);
        if (nd === 1 && !terminals.has(other)) queue.push(other);
      }
      if (removed.some((r) => r)) {
        edges = edges.filter((_, i) => !removed[i]);
        if (!edges.length) return { coords: [], duplicatedEdges: 0, lengthM: 0 };
        adj = new Map();
        edges.forEach((_, i) => addAdj(i));
      }
    }

    const degree = new Map();
    for (const e of edges) {
      degree.set(e.a, (degree.get(e.a) || 0) + 1);
      degree.set(e.b, (degree.get(e.b) || 0) + 1);
    }
    let odd = [...degree.entries()].filter(([, d]) => d % 2 === 1).map(([id]) => id);
    const nodeAdj = new Map();
    edges.forEach((e, eid) => {
      if (!nodeAdj.has(e.a)) nodeAdj.set(e.a, []);
      if (!nodeAdj.has(e.b)) nodeAdj.set(e.b, []);
      nodeAdj.get(e.a).push({ to: e.b, eid });
      nodeAdj.get(e.b).push({ to: e.a, eid });
    });
    const shortest = (src) => {
      const dist = new Map([[src, 0]]);
      const prev = new Map();
      const done = new Set();
      while (true) {
        let u = null, best = Infinity;
        for (const [k, d] of dist) if (!done.has(k) && d < best) { best = d; u = k; }
        if (u === null) break;
        done.add(u);
        for (const { to, eid } of nodeAdj.get(u) || []) {
          const nd = best + wayLen[edges[eid].wi];
          if (nd < (dist.get(to) ?? Infinity)) { dist.set(to, nd); prev.set(to, { from: u, eid }); }
        }
      }
      return { dist, prev };
    };
    // Open Eulerian trail: keep the two odd nodes nearest to / farthest from
    // the expected start unpaired. Extra odd nodes get duplicated paths.
    let trailStart = null;
    if (odd.length >= 2) {
      odd.sort((x, y) => haversine(nodeCoord[x], hintStart) - haversine(nodeCoord[y], hintStart));
      trailStart = odd.shift();
      if (!pairOddNodes) {
        odd.pop(); // walk from the start-side odd node; leave the far end open
        odd.length = 0;
      } else {
        odd.pop();
      }
    }
    while (pairOddNodes && odd.length >= 2) {
      const a = odd.shift();
      const { dist, prev } = shortest(a);
      let bestIdx = -1, bestD = Infinity;
      for (let i = 0; i < odd.length; i++) {
        const d = dist.get(odd[i]);
        if (d !== undefined && d < bestD) { bestD = d; bestIdx = i; }
      }
      if (bestIdx === -1) break;
      const b = odd.splice(bestIdx, 1)[0];
      let cur = b;
      while (cur !== a) {
        const step = prev.get(cur);
        if (!step) break;
        const orig = edges[step.eid];
        const fromNode = step.from, toNode = cur;
        const dup = { a: fromNode, b: toNode, wi: orig.wi };
        edges.push(dup);
        addAdj(edges.length - 1);
        cur = fromNode;
      }
    }

    // Hierholzer
    const usedEdge = new Uint8Array(edges.length);
    const ptr = new Map();
    let start = trailStart ?? edges[0].a;
    if (trailStart === null) {
      let best = Infinity;
      for (const id of degree.keys()) {
        const d = haversine(nodeCoord[id], hintStart);
        if (d < best) { best = d; start = id; }
      }
    }
    const vstack = [start];
    const estack = [];
    const eTrail = [];
    while (vstack.length) {
      const v = vstack[vstack.length - 1];
      const list = adj.get(v) || [];
      let p = ptr.get(v) || 0;
      while (p < list.length && usedEdge[list[p]]) p++;
      ptr.set(v, p);
      if (p < list.length) {
        const eid = list[p];
        usedEdge[eid] = 1;
        ptr.set(v, p + 1);
        const e = edges[eid];
        estack.push({ eid, from: v });
        vstack.push(e.a === v ? e.b : e.a);
      } else {
        vstack.pop();
        if (estack.length) eTrail.push(estack.pop());
      }
    }
    eTrail.reverse();

    const coords = [];
    const pushPoint = (p) => {
      const last = coords[coords.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) coords.push(p);
    };
    for (const { eid, from } of eTrail) {
      const e = edges[eid];
      let pts = ways[e.wi];
      const wantStart = nodeCoord[from];
      if (haversine(pts[pts.length - 1], wantStart) < haversine(pts[0], wantStart)) pts = pts.slice().reverse();
      for (let k = 0; k < pts.length; k++) pushPoint(pts[k]);
    }
    if (orient && coords.length > 1) {
      const a = coords[0], b = coords[coords.length - 1];
      if (haversine(b, hintStart) < haversine(a, hintStart)) coords.reverse();
    }
    return { coords, duplicatedEdges: edges.length - baseEdgeCount, lengthM: lineLength(coords) };
  }

  // ---- explicit chain of components, in the order given in the config ----
  // `chain` is [{ index, reverse }] where index refers to the component list
  // sorted by length (as returned by `debugComponents: true`). An entry may
  // instead be { wayRef, reverse } to splice one specific member way (whatever
  // its role) between the components, e.g. a connector mapped as "alternative".
  if (Array.isArray(chain)) {
    const pieces = chain.map(({ index, reverse, wayRef }) => {
      if (wayRef != null) {
        const m = (rel.members || []).find(
          (x) => x.type === "way" && x.ref === wayRef && Array.isArray(x.geometry) && x.geometry.length > 1,
        );
        if (!m) throw new Error(`way ${wayRef} not found in relation ${rel.id}`);
        const pts = m.geometry.map((p) => [p.lon, p.lat]);
        if (reverse) pts.reverse();
        return { coords: pts, len: lineLength(pts) };
      }
      const c = comps[index];
      if (!c) throw new Error(`component index ${index} out of range (${comps.length} components)`);
      const built = buildComponent(c.idxs, { orient: false, pruneSpurs: false, pairOddNodes: true });
      return { coords: reverse ? built.coords.slice().reverse() : built.coords, len: c.len };
    });
    const coords = [];
    const gaps = [];
    for (const piece of pieces) {
      if (coords.length) {
        const tail = coords[coords.length - 1];
        const head = piece.coords[0];
        const d = haversine(tail, head);
        if (d > snapM) gaps.push({ fromCoord: tail, toCoord: head, distanceM: d });
      }
      for (const c of piece.coords) {
        const last = coords[coords.length - 1];
        if (last && last[0] === c[0] && last[1] === c[1]) continue;
        coords.push(c);
      }
    }
    const used = new Set(chain.map((c) => c.index));
    const droppedLengthM = comps.reduce((s, c, i) => s + (used.has(i) ? 0 : c.len), 0);
    return { coords, gaps, droppedLengthM, duplicatedEdges: 0, lengthM: lineLength(coords), memberCount: n, covered: 1 };
  }

  // ---- components, largest first (for inspection / explicit chaining) ----
  if (debugComponents) {
    return {
      components: comps.map((c, index) => {
        const pts = buildComponent(c.idxs, { orient: false, pruneSpurs: false, pairOddNodes: true }).coords;
        return {
          index, lengthM: Math.round(c.len), ways: c.idxs.length,
          start: pts[0] ? [round(pts[0][1], 4), round(pts[0][0], 4)] : null,
          end: pts.length ? [round(pts[pts.length - 1][1], 4), round(pts[pts.length - 1][0], 4)] : null,
        };
      }),
    };
  }

  // ---- default: largest component only ----
  if (!joinComponents) {
    const main = buildComponent(comps[0].idxs, { pruneSpurs, pairOddNodes });
    const droppedLengthM = comps.slice(1).reduce((s, c) => s + c.len, 0);
    return {
      coords: main.coords,
      gaps: [],
      droppedLengthM,
      duplicatedEdges: main.duplicatedEdges,
      lengthM: lineLength(main.coords),
      memberCount: n,
      covered: comps[0].idxs.length / n,
    };
  }

  // ---- join every component end-to-end (nearest endpoints) ----
  const maxPieceLen = Math.max(...comps.map((c) => c.len));
  const pieces = comps
    .filter((c) => c.len >= Math.max(400, maxPieceLen * 0.03))
    .map((c) => ({ ...buildComponent(c.idxs, { orient: false, pruneSpurs: false, pairOddNodes: true }), len: c.len }))
    .filter((p) => p.coords.length > 0);
  // First piece: the one with an endpoint closest to the relation start hint.
  let bestI = 0, bestD = Infinity;
  pieces.forEach((p, i) => {
    for (const end of [p.coords[0], p.coords[p.coords.length - 1]]) {
      const d = haversine(end, hintStart);
      if (d < bestD) { bestD = d; bestI = i; }
    }
  });
  const remaining = new Set(pieces.map((_, i) => i));
  remaining.delete(bestI);
  let current = pieces[bestI].coords.slice();
  if (haversine(current[current.length - 1], hintStart) < haversine(current[0], hintStart)) current.reverse();
  const gaps = [];
  while (remaining.size) {
    const tail = current[current.length - 1];
    let pick = -1, pickRev = false, pickD = Infinity;
    for (const i of remaining) {
      const p = pieces[i].coords;
      const d0 = haversine(tail, p[0]);
      const d1 = haversine(tail, p[p.length - 1]);
      if (d0 < pickD) { pickD = d0; pick = i; pickRev = false; }
      if (d1 < pickD) { pickD = d1; pick = i; pickRev = true; }
    }
    remaining.delete(pick);
    const piece = pieces[pick].coords;
    const ordered = pickRev ? piece.slice().reverse() : piece;
    if (pickD > snapM) gaps.push({ fromCoord: tail, toCoord: ordered[0], distanceM: pickD });
    for (const c of ordered) {
      const last = current[current.length - 1];
      if (last && last[0] === c[0] && last[1] === c[1]) continue;
      current.push(c);
    }
  }
  return {
    coords: current,
    gaps,
    droppedLengthM: 0,
    duplicatedEdges: pieces.reduce((s, p) => s + p.duplicatedEdges, 0),
    lengthM: lineLength(current),
    memberCount: n,
    covered: 1,
  };
}

/**
 * Resample a polyline at a fixed spacing (metres). Returns samples with
 * cumulative distance and interpolated [lon, lat].
 */
export function resample(coords, spacingM, { startDist = 0 } = {}) {
  const out = [{ dist: startDist, lon: coords[0][0], lat: coords[0][1] }];
  let next = spacingM;
  let acc = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const seg = haversine(a, b);
    if (seg === 0) continue;
    while (acc + seg >= next) {
      const t = (next - acc) / seg;
      out.push({
        dist: startDist + next,
        lon: a[0] + (b[0] - a[0]) * t,
        lat: a[1] + (b[1] - a[1]) * t,
      });
      next += spacingM;
    }
    acc += seg;
  }
  const total = acc;
  const last = coords[coords.length - 1];
  if (startDist + total > out[out.length - 1].dist + spacingM * 0.25) {
    out.push({ dist: startDist + total, lon: last[0], lat: last[1] });
  }
  return { samples: out, lengthM: total };
}

/**
 * Sub-polyline between two cumulative distances (metres) along `coords`,
 * interpolating the exact start and end points on the boundary segments.
 */
export function sliceByDistance(coords, startM, endM) {
  if (!coords.length || endM <= startM) return [];
  const out = [];
  let started = false;
  let acc = 0;
  if (startM <= 0) {
    out.push(coords[0]);
    started = true;
  }
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const seg = haversine(a, b);
    const segStart = acc, segEnd = acc + seg;
    if (!started && segEnd >= startM) {
      const t = seg === 0 ? 0 : Math.max(0, Math.min(1, (startM - segStart) / seg));
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      started = true;
    }
    if (started) {
      if (segEnd <= endM) {
        out.push(b);
      } else {
        const t = seg === 0 ? 0 : Math.max(0, Math.min(1, (endM - segStart) / seg));
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        break;
      }
    }
    acc = segEnd;
  }
  return out;
}

/** Douglas-Peucker simplification for display geometry. */
export function simplify(coords, toleranceM) {
  if (coords.length <= 3) return coords.slice();
  // project to local metres (equirectangular) for distance checks
  const lat0 = coords[Math.floor(coords.length / 2)][1] * toRad;
  const kx = Math.cos(lat0) * 111320;
  const ky = 110540;
  const xy = coords.map(([lon, lat]) => [lon * kx, lat * ky]);

  const keep = new Uint8Array(coords.length);
  keep[0] = 1;
  keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxD = 0, idx = -1;
    const ax = xy[first][0], ay = xy[first][1];
    const bx = xy[last][0], by = xy[last][1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let i = first + 1; i < last; i++) {
      const px = xy[i][0] - ax, py = xy[i][1] - ay;
      let t = len2 ? (px * dx + py * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > toleranceM && idx !== -1) {
      keep[idx] = 1;
      stack.push([first, idx], [idx, last]);
    }
  }
  const out = [];
  for (let i = 0; i < coords.length; i++) if (keep[i]) out.push(coords[i]);
  return out;
}

/**
 * Extract a simple continuous path through a messy route relation whose way
 * graph contains parallel variants/branches (e.g. the Lycian Way relation).
 * The route is routed by shortest distance along the relation's own mapped
 * ways through an ordered list of waypoints (typically major trail towns),
 * avoiding Eulerian backtracking along side branches.
 */
export function shortestPathInRelation(
  rel,
  waypoints,
  { snapM = 60, excludeRoles = VARIANT_ROLES } = {},
) {
  const members = (rel.members || []).filter(
    (m) =>
      m.type === "way" &&
      Array.isArray(m.geometry) &&
      m.geometry.length > 1 &&
      !excludeRoles.has(String(m.role || "").trim().toLowerCase()),
  );
  const ways = members.map((m) => m.geometry.map((p) => [p.lon, p.lat]));
  const n = ways.length;
  if (!n) return { coords: [], memberCount: 0, droppedLengthM: 0 };
  const parent = Array.from({ length: n * 2 }, (_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const ep = (i, e) => (e === 0 ? ways[i][0] : ways[i][ways[i].length - 1]);
  const key = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    for (const e of [0, 1]) {
      const k = key(ep(i, e));
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(i * 2 + e);
    }
  }
  for (let i = 0; i < n; i++) {
    for (const e of [0, 1]) {
      const p = ep(i, e);
      const cx = Math.round(p[0] * 1000), cy = Math.round(p[1] * 1000);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const arr = buckets.get(`${cx + dx},${cy + dy}`);
          if (!arr) continue;
          for (const j of arr) {
            if (haversine(p, ep(Math.floor(j / 2), j % 2)) <= snapM) union(i * 2 + e, j);
          }
        }
      }
    }
  }
  const rootToNode = new Map();
  const nodeCoord = [];
  const nodeOf = (i, e) => {
    const r = find(i * 2 + e);
    if (!rootToNode.has(r)) {
      rootToNode.set(r, nodeCoord.length);
      nodeCoord.push(ep(i, e));
    }
    return rootToNode.get(r);
  };
  const edges = [];
  for (let i = 0; i < n; i++) {
    const a = nodeOf(i, 0), b = nodeOf(i, 1);
    if (a !== b) edges.push({ a, b, wi: i, w: lineLength(ways[i]) });
  }
  const adj = Array.from({ length: nodeCoord.length }, () => []);
  edges.forEach((e, idx) => {
    adj[e.a].push(idx);
    adj[e.b].push(idx);
  });
  const nearestNode = ([lon, lat]) => {
    let bi = -1, bd = Infinity;
    for (let i = 0; i < nodeCoord.length; i++) {
      const d = haversine(nodeCoord[i], [lon, lat]);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  };
  const legPath = (s, t) => {
    if (s === t) return [];
    const dist = new Array(nodeCoord.length).fill(Infinity);
    const prevE = new Int32Array(nodeCoord.length).fill(-1);
    const prevN = new Int32Array(nodeCoord.length).fill(-1);
    const done = new Uint8Array(nodeCoord.length);
    dist[s] = 0;
    for (let iter = 0; iter < nodeCoord.length; iter++) {
      let u = -1, best = Infinity;
      for (let i = 0; i < nodeCoord.length; i++) {
        if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      }
      if (u < 0) break;
      done[u] = 1;
      if (u === t) break;
      for (const ei of adj[u]) {
        const e = edges[ei];
        const v = e.a === u ? e.b : e.a;
        const nd = dist[u] + e.w;
        if (nd < dist[v]) { dist[v] = nd; prevE[v] = ei; prevN[v] = u; }
      }
    }
    if (!Number.isFinite(dist[t])) {
      throw new Error(`no mapped path between graph nodes (${s} -> ${t})`);
    }
    const used = [];
    let cur = t;
    while (cur !== s) {
      if (prevE[cur] === -1) break;
      used.push(prevE[cur]);
      cur = prevN[cur];
    }
    used.reverse();
    return used;
  };
  const usedAll = [];
  for (let w = 1; w < waypoints.length; w++) {
    const s = nearestNode(waypoints[w - 1]);
    const t = nearestNode(waypoints[w]);
    if (s < 0 || t < 0) throw new Error("waypoint outside route graph");
    for (const ei of legPath(s, t)) usedAll.push(ei);
  }
  const coords = [];
  for (const ei of usedAll) {
    const e = edges[ei];
    let pts = ways[e.wi];
    if (coords.length) {
      const tail = coords[coords.length - 1];
      if (haversine(tail, pts[0]) > haversine(tail, pts[pts.length - 1])) pts = pts.slice().reverse();
    }
    for (const p of pts) {
      const last = coords[coords.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) coords.push(p);
    }
  }
  return { coords, memberCount: n, droppedLengthM: 0, usedEdges: usedAll.length };
}

export function round(n, digits = 0) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
