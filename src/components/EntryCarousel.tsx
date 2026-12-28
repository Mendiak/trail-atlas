"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import type { RouteSummary } from "@/lib/types";
import { formatKm, formatSigned } from "@/lib/format";
import { IconArrowRight, IconChevronLeft, IconChevronRight, IconPause, IconPlay } from "./Icons";

/** Time each featured route stays on screen before the carousel advances. */
export const AUTOPLAY_MS = 6000;
/** Fade-out before swapping the card, matching the map veil's fade-out. */
const SLIDE_OUT_MS = 210;

function routeTitle(route: RouteSummary): string {
  return route.name.startsWith(`${route.shortName} · `) ? route.name.slice(route.shortName.length + 3) : route.name;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Entry view: one featured route at a time. The map (MapView) mirrors the
 * active slide by flying to the route and drawing its trace; this panel is
 * the card and the controls. Autoplay pauses on hover, keyboard focus and
 * hidden tabs, stops for good on any manual navigation or map interaction,
 * and never runs with prefers-reduced-motion.
 */
export default function EntryCarousel({
  routes,
  index,
  autoplayOn,
  onAdvance,
  onManualSelect,
  onToggleAutoplay,
  onEnterRoute,
  onShowAll,
  loadingSlug,
  totalRoutes,
}: {
  routes: RouteSummary[];
  index: number;
  autoplayOn: boolean;
  onAdvance: () => void;
  onManualSelect: (index: number) => void;
  onToggleAutoplay: () => void;
  onEnterRoute: (slug: string) => void;
  onShowAll: () => void;
  loadingSlug?: string | null;
  totalRoutes: number;
}) {
  const count = routes.length;
  const targetRoute = routes[index];
  const targetSlug = targetRoute?.slug ?? "";
  // Hold the old card while it fades out, then swap to the new route and fade
  // it in in sync with the map transition (instead of switching instantly).
  const [shownSlug, setShownSlug] = useState(targetSlug);
  const leaving = !!targetSlug && targetSlug !== shownSlug;
  const [hovered, setHovered] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);
  const swipeRef = useRef<{ x: number; y: number; id: number } | null>(null);
  // The random shuffle picks a new first route right after hydration; swap to
  // it immediately rather than playing a fade-out on page load.
  const initialSwapRef = useRef(true);
  useEffect(() => {
    const t = window.setTimeout(() => {
      initialSwapRef.current = false;
    }, 600);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!targetSlug || targetSlug === shownSlug) return;
    const immediate = window.matchMedia("(prefers-reduced-motion: reduce)").matches || initialSwapRef.current;
    initialSwapRef.current = false;
    const t = window.setTimeout(() => setShownSlug(targetSlug), immediate ? 0 : SLIDE_OUT_MS);
    return () => window.clearTimeout(t);
  }, [targetSlug, shownSlug]);

  const shownIndex = routes.findIndex((r) => r.slug === shownSlug);
  const route = shownIndex >= 0 ? routes[shownIndex] : targetRoute;
  const activeIndex = shownIndex >= 0 ? shownIndex : index;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const canAutoplay = count > 1 && !reduced;
  const running = autoplayOn && canAutoplay && !hovered && !focusPaused && !hidden;

  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(onAdvance, AUTOPLAY_MS);
    return () => window.clearTimeout(t);
  }, [running, index, onAdvance]);

  if (!route) return null;

  const step = (dir: 1 | -1) => {
    if (count < 2) return;
    onManualSelect((index + dir + count) % count);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("input, select, textarea, a")) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") return;
    swipeRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    step(dx < 0 ? 1 : -1);
  };

  const loading = loadingSlug === route.slug;

  return (
    <div
      data-world-panel
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured trails"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
      onFocus={(e) => setFocusPaused(!(e.target as HTMLElement).closest("[data-autoplay-toggle]"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusPaused(false);
      }}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (swipeRef.current = null)}
      className="ta-scroll pointer-events-auto absolute inset-x-3 bottom-3 max-h-[calc(100%-96px)] overflow-y-auto rounded-lg border border-line bg-card sm:inset-x-auto sm:top-[88px] sm:bottom-auto sm:left-8 sm:w-[452px]"
    >
      <div className="relative overflow-hidden rounded-lg">
        <div className="px-5 pt-5 pb-5 sm:px-7 sm:pt-7 sm:pb-6">
          {/* Header row */}
          <div className="flex items-center justify-between gap-3">
            <p className="ta-eyebrow">Featured trail</p>
            <p className="text-[11px] font-medium text-faint tabular-nums" aria-hidden>
              {pad2(activeIndex + 1)} / {pad2(count)}
            </p>
          </div>

          {/* Slide */}
          <div key={route.slug} className={`${leaving ? "ta-slide-out" : "ta-slide-in"} mt-4`}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="rounded bg-trail px-2 py-0.5 font-serif text-[13px] leading-[1.35] tracking-wide text-on-ink">
                {route.shortName}
              </span>
              <span className="text-[11px] font-medium tracking-[0.1em] text-faint uppercase">
                {route.continent} · {route.countries.join(" · ")}
              </span>
            </div>

            <h2 className="mt-3 font-serif text-[36px] leading-[1.0] tracking-[-0.015em] text-balance text-ink sm:text-[44px]">
              {routeTitle(route)}
            </h2>

            <p className="mt-3 line-clamp-3 text-[13.5px] leading-[1.65] text-muted">{route.description}</p>

            <dl className="mt-5 grid grid-cols-3 gap-x-4 border-t border-line pt-3.5">
              <Stat label="Distance" value={formatKm(route.distanceM)} />
              <Stat label="Ascent" value={formatSigned(route.ascentM)} />
              {route.stageCount > 0 ? (
                <Stat label="Stages" value={String(route.stageCount)} />
              ) : (
                <Stat label="High point" value={`${route.maxElevationM.toLocaleString("en-US")} m`} />
              )}
            </dl>
          </div>

          {/* Actions */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link
              href={`/trails/${route.slug}`}
              onClick={(e) => {
                if (loading) {
                  e.preventDefault();
                  return;
                }
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onEnterRoute(route.slug);
              }}
              aria-disabled={loading || undefined}
              className={`ta-btn-primary h-11 flex-1 ${loading ? "pointer-events-none opacity-70" : ""}`}
            >
              {loading ? "Opening…" : "Open route"}
              {!loading && <IconArrowRight size={14} />}
            </Link>
            <button type="button" onClick={onShowAll} className="ta-btn-ghost h-11">
              All {totalRoutes} trails
            </button>
          </div>

          {/* Controls */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => step(-1)}
                disabled={count < 2}
                aria-label="Previous featured trail"
                title="Previous trail"
                className="ta-btn-square disabled:opacity-40"
              >
                <IconChevronLeft size={16} />
              </button>
              <button
                type="button"
                data-autoplay-toggle
                onClick={() => {
                  // Resuming from a manual stop should not be blocked by the
                  // focus-pause caused by clicking this very button.
                  setFocusPaused(false);
                  onToggleAutoplay();
                }}
                disabled={!canAutoplay}
                aria-label={autoplayOn ? "Pause automatic slideshow" : "Play automatic slideshow"}
                aria-pressed={autoplayOn}
                title={autoplayOn ? "Pause slideshow" : "Play slideshow"}
                className="ta-btn-square disabled:opacity-40"
              >
                {autoplayOn ? <IconPause size={15} /> : <IconPlay size={15} />}
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                disabled={count < 2}
                aria-label="Next featured trail"
                title="Next trail"
                className="ta-btn-square disabled:opacity-40"
              >
                <IconChevronRight size={16} />
              </button>
            </div>

            <div className="flex items-center" role="group" aria-label="Choose featured trail">
              {routes.map((r, i) => (
                <button
                  key={r.slug}
                  type="button"
                  onClick={() => i !== index && onManualSelect(i)}
                  aria-label={`Show ${r.name}`}
                  aria-current={i === activeIndex ? "true" : undefined}
                  title={r.shortName}
                  className="group flex h-8 w-[18px] items-center justify-center sm:w-4"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                      i === activeIndex ? "w-4 bg-ink" : "w-1.5 bg-line-strong group-hover:bg-muted"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <p className="sr-only" aria-live="polite">
            {route.name}. Trail {activeIndex + 1} of {count}.
          </p>
        </div>

        {/* Autoplay progress: thin line along the bottom edge of the card */}
        {running && (
          <span aria-hidden className="absolute inset-x-0 bottom-0 block h-[2px] overflow-hidden">
            <span
              key={`${activeIndex}-${running}`}
              className="ta-progress block h-full w-full bg-ink"
              style={{ animationDuration: `${AUTOPLAY_MS}ms` }}
            />
          </span>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] font-medium tracking-[0.09em] text-faint uppercase">{label}</dt>
      <dd className="mt-0.5 truncate text-[13.5px] font-medium text-ink tabular-nums">{value}</dd>
    </div>
  );
}
