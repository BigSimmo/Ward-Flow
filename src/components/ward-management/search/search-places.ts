/**
 * PLACE QUESTIONS THE HEADER SEARCH ANSWERS (search review, 19 October 2026).
 *
 * Two shapes of question that used to find nothing:
 *
 *   - "free beds", "ready beds", "empty beds": the wards whose recorded ready count is above zero.
 *     Ready is `unitReadyBedCount`, the same min(allocatable, empty) every other screen shows, and
 *     a ward that has not recorded both figures is left out rather than guessed. The list keeps the
 *     network's own order: it is not a ranking and nothing in it is a "best match".
 *   - "Graylands bed 4", "4B bed 12": one bed on one ward, opened on the ward screen through the
 *     same `?bed=` address the Patients page's "Ward bed" button uses. A bed number the ward does not
 *     have is not offered.
 *   - "bed 14" or "14" (D-682): that bed on every ward the desk may open, the desk's own wards first
 *     (card 27), each named with its ward. A bed whose patient this desk holds leads to the patient;
 *     any other bed leads to its ward.
 *
 * Pure functions over the records the caller already holds. No provider calls, no storage.
 */
import type { Unit } from "@/components/ward-management/ward-model";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { bedNumbersInUse } from "@/components/ward-management/ward-bed-numbers";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { patientHref, unitHref } from "../shell/ward-facade";
import { wardShortNames } from "./ward-short-names";

const READY_BED_QUERY =
  /^(?:(?:any|show|list|wards?\s+with)\s+)?(?:free|ready|empty|available|vacant|open)\s+beds?$|^beds?\s+(?:free|ready|available)$/i;

/** True when the whole query asks which wards have a bed ready, e.g. "free beds" or "beds available". */
export function isReadyBedQuery(query: string): boolean {
  return READY_BED_QUERY.test(query.trim().replace(/\s+/g, " "));
}

/** Words around a bed question that say nothing about which ward ("who is in", "on", "the"). */
const BED_FILLER = new Set(["who", "whos", "is", "in", "on", "at", "the", "of", "ward"]);

export type BedQuery = { wardText: string; bedNumber: number };

/** The bed number a query names, with whatever else was typed; `undefined` when it names no bed. */
function readBedNumber(query: string): BedQuery | undefined {
  const text = query.trim().toLowerCase();
  const match = /\bbed\s*(?:no\.?|number|#)?\s*(\d{1,3})\b/.exec(text) ?? /^(\d{1,3})$/.exec(text);
  if (!match) return undefined;
  const bedNumber = Number.parseInt(match[1]!, 10);
  if (!Number.isFinite(bedNumber) || bedNumber < 1) return undefined;
  const rest = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`;
  const words = rest
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0 && !BED_FILLER.has(word.replace(/['’]/g, "")));
  return { wardText: words.join(" "), bedNumber };
}

/** True when the query asks about one numbered bed, with or without its ward. */
export function isBedNumberQuery(query: string): boolean {
  return readBedNumber(query) !== undefined;
}

/**
 * "Graylands bed 4", "bed 4 Graylands", "who is in bed 12 on 4B". `undefined` when the query names
 * no bed, or names a bed but no ward: a bare "bed 4" exists on every ward, and listing them all
 * would bury the one that was meant.
 */
export function parseBedQuery(query: string): BedQuery | undefined {
  const read = readBedNumber(query);
  return read && read.wardText !== "" ? read : undefined;
}

export type BedSearchResult = {
  unit: Unit;
  bedNumber: number;
  siteName: string;
  /** A patient this desk holds is in the bed, and `href` opens them. Absent makes no claim: it never says "empty". */
  occupied: boolean;
  href: string;
};

/** What a caller must hold for an occupied bed to lead to its patient. Without it, beds lead to wards. */
export type BedSearchScope = {
  /** The desk's own scoped records: a stay it is not sent is never named or hinted at. */
  admissions: readonly Admission[];
  patientIdFor: (admission: Admission) => string | undefined;
  /** The desk's route permission (`useCanOpenHref`). A ward it may not open offers no beds at all. */
  canOpenHref: (href: string) => boolean;
};

/**
 * The beds a bed question names: every ward matching all its words that has that bed number. With no
 * ward named, that bed on every ward the desk may open (`scope`, D-682), its own `deskUnitIds` first
 * (card 27); with no `scope`, on `deskUnitIds` only.
 */
export function searchBeds(
  query: string,
  units: readonly Unit[],
  deskUnitIds: readonly string[] = [],
  scope?: BedSearchScope,
): BedSearchResult[] {
  const parsed = readBedNumber(query);
  if (!parsed) return [];
  const tokens = parsed.wardText === "" ? [] : parsed.wardText.split(" ");
  const own = (unit: Unit) => deskUnitIds.includes(unit.id);
  const ordered = tokens.length === 0 ? [...units.filter(own), ...units.filter((unit) => !own(unit))] : units;
  return ordered.flatMap((unit) => {
    if (parsed.bedNumber > unit.beds) return [];
    if (tokens.length === 0 && !scope && !own(unit)) return [];
    const siteName = siteByCode(unit.siteCode)?.name ?? unit.siteCode;
    const haystack =
      `${unit.name} ${unit.siteCode} ${unit.id} ${siteName} ${unit.cohort} ${wardShortNames(unit).join(" ")}`.toLowerCase();
    if (!tokens.every((token) => haystack.includes(token))) return [];
    const wardBedHref = `${unitHref(unit.id)}?bed=${parsed.bedNumber}`;
    if (scope && !scope.canOpenHref(wardBedHref)) return [];
    const stayId = scope && bedNumbersInUse(unit, scope.admissions).get(parsed.bedNumber);
    const stay = stayId && scope.admissions.find((admission) => admission.id === stayId);
    // A bed only held for someone still on their way opens the ward, where the hold is shown.
    const patientId = stay && stay.state === "occupied" ? scope.patientIdFor(stay) : undefined;
    const patient = patientId === undefined ? undefined : patientHref(patientId);
    const occupied = patient !== undefined && scope !== undefined && scope.canOpenHref(patient);
    return [
      {
        unit,
        bedNumber: parsed.bedNumber,
        siteName,
        occupied,
        href: occupied ? patient : wardBedHref,
      },
    ];
  });
}

/** A ward row's facts after its ready count: locked beds and any sex designation, as recorded. */
export function wardFactsLine(unit: Pick<Unit, "beds" | "lockedBeds" | "sexDesignation">): string {
  const parts: string[] = [];
  if (unit.lockedBeds > 0) {
    parts.push(unit.lockedBeds >= unit.beds ? "all beds locked" : `${unit.lockedBeds} locked`);
  }
  if (unit.sexDesignation !== "Undesignated") parts.push(unit.sexDesignation);
  return parts.join(" · ");
}
