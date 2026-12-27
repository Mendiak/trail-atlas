// Merge every generated route summary + the planned-trail dossiers into the
// public catalog consumed by the World Explorer.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PLANNED_ROUTES, ROUTE_ORDER } from "./routes.config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const interDir = path.join(root, "data", "intermediate");
const outFile = path.join(root, "public", "data", "catalog.json");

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
