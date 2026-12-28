import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/server-data";
import { absoluteUrl } from "@/lib/site";

// Required for output: "export" (static generation at build time).
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const catalog = getCatalog();
  const routes: MetadataRoute.Sitemap = catalog.routes.map((route) => ({
    url: absoluteUrl(`/trails/${route.slug}`),
    lastModified: new Date(route.updatedAt),
    changeFrequency: "monthly",
    priority: route.slug === "gr11" ? 0.9 : 0.8,
  }));

  const newest = catalog.routes.reduce(
    (latest, route) => (route.updatedAt > latest ? route.updatedAt : latest),
    catalog.routes[0]?.updatedAt ?? catalog.generatedAt,
  );

  return [
    {
      url: absoluteUrl("/"),
      lastModified: new Date(newest),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...routes,
    {
      url: absoluteUrl("/about"),
      lastModified: new Date(newest),
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: absoluteUrl("/privacy"),
      lastModified: new Date(newest),
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];
}
