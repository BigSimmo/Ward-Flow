/**
 * The Delays board: pure derivations for the approved October 2026 layout (owner tiles, the
 * waiting table with its row timelines, the registers rail and the three graphs under the table).
 *
 * Everything here reads facts the engine already records. The cause, its owner, the recorded
 * legal due time and the last recorded activity all come from `delays-derivations.ts`; nothing
 * here invents a time limit or a status. The 8, 12 and 24 hour bands are the same named waits the
 * rest of the screen uses (see `delays-view-model.ts`), not new clinical limits.
 */
import { arrivalTiming } from "@/components/ward-management/ward-arrival-timing";
import { pullLapsedBeforeBooking } from "@/components/ward-management/ward-bed-hold";
import { acceptedByPhone, withWardRang } from "@/components/ward-management/ward-rang";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { escalationContactLabel } from "@/components/ward-management/ward-change-reasons";
import { wardIntakeNote } from "@/components/ward-management/ward-intake-note";
import { placeDisplayName } from "@/components/ward-management/ward-place-names";
import {
  ED_ARRIVAL_NOT_RECORDED,
  leftEdLast,
  minutesInEd,
  minutesInEdToDeparture,
  minutesSinceReferral,
} from "@/components/ward-management/ward-shared-figures";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import { splitDuration, type DueSoonThresholds, type Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model";
import {
  ED_SEVERE_PRESSURE_WAIT_MINUTES,
  LONG_WAIT_MINUTES,
  SILENT_WARD_FIRST_REMINDER_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import { edHealthService } from "@/components/ward-management/ward-service-scope";
import {
  blockingGate,
  shortlistCandidates,
  stageCopy,
  type ShortlistCandidate,
} from "@/components/ward-management/ward-derivations";
import { candidateReason } from "@/components/ward-management/ward-eligibility";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import {
  DELAY_CAUSE_ORDER,
  DELAY_OWNERS,
  SEVERE_CAUSES,
  lastRecordedActivity,
  legalDeadlineMinutes,
  ownerOf,
  type DelayCause,
  type DelayGroup,
  type DelayOwnerId,
} from "./delays-derivations";
import { overTwelveHoursMinutes, type CatchmentOrigin } from "./delays-view-model";
import type { WaitingViewId } from "./waiting-href";
import { inWaitingView, isForHandover, isFormDue } from "./waiting-views";
import { nonEdOriginLabel, originName, sendingWardService } from "@/components/ward-management/ward-movement-origin";
import { readsLocked } from "@/components/ward-management/ward-choice-checks";

export const OVER_8H = ED_SEVERE_PRESSURE_WAIT_MINUTES;
export const OVER_12H = overTwelveHoursMinutes;
export const OVER_24H = LONG_WAIT_MINUTES;
/** "Silent" reuses the first silent-ward reminder (2h), the screen's existing quiet threshold. */
export const SILENT_MINUTES = SILENT_WARD_FIRST_REMINDER_MINUTES;

/** An hour label from a minute count ("8 h"), so no hour figure is typed into shown copy. Item 47
 *  (30 Nov 2026 rulings): one duration format in sentences and chips ("over 8 h", "Passes 24 h"). */
function hoursLabel(minutes: number): string {
  return `${minutes / 60} h`;
}
/** The legend form ("8 h", with a space, as every duration reads: WORDS-10). The four wait-band keys sit in one tight header row, so they
 *  keep it (item 47 leaves short fixed legend labels where spacing would crowd them). */
function legendHours(minutes: number): string {
  return `${minutes / 60} h`;
}
/** The same, in words ("4 hours"). */
export function hoursWord(minutes: number): string {
  const hours = minutes / 60;
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}
export const H8 = hoursLabel(OVER_8H);
export const H24 = hoursLabel(OVER_24H);

export const WAIT_BANDS = [
  `Under ${legendHours(OVER_8H)}`,
  `${OVER_8H / 60} to ${legendHours(OVER_12H)}`,
  `${OVER_12H / 60} to ${legendHours(OVER_24H)}`,
  `Over ${legendHours(OVER_24H)}`,
] as const;
export type BandCounts = [number, number, number, number];

export function waitBand(waited: number): 0 | 1 | 2 | 3 {
  if (waited >= OVER_24H) return 3;
  if (waited >= OVER_12H) return 2;
  if (waited >= OVER_8H) return 1;
  return 0;
}

export type BoardRow = {
  movement: Movement;
  cause: DelayCause;
  owner: DelayOwnerId;
  severe: boolean;
  /** Minutes in ED from `openedAt` — timeline and quiet bars stay on this clock. */
  waited: number;
  /** Item 2 (30 Nov 2026 rulings): no ED arrival time recorded; `waited` is then 0 and never shown (`waitText`). */
  arrivalNotRecorded?: true;
  /** WF-02: minutes since referral when known; the main figure on the row. */
  sinceReferral: number | undefined;
  /** The most recent recorded event after arrival, or undefined when nothing has been recorded. */
  activity: { at: Instant; what: string } | undefined;
  /** Minutes since that event, or the whole wait when nothing has been recorded. */
  quiet: number;
  silent: boolean;
  /** Minutes until the typed legal due time; negative once passed; undefined when none recorded. */
  dueIn: number | undefined;
  origin: CatchmentOrigin;
  locked: boolean;
  /** In the For handover view: act now, or due before the next handover (`waiting-views.ts`). */
  forHandover: boolean;
};

/** `actNowIds`: journeys on the shared act-now list, for the For handover view (`waiting-views.ts`). */
export function boardRows(groups: readonly DelayGroup[], now: Instant, actNowIds?: ReadonlySet<string>): BoardRow[] {
  return groups.flatMap((group) =>
    group.movements.map((movement) => {
      // Item 2 (30 Nov 2026 rulings): no recorded ED arrival counts as no wait, never past a line.
      // REG-18: the wait stops at the recorded departure, as on the ED board.
      const inEd = minutesInEdToDeparture(movement, now);
      const waited = inEd ?? 0;
      const sinceReferral = minutesSinceReferral(movement, now);
      const recorded = lastRecordedActivity(movement, now);
      // A ward acceptance is a recorded event too; the shared helper predates it, so it is folded in here.
      const accepted =
        movement.acceptedAt !== undefined && movement.acceptedAt <= now
          ? { at: movement.acceptedAt, what: "a ward accepted" }
          : undefined;
      const latest =
        accepted !== undefined && (recorded === undefined || accepted.at > recorded.at) ? accepted : recorded;
      const activity = latest === undefined || latest.what === "the movement opened" ? undefined : latest;
      // Quiet runs to now, so it is not cut short by a wait that stopped at departure.
      // N-08: with no arrival recorded there is no wait to cap the last update by, so it counts in full.
      const elapsed = minutesInEd(movement, now);
      const sinceActivity = activity === undefined ? undefined : Math.max(0, now - activity.at);
      const quiet =
        sinceActivity === undefined
          ? (elapsed ?? 0)
          : elapsed === undefined
            ? sinceActivity
            : Math.min(elapsed, sinceActivity);
      return {
        movement,
        cause: group.cause,
        owner: ownerOf(group.cause),
        severe: SEVERE_CAUSES.includes(group.cause),
        waited,
        ...(inEd === undefined ? { arrivalNotRecorded: true as const } : {}),
        sinceReferral,
        activity,
        quiet,
        silent: quiet >= SILENT_MINUTES,
        dueIn: legalDeadlineMinutes(movement, now),
        origin: edHealthService(movement.originEdId) ?? sendingWardService(movement) ?? "unrecorded",
        locked: movement.security === "Secure",
        forHandover: isForHandover(movement, now, actNowIds?.has(movement.id)),
      };
    }),
  );
}

/** N-08: a row's wait in words, or that no ED arrival time is recorded. Never "0 min" for an unknown wait. */
export function waitText(row: Pick<BoardRow, "waited" | "arrivalNotRecorded">, suffix = ""): string {
  return row.arrivalNotRecorded ? ED_ARRIVAL_NOT_RECORDED : `${splitDuration(row.waited)}${suffix}`;
}

/**
 * Longest wait first, with people already on their way after those still in an ED (REG-18). A person
 * with no ED arrival time recorded comes first, never last as if they had not waited (R2-10-04, 26 Dec 2026).
 */
export function byWait(a: BoardRow, b: BoardRow): number {
  return (
    leftEdLast(a.movement, b.movement) ||
    Number(b.arrivalNotRecorded ?? false) - Number(a.arrivalNotRecorded ?? false) ||
    b.waited - a.waited ||
    byRecordOrder(a.movement, b.movement)
  );
}

export function bandCounts(rows: readonly BoardRow[]): BandCounts {
  const counts: BandCounts = [0, 0, 0, 0];
  for (const row of rows) if (!row.arrivalNotRecorded) counts[waitBand(row.waited)] += 1;
  return counts;
}

/** N-08: how many rows `bandCounts` leaves out because no ED arrival time is recorded. */
export function unrecordedCount(rows: readonly BoardRow[]): number {
  return rows.filter((row) => row.arrivalNotRecorded).length;
}

/** Legal tone from the recorded due time and the configured warnings (1h and 3h by default). */
export function dueTone(dueIn: number | undefined, thresholds: DueSoonThresholds): "danger" | "warning" | undefined {
  if (dueIn === undefined) return undefined;
  const { urgentMinutes, soonMinutes } = thresholds;
  if (dueIn <= urgentMinutes) return "danger";
  if (dueIn <= soonMinutes) return "warning";
  return undefined;
}

/**
 * One shape per person on the spread chart: act now, at risk or waiting. A typed legal time keeps its
 * own tone; the wait alone has none (Q15, 26 Dec 2026, `ward-wait-colour.ts`).
 */
export function rowTone(row: BoardRow, thresholds: DueSoonThresholds): "danger" | "warning" | "neutral" {
  const legal = dueTone(row.dueIn, thresholds);
  if (legal === "danger") return "danger";
  if (legal === "warning") return "warning";
  return "neutral";
}

/**
 * DA-068 (Josh, 26 Dec 2026): "Use pale red only for people with something due or overdue. Keep every
 * other row plain." A form's typed end within the urgent warning or passed, a pull past its limit, or
 * an arrival past its time. Never the length of a wait.
 */
export function hasSomethingDue(row: BoardRow, now: Instant, thresholds: DueSoonThresholds): boolean {
  return (
    dueTone(row.dueIn, thresholds) === "danger" ||
    pullLapsedBeforeBooking(row.movement, now) ||
    arrivalTiming(row.movement, now).state === "late"
  );
}

/* ---------- owners and catchments ---------- */

/** Owners a cause can actually map to. An owner no cause reaches would always read zero. */
export const BOARD_OWNERS = DELAY_OWNERS.filter((owner) =>
  DELAY_CAUSE_ORDER.some((cause) => ownerOf(cause) === owner.id),
);

export function ownerName(owner: DelayOwnerId): string {
  return DELAY_OWNERS.find((entry) => entry.id === owner)?.name ?? owner;
}

const PRIMARY_ORIGINS: CatchmentOrigin[] = ["North Metro", "East Metro", "South Metro", "WACHS"];

export function catchmentName(origin: CatchmentOrigin): string {
  if (origin === "WACHS") return "WA Country";
  if (origin === "unrecorded") return "No service recorded";
  return origin;
}

/** The four primary catchments always, then any other service or the unrecorded case with people. */
export function boardCatchments(rows: readonly BoardRow[]): CatchmentOrigin[] {
  const rest = [...HEALTH_SERVICES, "unrecorded" as const].filter(
    (origin) => !PRIMARY_ORIGINS.includes(origin) && rows.some((row) => row.origin === origin),
  );
  return [...PRIMARY_ORIGINS, ...rest];
}

/**
 * REG-77: whether one of these wards is the one holding the person up: the ward that accepted them, or
 * while none has, a ward asked and still to answer. A site desk's "your wards" figures count only these.
 */
export function waitsOnWards(row: Pick<BoardRow, "movement" | "owner">, unitIds: ReadonlySet<string>): boolean {
  const { movement } = row;
  if (row.owner !== "wards") return false;
  if (movement.acceptedUnitId !== undefined) return unitIds.has(movement.acceptedUnitId);
  return movement.referredUnitIds.some((unitId) => unitIds.has(unitId) && awaitingWardAnswer(movement, unitId));
}

export type OwnerTile = {
  owner: DelayOwnerId;
  name: string;
  rows: BoardRow[];
  bands: BandCounts;
  /** People in `rows` in no band: no ED arrival time recorded. */
  unrecorded: number;
  sub: { tone: "danger" | "warning" | "neutral"; count: number; text: string };
};

export function ownerTiles(rows: readonly BoardRow[]): OwnerTile[] {
  return BOARD_OWNERS.map(({ id, name }) => {
    const mine = rows.filter((row) => row.owner === id);
    const severe = mine.filter((row) => row.severe).length;
    // BUGFIX (item 76): "over 8h" on a tile counts what the hero's "over 8h in ED" counts, so a person
    // already in transit is not counted on the Transport tile and left out of the figure that filters.
    const over8 = mine.filter(isOver8hInEd).length;
    const sub =
      id === "yours"
        ? { tone: "danger" as const, count: severe, text: "form due or past its time" }
        : id === "wards"
          ? { tone: "danger" as const, count: severe, text: "no suitable bed" }
          : id === "transport"
            ? { tone: "neutral" as const, count: over8, text: `over ${H8}` }
            : { tone: "neutral" as const, count: mine.length, text: "waiting" };
    return { owner: id, name, rows: mine, bands: bandCounts(mine), unrecorded: unrecordedCount(mine), sub };
  });
}

/* ---------- filters ---------- */

const WAIT_THRESHOLDS = [0, OVER_8H, OVER_12H, OVER_24H] as const;
export const WAIT_THRESHOLD_LABELS = ["All", "8 h+", "12 h+", "24 h+"] as const;
type WaitThreshold = 0 | 1 | 2 | 3;

export type BoardFilters = {
  /** A figure link may open the waiting list for one ED. */
  edId?: string | null;
  owner: DelayOwnerId | null;
  origin: CatchmentOrigin | null;
  cause: DelayCause | null;
  threshold: WaitThreshold;
  locked: boolean;
  silent: boolean;
  dueSoon: boolean;
  breached: boolean;
  /** shell-9: only the severe causes (at a time limit or with nowhere to go), the Menu's figure. */
  severe: boolean;
  /** B4: one saved view (Needs me now, Form due, For handover), or none. */
  view: WaitingViewId | null;
  bin: number | null;
  search: string;
};

export const NO_FILTERS: BoardFilters = {
  edId: null,
  owner: null,
  origin: null,
  cause: null,
  threshold: 0,
  locked: false,
  silent: false,
  dueSoon: false,
  breached: false,
  severe: false,
  view: null,
  bin: null,
  search: "",
};

export function hasFilters(filters: BoardFilters): boolean {
  return (
    filters.edId != null ||
    filters.owner !== null ||
    filters.origin !== null ||
    filters.cause !== null ||
    filters.threshold !== 0 ||
    filters.locked ||
    filters.silent ||
    filters.dueSoon ||
    filters.breached ||
    filters.severe ||
    filters.view !== null ||
    filters.bin !== null ||
    filters.search.trim() !== ""
  );
}

export function isDueSoon(row: BoardRow, thresholds: DueSoonThresholds): boolean {
  return row.dueIn !== undefined && row.dueIn >= 0 && row.dueIn <= thresholds.urgentMinutes;
}

function isBreached(row: BoardRow): boolean {
  return row.dueIn !== undefined && row.dueIn < 0;
}

/**
 * Whether one row matches the active filters. Chips and hero counts highlight the matching
 * population; the table keeps every person visible and dims non-matching rows (owner ruling,
 * 2026-09-07, same as Capacity). `nameOf` resolves display name and number for the search box only.
 */
/**
 * "Over 24h" (Audit 6, Josh 20 Oct 2026): in an ED for 24 hours or more, as the bed meeting TV counts
 * it. The tile and the filter it opens both read this, so the list shows the tile's people.
 */
export function isOver24hInEd(row: BoardRow): boolean {
  return isWaitingInEd(row.movement) && !row.arrivalNotRecorded && row.waited >= OVER_24H;
}

/** Audit 24-4 NA2-10 (Josh, 24 Oct 2026): "Over 8h" counts people still in an ED, as "Over 24h" does. */
export function isOver8hInEd(row: BoardRow): boolean {
  return isWaitingInEd(row.movement) && row.waited >= OVER_8H;
}

/** Item 76: people still in an ED and under 8h, the next to pass it first (the hero's "next" chip). */
export function under8hInEd(rows: readonly BoardRow[]): BoardRow[] {
  // N-08: with no arrival time, when they pass 8h is not known.
  return rows
    .filter((row) => isWaitingInEd(row.movement) && !row.arrivalNotRecorded && row.waited < OVER_8H)
    .sort((x, y) => y.waited - x.waited || byRecordOrder(x.movement, y.movement));
}

function rowMatchesFilters(
  row: BoardRow,
  filters: BoardFilters,
  bins: readonly RunwayBin[],
  nameOf: (movement: Movement) => string,
  thresholds: DueSoonThresholds,
): boolean {
  const binIds = filters.bin === null ? null : (bins[filters.bin]?.ids ?? new Set<string>());
  const needle = filters.search.trim().toLowerCase();
  return (
    (filters.edId == null || (row.movement.originEdId === filters.edId && isWaitingInEd(row.movement))) &&
    (filters.owner === null || row.owner === filters.owner) &&
    (filters.origin === null || row.origin === filters.origin) &&
    (filters.cause === null || row.cause === filters.cause) &&
    (filters.threshold === 3
      ? isOver24hInEd(row)
      : filters.threshold === 1
        ? isOver8hInEd(row)
        : row.waited >= WAIT_THRESHOLDS[filters.threshold]) &&
    (!filters.locked || row.locked) &&
    (!filters.silent || row.silent) &&
    (!filters.dueSoon || isDueSoon(row, thresholds)) &&
    (!filters.breached || isBreached(row)) &&
    (!filters.severe || row.severe) &&
    (filters.view === null || inWaitingView(filters.view, row, thresholds)) &&
    (binIds === null || binIds.has(row.movement.id)) &&
    // Every word, folded, in any order (search and forms review, 31 Oct 2026).
    (needle === "" ||
      fieldsMatchEveryWord(needle, [
        nameOf(row.movement),
        originName(row.movement) ?? row.movement.originEdId ?? nonEdOriginLabel(row.movement),
      ]))
  );
}

/** Rows that match the active filters (for counts and graph emphasis). */
export function filterRows(
  rows: readonly BoardRow[],
  filters: BoardFilters,
  bins: readonly RunwayBin[],
  nameOf: (movement: Movement) => string,
  thresholds: DueSoonThresholds,
): BoardRow[] {
  return rows.filter((row) => rowMatchesFilters(row, filters, bins, nameOf, thresholds));
}

/* ---------- next four hours ---------- */

export type RunwayBin = {
  index: number;
  /** Minutes from now, start exclusive and end inclusive. */
  from: number;
  to: number;
  cross8: BoardRow[];
  cross24: BoardRow[];
  formDue: BoardRow[];
  ids: Set<string>;
};

/** Chart spacing: the runway's half-hour columns, eight of them, the four-hour look-ahead. */
const CHART_BIN_MINUTES = 30;
const RUNWAY_BINS = 8;
export const RUNWAY_WINDOW = CHART_BIN_MINUTES * RUNWAY_BINS;

/** If nobody moves: who crosses 8h or 24h, and whose typed legal due time falls, per half hour. */
export function runwayBins(rows: readonly BoardRow[]): RunwayBin[] {
  return Array.from({ length: RUNWAY_BINS }, (_, index) => {
    const from = index * CHART_BIN_MINUTES;
    const to = from + CHART_BIN_MINUTES;
    // BUGFIX (item 76): only someone still waiting in an ED can pass 8h or 24h in ED, as the hero's
    // "over 8h in ED" and "over 24h" count; a person in transit keeps the clock but leaves the ED.
    const crosses = (limit: number) => (row: BoardRow) =>
      isWaitingInEd(row.movement) &&
      !row.arrivalNotRecorded &&
      row.waited < limit &&
      row.waited + to >= limit &&
      row.waited + from < limit;
    const cross8 = rows.filter(crosses(OVER_8H));
    const cross24 = rows.filter(crosses(OVER_24H));
    const formDue = rows.filter((row) => row.dueIn !== undefined && row.dueIn > from && row.dueIn <= to);
    const ids = new Set([...cross8, ...cross24, ...formDue].map((row) => row.movement.id));
    return { index, from, to, cross8, cross24, formDue, ids };
  });
}

/** Over 8h now, then after each bin if nobody leaves. */
export function projectedOver8(rows: readonly BoardRow[], bins: readonly RunwayBin[]): number[] {
  let running = rows.filter(isOver8hInEd).length;
  const out = [running];
  for (const bin of bins) {
    running += bin.cross8.length;
    out.push(running);
  }
  return out;
}

/* ---------- time scale shared by the spread chart and the row timeline ---------- */

/** 0 to 24h linear over the first 86% of the width, then 1d to 7d on a log scale over the next 12%. */
export function spreadX(minutes: number): number {
  if (minutes <= OVER_24H) return (Math.max(0, minutes) / OVER_24H) * 86;
  return 86 + Math.min(1, Math.log(minutes / OVER_24H) / Math.log(7)) * 12;
}

export const SPREAD_TICKS: readonly [number, string][] = [
  [0, "0h"],
  [240, "4h"],
  [480, "8h"],
  [720, "12h"],
  [960, "16h"],
  [1200, "20h"],
  [1440, "24h"],
  [4320, "3d"],
  [10080, "7d"],
];

/* ---------- ward answers and the person's own record ---------- */

function unitName(units: readonly Unit[], unitId: string): string {
  return placeDisplayName(unitId, units);
}

export type WardLine = {
  unitId: string;
  name: string;
  tone: "success" | "closed" | "neutral" | "warning";
  text: string;
};

/** What each asked ward has said, from the recorded acceptance, declines and open referrals. */
export function wardLines(row: BoardRow, units: readonly Unit[]): WardLine[] {
  const { movement } = row;
  const lines: WardLine[] = [];
  if (movement.acceptedUnitId !== undefined) {
    lines.push({
      unitId: movement.acceptedUnitId,
      name: unitName(units, movement.acceptedUnitId),
      tone: row.cause === "bed_pull_expired" ? "warning" : "success",
      text:
        row.cause === "bed_pull_expired"
          ? "Pull expired, bed still pulled"
          : row.cause === "awaiting_bed_ready"
            ? "Accepted, bed not ready"
            : "Accepted",
    });
  }
  for (const decline of movement.declines) {
    lines.push({ unitId: decline.unitId, name: unitName(units, decline.unitId), tone: "closed", text: "Declined" });
  }
  for (const unitId of movement.referredUnitIds) {
    if (unitId === movement.acceptedUnitId || movement.declines.some((decline) => decline.unitId === unitId)) continue;
    lines.push({ unitId, name: unitName(units, unitId), tone: "neutral", text: "Asked, no answer yet" });
  }
  return lines;
}

/** A ward this person could still be offered, from the coordinator shortlist's own verdicts. */
type CandidateWard = {
  unitId: string;
  name: string;
  tone: "success" | "warning";
  /** "Eligible now", or the recorded reason an override would need. */
  text: string;
  /** In catchment with no free locked bed: kept and marked rather than rejected. */
  waitlist: boolean;
  /** A wholly locked ward for a voluntary person (clinical sitting 26 Dec 2026, Q27d). */
  locked?: true;
  /** R2-1-5: the ward's own intake note; information only. */
  intakeNote?: string;
};

export type CandidateWards = {
  offerable: CandidateWard[];
  /** Wards no recorded reason can buy, each with the gate that actually blocks it. */
  unavailable: { unitId: string; name: string; reason: string; intakeNote?: string }[];
};

/**
 * What a candidate needs, read from the shortlist's own availability, never from `eligible` alone.
 * Only an `overridable` ward can be bought with a recorded reason. A ward failing only the gender
 * designation for a patient whose gender is not female or male needs a recorded gender placement
 * instead (`shortlistCandidates`, `genderPlacementPending`); calling that an override would send the
 * coordinator down a path the reducer refuses.
 */
function candidateText(candidate: ShortlistCandidate): string {
  const detail = candidateReason(candidate.verdict);
  if (candidate.availability === "eligible") return "Eligible now";
  // D-328: the person fits and only a bed is missing; the ward can accept and wait for a bed.
  if (candidate.availability === "waits_for_bed") return "Fits, waits for a bed";
  if (candidate.availability === "overridable") return `Override needs a reason: ${detail}`;
  if (candidate.verdict.gates.some((gate) => !gate.pass && gate.gate === "gender_designation"))
    return `Needs a recorded gender placement: ${detail}`;
  return detail;
}

/**
 * The person panel's candidate wards. Every ward the shortlist judges, in the shortlist's own order,
 * minus the wards already in the Wards section (accepted, declined or asked). Nothing is cut to a
 * count: `shortlistCandidates` forbids truncation, and an overridable ward dropped off the end is
 * the defect that rule exists to prevent. Unavailable wards are kept apart with their blocking gate.
 */
export function candidateWards(movement: Movement, units: Unit[], now: Instant): CandidateWards {
  const asked = new Set<string>([
    ...movement.referredUnitIds,
    ...movement.declines.map((decline) => decline.unitId),
    ...(movement.acceptedUnitId === undefined ? [] : [movement.acceptedUnitId]),
  ]);
  const fresh = shortlistCandidates(movement, units, now).filter((candidate) => !asked.has(candidate.unit.id));
  const offerable = fresh
    .filter((candidate) => candidate.availability !== "unavailable")
    .map((candidate: ShortlistCandidate) => ({
      unitId: candidate.unit.id,
      name: candidate.unit.name,
      tone: candidate.availability === "eligible" ? ("success" as const) : ("warning" as const),
      text: candidateText(candidate),
      // Q27d (clinical sitting 26 Dec 2026): the same "Locked" label as the patient page.
      ...(readsLocked(movement, candidate.unit) ? { locked: true as const } : {}),
      // R2-1-4: only for a person who needs a locked bed, at a ward that has locked beds.
      waitlist: candidate.waitlist === true && movement.security === "Secure" && candidate.unit.lockedBeds > 0,
      intakeNote: wardIntakeNote(candidate.unit, now),
    }));
  const unavailable = fresh
    .filter((candidate) => candidate.availability === "unavailable")
    .map((candidate) => ({
      unitId: candidate.unit.id,
      name: candidate.unit.name,
      reason: blockingGate(candidate.verdict)?.detail ?? candidateReason(candidate.verdict),
      intakeNote: wardIntakeNote(candidate.unit, now),
    }));
  return { offerable, unavailable };
}

/** One line for the table's Wards column. */
export function wardSummary(row: BoardRow, units: readonly Unit[]): { tone: WardLine["tone"]; text: string } {
  const lines = wardLines(row, units);
  const accepted = lines.find((line) => line.tone === "success" || line.tone === "warning");
  if (accepted) return { tone: accepted.tone, text: `${accepted.name}, ${accepted.text.toLowerCase()}` };
  const declined = lines.filter((line) => line.tone === "closed").length;
  const asked = lines.filter((line) => line.tone === "neutral").length;
  if (declined === 0 && asked === 0) return { tone: "neutral", text: "No ward yet" };
  const parts = [declined ? `${declined} declined` : null, asked ? `${asked} asked` : null].filter(Boolean);
  return { tone: declined ? "closed" : "neutral", text: parts.join(", ") };
}

export type RowEvent = {
  /** Minutes after arrival. */
  offset: number;
  what: string;
  tone: "neutral" | "info" | "success" | "closed";
};

/** Every recorded event on the journey, in order, clipped to arrival and now. */
export function rowEvents(row: BoardRow, units: readonly Unit[], now: Instant): RowEvent[] {
  const { movement } = row;
  const opened = movement.openedAt;
  const edName = originName(movement) ?? "the department";
  const events: { at: Instant; what: string; tone: RowEvent["tone"] }[] = [
    { at: opened, what: `Arrived, ${edName}`, tone: "neutral" },
  ];
  if (movement.formedAt !== undefined)
    events.push({ at: movement.formedAt, what: "Referral for examination made", tone: "info" });
  if (movement.legalFormReceivedAt !== undefined && movement.legalForm !== undefined)
    events.push({
      at: movement.legalFormReceivedAt,
      what: `Form ${movement.legalForm.code} receipt recorded`,
      tone: "info",
    });
  for (const change of movement.stageChanges)
    events.push({
      at: change.at,
      what: `Stage ${stageCopy[change.to].label}`,
      tone: "info",
    });
  if (movement.examination !== undefined)
    events.push({ at: movement.examination.at, what: "Examination recorded", tone: "info" });
  if (movement.referralAbsence !== undefined)
    events.push({ at: movement.referralAbsence.at, what: "Referral source recorded", tone: "neutral" });
  if (movement.referredAt !== undefined) {
    const asked = movement.referredUnitIds.length + movement.declines.length;
    events.push({
      at: movement.referredAt,
      what: asked > 0 ? `Referred to ${asked} ward${asked === 1 ? "" : "s"}` : "Referral raised",
      tone: "info",
    });
  }
  for (const decline of movement.declines)
    events.push({ at: decline.at, what: `Declined, ${unitName(units, decline.unitId)}`, tone: "closed" });
  for (const withdrawal of movement.withdrawnReferrals)
    events.push({ at: withdrawal.at, what: `Withdrawn, ${unitName(units, withdrawal.unitId)}`, tone: "closed" });
  if (movement.acceptedAt !== undefined && movement.acceptedUnitId !== undefined)
    events.push({
      at: movement.acceptedAt,
      what: withWardRang(`Accepted, ${unitName(units, movement.acceptedUnitId)}`, acceptedByPhone(movement)),
      tone: "success",
    });
  if (movement.escalation !== undefined)
    events.push({
      at: movement.escalation.at,
      what: `Escalated, ${escalationContactLabel(movement.escalation.contact)}`,
      tone: "info",
    });
  const transport = movement.transport;
  if (transport?.acceptedAt !== undefined)
    events.push({ at: transport.acceptedAt, what: "Transport accepted", tone: "info" });
  if (transport?.enRouteAt !== undefined)
    events.push({ at: transport.enRouteAt, what: "Transport on the way to collect", tone: "info" });
  if (transport?.collectedAt !== undefined)
    events.push({ at: transport.collectedAt, what: "Patient collected", tone: "info" });
  if (transport?.cancelledAt !== undefined)
    events.push({ at: transport.cancelledAt, what: "Transport cancelled", tone: "closed" });
  return events
    .filter((event) => event.at >= opened && event.at <= now)
    .sort((a, b) => a.at - b.at)
    .map((event) => ({ offset: event.at - opened, what: event.what, tone: event.tone }));
}

/** Rows whose recorded legal time is pinned above the rest in the Longest wait view. */
export function isPinned(row: BoardRow, thresholds: DueSoonThresholds): boolean {
  return isFormDue(row, thresholds);
}

/**
 * Item 4 (usability, 24 Oct 2026): one line saying why the table is in its order. Longest wait is
 * one list sorted by wait alone. By blocker keeps the cause order, whose first two groups are the
 * form times, and sorts each group by wait. Neither order ranks anybody clinically.
 */
export function waitingOrderLine(flat: boolean): string {
  // Item 16 (30 Nov 2026 rulings, psychology P10): Needs attention is pinned above the longest
  // waits, so "Longest wait first" was true inside each group only. Words only.
  return flat
    ? "Act now first, then longest wait. Longest wait first in each"
    : "Act now first, then every other reason. Longest wait first in each.";
}
