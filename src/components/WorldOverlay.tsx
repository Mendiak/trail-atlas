"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Catalog, PlannedRoute, RouteSummary } from "@/lib/types";
import { formatKm } from "@/lib/format";
import { IconArrowRight, IconChevronLeft, IconExternal, IconPin, IconSearch } from "./Icons";

function unique(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

const DISTANCE_BUCKETS = [
  { id: "all", label: "Any distance", test: () => true },
  { id: "lt100", label: "Under 100 km", test: (m: number) => m < 100_000 },
  { id: "100-500", label: "100 - 500 km", test: (m: number) => m >= 100_000 && m < 500_000 },
  { id: "500-1000", label: "500 - 1,000 km", test: (m: number) => m >= 500_000 && m < 1_000_000 },
  { id: "gt1000", label: "Over 1,000 km", test: (m: number) => m >= 1_000_000 },
];

function matchesQuery(q: string, parts: string[]): boolean {
  if (!q) return true;
  const hay = parts.join(" ").toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

function routeTitle(route: RouteSummary): string {
  return route.name.startsWith(`${route.shortName} · `) ? route.name.slice(route.shortName.length + 3) : route.name;
}

export default function WorldOverlay({
  catalog,
  onEnterRoute,
  onShowFeatured,
  loadingSlug,
}: {
  catalog: Catalog;
  onEnterRoute: (slug: string) => void;
  onShowFeatured: () => void;
  loadingSlug?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [continent, setContinent] = useState("all");
  const [country, setCountry] = useState("all");
  const [type, setType] = useState("all");
  const [distance, setDistance] = useState("all");

  const continents = useMemo(() => unique(catalog.routes.map((r) => r.continent)), [catalog]);
  const countries = useMemo(() => unique(catalog.routes.flatMap((r) => r.countries)), [catalog]);
  const types = useMemo(() => unique(catalog.routes.map((r) => r.type)), [catalog]);
  const hasDetails = (catalog.planned?.length ?? 0) > 0;

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const bucket = DISTANCE_BUCKETS.find((b) => b.id === distance) ?? DISTANCE_BUCKETS[0];
    return catalog.routes.filter((r) => {
      if (continent !== "all" && r.continent !== continent) return false;
      if (country !== "all" && !r.countries.includes(country)) return false;
      if (type !== "all" && r.type !== type) return false;
      if (!bucket.test(r.distanceM)) return false;
      return matchesQuery(q, [r.name, r.shortName, ...r.altNames, r.description, ...r.regions, ...r.countries]);
    });
  }, [catalog, continent, country, type, distance, q]);

  const plannedResults = useMemo(() => {
    if (!catalog.planned) return [];
    return catalog.planned.filter((p) => {
      if (continent !== "all" && p.continent !== continent) return false;
      if (country !== "all" && !p.countries.includes(country)) return false;
      if (type !== "all" && type !== "long-distance") return false;
      const bucket = DISTANCE_BUCKETS.find((b) => b.id === distance) ?? DISTANCE_BUCKETS[0];
      if (!bucket.test(p.lengthKm * 1000)) return false;
      return matchesQuery(q, [p.name, p.shortName, p.blurb, p.continent, ...p.countries]);
    });
  }, [catalog, continent, country, type, distance, q]);

  const hasFilters = q !== "" || continent !== "all" || country !== "all" || type !== "all" || distance !== "all";

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div className="ta-scroll pointer-events-auto absolute top-[62px] right-3 left-3 max-h-[calc(100%-78px)] overflow-y-auto rounded-lg border border-line bg-card sm:top-[88px] sm:left-8 sm:max-h-[calc(100%-116px)] sm:w-[452px]">
        <div className="px-5 pt-6 pb-5 sm:px-7 sm:pt-8 sm:pb-6">
          <button
            type="button"
            onClick={onShowFeatured}
            className="-mt-1 mb-4 inline-flex items-center gap-1 rounded text-[11px] font-medium tracking-[0.1em] text-muted uppercase transition hover:text-ink"
          >
            <IconChevronLeft size={13} />
            Featured trail
          </button>
          <p className="ta-eyebrow">A cartographic atlas of long-distance trails</p>
          <h2 className="mt-3 font-serif text-[40px] leading-[0.98] tracking-[-0.015em] text-ink sm:text-[50px]">
            One world.
            <br />
            Hundreds of trails.
            <br />
            <span className="italic">One atlas.</span>
          </h2>
          <p className="mt-4 max-w-[42ch] text-[14px] leading-[1.65] text-muted">
            Maps, elevation profiles, statistics and source links for the world&apos;s great mountain routes - from
            the Pyrenees and the Alps to the Himalaya, Iceland, Lapland and the Australian Alps.
          </p>

          {/* Search */}
          <div className="relative mt-5">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search trails, regions or countries…"
              aria-label="Search trails"
              className="h-10 w-full rounded-md border border-line-strong bg-elevated pr-4 pl-10 text-[13px] text-ink placeholder:text-faint focus:border-ink focus:outline-none"
            />
          </div>

          {/* Filters */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <FilterSelect label="Continent" value={continent} onChange={setContinent} options={continents.map((c) => ({ value: c, label: c }))} allLabel="All continents" />
            <FilterSelect label="Country" value={country} onChange={setCountry} options={countries.map((c) => ({ value: c, label: c }))} allLabel="All countries" />
            <FilterSelect label="Route type" value={type} onChange={setType} options={types.map((t) => ({ value: t, label: t === "long-distance" ? "Long-distance trail" : t }))} allLabel="All types" />
            <FilterSelect label="Distance" value={distance} onChange={setDistance} options={DISTANCE_BUCKETS.slice(1).map((b) => ({ value: b.id, label: b.label }))} allLabel="Any distance" />
          </div>

          {/* Results */}
          <div className="mt-5 flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-[0.11em] text-faint uppercase">
              Documented routes · {results.length}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setContinent("all");
                  setCountry("all");
                  setType("all");
                  setDistance("all");
                }}
                className="text-[11px] font-medium text-muted underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="mt-2.5 space-y-2.5">
            {results.map((r) => (
              <RouteCard key={r.id} route={r} onEnter={onEnterRoute} loading={loadingSlug === r.slug} />
            ))}
            {results.length === 0 && (
              <div className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-center">
                <p className="font-serif text-[19px] text-ink">No mapped trail matches those filters.</p>
                <p className="mx-auto mt-1.5 max-w-[34ch] text-[12px] leading-relaxed text-muted">
                  {hasDetails
                    ? "Try clearing the filters - a few more iconic routes are referenced further down."
                    : "Try clearing the filters or the search text."}
                </p>
              </div>
            )}
          </div>

          {/* Planned / referenced trails */}
          {hasDetails && plannedResults.length > 0 && (
            <section className="mt-6 border-t border-line pt-4">
              <div className="flex items-baseline justify-between">
                <p className="ta-eyebrow">On the atlas roadmap</p>
                <span className="text-[11px] text-faint">content &amp; links</span>
              </div>
              <ul className="mt-2 divide-y divide-line">
                {plannedResults.map((p) => (
                  <PlannedRow key={p.name} p={p} />
                ))}
              </ul>
            </section>
          )}

          <p className="mt-5 border-t border-line pt-3 text-[11px] leading-relaxed text-faint">
            Route geometry © OpenStreetMap contributors (ODbL) · elevations from EU-DEM 25 m and SRTM 90 m via
            OpenTopoData · basemap © OpenFreeMap · terrain © Mapzen / AWS. All distances, climbs and profiles are
            calculated estimates, not official figures.
          </p>
          <p className="mt-2 text-[10.5px] text-faint">
            Made by{" "}
            <a
              href="https://mendiak.github.io/portfolio/"
              target="_blank"
              rel="noreferrer"
              className="underline decoration-line-strong underline-offset-2 hover:text-ink"
            >
              Mikel Aramendia
            </a>
            {" · "}
            <a
              href="https://buymeacoffee.com/mendiak"
              target="_blank"
              rel="noreferrer"
              className="underline decoration-line-strong underline-offset-2 hover:text-ink"
            >
              Buy me a coffee
            </a>
          </p>
        </div>
      </div>

      {/* The route cards are the single, clear call to action: no duplicate hint. */}
    </div>
  );
}

