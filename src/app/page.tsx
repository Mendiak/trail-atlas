import type { Metadata } from "next";
import Link from "next/link";
import AtlasApp from "@/components/AtlasApp";
import { getCatalog, getPreviews } from "@/lib/server-data";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function Home() {
  const catalog = getCatalog();
  const previews = getPreviews();

  return (
    <>
      <AtlasApp catalog={catalog} previews={previews} />

      {/* Crawlable index of every documented trail (visually hidden because the
          interactive atlas already exposes the same destinations). */}
      <nav aria-label="All trails" className="sr-only">
        <h2>All trails in Trail Atlas</h2>
        <ul>
          {catalog.routes.map((route) => (
            <li key={route.slug}>
              <Link href={`/trails/${route.slug}`}>
                {route.name} — {route.countries.join(", ")}
              </Link>
            </li>
          ))}
        </ul>
        <p>
          <Link href="/about">About Trail Atlas, sources and methodology</Link>
        </p>
      </nav>
    </>
  );
}
