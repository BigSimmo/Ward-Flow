import { RELEASE_BANDS, releaseBand, type ReleaseBand } from "@/components/ward-management/ward-bed-availability";
import { workingDayOf, formatSheetMoment, perthDateLabel, type Instant } from "@/components/ward-management/ward-clock";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { HELD_UP_ANY_DATE_LABEL } from "@/components/ward-management/ward-held-up";
import { recordHoldUps, releaseHoldUps } from "./discharge-hold-ups";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { wardLabel } from "@/components/ward-management/ward-absence-labels";
import { siteByCode } from "@/components/ward-management/ward-sites";
import type { DueSortMode } from "@/components/ward-management/ward-due-sort";
import { durMinutes, type WfTone } from "@/components/wf";
import { type DischargeDayKey } from "./discharge-flow-charts";

/**
 * The discharge board's groups, labels, types and pure helpers, moved unchanged from
 * `discharge-board.tsx` so its sections can share them.
 */

export const GROUP_LABELS = {
  blocked: "Held up",
  confirmed: "Confirmed",
  expected: "Expected",
  "discharged-today": "Discharged in the last 24 hours",
} as const;

export type GroupKey = keyof typeof GROUP_LABELS;

/** v10 phone group headers: one glyph and a short label per group. */
export const PHONE_GROUP_TONES: Record<GroupKey, WfTone> = {
  blocked: "warning",
  confirmed: "success",
  expected: "neutral",
  // Design audit 4 (A18): a completed discharge is done (the tick), not declined or closed (the cross).
  "discharged-today": "success",
};

/**
 * Every group, in the fixed scan order spec D9 names — blocked first because those are the rows
 * somebody must act on. Never reorder this array; `tests/ward-discharge-board.dom.test.tsx` pins
 * the rendered heading order against it.
 *
 * Bed-model rework (2026-08-28): these four groups are no longer four STATES. There are three
 * stages now, and `blocked` is a flag that sits on a expected or confirmed release. The board
 * keeps its four groups because they answer the coordinator's actual question — how much work is
 * left on this row — and a stuck release is the one that needs somebody whichever stage it is in.
 * `groupDischarges` therefore reads the FLAG first and the stage second, which is why a
 * blocked-but-confirmed release lands here rather than under Confirmed. Note the asymmetry with
 * `CapacityBreakdown.blockedToday`, and it is deliberate: the board is a work queue where each
 * release must appear exactly once, the breakdown is a set of counts where "how many confirmed"
 * and "how many stuck" are both wanted in full.
 */
export const GROUP_ORDER: readonly GroupKey[] = ["blocked", "confirmed", "expected", "discharged-today"];

/** "Later" names a held up release two or more days ahead, which the board now lists (WT-17). */
export const BAND_LABELS: Record<ReleaseBand | "beyond-today", string> = {
  now: "Now",
  "by-midday": "By midday",
  "by-1600": "By 4:00 pm",
  tonight: "Tonight",
  tomorrow: "Tomorrow",
  "beyond-today": "Later",
};

/** A band's words on the reader's clock face: am/pm on screen, 24-hour on paper (D-254). */
export function bandLabel(band: ReleaseBand | "beyond-today", amPm: boolean): string {
  return band === "by-1600" && !amPm ? "By 16:00" : BAND_LABELS[band];
}

/** The timing word for a release: how far past its date when late, never "Now" for a late one. */
export function releaseTimingWords(release: BedRelease, now: Instant): string {
  if (release.state !== "discharged" && release.expectedAt < now) return `${durMinutes(now - release.expectedAt)} past`;
  return BAND_LABELS[releaseBand(release, now)];
}

export const EMPTY_REASON: Record<GroupKey, string> = {
  blocked: "Nobody held up.",
  confirmed: "No confirmed discharges.",
  expected: "No expected discharges.",
  "discharged-today": "Nobody discharged in the last 24 hours.",
};

