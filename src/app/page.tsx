import type { Metadata } from "next";
import Link from "next/link";
import AtlasApp from "@/components/AtlasApp";
import { formatKm, formatSigned } from "@/lib/format";
import { getCatalog } from "@/lib/server-data";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl("/") },
};

export default function Home() {
  const catalog = getCatalog();

  const continents = new Map<string, typeof catalog.routes>();
  for (const route of catalog.routes) {
    const list = continents.get(route.continent) ?? [];
    list.push(route);
    continents.set(route.continent, list);
  }

  return (
    <>
      <AtlasApp catalog={catalog} />

      {/* Visible, crawlable index of every documented trail. The interactive
          atlas fills the first viewport, so this section sits below the map. */}
      <section
        id="trail-index"
        aria-labelledby="all-trails-heading"
        className="border-t border-line bg-paper px-4 py-14 text-ink sm:px-6"
      >
        <div className="mx-auto max-w-5xl">
          <p className="ta-eyebrow">Trail index</p>
          <h2
            id="all-trails-heading"
            className="mt-2 font-serif text-[34px] leading-tight tracking-[-0.015em] sm:text-[42px]"
          >
            All {catalog.routes.length} trails in <span className="italic">Trail Atlas</span>
          </h2>
          <p className="mt-3 max-w-[62ch] text-[14px] leading-relaxed text-muted">
            Every documented route has its own page with a stage table, elevation profile, regional
            breakdown, official links and sources. Pick a trail to open it in the interactive atlas.
          </p>

          {Array.from(continents.entries()).map(([continent, routes]) => (
            <div key={continent} className="mt-10">
              <h3 className="text-[11px] font-medium tracking-[0.1em] text-faint uppercase">
                {continent}
              </h3>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {routes.map((route) => (
                  <li key={route.slug}>
                    <Link
                      href={`/trails/${route.slug}`}
                      className="group flex h-full flex-col rounded-lg border border-line bg-card p-4 transition hover:border-ink hover:bg-elevated"
                    >
                      <span className="text-[10.5px] font-medium tracking-[0.09em] text-faint uppercase">
                        {route.countries.join(", ")}
                      </span>
                      <span className="mt-1.5 font-serif text-[21px] leading-tight text-ink">
                        {route.name}
                      </span>
                      <span className="mt-2 text-[12px] text-muted">
                        {formatKm(route.distanceM)} · {formatSigned(route.ascentM)}
                        {route.stageCount > 0 ? ` · ${route.stageCount} stages` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-6 text-[12.5px] text-muted">
            <Link href="/about" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              About Trail Atlas, sources and methodology
            </Link>
            <Link href="/privacy" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Privacy and contact
            </Link>
            <span className="text-faint">
              Maps and data: © OpenStreetMap contributors · EU-DEM · SRTM
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
