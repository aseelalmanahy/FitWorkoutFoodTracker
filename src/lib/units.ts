// Exact conversion constants (international avoirdupois pound, international inch).
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export type UnitSystem = "METRIC" | "IMPERIAL";

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const inToCm = (inch: number) => inch * CM_PER_IN;
export const cmToIn = (cm: number) => cm / CM_PER_IN;

export function round(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Convert a stored kg value to the user's display unit. */
export function toDisplayMass(kg: number, units: UnitSystem): number {
  return round(units === "IMPERIAL" ? kgToLb(kg) : kg, 1);
}

/**
 * A lifted weight in the user's unit. Plates come in quarters (61.25 kg, 46.25 lb), so an exact quarter keeps both
 * decimals; anything else, such as a weight converted from the other unit, is shown to one.
 */
export function toDisplayLoad(kg: number, units: UnitSystem): number {
  const v = round(units === "IMPERIAL" ? kgToLb(kg) : kg, 2);
  if (Number.isInteger(v * 4)) return v;
  // A plan's pounds are kept to 0.01 kg, which can move a quarter by 0.01 lb: 46.25 lb may come back as 46.26.
  const quarter = Math.round(v * 4) / 4;
  return units === "IMPERIAL" && round(lbToKg(quarter), 2) === round(kg, 2) ? quarter : toDisplayMass(kg, units);
}

export const formatLoad = (kg: number, units: UnitSystem): string => `${toDisplayLoad(kg, units).toLocaleString("en-US")} ${massUnit(units)}`;

/**
 * The kg to store for a typed weight. Text that still shows `storedKg` as it's displayed is that weight, exactly:
 * a displayed number is rounded, so converting it back would change a weight nobody changed.
 */
export function loadToKg(value: number, storedKg: number | null | undefined, units: UnitSystem): number {
  return storedKg != null && value === toDisplayLoad(storedKg, units) ? storedKg : round(fromDisplayMass(value, units), 4);
}

/**
 * A planned weight, to lift. Plans made by import or the program builder keep pounds rounded to 0.01 kg (135 lb as 61.23),
 * and logged sets to 0.0001 (61.235), so the same 135 lb would count as two weights, one a record over the other.
 */
export function plannedLoadKg(kg: number, units: UnitSystem): number {
  const typed = fromDisplayMass(toDisplayLoad(kg, units), units);
  return units === "IMPERIAL" && round(typed, 2) === kg ? round(typed, 4) : kg;
}

/** Whole feet and the inches left over, to one decimal. Rounded before splitting, so it's never 5 ft 12 in. */
export function toFeetInches(cm: number): { ft: number; inch: number } {
  const total = round(cmToIn(cm), 1);
  const ft = Math.floor(total / 12);
  return { ft, inch: round(total - ft * 12, 1) };
}

/** Convert a value entered in the user's unit to kg for storage. */
export function fromDisplayMass(value: number, units: UnitSystem): number {
  return units === "IMPERIAL" ? lbToKg(value) : value;
}

export const massUnit = (units: UnitSystem) => (units === "IMPERIAL" ? "lb" : "kg");

export function formatMass(kg: number, units: UnitSystem): string {
  return `${toDisplayMass(kg, units).toLocaleString("en-US")} ${massUnit(units)}`;
}

export function formatVolume(kg: number, units: UnitSystem): string {
  return `${Math.round(units === "IMPERIAL" ? kgToLb(kg) : kg).toLocaleString("en-US")} ${massUnit(units)}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}
