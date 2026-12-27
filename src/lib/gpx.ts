import type { ProfileData, RouteData, Stage } from "./types";

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function elevationLabel(profile: ProfileData): string {
  return /SRTM/i.test(profile.elevationSource) ? "SRTM 90 m (NASA/USGS)" : "EU-DEM v1.1 (25 m)";
}

function buildGpx(
  routeName: string,
  tracks: { name: string; points: { lon: number; lat: number; ele: number }[] }[],
  dem: string,
): string {
  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<gpx version="1.1" creator="Trail Atlas" xmlns="http://www.topografix.com/GPX/1/1">');
  lines.push(`  <metadata><name>${escapeXml(routeName)}</name><desc>Calculated from OpenStreetMap geometry (ODbL) and ${escapeXml(dem)} elevations. Not an official track.</desc></metadata>`);
  for (const trk of tracks) {
    lines.push("  <trk>");
    lines.push(`    <name>${escapeXml(trk.name)}</name>`);
    lines.push("    <trkseg>");
    for (const p of trk.points) {
      lines.push(`      <trkpt lat="${p.lat.toFixed(5)}" lon="${p.lon.toFixed(5)}"><ele>${p.ele.toFixed(1)}</ele></trkpt>`);
    }
    lines.push("    </trkseg>");
    lines.push("  </trk>");
  }
  lines.push("</gpx>");
  return lines.join("\n");
}

function download(filename: string, content: string, mime = "application/gpx+xml") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadStageGpx(route: RouteData, profile: ProfileData, stage: Stage) {
  const pts: { lon: number; lat: number; ele: number }[] = [];
  const push = (lon: number, lat: number, ele: number) => {
    const last = pts[pts.length - 1];
    if (last && last.lon === lon && last.lat === lat) return;
    pts.push({ lon, lat, ele });
  };
  // Stage geometry vertices with nearest elevation taken from the profile samples.
  for (const c of stage.coords) {
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i < profile.samples.length; i++) {
      const p = profile.samples[i];
      if (p[2] !== stage.number) continue;
      const dx = (p[3] - c[0]) * Math.cos((c[1] * Math.PI) / 180) * 111320;
      const dy = (p[4] - c[1]) * 110540;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    const p = profile.samples[bi];
    push(c[0], c[1], p ? p[1] : stage.avgElevationM);
  }
  const label = `${route.shortName} — Stage ${String(stage.number).padStart(2, "0")} · ${stage.from} → ${stage.to}`;
  const gpx = buildGpx(label, [{ name: label, points: pts }], elevationLabel(profile));
  download(
    `${route.slug}-stage-${String(stage.number).padStart(2, "0")}-${slug(stage.from) || "start"}-${slug(stage.to) || "end"}.gpx`,
    gpx,
  );
}

export function downloadRouteGpx(route: RouteData, profile: ProfileData) {
  const tracks = route.stages.length
    ? route.stages.map((stage) => {
        const pts = profile.samples
          .filter((p) => p[2] === stage.number)
          .map((p) => ({ lon: p[3], lat: p[4], ele: p[1] }));
        return {
          name: `${route.shortName} · Stage ${String(stage.number).padStart(2, "0")} · ${stage.from} → ${stage.to}`,
          points: pts,
        };
      })
    : [
        {
          name: route.name,
          points: profile.samples.map((p) => ({ lon: p[3], lat: p[4], ele: p[1] })),
        },
      ];
  const gpx = buildGpx(`${route.name} — Trail Atlas`, tracks, elevationLabel(profile));
  download(`${route.slug}-trail-atlas.gpx`, gpx);
}

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
