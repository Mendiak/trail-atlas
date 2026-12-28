"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { FeaturedRoute, FitRequest, TerrainPreset, WorldMode } from "@/components/MapView";
import type { HoverPoint } from "@/components/ProfilePanel";
import EntryCarousel from "@/components/EntryCarousel";
import WorldOverlay from "@/components/WorldOverlay";
import {
  LayersContent, PoiDetailContent, RouteOverviewContent, StageDetailContent, StagesListContent, StatsContent,
} from "@/components/panels";
import { IconChevronLeft, IconClose, IconInfo, IconLayers, IconMountain } from "@/components/Icons";
import ThemeToggle from "@/components/ThemeToggle";
import { DEFAULT_LAYERS, LAYER_DEFS, type LayerId } from "@/lib/layers";
import { readTheme, THEME_EVENT, type Theme } from "@/lib/theme";
import { downloadRouteGpx, downloadStageGpx } from "@/lib/gpx";
import type { Catalog, LoadedData, PoiCollection, PoiFeature, Previews, RouteSummary } from "@/lib/types";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });
const ProfilePanel = dynamic(() => import("@/components/ProfilePanel"), { ssr: false });

type MobileSheetKind = "route" | "stage" | "poi" | "layers" | null;
type MobileTab = "overview" | "stages" | "stats";

const EMPTY_POIS: PoiCollection = { type: "FeatureCollection", features: [] };

async function fetchJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  return res.json();
}

async function loadRouteData(slug: string): Promise<{ route: LoadedData["route"]; profile: LoadedData["profile"]; pois: PoiCollection }> {
  const base = `/data/routes/${slug}`;
  const [route, profile, poisRes] = await Promise.all([
    fetchJson(`${base}/route.json`),
    fetchJson(`${base}/profile.json`),
    fetch(`${base}/pois.geojson`).catch(() => null),
  ]);
  let pois: PoiCollection = EMPTY_POIS;
  if (poisRes && poisRes.ok) {
    try {
      pois = (await poisRes.json()) as PoiCollection;
    } catch {
      pois = EMPTY_POIS;
    }
  }
  return { route, profile, pois };
}