export const GROUP_DESCRIPTIONS: Record<GroupKey, string> = {
  blocked: "These need someone to act on them now.",
  confirmed: "Waiting only on the clock, not held up.",
  expected: "Not yet confirmed by the ward, and not held up.",
  "discharged-today": "The bed is already free.",
};

export type DischargeGroups = {
  blocked: BedRelease[];
  confirmed: BedRelease[];
  expected: BedRelease[];
  "discharged-today": BedRelease[];
  /** Releases expected two or more days ahead (`releaseBand`'s "beyond-today") — never merged into a group,
   *  always counted. Silent truncation reads as "we counted everything" when we did not. */
  excludedBeyondToday: number;
  /**
   * ⚠️ **A SECOND POPULATION, COUNTED SEPARATELY BECAUSE ONE SENTENCE COULD NOT BE TRUE OF BOTH.**
   * A release discharged more than a day ago also leaves the four groups — but it is FINISHED, not
   * *expected beyond tonight*, and the footer used to declare it under that phrase.
   */
  completedBeforeToday: number;
  /** WT-17: every open release two or more days ahead, held up or not, for the "later" figure. */
  openLater: number;
};

/**
 * WT-17 (Josh, 26 Oct 2026): on the ward and Discharges screens held up counts every open release
 * with a blocker, whatever its date. The bed meeting and its TV keep today and tomorrow (NA3-02),
 * which their own label states, so this is a choice the caller makes.
 */
export type DischargeGrouping = {
  heldUpAnyDate?: boolean;
  /**
   * PJ-11 (D-764): the Discharges page alone also holds up a release for its stay's long-stay or
   * ready-delay reason, so its counts match the reasons on its rows. Left out, a blocker decides.
   */
  isHeldUp?: (release: BedRelease) => boolean;
};

/**
 * The one place this board's grouping and ordering rules live, so the component itself is pure
 * rendering. Pure function of the live `releases` and `now` the provider hands the board — takes
 * no fixture and no clock read of its own, per this phase's single-source rule.
 */
export function groupDischarges(
  releases: BedRelease[],
  now: Instant,
  { heldUpAnyDate = false, isHeldUp = (release) => release.blocker !== null }: DischargeGrouping = {},
): DischargeGroups {
  const buckets: Record<GroupKey, BedRelease[]> = {
    blocked: [],
    confirmed: [],
    expected: [],
    "discharged-today": [],
  };
  let excludedBeyondToday = 0;
  let completedBeforeToday = 0;
  let openLater = 0;

  for (const release of releases) {
    const band = releaseBand(release, now);
    /*
     * ⚠️ **A COMPLETED DISCHARGE IS NEVER "EXPECTED BEYOND TONIGHT" — IT ALREADY HAPPENED.**
     *
     * The discharged test used to sit below the band test, so a release discharged more than a day
     * ago was counted into the footer's `excludedBeyondToday` and declared as *"expected beyond
     * tonight"*. It is not expected; it happened yesterday. `releaseBand` is recomputed on every
     * render from `now - confirmedAt` and never stored, and `RELEASE_BED` refuses to fire twice on
     * one release, so nothing can re-check the band — the state is reached by the app being open,
     * or reopened, more than a day after a discharge. The fixture count is nought today, which is
     * why no test caught it.
     *
     * ⚠️ **AND IT IS STILL DECLARED, IN ITS OWN WORDS — dropping it silently was considered and
     * rejected.** `tests/ward-discharge-board.dom.test.tsx` already carried the decision, written
     * by somebody who had thought about exactly this: *"Dropped from the group is not the same as
     * dropped from the board."* The defect was one sentence covering two populations, not the
     * declaration itself.
     */
    if (release.state === "discharged" && band === "beyond-today") {
      completedBeforeToday += 1;
      continue;
    }
    if (band === "beyond-today") openLater += 1;
    if (band === "beyond-today" && !(heldUpAnyDate && isHeldUp(release))) {
      excludedBeyondToday += 1;
      continue;
    }
    // The flag is read BEFORE the stage (bed-model rework, 2026-08-28), so a confirmed discharge
    // that is stuck appears in the group a coordinator scans first rather than sitting quietly
    // under Confirmed. Order matters: swapping these two tests would bury exactly the row this
    // board exists to surface. `discharged` still wins over everything — a bed that is already
    // free is nobody's work, and the reducer clears the flag when it releases anyway.
    if (release.state === "discharged") buckets["discharged-today"].push(release);
    else if (isHeldUp(release)) buckets.blocked.push(release);
    else if (release.state === "confirmed") buckets.confirmed.push(release);
    else buckets.expected.push(release);
  }

  // A held up release two or more days ahead has no band, so it sorts after tomorrow.
  const bandOrder = (release: BedRelease) => {
    const index = RELEASE_BANDS.indexOf(releaseBand(release, now) as ReleaseBand);
    return index < 0 ? RELEASE_BANDS.length : index;
  };
  const byBand = (list: BedRelease[]) => [...list].sort((a, b) => bandOrder(a) - bandOrder(b));

  return {
    blocked: byBand(buckets.blocked),
    confirmed: byBand(buckets.confirmed),
    expected: byBand(buckets.expected),
    "discharged-today": byBand(buckets["discharged-today"]),
    excludedBeyondToday,
    completedBeforeToday,
    openLater,
  };
}

