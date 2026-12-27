export function formatKm(meters: number, digits = 1): string {
  return `${(meters / 1000).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} km`;
}

export function formatElevation(meters: number): string {
  return `${Math.round(meters).toLocaleString("en-US")} m`;
}

export function formatGain(meters: number): string {
  return `+${Math.round(meters / 10) * 10 >= 0 ? Math.round(meters).toLocaleString("en-US") : 0} m`;
}

export function formatSigned(meters: number, sign: "+" | "−" = "+"): string {
  return `${sign}${Math.round(meters).toLocaleString("en-US")} m`;
}

/** Duration in minutes → "6 h 20 min" (compact: "6h 20m"). */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

export function formatDurationShort(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

/** Cumulative distance label along the route: km or km with one decimal. */
export function formatDistTick(meters: number): string {
  const km = meters / 1000;
  if (Math.abs(km - Math.round(km)) < 0.05) return `${Math.round(km)} km`;
  return `${km.toFixed(1)} km`;
}

const SUB_LABELS: Record<string, string> = {
  alpine_hut: "Mountain refuge",
  wilderness_hut: "Wilderness hut",
  camp_site: "Campsite",
  hotel: "Hotel",
  guest_house: "Guest house",
  hostel: "Hostel",
  chalet: "Chalet",
  apartment: "Apartment",
  motel: "Motel",
  bed_and_breakfast: "B&B",
  village: "Village",
  town: "Town",
  hamlet: "Hamlet",
  peak: "Peak",
  pass: "Mountain pass",
  saddle: "Pass / saddle",
  lake: "Lake",
  reservoir: "Reservoir",
  pond: "Pond",
  river: "River",
  intermittent: "Intermittent river",
  spring: "Spring",
  drinking_water: "Drinking water",
  water_tap: "Water tap",
  station: "Railway station",
  halt: "Railway halt",
  bus_station: "Bus station",
  bus_stop: "Bus stop",
  aerialway: "Cable car station",
  cable_car: "Cable car station",
  gondola: "Gondola station",
  protected_area: "Protected area",
  national_park: "National park",
  nature_reserve: "Nature reserve",
  boundary: "Protected area",
  leisure: "Nature reserve",
};

export function subcategoryLabel(sub: string | null | undefined): string {
  if (!sub) return "";
  return SUB_LABELS[sub] || sub.replace(/_/g, " ");
}

export const CATEGORY_LABELS: Record<string, string> = {
  refuge: "Mountain refuges",
  accommodation: "Hotels & accommodation",
  village: "Villages & towns",
  peak: "Peaks",
  pass: "Mountain passes",
  lake: "Lakes",
  river: "Rivers",
  water: "Water sources",
  transport: "Transport access",
  protected: "Protected natural areas",
};
