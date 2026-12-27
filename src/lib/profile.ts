import type { ProfileData, RouteData, Stage } from "./types";

export interface RouteSample {
  index: number;
  distM: number;
  eleM: number;
  stage: number;
  lon: number;
  lat: number;
}

/** Binary search: index of the last sample with dist <= distM. */
export function sampleIndexAtDist(profile: ProfileData, distM: number): number {
  const s = profile.samples;
  let lo = 0;
  let hi = s.length - 1;
  if (distM <= s[0][0]) return 0;
  if (distM >= s[hi][0]) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid][0] <= distM) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Interpolated position along the route at a given cumulative distance. */
export function sampleAtDist(profile: ProfileData, distM: number): RouteSample {
  const s = profile.samples;
  const i = sampleIndexAtDist(profile, distM);
  const a = s[i];
  const b = s[Math.min(s.length - 1, i + 1)];
  const span = Math.max(1, b[0] - a[0]);
  const t = Math.max(0, Math.min(1, (distM - a[0]) / span));
  return {
    index: i,
    distM,
    eleM: a[1] + (b[1] - a[1]) * t,
    stage: a[2],
    lon: a[3] + (b[3] - a[3]) * t,
    lat: a[4] + (b[4] - a[4]) * t,
  };
}

export function samplesInRange(profile: ProfileData, startM: number, endM: number): RouteSample[] {
  const out: RouteSample[] = [];
  const s = profile.samples;
  const startIdx = Math.max(0, sampleIndexAtDist(profile, startM) - 1);
  const endIdx = Math.min(s.length - 1, sampleIndexAtDist(profile, endM) + 1);
  for (let i = startIdx; i <= endIdx; i++) {
    const p = s[i];
    if (p[0] < startM || p[0] > endM) continue;
    out.push({ index: i, distM: p[0], eleM: p[1], stage: p[2], lon: p[3], lat: p[4] });
  }
  return out;
}

export function stageSamples(profile: ProfileData, stage: Stage): {
  distM: number;
  eleM: number;
  offsetM: number;
}[] {
  const out: { distM: number; eleM: number; offsetM: number }[] = [];
  for (const p of profile.samples) {
    if (p[2] !== stage.number) continue;
    out.push({ distM: p[0], eleM: p[1], offsetM: p[0] - stage.startDistM });
  }
  if (!out.length) {
    for (const s of samplesInRange(profile, stage.startDistM, stage.endDistM)) {
      out.push({ distM: s.distM, eleM: s.eleM, offsetM: s.distM - stage.startDistM });
    }
  }
  return out;
}

export function nearestSampleToPoint(profile: ProfileData, lon: number, lat: number): RouteSample {
  let best = Infinity;
  let bi = 0;
  for (let i = 0; i < profile.samples.length; i++) {
    const p = profile.samples[i];
    const dx = (p[3] - lon) * Math.cos(((lat + p[4]) / 2) * (Math.PI / 180)) * 111320;
    const dy = (p[4] - lat) * 110540;
    const d = dx * dx + dy * dy;
    if (d < best) {
      best = d;
      bi = i;
    }
  }
  const p = profile.samples[bi];
  return { index: bi, distM: p[0], eleM: p[1], stage: p[2], lon: p[3], lat: p[4] };
}

/** Concatenated full-route coordinates (deduplicated stage boundaries). */
export function buildFullRouteCoords(route: RouteData): [number, number][] {
  const out: [number, number][] = [];
  for (const st of route.stages) {
    for (const c of st.coords) {
      const last = out[out.length - 1];
      if (last && last[0] === c[0] && last[1] === c[1]) continue;
      out.push(c);
    }
  }
  return out;
}

/** Stage lookup map. */
export function stageByNumber(route: RouteData): Map<number, Stage> {
  return new Map(route.stages.map((s) => [s.number, s]));
}
