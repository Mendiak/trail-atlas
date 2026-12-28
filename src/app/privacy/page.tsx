import type { Metadata } from "next";
import Link from "next/link";
import ConsentResetButton from "@/components/ConsentResetButton";
import { getCatalog } from "@/lib/server-data";
import { absoluteUrl, SITE_URL } from "@/lib/site";

const title = "Privacy and contact";
const description =
  "What Trail Atlas measures, which cookies it uses, how to change your analytics consent, and how to get in touch about the project.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: absoluteUrl("/privacy") },
  openGraph: {
    title: `${title} · Trail Atlas`,
    description,
    url: absoluteUrl("/privacy"),
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Trail Atlas - privacy and contact" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${title} · Trail Atlas`,
    description,
    images: ["/og-image.png"],
  },
};

export default function PrivacyPage() {
  const catalog = getCatalog();
  const newest = catalog.routes.reduce(
    (latest, route) => (route.updatedAt > latest ? route.updatedAt : latest),
    catalog.routes[0]?.updatedAt ?? catalog.generatedAt,
  );
  const lastUpdated = new Date(newest).toISOString().slice(0, 10);
  const pageUrl = absoluteUrl("/privacy");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${title} · Trail Atlas`,
        description,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Trail Atlas", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Privacy and contact", item: pageUrl },
        ],
      },
    ],
  };

  return (
    <div className="min-h-dvh bg-paper font-sans text-ink antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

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
            <Link href="/about" className="rounded-md px-2.5 py-1.5 text-muted transition hover:bg-wash hover:text-ink">
              About
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <p className="ta-eyebrow">Trail Atlas</p>
        <h1 className="mt-2 font-serif text-[42px] leading-[1.03] tracking-[-0.015em] text-ink sm:text-[52px]">
          Privacy and contact
        </h1>
        <p className="mt-4 text-[16px] leading-[1.65] text-muted">
          Trail Atlas is an independent, open-data project with no accounts, no advertising and no
          sponsored content. This page explains what limited data the site processes and how to
          reach its author.
        </p>

        <section className="mt-10" aria-labelledby="analytics">
          <h2 id="analytics" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Analytics and cookies
          </h2>
          <div className="mt-3 space-y-3 text-[14px] leading-[1.7] text-muted">
            <p>
              <strong className="font-medium text-ink">Nothing is collected unless you accept.</strong>{" "}
              The analytics banner appears on your first visit. If you decline, no Google Analytics
              script is loaded and no analytics cookies are set.
            </p>
            <p>
              If you accept, Trail Atlas loads Google Analytics 4 (measurement ID{" "}
              <code className="rounded bg-wash px-1 py-0.5 text-[12.5px] text-ink">G-H87B42BTCT</code>)
              to understand which trails and pages are useful. Google Analytics sets first-party
              cookies such as <code className="rounded bg-wash px-1 py-0.5 text-[12.5px] text-ink">_ga</code>{" "}
              and <code className="rounded bg-wash px-1 py-0.5 text-[12.5px] text-ink">_ga_*</code>,
              and processes your IP address, device information and pages visited on Google&apos;s
              infrastructure. The data is used only in aggregate to improve the atlas, is not sold
              and is not used for advertising.
            </p>
            <p>
              Your choice is stored locally in your browser under{" "}
              <code className="rounded bg-wash px-1 py-0.5 text-[12.5px] text-ink">ta-analytics-consent</code>{" "}
              so the banner is not shown again. You can change your mind at any time with the button
              below, or by clearing site data in your browser.
            </p>
            <div className="pt-1">
              <ConsentResetButton />
            </div>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="hosting">
          <h2 id="hosting" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Hosting and external services
          </h2>
          <div className="mt-3 space-y-3 text-[14px] leading-[1.7] text-muted">
            <p>
              The site is hosted as a static export on Vercel, which processes basic technical logs
              (such as IP address, user agent and requested URL) to deliver the site and protect it
              from abuse. The interactive map loads basemap tiles from OpenFreeMap, OpenStreetMap
              data and terrain tiles from Mapzen / AWS; those requests are made directly by your
              browser and are subject to their own privacy policies.
            </p>
            <p>
              Trail Atlas does not use advertising networks, social embeds, tracking pixels or
              cross-site profiling.
            </p>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="rights">
          <h2 id="rights" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Your rights
          </h2>
          <p className="mt-3 text-[14px] leading-[1.7] text-muted">
            Depending on where you live, you may have the right to access, correct, erase or object
            to the processing of your personal data, and to withdraw consent at any time. Because
            Trail Atlas has no user accounts, the simplest way to limit analytics is to decline or
            reset consent above. For any other request, use the contact details below.
          </p>
        </section>

        <section className="mt-10" aria-labelledby="contact">
          <h2 id="contact" className="font-serif text-[28px] leading-tight tracking-[-0.01em] text-ink">
            Contact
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
            . For corrections, data issues or questions, open an issue or get in touch through:
          </p>
          <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-muted">
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">GitHub:</strong>{" "}
              <a
                href="https://github.com/Mendiak/trail-atlas/issues"
                target="_blank"
                rel="noreferrer"
                className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
              >
                github.com/Mendiak/trail-atlas/issues
              </a>
            </li>
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">Portfolio:</strong>{" "}
              <a
                href="https://mendiak.github.io/portfolio/"
                target="_blank"
                rel="noreferrer"
                className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
              >
                mendiak.github.io/portfolio
              </a>
            </li>
            <li className="rounded-lg border border-line bg-card px-4 py-3">
              <strong className="font-medium text-ink">Support the project:</strong>{" "}
              <a
                href="https://buymeacoffee.com/mendiak"
                target="_blank"
                rel="noreferrer"
                className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
              >
                buymeacoffee.com/mendiak
              </a>
            </li>
          </ul>
          <p className="mt-4 text-[12px] text-faint">Data last updated {lastUpdated}.</p>
        </section>
      </main>

      <footer className="border-t border-line bg-card">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-6 text-[11.5px] text-faint sm:px-6">
          <p>
            <Link href="/" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Trail Atlas
            </Link>{" "}
            - interactive atlas of long-distance trails.{" "}
            <Link href="/about" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              About &amp; methodology
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
