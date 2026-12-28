"use client";

import { useMemo, useState } from "react";
import type { LoadedData, PoiFeature, PoiProperties, Stage } from "@/lib/types";
import type { LayerId } from "@/lib/layers";
import { CATEGORY_TO_LAYER, LAYER_DEFS } from "@/lib/layers";
import {
  CATEGORY_LABELS, formatDuration, formatDurationShort, formatKm, formatSigned, subcategoryLabel,
} from "@/lib/format";
import {
  IconArrowRight, IconChevronDown, IconChevronLeft, IconChevronRight, IconDownload, IconExternal, IconInfo,
} from "./Icons";

// ----------------------------------------------------------------- shared UI

export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`ta-eyebrow ${className}`}>{children}</p>;
}

export interface StatItem {
  label: string;
  value: string;
  sub?: string;
  /** Secondary figures sit in a quieter row under the three headline numbers. */
  secondary?: boolean;
}

export function StatGrid({ items }: { items: StatItem[] }) {
  const primary = items.filter((it) => !it.secondary);
  const secondary = items.filter((it) => it.secondary);
  return (
    <div className="border-y border-line/80">
      <dl className="grid grid-cols-3">
        {primary.map((it, i) => (
          <div
            key={it.label}
            className={`py-3 ${i > 0 ? "border-l border-line/70 pl-3.5" : ""} ${i < primary.length - 1 ? "pr-2" : ""}`}
          >
            <dt className="text-[11px] font-medium tracking-[0.08em] text-faint uppercase">{it.label}</dt>
            <dd className="mt-1.5 text-[17px] leading-none font-semibold tracking-[-0.02em] whitespace-nowrap text-ink tabular-nums">
              {it.value}
            </dd>
            {it.sub && <div className="mt-1.5 text-[11px] text-faint">{it.sub}</div>}
          </div>
        ))}
      </dl>
      {secondary.length > 0 && (
        <dl className="grid grid-cols-3 border-t border-line/70">
          {secondary.map((it, i) => (
            <div
              key={it.label}
              className={`py-2 ${i > 0 ? "border-l border-line/70 pl-3.5" : ""} ${i < secondary.length - 1 ? "pr-2" : ""}`}
            >
              <dt className="text-[11px] text-faint">{it.label}</dt>
              <dd className="mt-0.5 text-[13px] leading-tight font-medium whitespace-nowrap text-muted tabular-nums">
                {it.value}
                {it.sub ? <span className="text-faint"> · {it.sub}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function DifficultyDots({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-[3px]" aria-label={`Difficulty level ${level} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={`h-[5px] w-[11px] rounded-full ${i <= level ? "bg-accent" : "bg-line"}`}
        />
      ))}
    </span>
  );
}

export function DataNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg border border-line bg-wash px-3 py-2.5 text-[12px] leading-relaxed text-muted">
      <IconInfo size={13} className="mt-0.5 shrink-0 text-faint" />
      <div>{children}</div>
    </div>
  );
}

// --------------------------------------------------------- route overview

const LINK_KIND_LABEL: Record<string, string> = {
  official: "Official",
  wikipedia: "Wikipedia",
  guide: "Guide",
  osm: "OSM",
  reference: "Ref",
};

export function RouteOverviewContent({
  data,
  titleMain,
  titleItalic,
  onExploreStages,
  onDownloadGpx,
}: {
  data: LoadedData;
  titleMain: string;
  titleItalic?: string;
  onExploreStages: () => void;
  onDownloadGpx: () => void;
}) {
  const { route } = data;
  const [showAllVariants, setShowAllVariants] = useState(false);
  const variants = showAllVariants ? route.variants : route.variants.slice(0, 5);
  const hasStages = route.stageCount > 0;
  const hasVariants = route.variants.length > 0;
  const highSub =
    route.highestPoint.stage != null
      ? `stage ${route.highestPoint.stage}`
      : `km ${Math.round(route.highestPoint.distM / 1000)}`;
  const lowSub = `km ${Math.round(route.lowestPoint.distM / 1000)}`;

  return (
    <div className="px-5 pt-5 pb-6">
      <Eyebrow>Long-distance trail · {route.continent}</Eyebrow>
      <h2 className="mt-2 font-serif text-[31px] leading-[1.04] tracking-[-0.01em] text-ink">
        {titleMain}
        {titleItalic ? (
          <>
            {" "}
            <span className="italic">{titleItalic}</span>
          </>
        ) : null}
      </h2>
      <p className="mt-1 text-[12px] text-faint">
        {route.countries.join(", ")}
        {route.direction ? ` · ${route.direction}` : ""}
      </p>
      {route.countryNote && <p className="mt-1 text-[11px] leading-relaxed text-faint">{route.countryNote}</p>}
      <p className="mt-3.5 text-[14px] leading-[1.6] text-muted">{route.description}</p>

      <div className="mt-4">
        <StatGrid
          items={[
            { label: "Distance", value: formatKm(route.distanceM), sub: route.stageCount > 0 ? `${route.stageCount} stages` : undefined },
            { label: "Ascent", value: `+${route.ascentM.toLocaleString("en-US")} m` },
            { label: "High point", value: `${route.maxElevationM.toLocaleString("en-US")} m`, sub: highSub },
            { label: "Descent", value: `−${route.descentM.toLocaleString("en-US")} m`, secondary: true },
            { label: "Low point", value: `${route.minElevationM.toLocaleString("en-US")} m`, sub: lowSub, secondary: true },
            { label: "Avg elevation", value: `${route.avgElevationM.toLocaleString("en-US")} m`, secondary: true },
          ]}
        />
      </div>

      {hasStages ? (
        <div className="mt-4 flex items-center gap-4">
          <button type="button" onClick={onExploreStages} className="ta-btn-primary flex-1">
            Explore the {route.stageCount} stages
            <IconArrowRight size={14} />
          </button>
          <button
            type="button"
            onClick={onDownloadGpx}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
            title="Download the complete route as GPX"
          >
            <IconDownload size={14} />
            GPX
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <button type="button" onClick={onDownloadGpx} className="ta-btn-primary w-full">
            <IconDownload size={14} />
            Download GPX
          </button>
        </div>
      )}

      <div className="mt-4">
        <DataNote>{route.valueNote}</DataNote>
      </div>

      <section className="mt-5">
        <Eyebrow>Regions crossed</Eyebrow>
        {route.stats.byRegion.length > 0 ? (
          <ol className="mt-2 space-y-1.5">
            {route.stats.byRegion.map((r, i) => (
              <li key={r.region} className="flex items-center gap-2.5 text-[13px] text-ink">
                <span className="w-4 shrink-0 text-[11px] text-faint tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1 truncate">{r.label}</span>
                <span className="shrink-0 text-[12px] text-faint tabular-nums">{formatKm(r.distanceM)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-[13px] leading-relaxed text-ink">{route.regions.join(" · ")}</p>
        )}
      </section>

      {/* Secondary material stays one click away so the first screen stays calm. */}
      <details className="group mt-5 border-t border-line pt-1">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2 text-[12.5px] font-medium text-ink [&::-webkit-details-marker]:hidden">
          <span className="ta-eyebrow">Sources, links &amp; variants</span>
          <span className="flex items-center gap-1.5 text-[11px] text-faint">
            {[
              hasVariants ? `${route.variants.length} variants` : null,
              route.links.length > 0 ? `${route.links.length} links` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            <IconChevronDown size={14} className="transition group-open:rotate-180" />
          </span>
        </summary>

        {hasVariants && (
          <section className="mt-2">
            <div className="flex items-baseline justify-between">
              <Eyebrow>Alternative routes</Eyebrow>
              <span className="text-[11px] text-faint">{route.variantCount} variants · OSM</span>
            </div>
            <ul className="mt-1 divide-y divide-line/70">
              {variants.map((v) => (
                <li key={v.id} className="py-2.5 first:pt-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] leading-snug font-medium text-ink">{v.name}</span>
                    <span className="shrink-0 text-[11px] text-faint tabular-nums">{v.ref}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-faint">
                    {v.from && v.to ? `${v.from} → ${v.to} · ` : ""}
                    {formatKm(v.lengthM)} by geometry
                    {v.uncoveredLengthM > 100 ? ` (+${formatKm(v.uncoveredLengthM, 0)} unmapped segments not drawn)` : ""}
                  </div>
                </li>
              ))}
            </ul>
            {route.variants.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllVariants((v) => !v)}
                className="mt-2 text-[12.5px] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
              >
                {showAllVariants ? "Show fewer variants" : `Show all ${route.variants.length} variants`}
              </button>
            )}
          </section>
        )}

        {route.links.length > 0 && (
          <section className="mt-5">
            <Eyebrow>Official &amp; reference links</Eyebrow>
            <ul className="mt-2 divide-y divide-line/70 border-y border-line/80">
              {route.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noreferrer" className="group/link flex items-center gap-2.5 py-2.5">
                    <span className="w-[60px] shrink-0 rounded border border-line px-1 py-0.5 text-center text-[11px] font-medium tracking-[0.04em] text-faint uppercase">
                      {LINK_KIND_LABEL[l.kind] ?? l.kind}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink underline decoration-line-strong underline-offset-[3px] group-hover/link:decoration-ink">
                      {l.label}
                    </span>
                    <IconExternal size={12} className="shrink-0 text-faint group-hover/link:text-ink" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-5">
          <Eyebrow>Data &amp; provenance</Eyebrow>
          <ul className="mt-2 space-y-2">
            {route.sources.map((s) => (
              <li key={s.url} className="text-[12.5px] leading-snug">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-start gap-1 text-ink underline decoration-line-strong underline-offset-[3px] hover:decoration-ink"
                >
                  {s.name}
                  <IconExternal size={11} className="mt-[3px] shrink-0 text-faint" />
                </a>
                <span className="block text-[11px] text-faint">
                  {s.license} · accessed {s.accessed}
                </span>
              </li>
            ))}
          </ul>
          {route.stageNumberingNote && (
            <p className="mt-2.5 text-[11px] leading-relaxed text-faint">{route.stageNumberingNote}</p>
          )}
          <p className="mt-1.5 text-[11px] text-faint">Last verified {route.lastVerified}</p>
        </section>
      </details>
    </div>
  );
}

// ------------------------------------------------------------ stages list

export function StagesListContent({
  data,
  selectedStage,
  onSelectStage,
}: {
  data: LoadedData;
  selectedStage: number | null;
  onSelectStage: (n: number) => void;
}) {
  const { route } = data;
  return (
    <div className="px-3 pt-3 pb-6">
      <p className="px-2 pb-2 text-[11px] leading-relaxed text-faint">
        {route.stageNumberingNote ||
          "Stages are editorial day sections; distances and elevation are calculated from the mapped route."}
      </p>
      <ul className="space-y-1">
        {route.stages.map((s, index) => {
          const showRegion = index === 0 || s.region !== route.stages[index - 1].region;
          const active = selectedStage === s.number;
          return (
            <li key={s.number}>
              {showRegion && (
                <div className="flex items-center gap-2 px-2 pt-3 pb-1.5">
                  <span className="text-[11px] font-semibold tracking-[0.12em] text-faint uppercase">
                    {s.regionLabel}
                  </span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              )}
              <button
                type="button"
                onClick={() => onSelectStage(s.number)}
                aria-current={active ? "true" : undefined}
                className={`group flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition ${
                  active ? "bg-selected" : "hover:bg-wash"
                }`}
              >
                <span
                  className={`w-6 shrink-0 text-center font-serif text-[16px] tabular-nums ${
                    active ? "text-ink" : "text-faint"
                  }`}
                >
                  {s.number}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] leading-snug font-medium text-ink">
                    {s.from} <span className="text-faint">→</span> {s.to}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-faint">
                    {s.officialCode ? `${s.officialCode} · ` : ""}
                    {formatKm(s.distanceM)} · {formatSigned(s.ascentM)}
                  </span>
                </span>
                <span
                  className={`shrink-0 transition ${active ? "text-ink" : "text-faint group-hover:text-ink"}`}
                >
                  <IconChevronRight size={15} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------ stats

export function StatsContent({ data, selectedStage }: { data: LoadedData; selectedStage: number | null }) {
  const { route, profile } = data;
  const maxDist = Math.max(...route.stats.distanceByStage.map((d) => d.value));
  const maxAsc = Math.max(...route.stats.ascentByStage.map((d) => d.value));
  const th = route.stats.aboveThresholdPct;
  const thresholds = Object.keys(th)
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  // Sequential grayscale ramp - one step per elevation band (see globals.css).
  const palette = Array.from({ length: 7 }, (_, i) => `var(--elev-${i + 1})`);
  const fmt = (n: number) => n.toLocaleString("en-US");
  const bands = thresholds.length
    ? [
        { label: `< ${fmt(thresholds[0])} m`, pct: Math.max(0, 100 - (th[String(thresholds[0])] ?? 0)), color: palette[0] },
        ...thresholds.slice(1).map((t, i) => ({
          label: `${fmt(thresholds[i])}-${fmt(t)} m`,
          pct: Math.max(0, (th[String(thresholds[i])] ?? 0) - (th[String(t)] ?? 0)),
          color: palette[Math.min(palette.length - 1, i + 1)],
        })),
        {
          label: `≥ ${fmt(thresholds[thresholds.length - 1])} m`,
          pct: th[String(thresholds[thresholds.length - 1])] ?? 0,
          color: palette[Math.min(palette.length - 1, thresholds.length)],
        },
      ]
    : [];
  const hasStageCharts = route.stageCount > 0 && route.stats.distanceByStage.length > 0;
  const hasRegions = route.stats.byRegion.length > 0;
  const maxRegionKm = hasRegions ? Math.max(...route.stats.byRegion.map((r) => r.distanceM)) : 1;
  const maxRegionAsc = hasRegions ? Math.max(...route.stats.byRegion.map((r) => r.ascentM)) : 1;
  const totalAsc = route.ascentM;
  const totalKm = route.distanceM;
  const demShort = /SRTM/i.test(profile.elevationSource) ? "SRTM 90 m" : "EU-DEM 25 m";

  return (
    <div className="px-5 pt-5 pb-7">
      <Eyebrow>Route statistics</Eyebrow>
      <h2 className="mt-1.5 font-serif text-[27px] leading-tight text-ink">
        {route.shortName} <span className="italic">in numbers</span>
      </h2>
      <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
        Every value below is calculated from the mapped route geometry and {demShort} elevations. Treat them as
        reproducible estimates, not official figures.
      </p>

      <div className="mt-4">
        <StatGrid
          items={[
            { label: "Distance", value: formatKm(totalKm), sub: route.stageCount > 0 ? `${route.stageCount} stages` : "single route" },
            { label: "Total ascent", value: `+${totalAsc.toLocaleString("en-US")} m` },
            {
              label: "Highest point",
              value: `${route.maxElevationM.toLocaleString("en-US")} m`,
              sub:
                route.highestPoint.stage != null
                  ? `stage ${route.highestPoint.stage} · km ${Math.round(route.highestPoint.distM / 1000)}`
                  : `km ${Math.round(route.highestPoint.distM / 1000)}`,
            },
            { label: "Total descent", value: `−${route.descentM.toLocaleString("en-US")} m`, secondary: true },
            { label: "Lowest point", value: `${route.minElevationM.toLocaleString("en-US")} m`, sub: `km ${Math.round(route.lowestPoint.distM / 1000)}`, secondary: true },
            { label: "Average elevation", value: `${route.avgElevationM.toLocaleString("en-US")} m`, secondary: true },
          ]}
        />
      </div>

      {hasStageCharts && (
        <>
      <section className="mt-6">
        <div className="flex items-baseline justify-between">
          <Eyebrow>Distance by stage</Eyebrow>
          <span className="text-[11px] text-faint">km · bar height scaled to max {Math.round(maxDist / 100) / 10} km</span>
        </div>
        <div className="mt-2.5 flex h-[74px] items-end gap-[3px]" role="img" aria-label="Bar chart of distance by stage">
          {route.stats.distanceByStage.map((d) => (
            <div
              key={d.stage}
              title={`Stage ${d.stage}: ${formatKm(d.value)}`}
              className={`min-w-0 flex-1 rounded-t-[2px] transition-colors ${
                selectedStage === d.stage ? "bg-accent" : "bg-ink/75 hover:bg-ink"
              }`}
              style={{ height: `${Math.max(8, (d.value / maxDist) * 100)}%` }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-faint tabular-nums">
          <span>1</span>
          <span>{route.stageCount}</span>
        </div>
      </section>

      <section className="mt-5">
        <div className="flex items-baseline justify-between">
          <Eyebrow>Elevation gain by stage</Eyebrow>
          <span className="text-[11px] text-faint">metres · max {maxAsc.toLocaleString("en-US")} m</span>
        </div>
        <div className="mt-2.5 flex h-[74px] items-end gap-[3px]" role="img" aria-label="Bar chart of elevation gain by stage">
          {route.stats.ascentByStage.map((d) => (
            <div
              key={d.stage}
              title={`Stage ${d.stage}: +${d.value.toLocaleString("en-US")} m`}
              className={`min-w-0 flex-1 rounded-t-[2px] transition-colors ${
                selectedStage === d.stage ? "bg-accent" : "bg-muted/70 hover:bg-muted"
              }`}
              style={{ height: `${Math.max(8, (d.value / maxAsc) * 100)}%` }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-faint tabular-nums">
          <span>1</span>
          <span>{route.stageCount}</span>
        </div>
      </section>
        </>
      )}

      {bands.length > 0 && (
      <section className="mt-6">
        <Eyebrow>Elevation distribution</Eyebrow>
        <div className="mt-2.5 flex h-[13px] w-full overflow-hidden rounded-full">
          {bands.map((b) => (
            <div key={b.label} style={{ width: `${b.pct}%`, background: b.color }} title={`${b.label}: ${b.pct.toFixed(1)}%`} />
          ))}
        </div>
        <ul className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
          {bands.map((b) => (
            <li key={b.label} className="flex items-center gap-2 text-[11px] text-muted">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: b.color }} />
              <span className="flex-1">{b.label}</span>
              <span className="tabular-nums text-ink">{b.pct.toFixed(1)}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-faint">
          Share of the {profile.samples.length.toLocaleString("en-US")} route samples (every {profile.spacingM} m) at or
          above each elevation.
        </p>
      </section>
      )}

      {hasRegions && (
      <section className="mt-6">
        <Eyebrow>By region</Eyebrow>
        <ul className="mt-2.5 space-y-3">
          {route.stats.byRegion.map((r) => (
            <li key={r.region}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] font-medium text-ink">{r.label}</span>
                <span className="shrink-0 text-[11px] text-faint tabular-nums">
                  {formatKm(r.distanceM)} · +{r.ascentM.toLocaleString("en-US")} m
                </span>
              </div>
              <div className="mt-1.5 flex gap-1">
                <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-trail" style={{ width: `${(r.distanceM / maxRegionKm) * 100}%` }} />
                </div>
                <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(r.ascentM / maxRegionAsc) * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-4 text-[11px] text-faint">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-trail" /> distance</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-accent" /> ascent</span>
          <span className="ml-auto">bars scaled per measure</span>
        </div>
      </section>
      )}

      <section className="mt-6">
        <Eyebrow>Method & limits</Eyebrow>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[12px] leading-relaxed text-muted">
          <li>Distances come from the OpenStreetMap route geometry (ODbL), assembled from its mapped route relations.</li>
          <li>Elevations are sampled every {profile.spacingM} m from {demShort} and smoothed with a {profile.ascentSmoothingM ?? 500} m moving average before summing ascent and descent.</li>
          <li>DEM smoothing and {profile.spacingM} m sampling can under- or over-estimate steep, rocky terrain; figures are indicative.</li>
          <li>Estimated walking times use Naismith&apos;s rule (4 km/h + 1 h per 600 m of ascent) with no rests, terrain or weather allowance.</li>
          <li>Regions are assigned to whole stages; stages crossing a border are attributed to the region where they start.</li>
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------- stage detail

function PoiRow({
  feature,
  stage,
  onSelectPoi,
  secondary,
}: {
  feature: PoiFeature;
  stage: Stage;
  onSelectPoi: (p: PoiFeature) => void;
  secondary?: string;
}) {
  const p = feature.properties;
  const layer = CATEGORY_TO_LAYER[p.category];
  const def = LAYER_DEFS.find((l) => l.id === layer);
  const right =
    secondary ??
    (p.category === "peak" || p.category === "pass" || p.category === "lake"
      ? p.elevationM != null
        ? `${p.elevationM.toLocaleString("en-US")} m`
        : ""
      : p.distM >= stage.startDistM && p.distM <= stage.endDistM
        ? `km ${((p.distM - stage.startDistM) / 1000).toFixed(1)}`
        : "");
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelectPoi(feature)}
        className="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition hover:bg-wash"
      >
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: def?.color ?? "var(--ui-muted)" }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] leading-snug text-ink">{p.name}</span>
          <span className="block text-[11px] text-faint">{subcategoryLabel(p.subcategory) || CATEGORY_LABELS[p.category]}</span>
        </span>
        <span className="shrink-0 text-[11px] text-faint tabular-nums">{right}</span>
        <IconChevronRight size={13} className="shrink-0 text-faint transition group-hover:text-ink" />
      </button>
    </li>
  );
}

export function StageDetailContent({
  data,
  stage,
  onSelectPoi,
  onDownloadGpx,
  onSelectStage,
  onClearStage,
}: {
  data: LoadedData;
  stage: Stage;
  onSelectPoi: (p: PoiFeature) => void;
  onDownloadGpx: () => void;
  onSelectStage: (n: number) => void;
  onClearStage: () => void;
}) {
  const { route, pois } = data;
  const [showAllPeaks, setShowAllPeaks] = useState(false);

  const stagePois = useMemo(
    () =>
      pois.features
        .filter((f) => f.properties.stage === stage.number)
        .sort((a, b) => a.properties.distM - b.properties.distM),
    [pois, stage.number],
  );

  const groups = useMemo(() => {
    const by = (cats: string[]) => stagePois.filter((f) => cats.includes(f.properties.category));
    const refuges = by(["refuge", "accommodation"]);
    const villages = by(["village"]);
    const transport = by(["transport"]);
    const water = by(["water"]);
    const passes = by(["pass"]);
    const lakes = by(["lake"]);
    const peaks = by(["peak"]).sort((a, b) => (b.properties.elevationM ?? 0) - (a.properties.elevationM ?? 0));
    const rivers = by(["river"]);
    return { refuges, villages, transport, water, passes, lakes, peaks, rivers };
  }, [stagePois]);

  const prev = route.stages.find((s) => s.number === stage.number - 1);
  const next = route.stages.find((s) => s.number === stage.number + 1);
  const peaksShown = showAllPeaks ? groups.peaks : groups.peaks.slice(0, 5);

  return (
    <div className="px-5 pt-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow>
          Stage {stage.number} of {route.stageCount}
          {stage.officialCode ? ` · FEEC ${stage.officialCode}` : ""}
        </Eyebrow>
        <button
          type="button"
          onClick={onClearStage}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-muted transition hover:text-ink"
          title="Back to the complete route"
        >
          <IconChevronLeft size={12} />
          Full route
        </button>
      </div>

      <h2 className="mt-2 font-serif text-[25px] leading-[1.08] tracking-[-0.005em] text-ink">
        {stage.from} <span className="text-accent italic">→</span> {stage.to}
      </h2>
      <p className="mt-1.5 text-[12px] text-faint">{stage.regionLabel}</p>

      <div className="mt-3.5">
        <StatGrid
          items={[
            { label: "Distance", value: formatKm(stage.distanceM) },
            { label: "Est. time", value: formatDurationShort(stage.estimatedMinutes), sub: "Naismith" },
            { label: "Ascent", value: formatSigned(stage.ascentM) },
            { label: "Descent", value: formatSigned(stage.descentM, "−") },
            { label: "Min elevation", value: `${stage.minElevationM.toLocaleString("en-US")} m` },
            { label: "Max elevation", value: `${stage.maxElevationM.toLocaleString("en-US")} m` },
          ]}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-y border-line/80 py-2.5">
        <div>
          <div className="text-[11px] font-medium tracking-[0.09em] text-faint uppercase">Difficulty · calculated</div>
          <div className="mt-0.5 text-[13px] font-medium text-ink">{stage.difficulty.label}</div>
        </div>
        <DifficultyDots level={stage.difficulty.level} />
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
        {formatDuration(stage.estimatedMinutes)} at a steady pace - {stage.difficulty.basis.replace("calculated: ", "")}. No official difficulty grading exists for these stages.
      </p>

      <div className="mt-3.5 flex gap-2">
        <button type="button" onClick={onDownloadGpx} className="ta-btn-primary flex-1">
          <IconDownload size={14} />
          Download GPX · stage {String(stage.number).padStart(2, "0")}
        </button>
      </div>

      {(groups.refuges.length > 0 || groups.villages.length > 0 || groups.transport.length > 0) && (
        <section className="mt-5">
          <Eyebrow>Refuges, villages & access</Eyebrow>
          <ul className="-mx-2 mt-1.5 space-y-0.5">
            {groups.refuges.map((f) => (
              <PoiRow key={f.properties.id} feature={f} stage={stage} onSelectPoi={onSelectPoi} />
            ))}
            {groups.villages.map((f) => (
              <PoiRow key={f.properties.id} feature={f} stage={stage} onSelectPoi={onSelectPoi} />
            ))}
            {groups.transport.map((f) => (
              <PoiRow key={f.properties.id} feature={f} stage={stage} onSelectPoi={onSelectPoi} />
            ))}
          </ul>
        </section>
      )}

      {groups.passes.length > 0 && (
        <section className="mt-4">
          <div className="flex items-baseline justify-between">
            <Eyebrow>Mountain passes</Eyebrow>
            <span className="text-[11px] text-faint">{groups.passes.length} within 2.5 km</span>
          </div>
          <ul className="-mx-2 mt-1.5 space-y-0.5">
            {groups.passes.slice(0, 6).map((f) => (
              <PoiRow key={f.properties.id} feature={f} stage={stage} onSelectPoi={onSelectPoi} />
            ))}
          </ul>
        </section>
      )}

      {groups.peaks.length > 0 && (
        <section className="mt-4">
          <div className="flex items-baseline justify-between">
            <Eyebrow>Summits nearby</Eyebrow>
            <span className="text-[11px] text-faint">{groups.peaks.length} within 2.5 km</span>
          </div>
          <ul className="-mx-2 mt-1.5 space-y-0.5">
            {peaksShown.map((f) => (
              <PoiRow key={f.properties.id} feature={f} stage={stage} onSelectPoi={onSelectPoi} />
            ))}
          </ul>
          {groups.peaks.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllPeaks((v) => !v)}
              className="mt-1 text-[11px] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              {showAllPeaks ? "Show fewer peaks" : `Show all ${groups.peaks.length} peaks`}
            </button>
          )}
        </section>
      )}

      {(groups.water.length > 0 || groups.lakes.length > 0) && (
        <section className="mt-4">
          <Eyebrow>Water</Eyebrow>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-muted">
            {groups.water.length > 0 && <span className="ta-chip">{groups.water.length} water sources</span>}
            {groups.lakes.length > 0 && <span className="ta-chip">{groups.lakes.length} lakes</span>}
            {groups.rivers.length > 0 && <span className="ta-chip">{groups.rivers.length} rivers</span>}
          </div>
          <ul className="-mx-2 mt-1 space-y-0.5">
            {groups.water.slice(0, 5).map((f) => (
              <PoiRow key={f.properties.id} feature={f} stage={stage} onSelectPoi={onSelectPoi} />
            ))}
          </ul>
          {groups.water.length > 5 && (
            <p className="mt-1 px-2 text-[11px] text-faint">
              + {groups.water.length - 5} more water sources on this stage - enable the layer to see them on the map.
            </p>
          )}
        </section>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!prev}
          onClick={() => prev && onSelectStage(prev.number)}
          className="ta-btn-soft justify-start disabled:cursor-not-allowed disabled:opacity-40"
        >
          <IconChevronLeft size={14} />
          <span className="truncate">{prev ? `Stage ${prev.number}` : "-"}</span>
        </button>
        <button
          type="button"
          disabled={!next}
          onClick={() => next && onSelectStage(next.number)}
          className="ta-btn-soft justify-end disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="truncate">{next ? `Stage ${next.number}` : "-"}</span>
          <IconChevronRight size={14} />
        </button>
      </div>
      <p className="mt-2.5 text-[11px] leading-relaxed text-faint">
        Distances and elevation change calculated from OpenStreetMap geometry (ODbL) and{" "}
        {/SRTM/i.test(data.profile.elevationSource) ? "SRTM 90 m" : "EU-DEM 25 m"} elevation data. Stage stopovers are
        snapped to the mapped route - see Method &amp; limits.
      </p>
    </div>
  );
}

// ------------------------------------------------------------- POI detail

const WIKI_LANG: Record<string, string> = { ca: "ca", es: "es", fr: "fr", en: "en", eu: "eu", an: "an", de: "de" };

export function PoiDetailContent({
  poi,
  routeName,
  hasStages = true,
  onClose,
  onShowStage,
}: {
  poi: PoiProperties & { wikidata?: string | null };
  routeName: string;
  hasStages?: boolean;
  onClose: () => void;
  onShowStage: (n: number) => void;
}) {
  const layer = CATEGORY_TO_LAYER[poi.category];
  const def = LAYER_DEFS.find((l) => l.id === layer);
  const [wikiLang, wikiTitle] = (poi.wikipedia || "").split(":");
  const wikiUrl = wikiLang && WIKI_LANG[wikiLang] && wikiTitle ? `https://${WIKI_LANG[wikiLang]}.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}` : null;
  const wikidataUrl = poi.wikidata ? `https://www.wikidata.org/wiki/${encodeURIComponent(poi.wikidata)}` : null;
  const osmUrl = poi.osm ? `https://www.openstreetmap.org/${poi.osm}` : null;
  const kmAlong = (poi.distM / 1000).toFixed(1);

  const rows: [string, string | null][] = [
    ["Category", CATEGORY_LABELS[poi.category] ?? poi.category],
    ["Type", subcategoryLabel(poi.subcategory) || null],
    ["Elevation", poi.elevationM != null ? `${poi.elevationM.toLocaleString("en-US")} m (OSM tag)` : null],
    ["Operator", poi.operator || null],
    ["Capacity", poi.capacity ? `${poi.capacity} places` : null],
    ["Opening", poi.openingHours || null],
    ["Population", poi.population || null],
  ];

  return (
    <div className="px-5 pt-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-faint uppercase">
          <span className="h-2 w-2 rounded-full" style={{ background: def?.color ?? "var(--ui-muted)" }} />
          {CATEGORY_LABELS[poi.category] ?? poi.category}
        </span>
        <button type="button" onClick={onClose} className="text-[11px] font-medium text-muted hover:text-ink">
          Close ✕
        </button>
      </div>

      <h2 className="mt-2 font-serif text-[27px] leading-[1.08] tracking-[-0.005em] text-ink">{poi.name}</h2>
      <p className="mt-1.5 text-[12px] text-faint">
        {subcategoryLabel(poi.subcategory)}
        {poi.elevationM != null ? ` · ${poi.elevationM.toLocaleString("en-US")} m` : ""}
      </p>

      <div className="mt-3.5 border-y border-line/80 py-3">
        <div className="text-[12px] leading-relaxed text-muted">
          {hasStages && poi.stage > 0 ? (
            <>
              Located on <span className="font-medium text-ink">stage {poi.stage}</span> of the {routeName}, at kilometre{" "}
            </>
          ) : (
            <>Located on the {routeName}, at kilometre{" "}</>
          )}
          <span className="font-medium text-ink tabular-nums">{kmAlong}</span> of the route
          {poi.offsetM > 30 ? (
            <>
              {" "}- about <span className="font-medium text-ink">{poi.offsetM >= 1000 ? `${(poi.offsetM / 1000).toFixed(1)} km` : `${poi.offsetM} m`}</span> from the trail.
            </>
          ) : (
            <> - right on the trail.</>
          )}
        </div>
        {hasStages && poi.stage > 0 && (
          <button type="button" onClick={() => onShowStage(poi.stage)} className="ta-btn-soft mt-2.5 w-full justify-center">
            View stage {poi.stage} details
            <IconArrowRight size={13} />
          </button>
        )}
      </div>

      {poi.description && <p className="mt-3.5 text-[13px] leading-relaxed text-muted">{poi.description}</p>}

      <dl className="mt-4 divide-y divide-line/70 border-y border-line/70 text-[12.5px]">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="flex items-start justify-between gap-4 py-2">
              <dt className="text-faint">{k}</dt>
              <dd className="text-right text-ink">{v}</dd>
            </div>
          ))}
      </dl>

      <p className="mt-3 text-[11px] leading-relaxed text-faint">
        Point of interest compiled from OpenStreetMap contributors (ODbL). Elevation shown from the OSM tag when
        available; position along the route is computed against the {routeName} geometry.
      </p>

      {(wikiUrl || wikidataUrl || osmUrl || poi.website) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {poi.website && /^https?:\/\//i.test(poi.website) && (
            <a href={poi.website} target="_blank" rel="noreferrer" className="ta-btn-ghost text-[12px]">
              Website <IconExternal size={12} />
            </a>
          )}
          {wikiUrl && (
            <a href={wikiUrl} target="_blank" rel="noreferrer" className="ta-btn-ghost text-[12px]">
              Wikipedia <IconExternal size={12} />
            </a>
          )}
          {wikidataUrl && (
            <a href={wikidataUrl} target="_blank" rel="noreferrer" className="ta-btn-ghost text-[12px]">
              Wikidata <IconExternal size={12} />
            </a>
          )}
          {osmUrl && (
            <a href={osmUrl} target="_blank" rel="noreferrer" className="ta-btn-ghost text-[12px]">
              OpenStreetMap <IconExternal size={12} />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

// --------------------------------------------------------------- layers

export function LayersContent({
  data,
  layers,
  onToggle,
  onSetGroup,
  showStages = true,
}: {
  data: LoadedData;
  layers: Record<LayerId, boolean>;
  onToggle: (id: LayerId) => void;
  onSetGroup?: (group: string, visible: boolean) => void;
  showStages?: boolean;
}) {
  const groupNames: ("Route" | "Places & terrain" | "Points of interest")[] = [
    "Route",
    "Places & terrain",
    "Points of interest",
  ];
  const countFor = (id: LayerId) => {
    const def = LAYER_DEFS.find((l) => l.id === id);
    if (id === "stages") return data.route.stageCount;
    if (id === "variants") return data.route.variantCount;
    if (def?.category) return data.route.poiCounts?.[def.category] ?? 0;
    return 0;
  };
  // Only offer layers that actually have data for this route.
  const layerAvailable = (id: LayerId) => {
    if (id === "stages") return showStages;
    if (id === "variants") return data.route.variantCount > 0;
    return countFor(id) > 0;
  };
  const groups = groupNames
    .map((g) => ({ name: g, defs: LAYER_DEFS.filter((l) => l.group === g && layerAvailable(l.id)) }))
    .filter((g) => g.defs.length > 0);

  if (groups.length === 0) {
    return (
      <div className="px-4 pb-4 pt-4">
        <Eyebrow>Map layers</Eyebrow>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          Route and elevation layers are available for this trail. Thematic points of interest have not been compiled
          for it yet.
        </p>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-4">
      <div className="flex items-baseline justify-between px-1">
        <Eyebrow>Map layers</Eyebrow>
        <span className="text-[11px] text-faint">{data.route.shortName} corridor</span>
      </div>
      <div className="mt-2 space-y-4">
        {groups.map(({ name: g, defs }) => (
          <section key={g}>
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[11px] font-semibold tracking-[0.11em] text-faint uppercase">{g}</h3>
              {onSetGroup && (
                <button
                  type="button"
                  onClick={() => {
                    const anyOn = defs.some((l) => layers[l.id]);
                    onSetGroup(g, !anyOn);
                  }}
                  className="text-[11px] font-medium text-muted underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink"
                >
                  {defs.some((l) => layers[l.id]) ? "Hide all" : "Show all"}
                </button>
              )}
            </div>
            <ul className="mt-1">
              {defs.map((l) => (
                <li key={l.id}>
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-1 py-[7px] transition hover:bg-wash">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.color }} />
                      <span className="truncate text-[13px] text-ink">{l.label}</span>
                      <span className="shrink-0 text-[11px] text-faint tabular-nums">{countFor(l.id)}</span>
                    </span>
                    <span className="relative inline-flex h-[18px] w-[32px] shrink-0 items-center">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={layers[l.id]}
                        onChange={() => onToggle(l.id)}
                      />
                      <span className="h-[18px] w-[32px] rounded-full border border-line-strong bg-transparent transition-colors peer-checked:border-trail peer-checked:bg-trail peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink" />
                      <span className="pointer-events-none absolute top-[3px] left-[3px] h-[12px] w-[12px] rounded-full bg-muted transition-transform peer-checked:translate-x-[14px] peer-checked:bg-on-ink" />
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
