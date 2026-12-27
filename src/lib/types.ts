export type LonLat = [number, number];

export type PoiCategory =
  | "refuge"
  | "accommodation"
  | "village"
  | "peak"
  | "pass"
  | "lake"
  | "river"
  | "water"
  | "transport"
  | "protected";

export interface RouteSource {
  name: string;
  url: string;
  license: string;
  accessed: string;
}

export interface RegionStat {
  region: string;
  label: string;
  distanceM: number;
  ascentM: number;
}

export interface RouteLink {
  label: string;
  url: string;
  kind: "official" | "wikipedia" | "guide" | "osm" | "reference";
}

export interface PlannedRoute {
  name: string;
  shortName: string;
  continent: string;
  countries: string[];
  lengthKm: number;
  blurb: string;
  links: RouteLink[];
}

export interface RouteStats {
  distanceByStage: { stage: number; value: number }[];
  ascentByStage: { stage: number; value: number }[];
  aboveThresholdPct: Record<string, number>;
  thresholdNote: string;
  byRegion: RegionStat[];
}

export interface RouteSummary {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  altNames: string[];
  type: string;
  continent: string;
  countries: string[];
  countryNote?: string | null;
  regions: string[];
  description: string;
  startName: string;
  endName: string;
  start: LonLat;
  end: LonLat;
  bbox: [number, number, number, number];
  distanceM: number;
  ascentM: number;
  descentM: number;
  minElevationM: number;
  maxElevationM: number;
  avgElevationM: number;
  highestPoint: { elevationM: number; distM: number; stage: number | null; lon: number; lat: number };
  lowestPoint: { elevationM: number; distM: number; stage: number | null; lon: number; lat: number };
  stageCount: number;
  variantCount: number;
  stats: RouteStats;
  valueType: string;
  valueNote: string;
  links: RouteLink[];
  sources: RouteSource[];
  lastVerified: string;
  updatedAt: string;
  direction: string;
  stageNumberingNote: string;
}

export interface Stage {
  id: string;
  routeId: string;
  number: number;
  officialCode: string;
  name: string;
  from: string;
  to: string;
  region: string;
  regionLabel: string;
  start: LonLat;
  end: LonLat;
  distanceM: number;
  ascentM: number;
  descentM: number;
  minElevationM: number;
  maxElevationM: number;
  avgElevationM: number;
  startElevationM: number;
  endElevationM: number;
  estimatedMinutes: number;
  difficulty: { level: number; label: string; basis: string };
  startDistM: number;
  endDistM: number;
  bbox: [number, number, number, number];
  coords: LonLat[];
  sources: string[];
  dataQuality: { calculated: boolean; droppedLengthM: number; duplicatedEdges: number };
}

export interface Variant {
  id: string;
  routeId: string;
  ref: string;
  name: string;
  from: string | null;
  to: string | null;
  operator: string | null;
  lengthM: number;
  officialLengthM: number | null;
  uncoveredLengthM: number;
  bbox: [number, number, number, number];
  coords: LonLat[];
  sources: string[];
}

export interface RouteData extends RouteSummary {
  stages: Stage[];
  variants: Variant[];
  poiCounts: Record<string, number>;
}

export interface ProfileData {
  routeId: string;
  spacingM: number;
  totalDistanceM: number;
  elevationSource: string;
  smoothing: string;
  samples: [number, number, number, number, number][]; // [distanceM, elevationM, stageNumber, lon, lat]
  stageBounds: { stage: number; startM: number; endM: number }[];
  landmarks: {
    name: string;
    category: string;
    distM: number;
    elevationM: number;
    stage: number;
    lon: number;
    lat: number;
    offsetM: number;
  }[];
}

export interface PoiProperties {
  id: string;
  name: string;
  category: PoiCategory;
  subcategory: string | null;
  elevationM: number | null;
  routeId: string;
  stage: number;
  distM: number;
  offsetM: number;
  description: string | null;
  osm: string;
  ref: string | null;
  wikidata: string | null;
  wikipedia: string | null;
  website: string | null;
  operator?: string;
  capacity?: string;
  openingHours?: string;
  population?: string;
  protectionTitle?: string;
}

export interface PoiFeature {
  type: "Feature";
  id: string | number;
  geometry:
    | { type: "Point"; coordinates: LonLat }
    | { type: "LineString"; coordinates: LonLat[] }
    | { type: "MultiPolygon"; coordinates: LonLat[][][] };
  properties: PoiProperties;
}

export interface PoiCollection {
  type: "FeatureCollection";
  features: PoiFeature[];
}

export interface Catalog {
  generatedAt: string;
  routes: RouteSummary[];
  planned?: PlannedRoute[];
}

export interface LoadedData {
  catalog: Catalog;
  route: RouteData;
  profile: ProfileData;
  pois: PoiCollection;
}
