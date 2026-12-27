import type { PoiCategory } from "./types";

export type LayerId =
  | "protected"
  | "rivers"
  | "lakes"
  | "variants"
  | "stages"
  | "refuge"
  | "accommodation"
  | "village"
  | "peak"
  | "pass"
  | "water"
  | "transport";

export interface LayerDef {
  id: LayerId;
  label: string;
  group: "Route" | "Places & terrain" | "Points of interest";
  /** CSS colour token - resolves per colour scheme (see globals.css). */
  color: string;
  category?: PoiCategory;
  defaultVisible: boolean;
  /** Shown in the layer panel only when the group is expanded / always */
  hint?: string;
}

export const LAYER_DEFS: LayerDef[] = [
  { id: "stages", label: "Stages", group: "Route", color: "var(--map-route)", defaultVisible: true, hint: "Stage lines · click to explore" },
  { id: "variants", label: "Alternative routes", group: "Route", color: "var(--map-variant)", defaultVisible: true, hint: "Variants from OpenStreetMap" },

  { id: "protected", label: "Protected areas", group: "Places & terrain", color: "var(--map-protected)", category: "protected", defaultVisible: false },
  { id: "rivers", label: "Rivers", group: "Places & terrain", color: "var(--map-river)", category: "river", defaultVisible: false },
  { id: "lakes", label: "Lakes", group: "Places & terrain", color: "var(--map-lake)", category: "lake", defaultVisible: false },
  { id: "village", label: "Villages & towns", group: "Places & terrain", color: "var(--map-village)", category: "village", defaultVisible: true },
  { id: "refuge", label: "Mountain refuges", group: "Points of interest", color: "var(--map-refuge)", category: "refuge", defaultVisible: true },
  { id: "accommodation", label: "Accommodation", group: "Points of interest", color: "var(--map-accommodation)", category: "accommodation", defaultVisible: false },
  { id: "peak", label: "Peaks", group: "Points of interest", color: "var(--map-peak)", category: "peak", defaultVisible: true },
  { id: "pass", label: "Mountain passes", group: "Points of interest", color: "var(--map-pass)", category: "pass", defaultVisible: true },
  { id: "water", label: "Water sources", group: "Points of interest", color: "var(--map-water)", category: "water", defaultVisible: false },
  { id: "transport", label: "Transport access", group: "Points of interest", color: "var(--map-transport)", category: "transport", defaultVisible: true },
];

export const DEFAULT_LAYERS: Record<LayerId, boolean> = Object.fromEntries(
  LAYER_DEFS.map((l) => [l.id, l.defaultVisible]),
) as Record<LayerId, boolean>;

export const CATEGORY_TO_LAYER: Record<PoiCategory, LayerId> = {
  protected: "protected",
  river: "rivers",
  lake: "lakes",
  village: "village",
  refuge: "refuge",
  accommodation: "accommodation",
  peak: "peak",
  pass: "pass",
  water: "water",
  transport: "transport",
};
