import fs from "node:fs";
import path from "node:path";
import type { Catalog, Previews, RouteData } from "./types";

// Build-time data access for Server Components. Everything lives in
// public/data and is copied verbatim into the static export.

const DATA_DIR = path.join(process.cwd(), "public", "data");

function readJson<T>(relativePath: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, relativePath), "utf8")) as T;
}

export function getCatalog(): Catalog {
  return readJson<Catalog>("catalog.json");
}

export function getPreviews(): Previews | null {
  try {
    return readJson<Previews>("previews.json");
  } catch {
    return null;
  }
}

export function getRouteData(slug: string): RouteData | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    return readJson<RouteData>(`routes/${slug}/route.json`);
  } catch {
    return null;
  }
}
