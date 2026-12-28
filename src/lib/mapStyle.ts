import type { StyleSpecification } from "maplibre-gl";

export type MapTheme = "light" | "dark";

/**
 * Palette for the data layers drawn on top of the basemap (route, stages,
 * POIs, world markers). Mirrored as `--map-*` tokens in globals.css so the
 * legend swatches in the UI always match the map.
 */
export interface MapDataColors {
  casing: string;
  route: string;
  variant: string;
  selected: string;
  protectedFill: string;
  protectedLine: string;
  protectedOutline: string;
  river: string;
  lake: string;
  lakeLabel: string;
  village: string;
  villageLabel: string;
  refuge: string;
  refugeLabel: string;
  accommodation: string;
  peak: string;
  peakLabel: string;
  pass: string;
  water: string;
  transport: string;
  poiStroke: string;
  labelHalo: string;
  hoverRing: string;
  hoverDot: string;
  worldRingFill: string;
  worldRingStroke: string;
  worldPin: string;
  worldLabel: string;
  peakSnow: string;
}

export const MAP_DATA: Record<MapTheme, MapDataColors> = {
  light: {
    casing: "#fbfbf9",
    route: "#1c1c1c",
    variant: "#8a6a3b",
    selected: "#b0482c",
    protectedFill: "#a3b394",
    protectedLine: "#7f946f",
    protectedOutline: "rgba(127, 148, 111, 0.45)",
    river: "#8fb0bd",
    lake: "#7fa8ba",
    lakeLabel: "#4f7686",
    village: "#7a7468",
    villageLabel: "#4b463c",
    refuge: "#b4543a",
    refugeLabel: "#8c3f2b",
    accommodation: "#c08a52",
    peak: "#55524c",
    peakLabel: "#4c4943",
    pass: "#96794f",
    water: "#3f7f99",
    transport: "#5f6482",
    poiStroke: "#fbfbf9",
    labelHalo: "rgba(251, 251, 249, 0.92)",
    hoverRing: "rgba(176, 72, 44, 0.14)",
    hoverDot: "#ffffff",
    worldRingFill: "rgba(176, 72, 44, 0.10)",
    worldRingStroke: "rgba(176, 72, 44, 0.5)",
    worldPin: "#b0482c",
    worldLabel: "#8a3a22",
    peakSnow: "rgba(251, 251, 249, 0.92)",
  },
  dark: {
    casing: "#161616",
    route: "#f2f2f2",
    variant: "#c9aa7c",
    selected: "#e8835f",
    protectedFill: "#6c8060",
    protectedLine: "#8aa17c",
    protectedOutline: "rgba(138, 161, 124, 0.45)",
    river: "#5f8ea0",
    lake: "#79a7bd",
    lakeLabel: "#8fb5c6",
    village: "#b8b0a2",
    villageLabel: "#cfc9bd",
    refuge: "#e07a5f",
    refugeLabel: "#e8967e",
    accommodation: "#d6a46c",
    peak: "#c9c6bf",
    peakLabel: "#c2bfb8",
    pass: "#c2a274",
    water: "#6fb1cc",
    transport: "#9aa0c2",
    poiStroke: "#161616",
    labelHalo: "rgba(25, 25, 25, 0.92)",
    hoverRing: "rgba(232, 131, 95, 0.16)",
    hoverDot: "#161616",
    worldRingFill: "rgba(232, 131, 95, 0.10)",
    worldRingStroke: "rgba(232, 131, 95, 0.5)",
    worldPin: "#e8835f",
    worldLabel: "#f0a58a",
    peakSnow: "rgba(18, 18, 18, 0.85)",
  },
};

interface BasemapColors {
  background: string;
  hsShadow: string;
  hsHighlight: string;
  hsAccent: string;
  park: string;
  wood: string;
  grass: string;
  farmland: string;
  residential: string;
  water: string;
  waterway: string;
  path: string;
  minor: string;
  majorCasing: string;
  majorInner: string;
  railway: string;
  boundary3: string;
  boundary2: string;
  country: string;
  state: string;
  city: string;
  cityHalo: string;
  town: string;
  village: string;
  waterName: string;
  waterHalo: string;
}

