/** The bed board filters a hero pill can switch on. */
export const WARD_BED_FILTERS = ["all", "look", "leaving", "free", "occupied", "shift-end", "making"] as const;
export type WardBedFilter = (typeof WARD_BED_FILTERS)[number];
