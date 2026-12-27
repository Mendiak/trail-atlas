// Copies MapLibre's self-contained worker bundle into /public so it can be
// served as a same-origin module worker. Next.js/Turbopack currently mis-bundles
// MapLibre's worker URL (vercel/next.js#99674), so we point MapLibre at this
// static copy with setWorkerUrl("/maplibre-gl-worker.mjs").
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");
const dest = path.join(root, "public", "maplibre-gl-worker.mjs");
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.copyFileSync(src, dest);
console.log("maplibre worker → public/maplibre-gl-worker.mjs");