const BASEMAP: Record<MapTheme, BasemapColors> = {
  light: {
    background: "#f2f1ee",
    hsShadow: "rgba(52, 50, 46, 0.72)",
    hsHighlight: "rgba(255, 255, 255, 0.75)",
    hsAccent: "rgba(96, 93, 86, 0.5)",
    park: "#e2e4de",
    wood: "#dde0d5",
    grass: "#e9e8e2",
    farmland: "#eceae4",
    residential: "#e8e7e3",
    water: "#d3d9dd",
    waterway: "#bfc7cd",
    path: "#cbc9c3",
    minor: "#e0dfda",
    majorCasing: "#cfcdc7",
    majorInner: "#fbfbf9",
    railway: "#c3c1bb",
    boundary3: "#b3b1aa",
    boundary2: "#98958d",
    country: "#837f77",
    state: "#8b877f",
    city: "#47463f",
    cityHalo: "rgba(248, 248, 246, 0.92)",
    town: "#5b5952",
    village: "#6c6a63",
    waterName: "#6f8794",
    waterHalo: "rgba(246, 246, 244, 0.85)",
  },
  dark: {
    // Lift the base off black and let highlights carry the relief: a dark map
    // still has to read as mountains, not as a flat black sheet. Highlights
    // need a much higher alpha than in light mode to separate sunlit faces
    // from the near-black base, while the accent stays subtle so it does not
    // wash the slopes out into flat grey.
    background: "#20201f",
    hsShadow: "rgba(0, 0, 0, 0.72)",
    hsHighlight: "rgba(248, 243, 228, 0.62)",
    hsAccent: "rgba(130, 127, 116, 0.36)",
    park: "#232720",
    wood: "#21251e",
    grass: "#26251f",
    farmland: "#25241e",
    residential: "#252525",
    water: "#1e2b33",
    waterway: "#2d3c44",
    path: "#3c3c38",
    minor: "#2e2e2b",
    majorCasing: "#353531",
    majorInner: "#484844",
    railway: "#3a3a36",
    boundary3: "#484842",
    boundary2: "#5e5d57",
    country: "#8d8b83",
    state: "#93918a",
    city: "#dbdad4",
    cityHalo: "rgba(22, 22, 22, 0.92)",
    town: "#c6c4be",
    village: "#aaa8a1",
    waterName: "#8ea7b3",
    waterHalo: "rgba(22, 22, 22, 0.85)",
  },
};

/**
 * Minimalist topographic basemap for Trail Atlas - grayscale, light or dark.
 * Vector tiles: OpenFreeMap (OpenMapTiles schema, ODbL / OpenStreetMap).
 * Hillshade: AWS Terrain Tiles (Mapzen terrarium, public domain / CC-BY).
 */