function PlannedRow({ p }: { p: PlannedRoute }) {
  return (
    <li className="py-2.5 first:pt-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12.5px] leading-snug font-medium text-ink">{p.name}</span>
        <span className="shrink-0 text-[11px] text-faint tabular-nums">
          {p.continent} · {p.countries.join(" / ")} · ~{p.lengthKm.toLocaleString("en-US")} km
        </span>
      </div>
      <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{p.blurb}</p>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {p.links.map((l) => (
          <a
            key={l.url}
            href={l.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-ink underline decoration-line-strong underline-offset-[3px] transition hover:decoration-ink"
          >
            {l.kind === "official" ? "Official" : l.kind === "wikipedia" ? "Wikipedia" : l.label}
            <IconExternal size={11} className="text-faint" />
          </a>
        ))}
      </div>
    </li>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  allLabel: string;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full cursor-pointer appearance-none truncate rounded-md border border-line-strong bg-elevated pr-7 pl-2.5 text-[11.5px] text-ink focus:border-ink focus:outline-none"
      >
        <option value="all">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg width="11" height="11" viewBox="0 0 12 12" className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-faint" aria-hidden>
        <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}

function RouteCard({ route, onEnter, loading }: { route: RouteSummary; onEnter: (slug: string) => void; loading?: boolean }) {
  return (
    <Link
      href={`/trails/${route.slug}`}
      onClick={(e) => {
        if (loading) {
          e.preventDefault();
          return;
        }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onEnter(route.slug);
      }}
      aria-disabled={loading || undefined}
      className={`group block w-full rounded-lg border border-line bg-card p-4 text-left transition hover:border-ink hover:bg-elevated ${
        loading ? "pointer-events-none opacity-70" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="rounded bg-trail px-2 py-0.5 font-serif text-[13px] leading-[1.35] tracking-wide text-on-ink">
              {route.shortName}
            </span>
            <span className="text-[11px] font-medium tracking-[0.1em] text-faint uppercase">
              {route.continent} · {route.countries.join(" · ")}
            </span>
          </div>
          <h2 className="mt-2 font-serif text-[24px] leading-[1.05] text-ink">{routeTitle(route)}</h2>
        </div>
        <span className="mt-1 shrink-0 text-[11px] font-medium tracking-[0.06em] text-muted uppercase group-hover:text-ink">
          {loading ? "Opening…" : "Open route"} <IconArrowRight size={12} className="ml-0.5 inline" />
        </span>
      </div>

      <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-muted">{route.description}</p>

      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 text-ink">
          <IconPin size={13} className="text-faint" />
          {formatKm(route.distanceM)}
        </span>
        {route.stageCount > 0 && <span>{route.stageCount} stages</span>}
        <span>+{route.ascentM.toLocaleString("en-US")} m</span>
        {route.maxElevationM > 0 && <span>high point {route.maxElevationM.toLocaleString("en-US")} m</span>}
      </div>
    </Link>
  );
}
