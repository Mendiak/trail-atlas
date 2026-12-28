import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDuration, formatKm, formatSigned } from "@/lib/format";
import { getCatalog, getRouteData } from "@/lib/server-data";
import { absoluteUrl, clip, SITE_NAME, SITE_URL } from "@/lib/site";
import type { RouteSummary } from "@/lib/types";

type Params = { slug: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return getCatalog().routes.map((route) => ({ slug: route.slug }));
}

function findRoute(slug: string): RouteSummary | undefined {
  return getCatalog().routes.find((route) => route.slug === slug);
}

function metaDescription(route: RouteSummary): string {
  const facts = `${formatKm(route.distanceM)} · ${formatSigned(route.ascentM)} ascent · ${route.countries.join(", ")}`;
  return clip(`${route.description} ${facts}.`, 158);
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const route = findRoute(slug);
  if (!route) return {};
  const description = metaDescription(route);
  const path = `/trails/${slug}`;
  const image = {
    url: `/og/trails/${slug}.png`,
    width: 1200,
    height: 630,
    alt: `${route.name} - Trail Atlas`,
  };
  return {
    title: route.name,
    description,
    alternates: { canonical: absoluteUrl(path) },
    openGraph: {
      title: `${route.name} · ${SITE_NAME}`,
      description,
      url: path,
      siteName: SITE_NAME,
      type: "article",
      locale: "en_US",
      modifiedTime: route.updatedAt,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: `${route.name} · ${SITE_NAME}`,
      description,
      images: [image.url],
    },
  };
}

const LINK_KIND_LABEL: Record<string, string> = {
  official: "Official",
  wikipedia: "Wikipedia",
  guide: "Guide",
  osm: "OSM",
  reference: "Reference",
};

const THRESHOLD_KEYS = ["1000", "1500", "2000", "2500", "3000", "3500", "4000", "4500"];

