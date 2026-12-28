"use client";

import { useEffect, useRef, useState } from "react";
import type { FilterSpecification, Map as MlMap, MapMouseEvent, StyleSpecification, GeoJSONSource } from "maplibre-gl";
import { buildMapStyle, MAP_DATA, type MapTheme } from "@/lib/mapStyle";
import { LAYER_DEFS, type LayerId } from "@/lib/layers";
import { CATEGORY_LABELS, formatKm, formatSigned, subcategoryLabel } from "@/lib/format";
import { buildFullRouteCoords } from "@/lib/profile";
import type { Catalog, LoadedData, LonLat, PoiFeature, Stage } from "@/lib/types";

export interface FitRequest {
  kind: "route" | "stage" | "world";
  stage?: number;
  ts: number;
  /** Also return the camera to north-up, top-down. */
  resetOrientation?: boolean;
}

export type WorldMode = "featured" | "all";

/** Terrain camera presets: off (flat), standard 3D, and a steeper relief view. */
export type TerrainPreset = "off" | "3d" | "steep";

const TERRAIN_PRESETS = {
  "3d": { pitch: 56, exaggeration: 1.6 },
  steep: { pitch: 68, exaggeration: 2.2 },
} as const;

/** Route currently shown by the entry carousel ("featured" world mode). */
export interface FeaturedRoute {
  slug: string;
  bbox: [number, number, number, number];
  line: LonLat[] | null;
}

interface HoverSamplePoint {
  lon: number;
  lat: number;
}

interface MapViewProps {
  catalog: Catalog;
  data: LoadedData | null;
  view: "world" | "route";
  /** In the world view: guided carousel ("featured") or the all-trails map ("all"). */
  worldMode: WorldMode;
  featured: FeaturedRoute | null;
  selectedStage: number | null;
  selectedPoiId: string | null;
  hoverSample: HoverSamplePoint | null;
  layers: Record<LayerId, boolean>;
  fitRequest: FitRequest | null;
  onSelectStage: (stage: number) => void;
  onSelectPoi: (poi: PoiFeature | null) => void;
  onSelectRoute: (slug: string) => void;
  onClearPoi: () => void;
  onResetView: () => void;
  /** The user panned or zoomed the map themselves (entry view stops autoplay). */
  onUserExplore: () => void;
  showZoomControls: boolean;
  theme: MapTheme;
  terrainPreset: TerrainPreset;
  onTerrainPresetChange: (preset: TerrainPreset) => void;
}

interface TooltipState {
  x: number;
  y: number;
  title: string;
  subtitle: string;
}

// Map layer id → group of our layer ids it belongs to
const GROUP_LAYER_IDS: Record<string, string[]> = {
  protected: ["ta-protected-fill", "ta-protected-outline"],
  rivers: ["ta-rivers-line"],
  lakes: ["ta-lakes-circle", "ta-lakes-label"],
  variants: ["ta-variants-line"],
  stages: ["ta-stages-casing", "ta-stages-line", "ta-stages-hit"],
  refuge: ["ta-refuges-circle", "ta-refuges-label"],
  accommodation: ["ta-accommodation-circle"],
  village: ["ta-villages-circle", "ta-villages-label"],
  peak: ["ta-peaks-symbol", "ta-peaks-label"],
  pass: ["ta-passes-circle"],
  water: ["ta-water-circle"],
  transport: ["ta-transport-circle"],
};

const POI_INTERACTIVE = [
  { layer: "ta-refuges-circle", group: "refuge" },
  { layer: "ta-accommodation-circle", group: "accommodation" },
  { layer: "ta-villages-circle", group: "village" },
  { layer: "ta-peaks-symbol", group: "peak" },
  { layer: "ta-passes-circle", group: "pass" },
  { layer: "ta-water-circle", group: "water" },
  { layer: "ta-transport-circle", group: "transport" },
  { layer: "ta-lakes-circle", group: "lakes" },
  { layer: "ta-rivers-line", group: "rivers" },
  { layer: "ta-protected-fill", group: "protected" },
] as const;