/** A current stay held up by any listed reason (PJ-11, D-764), read from its own record. */
export type HeldUpStay = DischargeRecord;

/**
 * N-07: the current stays with a hold-up and no held-up bed release, so nobody held up is left off.
 * A stay with no expected discharge date has no release. PJ-11 (D-764): the long-stay and ready-delay
 * reasons count too, so this can be more than Statistics' "Held up · any date", which counts recorded
 * blockers alone (`blockedDischargesByReason`, D-191, D-220). A stay whose own release is held up is
 * listed there, once.
 */
export function heldUpStaysWithoutRelease(
  records: readonly DischargeRecord[],
  releases: readonly BedRelease[],
): HeldUpStay[] {
  const recordOf = new Map(records.map((record) => [record.admissionId, record]));
  const listed = new Set(
    releases
      .filter((release) => releaseHoldUps(release, recordOf.get(release.admissionId)).length > 0)
      .map((release) => release.admissionId),
  );
  return records.filter(
    (record) =>
      record.admissionState !== "departed" && recordHoldUps(record).length > 0 && !listed.has(record.admissionId),
  );
}

/** A held-up stay with no release as a row of the Now export: no expected date, nothing it waits on. */
export function heldStayExportRow(stay: HeldUpStay) {
  return {
    id: stay.admissionId,
    admissionId: stay.admissionId,
    unitId: stay.unitId,
    expectedAt: stay.expectedDischargeAt,
    blocker: stay.blockReason,
    holdUps: recordHoldUps(stay),
    waitingOn: null,
  };
}

export function unitLabel(unit: Unit | undefined, unitId: string): string {
  // The unresolved sentence comes from `ward-absence-labels.ts` — Ward Lead's 2026-09-11 ruling.
  // This used to name handover-page as its precedent, which is a pointer that cannot follow.
  return wardLabel(unitId, unit?.name);
}

export function healthServiceLabel(unit: Unit | undefined): string {
  const service = unit ? siteByCode(unit.siteCode)?.service : undefined;
  return service ?? "Service not recorded";
}

export type Population = "records" | "releases";
export type WorkStatus = "blocked" | "confirmed" | "expected" | "departed";
export const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  blocked: "Held up",
  confirmed: "Confirmed",
  expected: "Expected",
  departed: "Discharged",
};
/** The Discharges Sort choices: by date is the starting order (card 28, 26 Dec 2026). */
export const DISCHARGE_SORT_OPTIONS: readonly { id: DueSortMode; label: string }[] = [
  { id: "due-first", label: "Due first" },
  { id: "default", label: "Time band" },
];
export const WORK_ORDER: WorkStatus[] = ["blocked", "confirmed", "expected", "departed"];

