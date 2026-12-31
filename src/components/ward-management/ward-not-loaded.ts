import type { Site, Unit } from "@/components/ward-management/ward-model";

/**
 * BL-23 (D-715, Josh; D-125 item 4): wards on the network's own list that are missing from the
 * loaded records. Their beds are unknown, never 0: a total leaves them out and says so.
 *
 * `undefined` units, or none at all, is the whole list still to come, which already reads "Unknown"
 * (`readyBedsWords`, G6), so it is not a part load.
 */
export function wardsNotLoaded(
  sites: readonly Pick<Site, "units">[],
  units: readonly Pick<Unit, "id">[] | undefined,
): readonly Unit[] {
  if (units === undefined || units.length === 0) return NONE;
  const loaded = new Set(units.map((unit) => unit.id));
  const missing = sites.flatMap((site) => site.units.filter((unit) => !loaded.has(unit.id)));
  return missing.length === 0 ? NONE : missing;
}

const NONE: readonly Unit[] = [];

/** "1 ward unknown", to follow a total that leaves it out; "" when every ward loaded. */
export function wardsUnknownText(count: number): string {
  return count === 0 ? "" : `${count} ${count === 1 ? "ward" : "wards"} unknown`;
}

const NAMES_SHOWN = 3;

/** "Mental Health Unit did not load. Its beds are unknown and left out of every total." */
export function wardsNotLoadedText(missing: readonly Pick<Unit, "name">[]): string {
  if (missing.length === 0) return "";
  const names = missing.slice(0, NAMES_SHOWN).map((unit) => unit.name);
  const more = missing.length - names.length;
  const said =
    more > 0 ? `${names.join(", ")} and ${more} more wards` : names.join(", ").replace(/, ([^,]*)$/u, " and $1");
  return `${more === 1 ? said.replace(/wards$/u, "ward") : said} did not load. ${
    missing.length === 1 ? "Its beds are" : "Their beds are"
  } unknown and left out of every total.`;
}
