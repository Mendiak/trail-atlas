// Merge every generated route summary + the planned-trail dossiers into the
// public catalog consumed by the World Explorer.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FEATURED_ORDER, PLANNED_ROUTES, ROUTE_ORDER } from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const interDir = path.join(root, "data", "intermediate");
const routesDir = path.join(root, "public", "data", "routes");
const outFile = path.join(root, "public", "data", "catalog.json");
const previewFile = path.join(root, "public", "data", "previews.json");

const routes = [];
for (const slug of ROUTE_ORDER) {
  const f = path.join(interDir, `summary-${slug}.json`);
  if (fs.existsSync(f)) routes.push(JSON.parse(fs.readFileSync(f, "utf8")));
  else console.warn(`- no summary for ${slug} yet`);
}

const catalog = {
  generatedAt: new Date().toISOString(),
  routes,
  planned: PLANNED_ROUTES,
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(catalog));
console.log(`catalog: ${routes.map((r) => r.slug).join(", ")} (+${PLANNED_ROUTES.length} planned)`);

// ---------------------------------------------------------------- previews
// Lightweight overview geometry for the featured-route carousel on the entry
// view. Full route.json / profile.json files are far too heavy to prefetch;
// a simplified polyline (~450 points max per route) is enough to draw the
// highlighted trace while the carousel flies from route to route.
const MAX_POINTS = 450;
const round = (n) => Math.round(n * 1e4) / 1e4;

const routesPresent = new Set(routes.map((r) => r.slug));
const order = [
  ...FEATURED_ORDER.filter((slug) => routesPresent.has(slug)),
  ...routes.map((r) => r.slug).filter((slug) => !FEATURED_ORDER.includes(slug)),
];
const previewRoutes = {};
for (const slug of order) {
  const summary = routes.find((r) => r.slug === slug);
  const profilePath = path.join(routesDir, slug, "profile.json");
  if (!fs.existsSync(profilePath)) {
    console.warn(`- no profile for ${slug}; skipping carousel preview`);
    continue;
  }
  const profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));
  const samples = profile.samples ?? [];
  if (samples.length < 2) {
    console.warn(`- profile for ${slug} has no samples; skipping carousel preview`);
    continue;
  }
  // Sample indices evenly, always keeping the very first and last point.
  const step = Math.max(1, Math.ceil((samples.length - 1) / (MAX_POINTS - 1)));
  const line = [];
  for (let i = 0; i < samples.length; i += step) line.push([round(samples[i][3]), round(samples[i][4])]);
  const last = samples[samples.length - 1];
  if (line[line.length - 1][0] !== round(last[3]) || line[line.length - 1][1] !== round(last[4])) {
    line.push([round(last[3]), round(last[4])]);
  }
  previewRoutes[slug] = { bbox: summary.bbox, line };
}

const previews = { order: order.filter((slug) => previewRoutes[slug]), routes: previewRoutes };
fs.writeFileSync(previewFile, JSON.stringify(previews));
const totalPoints = Object.values(previewRoutes).reduce((n, p) => n + p.line.length, 0);
console.log(
  `previews: ${previews.order.length} routes, ${totalPoints} points, ${(fs.statSync(previewFile).size / 1024).toFixed(1)} KB`,
);