/**
 * Item 4 (usability, 24 Oct 2026): one line saying why the list is in its order, read from the
 * sorts that build it (`use-discharge-workspace-state.tsx`). Barriers: largest group first, with
 * highlighted people first in each. Records: by `WORK_ORDER`, then soonest expected date, or one
 * list by expected date under Due first. Releases: by `GROUP_ORDER`, then by release band (rows in one band keep their stored order, so no
 * time order is promised inside it), or by expected time under Due first. A highlight puts the highlighted rows first.
 */
export function dischargeOrderLine({
  population,
  view,
  sortMode,
  allStatuses,
  highlighted,
}: {
  population: Population;
  view: TableView;
  sortMode: DueSortMode;
  allStatuses: boolean;
  highlighted: boolean;
}): string {
  if (view === "barriers")
    return highlighted ? "Most common reason first. Highlighted people first in each." : "Most common reason first";
  const lead = highlighted
    ? population === "records"
      ? "Highlighted people first. "
      : "Highlighted people first in each group. "
    : "";
  if (population === "records" && sortMode === "due-first")
    return `${lead}Most overdue first. Departed and undated last.`;
  const within =
    population === "records"
      ? "Soonest expected date first"
      : sortMode === "due-first"
        ? "Most overdue first"
        : "Soonest time band first";
  if (allStatuses && population === "releases" && sortMode === "due-first")
    return `${lead}Held up first, then by stage. Most overdue first in each, departed last.`;
  return allStatuses ? `${lead}Held up first, then by stage. ${within} in each.` : `${lead}${within}`;
}

/**
 * The top KPI strip's four card labels, corrected 2026-09-16 (ward-audit-screens review) on two
 * counts: "Confirmed today" and "Discharged today" claimed a calendar-day scope neither
 * `groupDischarges`'s `confirmed`/`discharged-today` buckets nor `recordStatus`'s "confirmed"/
 * "departed" states actually enforce — the release/record table caption already says the discharged
 * bucket is a rolling last-24-hours window, not "today" — and "Blocked releases" kept the releases
 * noun even when `population === "records"`, so the card counted admission records under a title
 * naming a different population. "Blocked" and "Discharged" now match `population`; "Confirmed" and
 * "Expected" are true of both without inventing a day boundary or a workflow this model does not
 * carry ("on round"), so they reuse the same words the status filter and record badges already use.
 * "Discharged · 24 h" for the releases view is the exact phrase the status-filter button below
 * already renders for this same population/status pair (`{population === "releases" && key ===
 * "departed" ? "Discharged · 24 h" : …}`) — reused rather than re-invented.
 */
export function kpiCardLabel(status: WorkStatus, population: Population): string {
  // DA-16 (overall review, 20 Oct 2026): "Blocked releases" read as beds being blocked. The owner's
  // own words for this count, approved 6 Sept 2026 for the capacity figure, are "Discharges held up"
  // (`ward-derivations.ts`), so the board said the same. Decision 15 (26 Oct 2026) keeps "Discharges
  // held up" for patients with a recorded hold, so a count of releases says "Releases held up". Not
  // "today and tomorrow": this board counts a held-up release whatever its date (WT-17). N-07: it also
  // counts held-up stays with no release, so it says "Held up · any date", as Statistics does (D-220).
  if (status === "blocked") return population === "releases" ? HELD_UP_ANY_DATE_LABEL : "Records held up";
  if (status === "departed") return population === "releases" ? "Discharged · 24 h" : "Discharged";
  return WORK_STATUS_LABELS[status];
}

