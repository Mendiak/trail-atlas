/**
 * Canonical origin for SEO metadata (canonical tags, Open Graph, sitemap,
 * JSON-LD). Set NEXT_PUBLIC_SITE_URL at build time to the production origin,
 * e.g. NEXT_PUBLIC_SITE_URL=https://trail-atlas.vercel.app
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://trail-atlas.vercel.app"
).replace(/\/+$/, "");

export const SITE_NAME = "Trail Atlas";

/** Absolute URL for a site-relative path ("/" or "/trails/gr11"). */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Trim text to a meta-description-friendly length at a word boundary. */
export function clip(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : cut.length).replace(/[.,;:\s]+$/, "")}…`;
}
