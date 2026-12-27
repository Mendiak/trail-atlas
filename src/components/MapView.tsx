"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MlMap, MapMouseEvent, StyleSpecification, GeoJSONSource } from "maplibre-gl";
import { buildMapStyle, MAP_DATA, type MapTheme } from "@/lib/mapStyle";
import { LAYER_DEFS, type LayerId } from "@/lib/layers";
import { CATEGORY_LABELS, formatKm, formatSigned, subcategoryLabel } from "@/lib/format";
import { buildFullRouteCoords } from "@/lib/profile";
import type { Catalog, LoadedData, PoiFeature, Stage } from "@/lib/types";

export interface FitRequest {
  kind: "route" | "stage" | "world";
  stage?: number;
  ts: number;
  /** Also return the camera to north-up, top-down. */
  resetOrientation?: boolean;
}

interface HoverSamplePoint {
  lon: number;
  lat: number;
}

interface MapViewProps {
  catalog: Catalog;
  data: LoadedData | null;
  view: "world" | "route";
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
  showZoomControls: boolean;
  theme: MapTheme;
  terrainOn: boolean;
  onTerrainChange: (on: boolean) => void;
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
  showZoomControls,
  theme,
  terrainOn,
  onTerrainChange,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const maplibreRef = useRef<typeof import("maplibre-gl") | null>(null);
  const readyRef = useRef(false);
  const fittedInitial = useRef(false);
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
  const cbRef = useRef({ onSelectStage, onSelectPoi, onSelectRoute, onClearPoi, view });
  const layersRef = useRef(layers);
  const viewRef = useRef(view);
  useEffect(() => {
    cbRef.current = { onSelectStage, onSelectPoi, onSelectRoute, onClearPoi, view };
    viewRef.current = view;
  }, [onSelectStage, onSelectPoi, onSelectRoute, onClearPoi, view]);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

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
        const hit = pickFeature(map, e.point.x, e.point.y, layersRef.current);
        const cur = cbRef.current;
        if (!hit) {
          cur.onClearPoi();
          return;
        }
        if (cur.view === "world") {
          // World markers carry the slug of the route.
          const slug = String(hit.feature.properties?.slug ?? "");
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
        if (props.slug) {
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
      applyVisibility(map, viewRef.current, layersRef.current, pal);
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
    applyVisibility(map, viewRef.current, layersRef.current, pal);
    applySelection(map, selectedStage, selectedPoiId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, data, theme, styleEpoch]);

  // ------------------------------------------------ world route markers
  // One pin per documented route in catalog.json; refreshed when it changes.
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
    if (!map.getSource("ta-world")) {
      map.addSource("ta-world", { type: "geojson", data: fc as unknown as GeoJSON.GeoJSON });
      map.addLayer({
        id: "ta-world-ring",
        type: "circle",
        source: "ta-world",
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
    } else {
      (map.getSource("ta-world") as GeoJSONSource).setData(fc as unknown as GeoJSON.GeoJSON);
    }
    applyVisibility(map, viewRef.current, layersRef.current, pal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, catalog, theme, styleEpoch]);

  // ------------------------------------------------------- 3D terrain
  // Enabled from the "3D" map control. Disabled while in the World Explorer
  // so the global view stays flat and readable.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const active = terrainOn && view === "route";
    try {
      if (active) {
        map.setTerrain({ source: "terrain3d", exaggeration: 1.6 });
      } else {
        map.setTerrain(null);
      }
    } catch {
      // Terrain unavailable (e.g. WebGL context limits) — keep the 2D map usable.
    }
  }, [mapReady, terrainOn, view, styleEpoch]);

  const toggleTerrain = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !terrainOn;
    onTerrainChange(next);
    if (next) {
      map.easeTo({ pitch: 56, duration: 1500, essential: true });
    } else {
      map.easeTo({ pitch: 0, bearing: 0, duration: 1000, essential: true });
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
    applyVisibility(map, view, layers, pal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, data, view, layers, theme, styleEpoch]);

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
    // Resetting the view (parent clears terrainOn) returns to flat, north-up.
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

  // Reset initial world fit once data is ready (for deep reloads).
  useEffect(() => {
    if (!mapReady || !data || fittedInitial.current) return;
    fittedInitial.current = true;
    if (view === "world") {
      const map = mapRef.current;
      if (map) {
        const mobile = window.innerWidth < 768;
        map.jumpTo({ center: mobile ? [8, 24] : [6, 30], zoom: mobile ? 0.9 : 1.25 });
      }
    }
  }, [mapReady, data, view]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="ta-map absolute inset-0" />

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
            title="Reset view — flat, north up, full route"
            className="ta-btn-square"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            onClick={toggleTerrain}
            aria-label={terrainOn ? "Switch to flat 2D map" : "Tilt the map into 3D terrain"}
            aria-pressed={terrainOn}
            title={terrainOn ? "Back to flat map" : "3D terrain — see the mountains and valleys"}
            className={`ta-btn-square text-[11px] font-semibold tracking-[0.03em] ${
              terrainOn ? "!border-trail !bg-trail !text-on-ink" : ""
            }`}
          >
            3D
          </button>
          {/* Orbit controls: only needed once the terrain is tilted, to look
              behind ridges that hide parts of the route. */}
          {terrainOn && (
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

function applyVisibility(
  map: MlMap,
  view: "world" | "route",
  layers: Record<LayerId, boolean>,
  pal: (typeof MAP_DATA)[MapTheme],
) {
  if (!map.getLayer("ta-route-line")) return;
  const isWorld = view === "world";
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
  // Route line: selection accent preview in the world view, ink in route view.
  if (map.getLayer("ta-route-line")) {
    map.setPaintProperty("ta-route-line", "line-color", isWorld ? pal.selected : pal.route);
    map.setPaintProperty(
      "ta-route-line",
      "line-width",
      (isWorld
        ? ["interpolate", ["linear"], ["zoom"], 1, 2.2, 5, 3.4, 9, 4]
        : ["interpolate", ["linear"], ["zoom"], 2, 1.8, 6, 2.8, 9, 3.6, 13, 4.4]) as unknown as number,
    );
  }
  if (map.getLayer("ta-route-casing")) {
    map.setPaintProperty("ta-route-casing", "line-color", pal.casing);
  }
  // World marker layers
  for (const id of ["ta-world-ring", "ta-world-pin", "ta-world-label"]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", isWorld ? "visible" : "none");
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
      // feature id not present in source — ignore
    }
  }
  selectionState.prevPoi = selectedPoiId;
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
): { kind: "stage" | "poi"; feature: { properties?: Record<string, unknown> | null } } | null {
  try {
    const bbox: [[number, number], [number, number]] = [
      [x - 7, y - 7],
      [x + 7, y + 7],
    ];
    const worldHitLayers = ["ta-world-pin", "ta-world-ring", "ta-world-label"].filter(
      (id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none",
    );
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
    // queryRenderedFeatures throws for layers not yet loaded — ignore
  }
  return null;
}

// Avoid an unused-import lint error for Stage while keeping the public type handy.
export type { Stage };
