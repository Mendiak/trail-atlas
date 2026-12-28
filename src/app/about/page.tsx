import type { Metadata } from "next";
import Link from "next/link";
import { getCatalog } from "@/lib/server-data";
import { absoluteUrl, SITE_URL } from "@/lib/site";

const title = "About Trail Atlas: methodology and sources";
const description =
  "How Trail Atlas calculates trail distances, elevation profiles and stage difficulty, which open data sources and licences it uses, and who builds it.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: absoluteUrl("/about") },
  openGraph: {
    title: `${title} · Trail Atlas`,
    description,
    url: absoluteUrl("/about"),
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Trail Atlas - methodology and sources" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${title} · Trail Atlas`,
    description,
    images: ["/og-image.png"],
  },
};

export default function AboutPage() {
  const catalog = getCatalog();
  const newest = catalog.routes.reduce(
    (latest, route) => (route.updatedAt > latest ? route.updatedAt : latest),
    catalog.routes[0]?.updatedAt ?? catalog.generatedAt,
  );
  const lastUpdated = new Date(newest).toISOString().slice(0, 10);
  const pageUrl = absoluteUrl("/about");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: "About Trail Atlas: methodology and sources",
        description,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        mainEntity: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Trail Atlas", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "About", item: pageUrl },
        ],
      },
    ],
  };

  return (
    <div className="min-h-dvh bg-paper font-sans text-ink antialiased">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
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
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <p className="ta-eyebrow">About Trail Atlas</p>
        <h1 className="mt-2 font-serif text-[42px] leading-[1.03] tracking-[-0.015em] text-ink sm:text-[52px]">
          About Trail Atlas: methodology and sources
        </h1>
        <p className="mt-4 text-[16px] leading-[1.65] text-muted">
          Trail Atlas is an independent, open-data cartographic project: interactive maps, elevation profiles, stage
          breakdowns and calculated statistics for long-distance mountain routes. Every documented trail has its own
          page, and every figure can be traced back to its source.
        </p>

        <section className="mt-10" aria-labelledby="method">
          <h2 id="method" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            How the numbers are calculated
          </h2>
          <div className="mt-3 space-y-3 text-[14px] leading-[1.7] text-muted">
            <p>
              <strong className="font-medium text-ink">Route geometry and distance</strong> come from OpenStreetMap
              route relations (stage or section relations for the GR 11, Kungsleden, Walker&apos;s Haute Route, HRP,
              GR 10, Shikoku Henro, Great Divide Trail, Te Araroa, PCT and AT; main and variant relations for the other
              trails), stitched into a continuous line and measured in the atlas direction.
            </p>
            <p>
              <strong className="font-medium text-ink">Elevation, ascent and descent</strong> are sampled from public
              digital elevation models on a 100 m grid for short and medium routes and 200–250 m for the longest
              traverses, then smoothed over 500–750 m: EU-DEM v1.1 (25 m) for European routes and SRTM (90 m) elsewhere.
              Extrema and elevation distributions come from the same samples.
            </p>
            <p>
              <strong className="font-medium text-ink">Stage times and difficulty</strong> are estimates: walking time
              follows Naismith&apos;s rule from distance and ascent, and difficulty is derived from those two figures.
              They are planning aids, not official federation ratings.
            </p>
            <p>
              Distances, climbs and profiles are therefore <strong className="font-medium text-ink">calculated
              estimates</strong>, not official figures. Each trail page shows its own method note, sources and the
              date the data was last verified.
            </p>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="sources">
          <h2 id="sources" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Data sources and licences
          </h2>
          <ul className="mt-3 space-y-2.5 text-[13.5px] leading-relaxed text-muted">
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">OpenStreetMap</strong> - route geometry and points of interest,
              © OpenStreetMap contributors, licensed under the{" "}
              <a
                href="https://opendatacommons.org/licenses/odbl/"
                target="_blank"
                rel="noreferrer"
                className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
              >
                Open Database License (ODbL)
              </a>
              .
            </li>
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">EU-DEM v1.1</strong> - Copernicus Land Monitoring Service (EEA),
              accessed via OpenTopoData.
            </li>
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">SRTM</strong> - NASA / USGS, accessed via OpenTopoData.
            </li>
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">Basemap and terrain</strong> - OpenFreeMap / OpenMapTiles
              (OpenStreetMap data) and Mapzen / AWS Terrain Tiles.
            </li>
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">External links</strong> - official organisations, Wikipedia
              articles and OpenStreetMap relations belong to their respective owners and are provided for reference.
            </li>
          </ul>
        </section>

        <section className="mt-10" aria-labelledby="source-code">
          <h2 id="source-code" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Open source
          </h2>
          <p className="mt-3 text-[14px] leading-[1.7] text-muted">
            Trail Atlas is open source under the MIT License. The code, the data pipeline and the generated trail
            data live in a public repository; read the{" "}
            <a
              href="https://github.com/Mendiak/trail-atlas#readme"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
            >
              README
            </a>{" "}
            for an overview, or browse the{" "}
            <a
              href="https://github.com/Mendiak/trail-atlas"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
            >
              repository on GitHub
            </a>
            .
          </p>
        </section>

        <section className="mt-10" aria-labelledby="author">
          <h2 id="author" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Author and contact
          </h2>
          <p className="mt-3 text-[14px] leading-[1.7] text-muted">
            Trail Atlas is designed, built and maintained by{" "}
            <a
              href="https://mendiak.github.io/portfolio/"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
            >
              Mikel Aramendia
            </a>
            . It is an independent project with no advertising or sponsored content. You can support it via{" "}
            <a
              href="https://buymeacoffee.com/mendiak"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
            >
              Buy me a coffee
            </a>
            .
          </p>
          <p className="mt-3 text-[12px] text-faint">Data last updated {lastUpdated}.</p>
        </section>

        <section className="mt-10 border-t border-line pt-8" aria-labelledby="trails">
          <h2 id="trails" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Documented trails
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {catalog.routes.map((route) => (
              <li key={route.slug}>
                <Link
                  href={`/trails/${route.slug}`}
                  className="flex items-baseline justify-between gap-3 rounded-lg border border-line bg-card px-4 py-2.5 text-[13px] text-ink transition hover:border-ink hover:bg-elevated"
                >
                  <span className="font-medium">{route.name}</span>
                  <span className="shrink-0 text-[11.5px] text-faint">{route.countries.join(", ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-line bg-card">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-6 text-[11.5px] text-faint sm:px-6">
          <p>
            <Link href="/" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Trail Atlas
            </Link>{" "}
            - interactive atlas of long-distance trails.{" "}
            <Link href="/privacy" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Privacy &amp; contact
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