export default function AtlasApp({ catalog }: { catalog: Catalog }) {
  // Loaded after hydration so the 150 KB preview geometry stays out of the SSR HTML.
  const [previews, setPreviews] = useState<Previews | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/data/previews.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: Previews | null) => {
        if (!cancelled && json) setPreviews(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [data, setData] = useState<LoadedData | null>(null);
  const [routeLoading, setRouteLoading] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, LoadedData>>(new Map());
  const loadSeqRef = useRef(0);

  const [view, setView] = useState<"world" | "route">("world");
  // Entry view = featured-route carousel ("featured"); the classic world map
  // with all pins and the searchable list lives behind "All trails" ("all").
  const [worldMode, setWorldMode] = useState<WorldMode>("featured");
  const [featuredIndex, setFeaturedIndex] = useState(0);
  // Randomises the carousel order once per page load (and again when the logo
  // returns to the entry view). 0 until the client picks a seed, so the first
  // render stays deterministic for SSR hydration.
  const [carouselSeed, setCarouselSeed] = useState(0);
  const [autoplayOn, setAutoplayOn] = useState(true);
  const [selectedStage, setSelectedStage] = useState<number | null>(null);
  const [selectedPoi, setSelectedPoi] = useState<PoiFeature | null>(null);
  const [layers, setLayers] = useState<Record<LayerId, boolean>>({ ...DEFAULT_LAYERS });
  const [layersOpen, setLayersOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<"overview" | "stages">("overview");
  const [profileExpanded, setProfileExpanded] = useState(true);
  const [hoverSample, setHoverSample] = useState<HoverPoint | null>(null);
  const [fitRequest, setFitRequest] = useState<FitRequest | null>(null);
  const [mobileSheet, setMobileSheet] = useState<MobileSheetKind>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("overview");
  const [isMobile, setIsMobile] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>("light");
  const [terrainPreset, setTerrainPreset] = useState<TerrainPreset>("off");
  const layersPopoverRef = useRef<HTMLDivElement>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);
  const rightPanelScrollRef = useRef<HTMLDivElement>(null);
  const leftPanelScrollRef = useRef<HTMLDivElement>(null);

  // Reset panel scroll positions whenever their content changes.
  useEffect(() => {
    if (sheetScrollRef.current) sheetScrollRef.current.scrollTop = 0;
  }, [mobileSheet, mobileTab, selectedStage, selectedPoi]);
  useEffect(() => {
    if (rightPanelScrollRef.current) rightPanelScrollRef.current.scrollTop = 0;
  }, [statsOpen, selectedStage, selectedPoi, data]);
  useEffect(() => {
    if (leftPanelScrollRef.current) leftPanelScrollRef.current.scrollTop = 0;
  }, [panelTab, data]);

  // ------------------------------------------------------- viewport flag
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // --------------------------------------------------- resolved colour scheme
  // CSS follows color-scheme on its own; React only needs the resolved value to
  // swap the MapLibre style (its basemap colours live in JS, not in CSS).
  useEffect(() => {
    const sync = () => setTheme(readTheme());
    sync();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const meta = document.querySelector('meta[name="color-scheme"]');
    const obs = new MutationObserver(sync);
    if (meta) obs.observe(meta, { attributes: true, attributeFilter: ["content"] });
    mq.addEventListener("change", sync);
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      obs.disconnect();
      mq.removeEventListener("change", sync);
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  // -------------------------------------------------------- escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (layersOpen) setLayersOpen(false);
      else if (mobileSheet) setMobileSheet(null);
      else if (statsOpen) setStatsOpen(false);
      else if (selectedPoi) setSelectedPoi(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [layersOpen, mobileSheet, statsOpen, selectedPoi]);

  // close layers popover when clicking outside
  useEffect(() => {
    if (!layersOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (layersPopoverRef.current && layersPopoverRef.current.contains(target)) return;
      if ((target as HTMLElement).closest?.("[data-layers-toggle]")) return;
      setLayersOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [layersOpen]);

  // dismiss toast automatically
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // --------------------------------------------------- featured carousel
  // Slides start from previews.json's curated order (FEATURED_ORDER in
  // scripts/routes.config.mjs), with any catalog route missing from it
  // appended so a newly documented trail can never be left out. Once the
  // client has picked a seed, the full list is shuffled so each visit begins
  // with a different random trail.
  useEffect(() => {
    const t = window.setTimeout(() => setCarouselSeed(Math.random() || 1), 0);
    return () => window.clearTimeout(t);
  }, []);
  const baseFeaturedRoutes = useMemo<RouteSummary[]>(() => {
    if (!catalog) return [];
    const remaining = new Map(catalog.routes.map((r) => [r.slug, r]));
    const ordered: RouteSummary[] = [];
    for (const slug of previews?.order ?? []) {
      const r = remaining.get(slug);
      if (r) {
        ordered.push(r);
        remaining.delete(slug);
      }
    }
    for (const r of catalog.routes) if (remaining.has(r.slug)) ordered.push(r);
    return ordered;
  }, [catalog, previews]);
  const featuredRoutes = useMemo<RouteSummary[]>(() => {
    if (!carouselSeed || !catalog) return baseFeaturedRoutes;
    // Shuffle the catalog directly so the random order does not change again
    // when previews.json arrives a moment later.
    return shuffleRoutes(catalog.routes, carouselSeed);
  }, [baseFeaturedRoutes, catalog, carouselSeed]);
  const featuredCount = featuredRoutes.length;
  const featuredIndexSafe = featuredCount > 0 ? featuredIndex % featuredCount : 0;
  const featuredRoute = featuredRoutes[featuredIndexSafe] ?? null;

  const featuredWorld = useMemo<FeaturedRoute | null>(() => {
    if (!featuredRoute || view !== "world" || worldMode !== "featured") return null;
    const preview = previews?.routes[featuredRoute.slug];
    return {
      slug: featuredRoute.slug,
      bbox: preview?.bbox ?? featuredRoute.bbox,
      line: preview?.line ?? null,
    };
  }, [featuredRoute, previews, view, worldMode]);

  const advanceFeatured = useCallback(() => {
    setFeaturedIndex((i) => (featuredCount > 0 ? (i + 1) % featuredCount : i));
  }, [featuredCount]);

  // Any manual slide change also stops autoplay for the rest of the session
  // (or until the user presses play again).
  const selectFeatured = useCallback((i: number) => {
    setFeaturedIndex(i);
    setAutoplayOn(false);
  }, []);

  const toggleAutoplay = useCallback(() => setAutoplayOn((v) => !v), []);
  const stopAutoplay = useCallback(() => setAutoplayOn(false), []);

  const goAllTrails = useCallback(() => {
    loadSeqRef.current++;
    setRouteLoading(null);
    setView("world");
    setWorldMode("all");
    setAutoplayOn(false);
    setSelectedStage(null);
    setSelectedPoi(null);
    setHoverSample(null);
    setStatsOpen(false);
    setLayersOpen(false);
    setMobileSheet(null);
    setTerrainPreset("off");
    setFitRequest({ kind: "world", ts: Date.now() });
    syncRouteParam(null);
  }, []);

  // Returning to the carousel keeps the slide the user was last on.
  const showFeatured = useCallback(() => setWorldMode("featured"), []);

  // ----------------------------------------------------------- actions
  const selectRoute = useCallback(
    async (slug: string) => {
      if (!catalog) return;
      const summary = catalog.routes.find((r) => r.slug === slug);
      if (!summary) return;
      const seq = ++loadSeqRef.current;
      setSelectedStage(null);
      setSelectedPoi(null);
      setHoverSample(null);
      setStatsOpen(false);
      setLayersOpen(false);
      setPanelTab("overview");
      setMobileSheet(null);
      setProfileExpanded(true);
      setTerrainPreset("off");

      const cached = cacheRef.current.get(slug);
      if (cached) {
        setData({ ...cached, catalog });
        setView("route");
        syncRouteParam(slug);
        setFitRequest({ kind: "route", ts: Date.now(), resetOrientation: true });
        return;
      }

      setRouteLoading(slug);
      try {
        const { route, profile, pois } = await loadRouteData(slug);
        if (seq !== loadSeqRef.current) return;
        const loaded: LoadedData = { catalog, route, profile, pois };
        cacheRef.current.set(slug, loaded);
        setData(loaded);
        setView("route");
        syncRouteParam(slug);
        setFitRequest({ kind: "route", ts: Date.now(), resetOrientation: true });
      } catch (e) {
        if (seq === loadSeqRef.current) {
          setToast(`Could not open ${summary.name}: ${e instanceof Error ? e.message : "unknown error"}`);
        }
      } finally {
        if (seq === loadSeqRef.current) setRouteLoading(null);
      }
    },
    [catalog],
  );

  // The logo always returns to a fresh entry view: featured carousel, first
  // slide, autoplay on. MapView frames the first route as the view leaves
  // "route" (or as the mode/slide changes), so no fitRequest is needed here.
  const goWorld = useCallback(() => {
    loadSeqRef.current++;
    setRouteLoading(null);
    setView("world");
    setWorldMode("featured");
    setFeaturedIndex(0);
    setCarouselSeed(Math.random() || 1);
    setAutoplayOn(true);
    setSelectedStage(null);
    setSelectedPoi(null);
    setHoverSample(null);
    setStatsOpen(false);
    setLayersOpen(false);
    setMobileSheet(null);
    setTerrainPreset("off");
    syncRouteParam(null);
  }, []);

  // Deep link from static trail pages: /?route=<slug> opens that trail directly.
  const deepLinkRef = useRef(false);
  useEffect(() => {
    if (deepLinkRef.current) return;
    deepLinkRef.current = true;
    const slug = new URLSearchParams(window.location.search).get("route");
    if (!slug || !catalog.routes.some((r) => r.slug === slug)) return;
    // Deferred so the initial paint completes before the route data loads.
    const timer = window.setTimeout(() => void selectRoute(slug), 0);
    return () => window.clearTimeout(timer);
  }, [catalog, selectRoute]);

  const selectStage = useCallback((n: number) => {
    setSelectedStage(n);
    setSelectedPoi(null);
    setHoverSample(null);
    setStatsOpen(false);
    setPanelTab("stages");
    setFitRequest({ kind: "stage", stage: n, ts: Date.now() });
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobileSheet("stage");
    }
  }, []);

  const clearStage = useCallback(() => {
    setSelectedStage(null);
    setSelectedPoi(null);
    setHoverSample(null);
    setFitRequest({ kind: "route", ts: Date.now() });
    if (window.matchMedia("(max-width: 767px)").matches) setMobileSheet(null);
  }, []);

  const selectPoi = useCallback((poi: PoiFeature | null) => {
    setSelectedPoi(poi);
    if (poi && window.matchMedia("(max-width: 767px)").matches) setMobileSheet("poi");
  }, []);

  const clearPoi = useCallback(() => {
    if (selectedPoi && window.matchMedia("(max-width: 767px)").matches) {
      setMobileSheet((sheet) => (sheet === "poi" ? (selectedStage != null ? "stage" : null) : sheet));
    }
    setSelectedPoi(null);
  }, [selectedPoi, selectedStage]);

  const showStageFromPoi = useCallback((n: number) => {
    setSelectedPoi(null);
    setHoverSample(null);
    setSelectedStage(n);
    setStatsOpen(false);
    setPanelTab("stages");
    setFitRequest({ kind: "stage", stage: n, ts: Date.now() });
    if (window.matchMedia("(max-width: 767px)").matches) setMobileSheet("stage");
  }, []);

  const resetToFullRoute = useCallback(() => {
    setSelectedStage(null);
    setSelectedPoi(null);
    setHoverSample(null);
    setStatsOpen(false);
    setTerrainPreset("off");
    setFitRequest({ kind: "route", ts: Date.now(), resetOrientation: true });
    if (window.matchMedia("(max-width: 767px)").matches) setMobileSheet(null);
  }, []);

  const openStats = useCallback(() => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobileTab("stats");
      setMobileSheet("route");
    } else {
      setStatsOpen((v) => !v);
      setLayersOpen(false);
    }
  }, []);

  const openMobileRoute = useCallback((tab: MobileTab = "overview") => {
    setMobileTab(tab);
    setMobileSheet("route");
  }, []);

  const toggleLayer = useCallback((id: LayerId) => {
    setLayers((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const setGroupLayers = useCallback((group: string, visible: boolean) => {
    setLayers((prev) => {
      const next = { ...prev };
      for (const def of LAYER_DEFS) if (def.group === group) next[def.id] = visible;
      return next;
    });
  }, []);

  const handleHoverSample = useCallback((s: HoverPoint | null) => {
    setHoverSample(s);
  }, []);

  const handleSelectStage = useCallback(
    (n: number) => {
      if (!Number.isFinite(n)) return;
      selectStage(n);
    },
    [selectStage],
  );

  const activeRoute = view === "route" ? data : null;
  const hasStages = (activeRoute?.route.stageCount ?? 0) > 0;

  const selectedStageObj = useMemo(() => {
    if (!activeRoute || selectedStage == null) return null;
    return activeRoute.route.stages.find((s) => s.number === selectedStage) ?? null;
  }, [activeRoute, selectedStage]);

  const routeForLayers = activeRoute?.route;
  const hasAnyLayers =
    hasStages || (routeForLayers?.variantCount ?? 0) > 0 || Object.keys(routeForLayers?.poiCounts ?? {}).length > 0;
  const activeLayerCount = useMemo(() => {
    const route = activeRoute?.route;
    const hasPois = route != null && Object.keys(route.poiCounts ?? {}).length > 0;
    return LAYER_DEFS.filter((l) => {
      if (!layers[l.id]) return false;
      if (l.id === "stages") return hasStages;
      if (l.id === "variants") return (route?.variantCount ?? 0) > 0;
      return hasPois;
    }).length;
  }, [activeRoute, layers, hasStages]);

  const handleDownloadRoute = useCallback(() => {
    if (activeRoute) downloadRouteGpx(activeRoute.route, activeRoute.profile);
  }, [activeRoute]);

  const handleDownloadStage = useCallback(() => {
    if (activeRoute && selectedStageObj) downloadStageGpx(activeRoute.route, activeRoute.profile, selectedStageObj);
  }, [activeRoute, selectedStageObj]);

  const profileOffset = isMobile
    ? profileExpanded
      ? 220
      : 106
    : profileExpanded
      ? 214
      : 82;

  const rightPanelOpen = !isMobile && (statsOpen || selectedStageObj != null || selectedPoi != null);
  const rootStyle = {
    "--ta-panel-bottom": `${profileOffset}px`,
    "--ta-right-inset": rightPanelOpen ? "386px" : "12px",
  } as CSSProperties;

  const loadingRouteSummary = routeLoading && catalog ? catalog.routes.find((r) => r.slug === routeLoading) : null;
  const activeTitle = activeRoute ? activeRoute.route.name.replace(`${activeRoute.route.shortName} · `, "") : "";
  const activeNameParts = activeRoute ? splitRouteName(activeRoute.route.name, activeRoute.route.shortName) : null;

  // -------------------------------------------------------------- render
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-paper font-sans text-ink antialiased" style={rootStyle}>
      {catalog && (
        <MapView
          catalog={catalog}
          data={data}
          view={view}
          worldMode={worldMode}
          featured={featuredWorld}
          selectedStage={selectedStage}
          selectedPoiId={selectedPoi?.properties.id ?? null}
          hoverSample={hoverSample}
          layers={layers}
          fitRequest={fitRequest}
          onSelectStage={handleSelectStage}
          onSelectPoi={selectPoi}
          onSelectRoute={selectRoute}
          onClearPoi={clearPoi}
          onResetView={resetToFullRoute}
          onUserExplore={stopAutoplay}
          showZoomControls={view === "route"}
          theme={theme}
          terrainPreset={terrainPreset}
          onTerrainPresetChange={setTerrainPreset}
        />
      )}

      {/* Top bar */}
      <header className="absolute inset-x-0 top-0 z-50 flex h-12 items-center justify-between gap-3 border-b border-line bg-paper px-3 sm:h-14 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              goWorld();
            }}
            className="group flex shrink-0 items-center gap-2.5"
            title="Trail Atlas - home"
          >
            <IconMountain size={26} className="text-ink transition group-hover:opacity-60" />
            {view === "world" ? (
              <h1 className="m-0 font-serif text-[23px] leading-none tracking-[-0.01em] text-ink sm:text-[25px]">
                Trail <span className="italic">Atlas</span>
              </h1>
            ) : (
              <span className="hidden font-serif text-[23px] leading-none tracking-[-0.01em] text-ink sm:inline sm:text-[25px]">
                Trail <span className="italic">Atlas</span>
              </span>
            )}
          </Link>
          {activeRoute && (
            <span className="hidden items-center gap-2.5 border-l border-line pl-3.5 text-[12px] text-muted lg:flex">
              <span className="font-medium text-ink">{activeRoute.route.shortName}</span>
              <span className="max-w-[220px] truncate text-faint">{activeTitle}</span>
              <span className="text-line-strong">·</span>
              <span className="tabular-nums">{(activeRoute.route.distanceM / 1000).toFixed(1)} km</span>
              {hasStages && (
                <>
                  <span className="text-line-strong">·</span>
                  <span>{activeRoute.route.stageCount} stages</span>
                </>
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:gap-2">
          {activeRoute && (
            <nav className="hidden items-center gap-1 md:flex" aria-label="Route views">
              <TopNavButton active={panelTab === "overview" && !statsOpen} onClick={() => { setPanelTab("overview"); setStatsOpen(false); }}>
                Overview
              </TopNavButton>
              {hasStages && (
                <TopNavButton active={panelTab === "stages" && !statsOpen} onClick={() => { setPanelTab("stages"); setStatsOpen(false); }}>
                  Stages
                  <span className="ml-1.5 rounded bg-chip px-1.5 py-px text-[11px] text-muted tabular-nums">
                    {activeRoute.route.stageCount}
                  </span>
                </TopNavButton>
              )}
              <TopNavButton active={statsOpen} onClick={() => { setLayersOpen(false); openStats(); }}>
                Statistics
              </TopNavButton>
              {hasAnyLayers && (
                <>
                  <span className="mx-1.5 h-4 w-px bg-line" />
                  <button
                    type="button"
                    data-layers-toggle
                    onClick={() => setLayersOpen((v) => !v)}
                    aria-expanded={layersOpen}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium transition ${
                      layersOpen ? "border-trail bg-trail text-on-ink" : "border-line-strong bg-card text-ink hover:bg-wash"
                    }`}
                  >
                    <IconLayers size={14} />
                    Layers
                    <span
                      className={`rounded px-1.5 py-px text-[11px] tabular-nums ${layersOpen ? "bg-on-ink/20 text-on-ink" : "bg-chip text-muted"}`}
                    >
                      {activeLayerCount}
                    </span>
                  </button>
                </>
              )}
            </nav>
          )}

          {activeRoute && (
            <div className="flex items-center gap-1.5 md:hidden">
              {hasAnyLayers && (
                <button
                  type="button"
                  data-layers-toggle
                  onClick={() => setMobileSheet("layers")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong bg-card px-3 text-[12.5px] font-medium text-ink"
                >
                  <IconLayers size={14} />
                  Layers
                </button>
              )}
              <button
                type="button"
                onClick={() => openMobileRoute("overview")}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong bg-card px-3 text-[12.5px] font-medium text-ink"
              >
                <IconInfo size={14} />
                Route
              </button>
            </div>
          )}

          {activeRoute && (
            <button
              type="button"
              onClick={goAllTrails}
              className="inline-flex h-10 items-center gap-1 rounded-md border border-line-strong bg-card px-2 text-[12px] font-medium text-ink transition hover:bg-wash sm:h-8 sm:gap-1.5 sm:px-3"
            >
              <IconChevronLeft size={14} />
              All routes
            </button>
          )}

          <Link
            href="/about"
            className={`${activeRoute ? "hidden md:inline-flex" : "inline-flex"} h-10 items-center rounded-md px-2.5 text-[12px] font-medium text-muted transition hover:bg-wash hover:text-ink sm:h-8`}
          >
            About
          </Link>

          <ThemeToggle />
        </div>
      </header>

      {/* Entry view: guided tour of featured routes */}
      {catalog && view === "world" && worldMode === "featured" && featuredRoute && (
        <EntryCarousel
          routes={featuredRoutes}
          index={featuredIndexSafe}
          autoplayOn={autoplayOn}
          onAdvance={advanceFeatured}
          onManualSelect={selectFeatured}
          onToggleAutoplay={toggleAutoplay}
          onEnterRoute={selectRoute}
          onShowAll={goAllTrails}
          loadingSlug={routeLoading}
          totalRoutes={catalog.routes.length}
        />
      )}

      {/* All-trails explorer: world map with pins, search, filters and cards */}
      {catalog && view === "world" && worldMode === "all" && (
        <WorldOverlay catalog={catalog} onEnterRoute={selectRoute} onShowFeatured={showFeatured} loadingSlug={routeLoading} />
      )}

      {activeRoute && activeNameParts && (
        <>
          {/* ---------------- Desktop left panel ---------------- */}
          <aside
            className="absolute top-[68px] left-3 z-30 hidden w-[338px] flex-col overflow-hidden rounded-lg border border-line bg-card md:flex"
            style={{ bottom: "var(--ta-panel-bottom)" }}
            aria-label="Route information"
          >
            <div ref={leftPanelScrollRef} className="ta-scroll min-h-0 flex-1 overflow-y-auto">
              {panelTab === "overview" || !hasStages ? (
                <RouteOverviewContent
                  data={activeRoute}
                  titleMain={activeNameParts.main}
                  titleItalic={activeNameParts.italic}
                  onExploreStages={() => setPanelTab("stages")}
                  onDownloadGpx={handleDownloadRoute}
                />
              ) : (
                <StagesListContent data={activeRoute} selectedStage={selectedStage} onSelectStage={selectStage} />
              )}
            </div>
          </aside>

          {/* ---------------- Desktop right panel ---------------- */}
          {rightPanelOpen && (
            <aside
              className="absolute top-[68px] right-3 z-30 hidden w-[354px] flex-col overflow-hidden rounded-lg border border-line bg-card md:flex"
              style={{ bottom: "var(--ta-panel-bottom)" }}
              aria-label="Details"
            >
              {statsOpen ? (
                <>
                  <div className="flex shrink-0 items-center justify-between border-b border-line/80 px-4 py-2.5">
                    <span className="text-[11px] font-medium tracking-[0.09em] text-faint uppercase">Statistics</span>
                    <button type="button" onClick={() => setStatsOpen(false)} className="ta-icon-btn" aria-label="Close statistics">
                      <IconClose size={14} />
                    </button>
                  </div>
                  <div ref={rightPanelScrollRef} className="ta-scroll min-h-0 flex-1 overflow-y-auto">
                    <StatsContent data={activeRoute} selectedStage={selectedStage} />
                  </div>
                </>
              ) : selectedPoi ? (
                <div ref={rightPanelScrollRef} className="ta-scroll min-h-0 flex-1 overflow-y-auto">
                  <PoiDetailContent
                    poi={selectedPoi.properties}
                    routeName={activeRoute.route.shortName}
                    hasStages={hasStages}
                    onClose={clearPoi}
                    onShowStage={showStageFromPoi}
                  />
                </div>
              ) : selectedStageObj ? (
                <div ref={rightPanelScrollRef} className="ta-scroll min-h-0 flex-1 overflow-y-auto">
                  <StageDetailContent
                    data={activeRoute}
                    stage={selectedStageObj}
                    onSelectPoi={selectPoi}
                    onDownloadGpx={handleDownloadStage}
                    onSelectStage={selectStage}
                    onClearStage={clearStage}
                  />
                </div>
              ) : null}
            </aside>
          )}

          {/* ---------------- Desktop layers popover ---------------- */}
          {layersOpen && hasAnyLayers && (
            <div
              ref={layersPopoverRef}
              className="absolute top-[60px] right-4 z-50 hidden max-h-[calc(100dvh-300px)] w-[306px] overflow-y-auto rounded-lg border border-line bg-card md:block"
            >
              <LayersContent
                data={activeRoute}
                layers={layers}
                onToggle={toggleLayer}
                onSetGroup={setGroupLayers}
                showStages={hasStages}
              />
            </div>
          )}

          {/* ---------------- Elevation profile ---------------- */}
          <div
            className="ta-profile-wrap pointer-events-none absolute inset-x-0 bottom-0 z-30 px-0 sm:inset-x-3 sm:bottom-3"
            style={{ height: isMobile ? (profileExpanded ? 208 : 94) : profileExpanded ? 186 : 56 }}
          >
            <ProfilePanel
              profile={activeRoute.profile}
              stages={activeRoute.route.stages}
              selectedStage={selectedStage}
              expanded={profileExpanded}
              onToggleExpanded={() => setProfileExpanded((v) => !v)}
              onHoverSample={handleHoverSample}
              onSelectStage={selectStage}
              onClearStage={clearStage}
              compact={isMobile || !profileExpanded}
              datasetLabel={datasetBadge(activeRoute.profile.elevationSource)}
            />
          </div>

          {/* ---------------- Attribution ---------------- */}
          <div
            className="pointer-events-none absolute right-2 z-20 hidden text-[11px] text-faint sm:block"
            style={{ bottom: "calc(var(--ta-panel-bottom) + 4px)" }}
          >
            <span className="pointer-events-auto rounded bg-paper/85 px-1.5 py-0.5">
              © <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · ©{" "}
              <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors · Terrain Mapzen/AWS · Made by{" "}
              <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" href="https://mendiak.github.io/portfolio/" target="_blank" rel="noreferrer">Mikel Aramendia</a> ·{" "}
              <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" href="https://buymeacoffee.com/mendiak" target="_blank" rel="noreferrer">Buy me a coffee</a>
            </span>
          </div>

          {/* ---------------- Mobile bottom sheet ---------------- */}
          {mobileSheet && (
            <div className="absolute inset-0 z-40 md:hidden">
              <div className="absolute inset-0" style={{ background: "var(--ui-backdrop)" }} onClick={() => setMobileSheet(null)} />
              <div className="absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col overflow-hidden rounded-t-lg border-t border-line bg-card">
                <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-line/80 px-4 pt-4 pb-2">
                  <span className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-line-strong" />
                  {mobileSheet === "route" ? (
                    <div className="flex items-center gap-1">
                      <SheetTab active={mobileTab === "overview"} onClick={() => setMobileTab("overview")}>Overview</SheetTab>
                      {hasStages && <SheetTab active={mobileTab === "stages"} onClick={() => setMobileTab("stages")}>Stages</SheetTab>}
                      <SheetTab active={mobileTab === "stats"} onClick={() => setMobileTab("stats")}>Stats</SheetTab>
                    </div>
                  ) : mobileSheet === "layers" ? (
                    <span className="text-[11px] font-semibold tracking-[0.1em] text-faint uppercase">Map layers</span>
                  ) : (
                    <span className="sr-only">Details</span>
                  )}
                  <button type="button" onClick={() => setMobileSheet(null)} className="ta-icon-btn ml-auto" aria-label="Close panel">
                    <IconClose size={15} />
                  </button>
                </div>
                <div ref={sheetScrollRef} className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
                  {mobileSheet === "route" && mobileTab === "overview" && (
                    <RouteOverviewContent
                      data={activeRoute}
                      titleMain={activeNameParts.main}
                      titleItalic={activeNameParts.italic}
                      onExploreStages={() => setMobileTab("stages")}
                      onDownloadGpx={handleDownloadRoute}
                    />
                  )}
                  {mobileSheet === "route" && mobileTab === "stages" && hasStages && (
                    <StagesListContent data={activeRoute} selectedStage={selectedStage} onSelectStage={selectStage} />
                  )}
                  {mobileSheet === "route" && mobileTab === "stats" && (
                    <StatsContent data={activeRoute} selectedStage={selectedStage} />
                  )}
                  {mobileSheet === "layers" && (
                    <LayersContent
                      data={activeRoute}
                      layers={layers}
                      onToggle={toggleLayer}
                      onSetGroup={setGroupLayers}
                      showStages={hasStages}
                    />
                  )}
                  {mobileSheet === "stage" && selectedStageObj && (
                    <StageDetailContent
                      data={activeRoute}
                      stage={selectedStageObj}
                      onSelectPoi={selectPoi}
                      onDownloadGpx={handleDownloadStage}
                      onSelectStage={selectStage}
                      onClearStage={clearStage}
                    />
                  )}
                  {mobileSheet === "poi" && selectedPoi && (
                    <PoiDetailContent
                      poi={selectedPoi.properties}
                      routeName={activeRoute.route.shortName}
                      hasStages={hasStages}
                      onClose={clearPoi}
                      onShowStage={showStageFromPoi}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Toast for route load errors */}
      {toast && (
        <div role="status" className="absolute top-[64px] left-1/2 z-[60] w-[min(92vw,440px)] -translate-x-1/2 rounded-lg border border-accent bg-card px-4 py-2.5 text-[12px] text-ink">
          {toast}
        </div>
      )}

      {routeLoading && (
        <div className="absolute inset-0 z-[65] flex flex-col items-center justify-center bg-paper/80 px-6 text-center">
          <IconMountain size={38} className="text-trail" />
          <div className="mt-3 font-serif text-[30px] leading-tight text-ink">
            {loadingRouteSummary ? splitRouteName(loadingRouteSummary.name, loadingRouteSummary.shortName).full : "Loading route"}
          </div>
          <div className="ta-eyebrow mt-2">Preparing map, elevation profile &amp; statistics…</div>
        </div>
      )}
    </div>
  );
}

/** Fisher-Yates shuffle driven by a seeded PRNG so a render is reproducible. */
function shuffleRoutes(routes: RouteSummary[], seed: number): RouteSummary[] {
  const out = [...routes];
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Keep the shareable ?route=<slug> query in sync with the in-app route view. */
function syncRouteParam(slug: string | null) {
  try {
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set("route", slug);
    else url.searchParams.delete("route");
    window.history.replaceState(window.history.state, "", url);
  } catch {
    // History may be unavailable in sandboxed contexts; navigation still works.
  }
}

/** "GR 11 · Senda Pirenaica" → { main: "GR 11", italic: "Senda Pirenaica" } */
function splitRouteName(name: string, shortName: string) {
  if (name.startsWith(`${shortName} · `)) {
    return { main: shortName, italic: name.slice(shortName.length + 3), full: name };
  }
  return { main: name, italic: "", full: name };
}

function datasetBadge(elevationSource: string): string {
  if (/EU-DEM/i.test(elevationSource)) return "EU-DEM 25 m";
  if (/SRTM/i.test(elevationSource)) return "SRTM 90 m";
  return "DEM";
}

// --------------------------------------------------------- nav primitives

function TopNavButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 items-center rounded-md px-3 text-[12px] font-medium transition ${
        active ? "bg-selected text-ink" : "text-muted hover:bg-wash hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function SheetTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative inline-flex h-10 items-center rounded-md px-3 text-[13px] font-medium transition ${
        active ? "bg-selected text-ink" : "text-muted"
      }`}
    >
      {children}
    </button>
  );
}