export default function MapView({
  catalog,
  data,
  view,
  worldMode,
  featured,
  selectedStage,
  selectedPoiId,
  hoverSample,
  layers,
  fitRequest,
  onSelectStage,
  onSelectPoi,
  onSelectRoute,
  onClearPoi,
  onResetView,
  onUserExplore,
  showZoomControls,
  theme,
  terrainPreset,
  onTerrainPresetChange,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const maplibreRef = useRef<typeof import("maplibre-gl") | null>(null);
  const readyRef = useRef(false);
  const lastWorldFocus = useRef<string | null>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const veilVisibleRef = useRef(true);
  const veilToken = useRef(0);
  const [mapReady, setMapReady] = useState(false);
  // Bumped every time the style (basemap + glyphs) finishes loading, including
  // after a light/dark swap, so the data layers can be re-added on top of it.
  const [styleEpoch, setStyleEpoch] = useState(0);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const hoverThrottle = useRef(0);
  const themeRef = useRef<MapTheme>(theme);
  const appliedThemeRef = useRef<MapTheme>(theme);
  const pal = MAP_DATA[theme];

  // Latest callbacks in refs so map handlers always see fresh props.
  const cbRef = useRef({ onSelectStage, onSelectPoi, onSelectRoute, onClearPoi, onUserExplore, view, worldMode });
  const layersRef = useRef(layers);
  const viewRef = useRef(view);
  const worldModeRef = useRef(worldMode);
  const featuredRef = useRef(featured);
  useEffect(() => {
    cbRef.current = { onSelectStage, onSelectPoi, onSelectRoute, onClearPoi, onUserExplore, view, worldMode };
    viewRef.current = view;
    worldModeRef.current = worldMode;
    featuredRef.current = featured;
  }, [onSelectStage, onSelectPoi, onSelectRoute, onClearPoi, onUserExplore, view, worldMode, featured]);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  // Entry-view fade veil. Opacity is driven straight on the DOM element so the
  // map can be swapped while fully covered without a React render per frame.
  const setVeil = (visible: boolean, instant: boolean) => {
    const el = veilRef.current;
    if (!el) return;
    veilVisibleRef.current = visible;
    el.style.transitionDuration = instant ? "0ms" : visible ? "200ms" : "420ms";
    el.style.transitionTimingFunction = visible ? "ease-in" : "ease-out";
    el.style.opacity = visible ? "1" : "0";
  };

  // ------------------------------------------------------------------ init
  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;

    (async () => {
      const mod = await import("maplibre-gl");
      if (cancelled) return;
      // Serve the worker from /public (same-origin module worker). Works around
      // Turbopack mis-resolving maplibre-gl's worker asset URL (next.js#99674).
      if (typeof mod.setWorkerUrl === "function") {
        mod.setWorkerUrl("/maplibre-gl-worker.mjs");
      }
      const maplibregl = mod;
      maplibreRef.current = maplibregl;
      appliedThemeRef.current = themeRef.current;

      const map = new maplibregl.Map({
        container: el,
        style: buildMapStyle(themeRef.current) as unknown as StyleSpecification,
        center: [6, 34],
        zoom: 1.2,
        minZoom: 1,
        maxZoom: 17,
        attributionControl: false,
        // Free camera: right-drag (or two fingers) to rotate & tilt into 3D terrain.
        dragRotate: true,
        pitchWithRotate: true,
        touchPitch: true,
        maxPitch: 68,
        fadeDuration: 150,
        canvasContextAttributes: { antialias: true },
      });
      mapRef.current = map;

      map.on("style.load", () => {
        if (cancelled) return;
        setStyleEpoch((e) => e + 1);
      });

      map.on("load", () => {
        if (cancelled) return;
        readyRef.current = true;
        setMapReady(true);
        const isMobile = window.innerWidth < 768;
        map.jumpTo({
          center: isMobile ? [8, 24] : [6, 30],
          zoom: isMobile ? 0.9 : 1.25,
        });
      });

      // --- interactions -------------------------------------------------
      map.on("click", (e: MapMouseEvent) => {
        if (!readyRef.current) return;
        // A click moves the camera or the view; a tooltip left over from the
        // previous hover would point at the wrong place.
        setTooltip(null);
        const hit = pickFeature(map, e.point.x, e.point.y, layersRef.current);
        const cur = cbRef.current;
        if (!hit) {
          cur.onClearPoi();
          return;
        }
        if (cur.view === "world") {
          const props = hit.feature.properties ?? {};
          if (props.cluster) {
            // Cluster bubble: zoom in until its routes separate into pins.
            void zoomIntoCluster(map, hit.feature);
            return;
          }
          // World markers carry the slug of the route.
          const slug = String(props.slug ?? "");
          if (slug) cur.onSelectRoute(slug);
          return;
        }
        if (hit.kind === "poi") {
          cur.onSelectPoi(hit.feature as unknown as PoiFeature);
        } else if (hit.kind === "stage") {
          cur.onSelectStage(Number(hit.feature.properties?.number));
        }
      });

      map.on("mousemove", (e: MapMouseEvent) => {
        if (!readyRef.current) return;
        const now = performance.now();
        if (now - hoverThrottle.current < 60) return;
        hoverThrottle.current = now;
        const hit = pickFeature(map, e.point.x, e.point.y, layersRef.current);
        if (!hit) {
          map.getCanvas().style.cursor = "";
          setTooltip(null);
          return;
        }
        map.getCanvas().style.cursor = "pointer";
        const props = hit.feature.properties || {};
        let title = String(props.name || "");
        let subtitle = "";
        if (props.cluster) {
          const n = Number(props.point_count);
          title = `${n} ${n === 1 ? "trail" : "trails"} here`;
          subtitle = "Click to zoom in and pick one";
        } else if (props.slug) {
          title = String(props.label || props.slug);
          subtitle = "Click to open the route";
        } else if (hit.kind === "stage") {
          const n = Number(props.number);
          title = `Stage ${n} · ${props.from} → ${props.to}`;
          subtitle = `${formatKm(Number(props.distanceM))} · ${formatSigned(Number(props.ascentM))}`;
        } else {
          const cat = String(props.category || "");
          const sub = subcategoryLabel(props.subcategory ? String(props.subcategory) : null);
          const ele = props.elevationM != null ? `${Number(props.elevationM).toLocaleString("en-US")} m` : "";
          subtitle = [sub || CATEGORY_LABELS[cat] || cat, ele].filter(Boolean).join(" · ");
        }
        setTooltip({ x: e.point.x, y: e.point.y, title, subtitle });
      });

      // User-driven camera moves in the entry view stop the carousel autoplay.
      // Programmatic flyTo/fitBounds emit these events without an originalEvent.
      const onUserCameraMove = (e: { originalEvent?: unknown }) => {
        if (!e.originalEvent) return;
        const cur = cbRef.current;
        if (cur.view === "world" && cur.worldMode === "featured") cur.onUserExplore();
      };
      map.on("dragstart", onUserCameraMove);
      map.on("zoomstart", onUserCameraMove);
      map.on("rotatestart", onUserCameraMove);
      map.on("pitchstart", onUserCameraMove);

      map.getCanvas().addEventListener("mouseleave", () => {
        setTooltip(null);
      });
    })();

    return () => {
      cancelled = true;
      readyRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // ------------------------------------------------------ light / dark swap
  // Rebuilds the whole MapLibre style (basemap colours are part of the style).
  // `style.load` then bumps styleEpoch, which re-adds the data layers below.
  useEffect(() => {
    themeRef.current = theme;
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (appliedThemeRef.current === theme) return;
    appliedThemeRef.current = theme;
    map.setStyle(buildMapStyle(theme) as unknown as StyleSpecification);
  }, [theme, mapReady]);

  // ------------------------------------------------------- route layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;

    const { route, pois } = data;
    const routeCoords = route.stages.length
      ? buildFullRouteCoords(route)
      : data.profile.samples.map((p) => [p[3], p[4]] as [number, number]);
    const routeFC = {
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          properties: { id: route.slug, name: route.name },
          geometry: { type: "LineString" as const, coordinates: routeCoords },
        },
      ],
    };
    const stagesFC = {
      type: "FeatureCollection" as const,
      features: route.stages.map((s) => ({
        type: "Feature" as const,
        id: s.number,
        properties: {
          number: s.number,
          name: s.name,
          from: s.from,
          to: s.to,
          distanceM: s.distanceM,
          ascentM: s.ascentM,
        },
        geometry: { type: "LineString" as const, coordinates: s.coords },
      })),
    };
    const variantsFC = {
      type: "FeatureCollection" as const,
      features: route.variants.map((v) => ({
        type: "Feature" as const,
        properties: { id: v.id, ref: v.ref, name: v.name },
        geometry: { type: "LineString" as const, coordinates: v.coords },
      })),
    };

    if (map.getSource("ta-route")) {
      // Another route was opened: refresh all route-scoped sources in place.
      (map.getSource("ta-route") as GeoJSONSource).setData(routeFC as unknown as GeoJSON.GeoJSON);
      (map.getSource("ta-stages") as GeoJSONSource).setData(stagesFC as unknown as GeoJSON.GeoJSON);
      (map.getSource("ta-variants") as GeoJSONSource).setData(variantsFC as unknown as GeoJSON.GeoJSON);
      (map.getSource("ta-pois") as GeoJSONSource).setData(pois as unknown as GeoJSON.GeoJSON);
      applyVisibility(map, viewRef.current, layersRef.current, pal, worldModeRef.current);
      return;
    }

    addPeakIcon(map, pal);

    map.addSource("ta-route", { type: "geojson", data: routeFC as unknown as GeoJSON.GeoJSON });
    map.addSource("ta-stages", { type: "geojson", data: stagesFC as unknown as GeoJSON.GeoJSON });
    map.addSource("ta-variants", { type: "geojson", data: variantsFC as unknown as GeoJSON.GeoJSON });
    map.addSource("ta-pois", { type: "geojson", data: pois as unknown as GeoJSON.GeoJSON });
    map.addSource("ta-hover", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
      tolerance: 0,
    });

    const zm = (stops: [number, number][]) =>
      ["interpolate", ["linear"], ["zoom"], ...stops.flat()] as unknown as number;

    // ----- protected areas
    map.addLayer({
      id: "ta-protected-fill",
      type: "fill",
      source: "ta-pois",
      filter: ["==", ["get", "category"], "protected"],
      paint: {
        "fill-color": pal.protectedFill,
        "fill-opacity": theme === "dark" ? 0.16 : 0.2,
        "fill-outline-color": pal.protectedOutline,
      },
    });
    map.addLayer({
      id: "ta-protected-outline",
      type: "line",
      source: "ta-pois",
      filter: ["==", ["get", "category"], "protected"],
      paint: { "line-color": pal.protectedLine, "line-width": 1, "line-opacity": 0.55 },
    });

    // ----- rivers
    map.addLayer({
      id: "ta-rivers-line",
      type: "line",
      source: "ta-pois",
      minzoom: 9.5,
      filter: ["==", ["get", "category"], "river"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": pal.river,
        "line-width": zm([
          [8, 0.6],
          [12, 1.3],
          [15, 2.4],
        ]),
        "line-opacity": 0.8,
      },
    });

    // ----- variants
    map.addLayer({
      id: "ta-variants-line",
      type: "line",
      source: "ta-variants",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": pal.variant,
        "line-width": zm([
          [8, 1.1],
          [12, 1.8],
          [15, 2.6],
        ]),
        "line-dasharray": [1.6, 1.4],
        "line-opacity": 0.9,
      },
    });

    // ----- main trail
    map.addLayer({
      id: "ta-route-casing",
      type: "line",
      source: "ta-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": pal.casing,
        "line-width": zm([
          [2, 3.4],
          [6, 5],
          [9, 6.5],
          [13, 8],
        ]),
        "line-opacity": 0.9,
      },
    });
    map.addLayer({
      id: "ta-route-line",
      type: "line",
      source: "ta-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": pal.route,
        "line-width": zm([
          [2, 1.8],
          [6, 2.8],
          [9, 3.6],
          [13, 4.4],
        ]),
      },
    });

    map.addLayer({
      id: "ta-stages-casing",
      type: "line",
      source: "ta-stages",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": pal.casing,
        "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 8.5, 5.4],
        "line-opacity": 0.85,
      },
    });
    map.addLayer({
      id: "ta-stages-line",
      type: "line",
      source: "ta-stages",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["case", ["boolean", ["feature-state", "selected"], false], pal.selected, pal.route],
        "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 4.4, 3.1],
      },
    });
    map.addLayer({
      id: "ta-stages-hit",
      type: "line",
      source: "ta-stages",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#000000", "line-width": 16, "line-opacity": 0 },
    });

    // ----- POI layers
    const circleBase = {
      "circle-stroke-color": pal.poiStroke,
      "circle-stroke-width": 1.6,
    };

    // lakes
    map.addLayer({
      id: "ta-lakes-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 10,
      filter: ["==", ["get", "category"], "lake"],
      paint: {
        ...circleBase,
        "circle-color": pal.lake,
        "circle-radius": zm([
          [8, 2.4],
          [12, 4.6],
          [15, 6.5],
        ]),
      },
    });
    map.addLayer({
      id: "ta-lakes-label",
      type: "symbol",
      source: "ta-pois",
      minzoom: 11,
      filter: ["==", ["get", "category"], "lake"],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Italic"],
        "text-size": 10.5,
        "text-offset": [0, 0.9],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: { "text-color": pal.lakeLabel, "text-halo-color": pal.labelHalo, "text-halo-width": 1.4 },
    });

    // villages
    map.addLayer({
      id: "ta-villages-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 8,
      filter: ["==", ["get", "category"], "village"],
      paint: {
        ...circleBase,
        "circle-color": pal.village,
        "circle-radius": zm([
          [8, 2.3],
          [11, 3.6],
          [14, 5],
        ]),
        "circle-stroke-width": 1.3,
      },
    });
    map.addLayer({
      id: "ta-villages-label",
      type: "symbol",
      source: "ta-pois",
      minzoom: 10.2,
      filter: ["==", ["get", "category"], "village"],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 9, 10.5, 13, 12.5],
        "text-offset": [0, 0.85],
        "text-anchor": "top",
        "text-max-width": 8,
        "text-optional": true,
      },
      paint: { "text-color": pal.villageLabel, "text-halo-color": pal.labelHalo, "text-halo-width": 1.6 },
    });

    // refuges
    map.addLayer({
      id: "ta-refuges-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 8,
      filter: ["==", ["get", "category"], "refuge"],
      paint: {
        ...circleBase,
        "circle-color": pal.refuge,
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          7,
          ["case", ["boolean", ["feature-state", "selected"], false], 8.5, 4.2],
          12,
          ["case", ["boolean", ["feature-state", "selected"], false], 8.5, 6.2],
        ],
        "circle-stroke-width": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          2.6,
          1.7,
        ],
        "circle-stroke-color": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          pal.selected,
          pal.poiStroke,
        ],
      },
    });
    map.addLayer({
      id: "ta-refuges-label",
      type: "symbol",
      source: "ta-pois",
      minzoom: 10.4,
      filter: ["==", ["get", "category"], "refuge"],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-offset": [0, 1],
        "text-anchor": "top",
        "text-max-width": 9,
        "text-optional": true,
      },
      paint: { "text-color": pal.refugeLabel, "text-halo-color": pal.labelHalo, "text-halo-width": 1.6 },
    });

    // accommodation
    map.addLayer({
      id: "ta-accommodation-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 10.5,
      filter: ["==", ["get", "category"], "accommodation"],
      paint: {
        ...circleBase,
        "circle-color": pal.accommodation,
        "circle-radius": 3.8,
        "circle-stroke-width": 1.3,
        "circle-opacity": 0.9,
      },
    });

    // peaks (triangle icon)
    map.addLayer({
      id: "ta-peaks-symbol",
      type: "symbol",
      source: "ta-pois",
      minzoom: 10.4,
      filter: ["==", ["get", "category"], "peak"],
      layout: {
        "icon-image": "ta-peak-tri",
        "icon-size": ["interpolate", ["linear"], ["zoom"], 6, 0.24, 12, 0.4, 15, 0.5],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
      paint: {
        "icon-opacity": 0.88,
      },
    });
    map.addLayer({
      id: "ta-peaks-label",
      type: "symbol",
      source: "ta-pois",
      minzoom: 12,
      filter: ["==", ["get", "category"], "peak"],
      layout: {
        "text-field": ["concat", ["get", "name"], ["case", ["has", "elevationM"], ["concat", "  ", ["to-string", ["get", "elevationM"]], " m"], ""]],
        "text-font": ["Noto Sans Regular"],
        "text-size": 10,
        "text-offset": [0, 0.95],
        "text-anchor": "top",
        "text-max-width": 10,
        "text-optional": true,
        "symbol-sort-key": ["coalesce", ["get", "elevationM"], 0],
      },
      paint: { "text-color": pal.peakLabel, "text-halo-color": pal.labelHalo, "text-halo-width": 1.4 },
    });

    // passes
    map.addLayer({
      id: "ta-passes-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 10,
      filter: ["==", ["get", "category"], "pass"],
      paint: {
        ...circleBase,
        "circle-color": pal.pass,
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          7,
          ["case", ["boolean", ["feature-state", "selected"], false], 7, 2.6],
          12,
          ["case", ["boolean", ["feature-state", "selected"], false], 7, 4.2],
        ],
        "circle-stroke-width": 1.4,
      },
    });

    // water sources
    map.addLayer({
      id: "ta-water-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 10.5,
      filter: ["==", ["get", "category"], "water"],
      paint: {
        ...circleBase,
        "circle-color": pal.water,
        "circle-radius": 3.4,
        "circle-stroke-width": 1.3,
      },
    });

    // transport
    map.addLayer({
      id: "ta-transport-circle",
      type: "circle",
      source: "ta-pois",
      minzoom: 9.5,
      filter: ["==", ["get", "category"], "transport"],
      paint: {
        ...circleBase,
        "circle-color": pal.transport,
        "circle-radius": 4,
        "circle-stroke-width": 1.4,
      },
    });

    // hover marker
    map.addLayer({
      id: "ta-hover-ring",
      type: "circle",
      source: "ta-hover",
      paint: {
        "circle-radius": 11,
        "circle-color": pal.hoverRing,
        "circle-stroke-color": pal.selected,
        "circle-stroke-width": 1.4,
      },
    });
    map.addLayer({
      id: "ta-hover-dot",
      type: "circle",
      source: "ta-hover",
      paint: {
        "circle-radius": 5,
        "circle-color": pal.hoverDot,
        "circle-stroke-color": pal.selected,
        "circle-stroke-width": 3,
      },
    });

    // Initial visibility
    applyVisibility(map, viewRef.current, layersRef.current, pal, worldModeRef.current);
    applySelection(map, selectedStage, selectedPoiId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, data, theme, styleEpoch]);

  // ------------------------------------------------ world route markers
  // One pin per documented route in catalog.json (all-trails map) plus the
  // simplified trace of the featured route currently shown by the carousel.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !catalog) return;
    const features = catalog.routes.map((r) => {
      const [w, s, e, n] = r.bbox;
      const title = r.name.startsWith(`${r.shortName} · `) ? r.name.slice(r.shortName.length + 3) : r.name;
      return {
        type: "Feature" as const,
        properties: { slug: r.slug, label: r.shortName, name: `${r.shortName} · ${title}` },
        geometry: { type: "Point" as const, coordinates: [(w + e) / 2, (s + n) / 2] },
      };
    });
    const fc = { type: "FeatureCollection" as const, features };
    // Routes that sit close together (the five European ones at world zoom)
    // are merged by MapLibre into a count bubble; clicking it zooms in until
    // the individual pins separate. Above clusterMaxZoom every route is a pin.
    if (!map.getSource("ta-world")) {
      map.addSource("ta-world", {
        type: "geojson",
        data: fc as unknown as GeoJSON.GeoJSON,
        cluster: true,
        clusterRadius: 46,
        clusterMaxZoom: 6,
      });
      const unclustered: FilterSpecification = ["!", ["has", "point_count"]];
      const clustered: FilterSpecification = ["has", "point_count"];
      const clusterCircle = ["step", ["get", "point_count"], 15, 3, 19, 6, 23] as unknown as number;
      const clusterPin = ["step", ["get", "point_count"], 10, 3, 12, 6, 15] as unknown as number;
      map.addLayer({
        id: "ta-world-ring",
        type: "circle",
        source: "ta-world",
        filter: unclustered,
        paint: {
          "circle-radius": 14,
          "circle-color": pal.worldRingFill,
          "circle-stroke-color": pal.worldRingStroke,
          "circle-stroke-width": 1.1,
        },
      });
      map.addLayer({
        id: "ta-world-pin",
        type: "circle",
        source: "ta-world",
        filter: unclustered,
        paint: {
          "circle-radius": 4.5,
          "circle-color": pal.worldPin,
          "circle-stroke-color": pal.poiStroke,
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "ta-world-label",
        type: "symbol",
        source: "ta-world",
        filter: unclustered,
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11.5,
          "text-offset": [0, -1.55],
          "text-anchor": "bottom",
          "text-allow-overlap": false,
          "text-optional": true,
        },
        paint: {
          "text-color": pal.worldLabel,
          "text-halo-color": pal.labelHalo,
          "text-halo-width": 2,
        },
      });
      // Cluster bubble: same visual language as a single pin (translucent ring
      // + solid accent dot), sized by how many routes it holds, with the count
      // in the middle.
      map.addLayer({
        id: "ta-world-cluster-ring",
        type: "circle",
        source: "ta-world",
        filter: clustered,
        paint: {
          "circle-radius": clusterCircle,
          "circle-color": pal.worldRingFill,
          "circle-stroke-color": pal.worldRingStroke,
          "circle-stroke-width": 1.1,
        },
      });
      map.addLayer({
        id: "ta-world-cluster-pin",
        type: "circle",
        source: "ta-world",
        filter: clustered,
        paint: {
          "circle-radius": clusterPin,
          "circle-color": pal.worldPin,
          "circle-stroke-color": pal.poiStroke,
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "ta-world-cluster-count",
        type: "symbol",
        source: "ta-world",
        filter: clustered,
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11,
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": pal.casing,
        },
      });
    } else {
      (map.getSource("ta-world") as GeoJSONSource).setData(fc as unknown as GeoJSON.GeoJSON);
    }

    // Featured route preview trace (entry carousel): a single highlighted line.
    // It is (re)filled here so a style reload (theme switch) restores it; the
    // per-slide swap itself happens inside the fade transition below, so the
    // line never changes while the map is visible.
    const lineFC = previewLineFC(featuredRef.current);
    if (!map.getSource("ta-preview")) {
      map.addSource("ta-preview", { type: "geojson", data: lineFC as unknown as GeoJSON.GeoJSON });
      map.addLayer({
        id: "ta-preview-casing",
        type: "line",
        source: "ta-preview",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": pal.casing,
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 5.5, 6, 7.5, 10, 9.5] as unknown as number,
        },
      });
      map.addLayer({
        id: "ta-preview-line",
        type: "line",
        source: "ta-preview",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": pal.selected,
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 2.6, 6, 3.8, 10, 5.2] as unknown as number,
        },
      });
    } else {
      (map.getSource("ta-preview") as GeoJSONSource).setData(lineFC as unknown as GeoJSON.GeoJSON);
    }

    applyVisibility(map, viewRef.current, layersRef.current, pal, worldModeRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, catalog, theme, styleEpoch, worldMode]);

  // ------------------------------------------------------- 3D terrain
  // Enabled from the "3D" map control. Disabled while in the World Explorer
  // so the global view stays flat and readable.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const active = terrainPreset !== "off" && view === "route";
    try {
      if (active) {
        const { exaggeration } = TERRAIN_PRESETS[terrainPreset];
        map.setTerrain({ source: "terrain3d", exaggeration });
      } else {
        map.setTerrain(null);
      }
    } catch {
      // Terrain unavailable (e.g. WebGL context limits) - keep the 2D map usable.
    }
  }, [mapReady, terrainPreset, view, styleEpoch]);

  const selectTerrainPreset = (preset: Exclude<TerrainPreset, "off">) => {
    const map = mapRef.current;
    if (!map) return;
    const next: TerrainPreset = terrainPreset === preset ? "off" : preset;
    onTerrainPresetChange(next);
    if (next === "off") {
      map.easeTo({ pitch: 0, bearing: 0, duration: 1000, essential: true });
    } else {
      map.easeTo({ pitch: TERRAIN_PRESETS[next].pitch, duration: 1500, essential: true });
    }
  };

  const rotateBy = (deltaDeg: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ bearing: map.getBearing() + deltaDeg, duration: 550, essential: true });
  };

  // --------------------------------------------------------- visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data || !map.getSource("ta-route")) return;
    applyVisibility(map, view, layers, pal, worldMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, data, view, worldMode, layers, theme, styleEpoch]);

  // ---------------------------------------------------------- selection
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data || !map.getSource("ta-route")) return;
    applySelection(map, selectedStage, selectedPoiId);
  }, [mapReady, data, selectedStage, selectedPoiId, styleEpoch]);

  // ------------------------------------------------------- hover sample
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;
    const src = map.getSource("ta-hover") as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: "FeatureCollection",
      features: hoverSample
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "Point", coordinates: [hoverSample.lon, hoverSample.lat] },
            },
          ]
        : [],
    });
  }, [mapReady, data, hoverSample, styleEpoch]);

  // ------------------------------------------------------------- fitting
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !fitRequest) return;
    const mobile = window.innerWidth < 768;
    if (fitRequest.kind === "world") {
      map.flyTo({
        center: mobile ? [8, 24] : [6, 30],
        zoom: mobile ? 0.9 : 1.25,
        pitch: 0,
        bearing: 0,
        duration: 1400,
        essential: true,
      });
      return;
    }
    if (!data) return;
    // Resetting the view (parent clears the terrain preset) returns to flat, north-up.
    if (fitRequest.kind === "route") {
      const [w, s, e, n] = data.route.bbox;
      const compact = window.innerWidth < 1100;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        {
          padding: mobile
            ? { top: 74, bottom: 190, left: 16, right: 16 }
            : { top: 84, bottom: 210, left: compact ? 360 : 400, right: 56 },
          maxZoom: 10.5,
          duration: 1500,
          bearing: fitRequest.resetOrientation ? 0 : map.getBearing(),
          pitch: fitRequest.resetOrientation ? 0 : map.getPitch(),
        },
      );
      return;
    }
    if (fitRequest.kind === "stage" && fitRequest.stage) {
      const st = data.route.stages.find((x) => x.number === fitRequest.stage);
      if (!st) return;
      const [w, s, e, n] = st.bbox;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        {
          padding: mobile
            ? { top: 74, bottom: 235, left: 14, right: 14 }
            : { top: 92, bottom: 225, left: 380, right: 390 },
          maxZoom: 13.5,
          duration: 1400,
          bearing: fitRequest.resetOrientation ? 0 : map.getBearing(),
          pitch: fitRequest.resetOrientation ? 0 : map.getPitch(),
        },
      );
    }
  }, [mapReady, data, fitRequest]);

  // ------------------------------------------- featured-route transitions
  // The entry carousel does NOT fly the camera between routes: the map fades
  // to the paper colour, swaps the trace and jumps to the new framing while
  // fully covered, then fades back in. No continuous camera motion.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (view !== "world") {
      lastWorldFocus.current = null;
      setVeil(false, true);
      return;
    }
    if (worldMode === "all") {
      // The all-trails map is framed by the fitRequest "world" flyTo.
      lastWorldFocus.current = "all";
      setVeil(false, true);
      return;
    }
    const feat = featuredRef.current;
    if (!feat) {
      setVeil(false, true);
      return;
    }
    const key = `featured:${feat.slug}`;
    if (lastWorldFocus.current === key) return;
    lastWorldFocus.current = key;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      applyFeaturedRoute(map, feat);
      setVeil(false, true);
      return;
    }

    const token = ++veilToken.current;
    const alreadyCovered = veilVisibleRef.current;
    setVeil(true, alreadyCovered);
    let tSwap = 0;
    let tReveal = 0;
    let onIdle: (() => void) | null = null;
    const cleanup = () => {
      window.clearTimeout(tSwap);
      window.clearTimeout(tReveal);
      if (onIdle) {
        map.off("idle", onIdle);
        onIdle = null;
      }
    };
    const swap = () => {
      if (veilToken.current !== token) return;
      applyFeaturedRoute(map, feat);
      let revealed = false;
      const reveal = () => {
        if (revealed || veilToken.current !== token) return;
        revealed = true;
        cleanup();
        setVeil(false, false);
      };
      onIdle = reveal;
      map.on("idle", reveal);
      // Never keep the map hidden for long, even if tiles are slow.
      tReveal = window.setTimeout(reveal, 650);
    };
    // On first load the veil is already opaque; otherwise let it fade out.
    if (alreadyCovered) swap();
    else tSwap = window.setTimeout(swap, 210);

    return () => {
      // Invalidate any pending swap/reveal of this run (token is captured).
      veilToken.current = token + 1;
      cleanup();
    };
  }, [mapReady, view, worldMode, featured?.slug]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="ta-map absolute inset-0" />

      {/* Fade veil for entry-view route swaps (opacity driven by setVeil) */}
      <div ref={veilRef} aria-hidden className="pointer-events-none absolute inset-0 z-10 bg-paper opacity-100" />

      {tooltip && (
        <div
          className="pointer-events-none absolute z-30 max-w-[260px] -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-md border border-line bg-card px-3 py-2"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className="text-[12px] leading-snug font-medium text-ink">{tooltip.title}</div>
          {tooltip.subtitle && (
            <div className="mt-0.5 text-[11px] leading-snug text-muted">{tooltip.subtitle}</div>
          )}
        </div>
      )}

      {showZoomControls && (
        <div
          className="absolute top-[68px] z-20 flex flex-col gap-1.5"
          style={{ right: "var(--ta-right-inset, 12px)" }}
        >
          {/* Zoom: one joined control */}
          <div className="flex flex-col overflow-hidden rounded-md border border-line-strong bg-card">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Zoom in"
              title="Zoom in"
              className="ta-mapctl"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Zoom out"
              title="Zoom out"
              className="ta-mapctl border-t border-line"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          {/* Reset: flat, north-up, whole route (rotation is on right-drag / pinch) */}
          <button
            type="button"
            onClick={onResetView}
            aria-label="Reset view to the whole route, flat and north up"
            title="Reset view - flat, north up, full route"
            className="ta-btn-square"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {(["3d", "steep"] as const).map((preset) => {
            const active = terrainPreset === preset;
            const label = preset === "steep" ? "3D+" : "3D";
            const description =
              preset === "steep"
                ? "Steeper 3D terrain - stronger tilt to appreciate the relief"
                : "3D terrain - see the mountains and valleys";
            return (
              <button
                key={preset}
                type="button"
                onClick={() => selectTerrainPreset(preset)}
                aria-label={active ? "Switch to flat 2D map" : description}
                aria-pressed={active}
                title={active ? "Back to flat map" : description}
                className={`ta-btn-square text-[11px] font-semibold tracking-[0.03em] ${
                  active ? "!border-trail !bg-trail !text-on-ink" : ""
                }`}
              >
                {label}
              </button>
            );
          })}
          {/* Orbit controls: only needed once the terrain is tilted, to look
              behind ridges that hide parts of the route. */}
          {terrainPreset !== "off" && (
            <div className="flex flex-col overflow-hidden rounded-md border border-line-strong bg-card">
              <button
                type="button"
                onClick={() => rotateBy(-30)}
                aria-label="Rotate map left"
                title="Rotate left"
                className="ta-mapctl"
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <path d="M3.2 6.2A5.6 5.6 0 1 1 3 9.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M2.8 2.8v3.6h3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => rotateBy(30)}
                aria-label="Rotate map right"
                title="Rotate right"
                className="ta-mapctl border-t border-line"
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <path d="M12.8 6.2A5.6 5.6 0 1 0 13 9.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M13.2 2.8v3.6H9.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- helpers

function addPeakIcon(map: MlMap, pal: (typeof MAP_DATA)[MapTheme]) {
  if (map.hasImage("ta-peak-tri")) return;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // white halo triangle
  const tri = (scale: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2 - 26 * scale);
    ctx.lineTo(size / 2 + 27 * scale, size / 2 + 22 * scale);
    ctx.lineTo(size / 2 - 27 * scale, size / 2 + 22 * scale);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.lineJoin = "round";
  ctx.lineWidth = 8;
  ctx.strokeStyle = pal.poiStroke;
  ctx.beginPath();
  ctx.moveTo(size / 2, size / 2 - 26);
  ctx.lineTo(size / 2 + 27, size / 2 + 22);
  ctx.lineTo(size / 2 - 27, size / 2 + 22);
  ctx.closePath();
  ctx.stroke();
  tri(1, pal.peak);
  // snow cap highlight
  ctx.beginPath();
  ctx.moveTo(size / 2, size / 2 - 26);
  ctx.lineTo(size / 2 + 9, size / 2 - 6);
  ctx.lineTo(size / 2 - 2, size / 2 - 10);
  ctx.lineTo(size / 2 - 9, size / 2 - 4);
  ctx.closePath();
  ctx.fillStyle = pal.peakSnow;
  ctx.fill();

  const imageData = ctx.getImageData(0, 0, size, size);
  map.addImage("ta-peak-tri", { width: size, height: size, data: imageData.data }, { pixelRatio: 2 });
}

/** GeoJSON for the featured trace (single line, or an empty collection). */
function previewLineFC(feat: FeaturedRoute | null) {
  return {
    type: "FeatureCollection" as const,
    features:
      feat?.line && feat.line.length > 1
        ? [
            {
              type: "Feature" as const,
              properties: { slug: feat.slug },
              geometry: { type: "LineString" as const, coordinates: feat.line },
            },
          ]
        : [],
  };
}

/**
 * Padding so a framed route stays clear of the carousel card. The panel
 * (data-world-panel) sits on the left on desktop and along the bottom on
 * phones, so the padding mirrors its real bounding box.
 */
function featuredPadding() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const mobile = vw < 768;
  const top = mobile ? 76 : 84;
  const right = mobile ? 16 : 72;
  let bottom = mobile ? 320 : 72;
  let left = mobile ? 16 : 500;
  const panel = document.querySelector<HTMLElement>("[data-world-panel]");
  if (panel) {
    const r = panel.getBoundingClientRect();
    if (mobile) {
      bottom = Math.max(vh - r.top + 24, 120);
    } else {
      left = Math.max(460, Math.min(r.right + 32, vw * 0.58));
    }
  }
  // Never let the padding eat the whole viewport (short landscape phones).
  if (top + bottom > vh * 0.78) bottom = Math.max(48, vh * 0.78 - top);
  if (left + right > vw * 0.78) left = Math.max(32, vw * 0.78 - right);
  return { top, bottom, left, right };
}

/**
 * Swap the entry view to another route without any camera travel: the trace
 * and framing change in one instant jump, called while the fade veil is fully
 * opaque (or immediately under prefers-reduced-motion).
 */
function applyFeaturedRoute(map: MlMap, feat: FeaturedRoute) {
  const src = map.getSource("ta-preview") as GeoJSONSource | undefined;
  if (src) src.setData(previewLineFC(feat) as unknown as GeoJSON.GeoJSON);
  // fitBounds keeps the current bearing/pitch; the entry view is always flat.
  if (map.getBearing() !== 0 || map.getPitch() !== 0) {
    map.jumpTo({ bearing: 0, pitch: 0 });
  }
  map.fitBounds(
    [
      [feat.bbox[0], feat.bbox[1]],
      [feat.bbox[2], feat.bbox[3]],
    ],
    {
      padding: featuredPadding(),
      maxZoom: 11.5,
      duration: 0,
      essential: true,
    },
  );
}

function applyVisibility(
  map: MlMap,
  view: "world" | "route",
  layers: Record<LayerId, boolean>,
  pal: (typeof MAP_DATA)[MapTheme],
  worldMode: WorldMode,
) {
  // No early return on ta-route-line: the world layers below exist before any
  // route has been opened, and must still follow the world mode.
  const isWorld = view === "world";
  const isFeatured = isWorld && worldMode === "featured";
  for (const def of LAYER_DEFS) {
    const ids = GROUP_LAYER_IDS[def.id] || [];
    // World Explorer shows only a clean highlighted route; all detail layers
    // are reserved for the Route Explorer.
    const visible = layers[def.id] && !isWorld;
    for (const id of ids) {
      if (!map.getLayer(id)) continue;
      if (isWorld && (id === "ta-stages-hit")) continue; // keep clickable, invisible
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
  }
  // Route line is only ever shown in route view. Both world views hide it: the
  // all-trails map shows just markers, and the featured entry view uses the
  // carousel's own preview trace (ta-preview-*) so a previously opened route
  // never lingers on the map when returning to the world view.
  if (map.getLayer("ta-route-line")) {
    map.setPaintProperty("ta-route-line", "line-color", pal.route);
    map.setPaintProperty(
      "ta-route-line",
      "line-width",
      ["interpolate", ["linear"], ["zoom"], 2, 1.8, 6, 2.8, 9, 3.6, 13, 4.4] as unknown as number,
    );
    map.setLayoutProperty("ta-route-line", "visibility", isWorld ? "none" : "visible");
  }
  if (map.getLayer("ta-route-casing")) {
    map.setPaintProperty("ta-route-casing", "line-color", pal.casing);
    map.setLayoutProperty("ta-route-casing", "visibility", isWorld ? "none" : "visible");
  }
  // World marker + cluster layers: only in the all-trails world view. The
  // featured view shows a single highlighted trace instead.
  const worldLayers = [
    "ta-world-ring",
    "ta-world-pin",
    "ta-world-label",
    "ta-world-cluster-ring",
    "ta-world-cluster-pin",
    "ta-world-cluster-count",
  ];
  for (const id of worldLayers) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", isWorld && worldMode === "all" ? "visible" : "none");
    }
  }
  // Featured route trace (entry carousel)
  for (const id of ["ta-preview-casing", "ta-preview-line"]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", isFeatured ? "visible" : "none");
  }
  // Stage layer visibility should follow the toggle in route view only
  if (map.getLayer("ta-stages-casing")) {
    map.setLayoutProperty("ta-stages-casing", "visibility", !isWorld && layers.stages ? "visible" : "none");
  }
  if (map.getLayer("ta-stages-line")) {
    map.setLayoutProperty("ta-stages-line", "visibility", !isWorld && layers.stages ? "visible" : "none");
  }
}

// Module-level selection cache (client-only, single map instance).
const selectionState: { prevStages: number[]; prevPoi: string | null } = {
  prevStages: [],
  prevPoi: null,
};

function applySelection(map: MlMap, selectedStage: number | null, selectedPoiId: string | null) {
  for (const n of selectionState.prevStages) {
    if (n !== selectedStage) map.setFeatureState({ source: "ta-stages", id: n }, { selected: false });
  }
  selectionState.prevStages = selectedStage != null ? [selectedStage] : [];
  if (selectedStage != null) {
    map.setFeatureState({ source: "ta-stages", id: selectedStage }, { selected: true });
  }

  if (selectionState.prevPoi && selectionState.prevPoi !== selectedPoiId) {
    map.setFeatureState({ source: "ta-pois", id: selectionState.prevPoi }, { selected: false });
  }
  if (selectedPoiId) {
    try {
      map.setFeatureState({ source: "ta-pois", id: selectedPoiId }, { selected: true });
    } catch {
      // feature id not present in source - ignore
    }
  }
  selectionState.prevPoi = selectedPoiId;
}

/** Zoom a world-map cluster into view so its member routes become pins. */
async function zoomIntoCluster(
  map: MlMap,
  feature: { properties?: Record<string, unknown> | null; geometry?: unknown },
) {
  const props = feature.properties ?? {};
  const coords = (feature.geometry as { type?: string; coordinates?: unknown } | undefined)?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return;
  const center: [number, number] = [Number(coords[0]), Number(coords[1])];
  if (!Number.isFinite(center[0]) || !Number.isFinite(center[1])) return;
  const src = map.getSource("ta-world") as GeoJSONSource | undefined;
  if (!src) return;
  try {
    // Zoom at which the cluster splits into its children (at most
    // clusterMaxZoom + 1, a little further so the pins breathe).
    const expansion = await src.getClusterExpansionZoom(Number(props.cluster_id));
    const zoom = Math.min(Math.max(expansion + 0.35, map.getZoom() + 1.4), 10.5);
    map.easeTo({ center, zoom, duration: 700, essential: true });
  } catch {
    // Cluster no longer exists (data refreshed mid-click) - ignore.
  }
}

function geomRank(type: string | undefined): number {
  if (!type) return 9;
  if (type.includes("Point")) return 0;
  if (type.includes("LineString")) return 1;
  return 2;
}

function pickFeature(
  map: MlMap,
  x: number,
  y: number,
  layers: Record<LayerId, boolean>,
): {
  kind: "stage" | "poi";
  feature: { properties?: Record<string, unknown> | null; geometry?: unknown };
} | null {
  try {
    const bbox: [[number, number], [number, number]] = [
      [x - 7, y - 7],
      [x + 7, y + 7],
    ];
    const worldHitLayers = [
      "ta-world-cluster-count",
      "ta-world-cluster-pin",
      "ta-world-cluster-ring",
      "ta-world-pin",
      "ta-world-ring",
      "ta-world-label",
    ].filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
    if (worldHitLayers.length) {
      const hits = map.queryRenderedFeatures(bbox, { layers: worldHitLayers });
      if (hits.length) return { kind: "poi", feature: hits[0] as unknown as { properties?: Record<string, unknown> } };
    }

    const poiLayerIds = POI_INTERACTIVE.filter((l) => {
      if (!layers[l.group as LayerId]) return false;
      return map.getLayer(l.layer) && map.getLayoutProperty(l.layer, "visibility") !== "none";
    }).map((l) => l.layer);

    if (poiLayerIds.length) {
      const hits = map.queryRenderedFeatures(bbox, { layers: poiLayerIds });
      if (hits.length) {
        // Prefer the most specific geometry: points over lines over polygons.
        hits.sort((a, b) => geomRank(a.geometry.type) - geomRank(b.geometry.type));
        return { kind: "poi", feature: hits[0] as unknown as { properties?: Record<string, unknown> } };
      }
    }

    if (layers.stages && map.getLayer("ta-stages-hit") && map.getLayoutProperty("ta-stages-hit", "visibility") !== "none") {
      const hits = map.queryRenderedFeatures(bbox, { layers: ["ta-stages-hit"] });
      if (hits.length) return { kind: "stage", feature: hits[0] as unknown as { properties?: Record<string, unknown> } };
    }
  } catch {
    // queryRenderedFeatures throws for layers not yet loaded - ignore
  }
  return null;
}

// Avoid an unused-import lint error for Stage while keeping the public type handy.
export type { Stage };