export default async function TrailPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const catalog = getCatalog();
  const route = catalog.routes.find((r) => r.slug === slug);
  const data = getRouteData(slug);
  if (!route || !data) notFound();

  const pageUrl = absoluteUrl(`/trails/${slug}`);
  const related = catalog.routes.filter((r) => r.slug !== slug);
  const stages = data.stages ?? [];
  const variants = data.variants ?? [];
  const elevationRows = THRESHOLD_KEYS.filter((key) => key in route.stats.aboveThresholdPct).map((key) => ({
    threshold: key,
    pct: route.stats.aboveThresholdPct[key],
  }));
  const highPoint = route.highestPoint;

  const firstPublished = route.sources.reduce(
    (earliest, source) => (source.accessed < earliest ? source.accessed : earliest),
    route.lastVerified,
  );

  const trailPlace = {
    "@type": "TouristAttraction",
    "@id": `${pageUrl}#place`,
    name: route.name,
    description: route.description,
    url: pageUrl,
    geo: {
      "@type": "GeoCoordinates",
      latitude: highPoint.lat,
      longitude: highPoint.lon,
      elevation: `${highPoint.elevationM} m`,
    },
    containedInPlace: route.countries.map((country) => ({ "@type": "Country", name: country })),
    touristType: "Hiking",
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${route.name} · ${SITE_NAME}`,
        description: route.description,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        about: { "@id": `${pageUrl}#place` },
        primaryImageOfPage: { "@id": `${pageUrl}#primaryimage` },
      },
      {
        "@type": "ImageObject",
        "@id": `${pageUrl}#primaryimage`,
        url: absoluteUrl(`/og/trails/${slug}.png`),
        width: 1200,
        height: 630,
        caption: `${route.name} - Trail Atlas`,
      },
      {
        "@type": "Article",
        "@id": `${pageUrl}#article`,
        headline: route.name,
        description: route.description,
        datePublished: new Date(`${firstPublished}T00:00:00.000Z`).toISOString(),
        dateModified: route.updatedAt,
        inLanguage: "en",
        mainEntityOfPage: { "@id": `${pageUrl}#webpage` },
        author: {
          "@type": "Person",
          name: "Mikel Aramendia",
          url: "https://mendiak.github.io/portfolio/",
        },
        publisher: { "@id": `${SITE_URL}/#organization` },
        about: { "@id": `${pageUrl}#place` },
        image: { "@id": `${pageUrl}#primaryimage` },
      },
      trailPlace,
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Trail Atlas", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: route.name, item: pageUrl },
        ],
      },
    ],
  };

  return (
    <div className="min-h-dvh bg-paper font-sans text-ink antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 text-ink" title="Trail Atlas - home">
            <svg width="24" height="24" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M2.2 16L7.6 6.4l2.7 4.8 2-3.4L17.8 16H2.2Z" />
            </svg>
            <span className="font-serif text-[22px] leading-none tracking-[-0.01em]">
              Trail <span className="italic">Atlas</span>
            </span>
          </Link>
          <nav aria-label="Site" className="flex items-center gap-1 text-[12px] font-medium">
            <Link href="/" className="rounded-md px-2.5 py-1.5 text-muted transition hover:bg-wash hover:text-ink">
              All trails
            </Link>
            <Link href="/about" className="rounded-md px-2.5 py-1.5 text-muted transition hover:bg-wash hover:text-ink">
              About
            </Link>
            <Link href={`/?route=${slug}`} className="ta-btn-primary ml-1 h-8 px-3 text-[12px]">
              Open interactive map
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <nav aria-label="Breadcrumb" className="pt-6 text-[12px] text-faint">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
                Trail Atlas
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-muted">
              {route.name}
            </li>
          </ol>
        </nav>

        <article>
          <header className="pt-5">
            <p className="ta-eyebrow">
              {route.type === "long-distance" ? "Long-distance trail" : route.type} · {route.continent}
            </p>
            <h1 className="mt-2 font-serif text-[42px] leading-[1.02] tracking-[-0.015em] text-ink sm:text-[56px]">
              {route.name}
            </h1>
            <p className="mt-3 text-[13px] text-faint">
              {route.countries.join(", ")}
              {route.direction ? ` · ${route.direction}` : ""}
            </p>
            <p className="mt-4 max-w-[68ch] text-[16px] leading-[1.65] text-muted">{route.description}</p>
            {route.countryNote && (
              <p className="mt-2 max-w-[68ch] text-[13px] leading-relaxed text-faint">{route.countryNote}</p>
            )}
            {route.altNames.length > 0 && (
              <p className="mt-3 text-[12px] text-faint">
                Also known as: {route.altNames.join(", ")}
              </p>
            )}
          </header>

          {/* Headline figures */}
          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
            {[
              { label: "Distance", value: formatKm(route.distanceM), sub: route.stageCount > 0 ? `${route.stageCount} stages` : "calculated" },
              { label: "Ascent", value: formatSigned(route.ascentM), sub: `descent ${formatSigned(route.descentM, "−")}` },
              { label: "High point", value: `${route.maxElevationM.toLocaleString("en-US")} m`, sub: highPoint.stage != null ? `stage ${highPoint.stage}` : "on route" },
              { label: "Low point", value: `${route.minElevationM.toLocaleString("en-US")} m`, sub: `average ${route.avgElevationM.toLocaleString("en-US")} m` },
            ].map((item) => (
              <div key={item.label} className="bg-card px-4 py-3.5">
                <dt className="text-[10.5px] font-medium tracking-[0.09em] text-faint uppercase">{item.label}</dt>
                <dd className="mt-1.5 text-[22px] leading-none font-semibold tracking-[-0.02em] whitespace-nowrap text-ink tabular-nums">
                  {item.value}
                </dd>
                <dd className="mt-1.5 text-[11px] text-faint">{item.sub}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-4 rounded-lg border border-line bg-wash px-4 py-3 text-[12.5px] leading-relaxed text-muted">
            {route.valueNote}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href={`/?route=${slug}`} className="ta-btn-primary h-10 px-4">
              Open in the interactive atlas
            </Link>
            <span className="text-[12px] text-faint">
              Map, elevation profile, stage explorer, layers and GPX download.
            </span>
          </div>

          {/* Stages */}
          {stages.length > 0 && (
            <section className="mt-12" aria-labelledby="stages-heading">
              <h2 id="stages-heading" className="font-serif text-[30px] leading-tight tracking-[-0.01em] text-ink">
                Stages
              </h2>
              <p className="mt-1.5 max-w-[70ch] text-[13.5px] leading-relaxed text-muted">
                {route.stageNumberingNote ||
                  `${stages.length} stages in the atlas direction, with calculated distance, ascent, descent and estimated walking time.`}
              </p>
              <div className="mt-4 overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[720px] border-collapse text-left text-[12.5px]">
                  <thead className="bg-wash text-[10.5px] tracking-[0.08em] text-faint uppercase">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-medium">#</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Stage</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Distance</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Ascent</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Descent</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">High point</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Est. time</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Difficulty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/80 bg-card">
                    {stages.map((stage) => (
                      <tr key={stage.id} className="align-top">
                        <td className="px-3 py-2.5 tabular-nums text-faint">{stage.number}</td>
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-ink">{stage.name}</span>
                          <span className="mt-0.5 block text-[11px] text-faint">
                            {stage.officialCode ? `${stage.officialCode} · ` : ""}
                            {stage.regionLabel}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">{formatKm(stage.distanceM)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">{formatSigned(stage.ascentM)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">{formatSigned(stage.descentM, "−")}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                          {stage.maxElevationM.toLocaleString("en-US")} m
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums text-ink">
                          {formatDuration(stage.estimatedMinutes)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="whitespace-nowrap text-ink">{stage.difficulty.label}</span>
                          <span className="mt-0.5 block text-[11px] text-faint">
                            {stage.difficulty.level}/5 · {stage.difficulty.basis}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
                Distances and elevation figures are calculated from OpenStreetMap geometry and public elevation models;
                walking times follow Naismith&apos;s rule and difficulty is derived from distance and ascent. Treat them
                as planning estimates, not official federation values.
              </p>
            </section>
          )}

          {/* Regions & elevation */}
          <div className="mt-12 grid gap-8 md:grid-cols-2">
            <section aria-labelledby="regions-heading">
              <h2 id="regions-heading" className="font-serif text-[26px] leading-tight tracking-[-0.01em] text-ink">
                Regions crossed
              </h2>
              {route.stats.byRegion.length > 0 ? (
                <table className="mt-3 w-full border-collapse text-left text-[13px]">
                  <thead className="text-[10.5px] tracking-[0.08em] text-faint uppercase">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2 font-medium">Region</th>
                      <th scope="col" className="py-2 text-right font-medium">Distance</th>
                      <th scope="col" className="py-2 text-right font-medium">Ascent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {route.stats.byRegion.map((region) => (
                      <tr key={region.region}>
                        <td className="py-2 text-ink">{region.label}</td>
                        <td className="py-2 text-right tabular-nums text-ink">{formatKm(region.distanceM)}</td>
                        <td className="py-2 text-right tabular-nums text-ink">{formatSigned(region.ascentM)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{route.regions.join(" · ")}</p>
              )}
            </section>

            <section aria-labelledby="elevation-heading">
              <h2 id="elevation-heading" className="font-serif text-[26px] leading-tight tracking-[-0.01em] text-ink">
                Elevation profile
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                The route runs between <strong className="font-medium text-ink">{route.minElevationM.toLocaleString("en-US")} m</strong>{" "}
                and <strong className="font-medium text-ink">{route.maxElevationM.toLocaleString("en-US")} m</strong>, averaging{" "}
                {route.avgElevationM.toLocaleString("en-US")} m, with a total ascent of{" "}
                {route.ascentM.toLocaleString("en-US")} m across {formatKm(route.distanceM)}.
              </p>
              {elevationRows.length > 0 && (
                <>
                  <p className="mt-3 text-[11px] text-faint">
                    Share of the route at or above each elevation ({route.stats.thresholdNote}):
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {elevationRows.map((row) => (
                      <li key={row.threshold} className="flex items-center gap-3 text-[12.5px] text-ink">
                        <span className="w-20 shrink-0 tabular-nums text-muted">≥ {Number(row.threshold).toLocaleString("en-US")} m</span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
                          <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.min(100, row.pct)}%` }} />
                        </span>
                        <span className="w-12 shrink-0 text-right tabular-nums text-ink">{row.pct.toFixed(1)}%</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {/* Variants */}
          {variants.length > 0 && (
            <section className="mt-12" aria-labelledby="variants-heading">
              <h2 id="variants-heading" className="font-serif text-[26px] leading-tight tracking-[-0.01em] text-ink">
                Alternative routes and variants
              </h2>
              <ul className="mt-3 divide-y divide-line/70 rounded-lg border border-line bg-card">
                {variants.map((variant) => (
                  <li key={variant.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-[13.5px] font-medium text-ink">{variant.name}</span>
                    <span className="text-[12px] text-faint">
                      {variant.from && variant.to ? `${variant.from} → ${variant.to} · ` : ""}
                      {formatKm(variant.lengthM)} by geometry
                      {variant.uncoveredLengthM > 100
                        ? ` (+${formatKm(variant.uncoveredLengthM, 0)} unmapped segments)`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Official links & sources */}
          <div className="mt-12 grid gap-8 md:grid-cols-2">
            {route.links.length > 0 && (
              <section aria-labelledby="links-heading">
                <h2 id="links-heading" className="font-serif text-[26px] leading-tight tracking-[-0.01em] text-ink">
                  Official and reference links
                </h2>
                <ul className="mt-3 divide-y divide-line/70 rounded-lg border border-line bg-card">
                  {route.links.map((link) => (
                    <li key={link.url} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="w-[62px] shrink-0 rounded border border-line px-1 py-0.5 text-center text-[10px] font-medium tracking-[0.04em] text-faint uppercase">
                        {LINK_KIND_LABEL[link.kind] ?? link.kind}
                      </span>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 flex-1 truncate text-[13px] text-ink underline decoration-line-strong underline-offset-[3px] hover:decoration-ink"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="sources-heading">
              <h2 id="sources-heading" className="font-serif text-[26px] leading-tight tracking-[-0.01em] text-ink">
                Sources and method
              </h2>
              <ul className="mt-3 space-y-3 text-[13px] leading-relaxed">
                {route.sources.map((source) => (
                  <li key={source.url} className="rounded-lg border border-line bg-card px-4 py-3">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-ink underline decoration-line-strong underline-offset-[3px] hover:decoration-ink"
                    >
                      {source.name}
                    </a>
                    <span className="mt-1 block text-[11.5px] text-faint">
                      Licence: {source.license} · accessed {source.accessed}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
                Data last verified {route.lastVerified}. See the{" "}
                <Link href="/about" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
                  methodology and sources
                </Link>{" "}
                for how distances, elevation and difficulty are calculated.
              </p>
            </section>
          </div>

          {/* Related trails */}
          <section className="mt-14 border-t border-line pt-8" aria-labelledby="related-heading">
            <h2 id="related-heading" className="font-serif text-[26px] leading-tight tracking-[-0.01em] text-ink">
              More trails in the atlas
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((other) => (
                <li key={other.slug}>
                  <Link
                    href={`/trails/${other.slug}`}
                    className="group block h-full rounded-lg border border-line bg-card p-4 transition hover:border-ink hover:bg-elevated"
                  >
                    <span className="text-[10.5px] font-medium tracking-[0.09em] text-faint uppercase">
                      {other.continent} · {other.countries.join(", ")}
                    </span>
                    <span className="mt-1.5 block font-serif text-[21px] leading-tight text-ink">{other.name}</span>
                    <span className="mt-2 block text-[12px] text-muted">
                      {formatKm(other.distanceM)} · {formatSigned(other.ascentM)}
                      {other.stageCount > 0 ? ` · ${other.stageCount} stages` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </main>

      <footer className="border-t border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 text-[11.5px] leading-relaxed text-faint sm:px-6">
          <p>
            Route geometry © OpenStreetMap contributors (ODbL) · elevations from EU-DEM and SRTM via OpenTopoData ·
            basemap © OpenFreeMap · terrain © Mapzen / AWS. All distances, climbs and profiles are calculated
            estimates, not official figures.
          </p>
          <p>
            Built by{" "}
            <a
              href="https://mendiak.github.io/portfolio/"
              target="_blank"
              rel="noreferrer"
              className="underline decoration-line-strong underline-offset-2 hover:text-ink"
            >
              Mikel Aramendia
            </a>
            {" · "}
            <Link href="/" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Interactive atlas
            </Link>
            {" · "}
            <Link href="/about" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              About &amp; methodology
            </Link>
            {" · "}
            <Link href="/privacy" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Privacy &amp; contact
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