export function buildMapStyle(theme: MapTheme = "light"): StyleSpecification {
  const c = BASEMAP[theme];
  return {
    version: 8,
    name: `Trail Atlas Topo (${theme})`,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      openmaptiles: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution:
          '© <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      },
      terrainDem: {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        encoding: "terrarium",
        tileSize: 256,
        minzoom: 0,
        maxzoom: 13,
        attribution:
          'Terrain © <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Mapzen / AWS Terrain Tiles</a>',
      },
      // Separate source for 3D terrain (MapLibre recommends not sharing the
      // raster-dem source between hillshade and terrain for render quality).
      terrain3d: {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        encoding: "terrarium",
        tileSize: 256,
        minzoom: 0,
        maxzoom: 13,
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": c.background },
      },
      {
        id: "hillshade",
        type: "hillshade",
        source: "terrainDem",
        paint: {
          "hillshade-exaggeration": theme === "dark" ? 1 : 0.82,
          "hillshade-illumination-direction": 315,
          "hillshade-shadow-color": c.hsShadow,
          "hillshade-highlight-color": c.hsHighlight,
          "hillshade-accent-color": c.hsAccent,
        },
      },
      {
        id: "park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: {
          "fill-color": c.park,
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.35, 10, theme === "dark" ? 0.36 : 0.6],
        },
      },
      {
        id: "landcover-wood",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["all", ["match", ["geometry-type"], ["MultiPolygon", "Polygon"], true, false], ["==", ["get", "class"], "wood"]],
        paint: {
          "fill-color": c.wood,
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 11, theme === "dark" ? 0.34 : 0.55],
        },
      },
      {
        id: "landcover-grass",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["all", ["match", ["geometry-type"], ["MultiPolygon", "Polygon"], true, false], ["==", ["get", "class"], "grass"]],
        paint: {
          "fill-color": c.grass,
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 11, theme === "dark" ? 0.3 : 0.5],
        },
      },
      {
        id: "landcover-farmland",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["all", ["match", ["geometry-type"], ["MultiPolygon", "Polygon"], true, false], ["==", ["get", "class"], "farmland"]],
        paint: {
          "fill-color": c.farmland,
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 11, theme === "dark" ? 0.28 : 0.45],
        },
      },
      {
        id: "landuse-residential",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        filter: ["all", ["match", ["geometry-type"], ["MultiPolygon", "Polygon"], true, false], ["in", ["get", "class"], ["literal", ["residential", "commercial", "industrial", "retail"]]]],
        paint: {
          "fill-color": c.residential,
          "fill-opacity": ["interpolate", ["exponential", 0.6], ["zoom"], 9, 0, 12, theme === "dark" ? 0.35 : 0.55],
        },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        filter: ["match", ["geometry-type"], ["MultiPolygon", "Polygon"], true, false],
        paint: { "fill-color": c.water },
      },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        filter: ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false],
        paint: {
          "line-color": c.waterway,
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 8, 0.4, 12, 0.9, 16, 2],
        },
      },
      {
        id: "highway-path",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 12,
        filter: ["all", ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false], ["in", ["get", "class"], ["literal", ["path", "track"]]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.path,
          "line-dasharray": [2, 1.6],
          "line-width": ["interpolate", ["exponential", 1.2], ["zoom"], 12, 0.5, 16, 1.6],
          "line-opacity": 0.85,
        },
      },
      {
        id: "highway-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["all", ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false], ["in", ["get", "class"], ["literal", ["minor", "service"]]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.minor,
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 9, 0.3, 13, 1.1, 17, 5],
          "line-opacity": 0.9,
        },
      },
      {
        id: "highway-major-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 7,
        filter: ["all", ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false], ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk", "motorway"]]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.majorCasing,
          "line-width": ["interpolate", ["exponential", 1.3], ["zoom"], 7, 0.5, 11, 2.2, 16, 8],
          "line-opacity": 0.9,
        },
      },
      {
        id: "highway-major-inner",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 7,
        filter: ["all", ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false], ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk", "motorway"]]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.majorInner,
          "line-width": ["interpolate", ["exponential", 1.3], ["zoom"], 7, 0.25, 11, 1.3, 16, 6],
          "line-opacity": 0.95,
        },
      },
      {
        id: "railway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["all", ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false], ["==", ["get", "class"], "rail"]],
        paint: {
          "line-color": c.railway,
          "line-dasharray": [3, 2],
          "line-width": ["interpolate", ["exponential", 1.3], ["zoom"], 9, 0.5, 14, 1.4],
        },
      },
      {
        id: "boundary-3",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        minzoom: 6,
        filter: ["all", ["==", ["typeof", ["get", "admin_level"]], "number"], [">=", ["get", "admin_level"], 3], ["<=", ["get", "admin_level"], 6], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1]],
        paint: {
          "line-color": c.boundary3,
          "line-dasharray": [1.5, 2],
          "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.5, 12, 1.1],
          "line-opacity": 0.7,
        },
      },
      {
        id: "boundary-2",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1], ["!", ["has", "claimed_by"]]],
        paint: {
          "line-color": c.boundary2,
          "line-dasharray": [4, 2],
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.7, 8, 1.3],
          "line-opacity": 0.75,
        },
      },
      // --- labels ---
      {
        id: "label-country",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        maxzoom: 7,
        filter: ["==", ["get", "class"], "country"],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-letter-spacing": 0.22,
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, 6, 13],
          "text-transform": "uppercase",
          "text-max-width": 8,
        },
        paint: { "text-color": c.country, "text-halo-color": c.background, "text-halo-width": 1.4 },
      },
      {
        id: "label-state",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 5,
        maxzoom: 9,
        filter: ["==", ["get", "class"], "state"],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Italic"],
          "text-letter-spacing": 0.14,
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 10, 8, 12],
          "text-transform": "uppercase",
          "text-max-width": 9,
        },
        paint: { "text-color": c.state, "text-halo-color": c.background, "text-halo-width": 1.4 },
      },
      {
        id: "label-city",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 5,
        filter: ["all", ["==", ["get", "class"], "city"], ["!=", ["get", "capital"], 2]],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["exponential", 1.2], ["zoom"], 5, 10, 9, 13, 12, 15],
          "text-max-width": 8,
        },
        paint: { "text-color": c.city, "text-halo-color": c.cityHalo, "text-halo-width": 1.6 },
      },
      {
        id: "label-town",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 8,
        filter: ["==", ["get", "class"], "town"],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["exponential", 1.2], ["zoom"], 8, 10, 12, 13],
          "text-max-width": 8,
        },
        paint: { "text-color": c.town, "text-halo-color": c.cityHalo, "text-halo-width": 1.6 },
      },
      {
        id: "label-village",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 10,
        filter: ["==", ["get", "class"], "village"],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["exponential", 1.2], ["zoom"], 10, 10, 14, 12.5],
          "text-max-width": 8,
        },
        paint: { "text-color": c.village, "text-halo-color": c.cityHalo, "text-halo-width": 1.5 },
      },
      {
        id: "water-name",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "water_name",
        minzoom: 9,
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Italic"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 9, 10, 13, 12.5],
          "text-max-width": 6,
        },
        paint: { "text-color": c.waterName, "text-halo-color": c.waterHalo, "text-halo-width": 1.4 },
      },
    ],
  };
}