export function recordStage(record: DischargeRecord): "confirmed" | "expected" | "departed" {
  if (record.admissionState === "departed") return "departed";
  return record.dischargeConfirmedAt !== null && Number.isFinite(record.dischargeConfirmedAt)
    ? "confirmed"
    : "expected";
}
export function recordStatus(record: DischargeRecord): WorkStatus {
  const stage = recordStage(record);
  return stage !== "departed" && recordHoldUps(record).length > 0 ? "blocked" : stage;
}
export function recordName(record: DischargeRecord): string {
  return record.identity.kind === "linked"
    ? `${record.identity.patient.familyName}, ${record.identity.patient.givenName}`
    : record.identity.kind === "legacy-anonymous"
      ? "Patient not linked"
      : "Patient link unavailable";
}
export function recordedMoment(value: Instant | null, dayZero: Date, options: { amPm?: boolean } = {}): string {
  if (value === null || !Number.isFinite(value)) return "Not recorded";
  // D-254: an export keeps the 24-hour clock; the screen reads am/pm.
  if (options.amPm === false) return formatSheetMoment(value, dayZero);
  // A no-break space keeps "am" or "pm" on the same line as its time ("5:42 am", never "5:42" then "am").
  return formatSheetMoment(value, dayZero, { amPm: true }).replace(/ (am|pm)$/u, "\u00a0$1");
}

/**
 * Recorded's "Going to" cell: where they went, and, while they wait on site for transport after
 * leaving the ward (item 18), since when. The ward board's Collected clears the wait.
 */
export function recordGoingTo(record: DischargeRecord, dayZero: Date, options: { amPm?: boolean } = {}): string {
  const going = LEAVING_DESTINATIONS.find((item) => item.id === record.leavingDestination)?.label ?? "Not recorded";
  const wait = record.waitingForTransport;
  if (wait) return `${going}. Waiting for transport since ${recordedMoment(wait.since, dayZero, options)}.`;
  return record.stillOpen === "transfer_arrival" ? `${going}. No arrival recorded.` : going;
}

/** The calendar day alone ("Fri 9 Oct"), for a release already past its date. */
export function recordedDate(value: Instant, dayZero: Date): string {
  return perthDateLabel(value, dayZero, { weekday: "short", day: "numeric", month: "short" });
}

export const BLOCKER_CATEGORIES = [
  { id: "accommodation", label: "Accommodation" },
  { id: "transport", label: "Transport" },
  { id: "service coordination", label: "Coordination" },
  { id: "clean", label: "Clean / prep" },
  { id: "pharmacy", label: "Pharmacy" },
  { id: "placement", label: "Placement" },
  { id: "family", label: "Family / carer" },
  { id: "plan", label: "Funding / plan" },
  { id: "acceptance", label: "Receiving service" },
] as const;

/** The barrier category a recorded blocker belongs to, by the same text match the filters use. */
export function barrierCategory(blocker: string): string {
  const text = blocker.toLowerCase();
  return BLOCKER_CATEGORIES.find((category) => text.includes(category.id))?.id ?? "other";
}
export function barrierLabel(id: string): string {
  return BLOCKER_CATEGORIES.find((category) => category.id === id)?.label ?? "Other hold-up";
}

/* v10: the hero status chips highlight too ("status"); only the tabs over the table narrow. */
export type Highlight =
  { kind: "day"; day: DischargeDayKey } | { kind: "barrier"; id: string } | { kind: "status"; status: WorkStatus };
export type TableView = "list" | "barriers";

/**
 * A click on the day chart or the barrier bars HIGHLIGHTS the matching people and moves them to
 * the top of their group. It never hides a row (Discharges direction A, 9 Oct 2026).
 */
export function matchesHighlight(
  highlight: Highlight | null,
  expectedAt: Instant | null,
  blocker: string | null,
  now: Instant,
): boolean {
  if (highlight === null || highlight.kind === "status") return false;
  if (highlight.kind === "barrier") return blocker !== null && barrierCategory(blocker) === highlight.id;
  if (expectedAt === null || !Number.isFinite(expectedAt)) return false;
  // Whole working days (07:00 to 07:00, D-338 item 3): an earlier time today stays in Today, Passed is an earlier date.
  if (highlight.day === "past") return workingDayOf(expectedAt) < workingDayOf(now);
  return workingDayOf(expectedAt) - workingDayOf(now) === highlight.day;
}

export function perthDay(instant: Instant, dayZero: Date, options: Intl.DateTimeFormatOptions): string {
  return perthDateLabel(instant, dayZero, options);
}

export const stageTone = (stage: WorkStatus): WfTone =>
  stage === "blocked" ? "warning" : stage === "expected" ? "neutral" : "success";
