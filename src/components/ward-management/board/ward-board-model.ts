// The bed board's model: tile, occupant and incoming/outgoing derivations, the filter, order and
// flow-tab vocabularies, shift-tile types and tile class names. Split out of ward-board.tsx to keep
// that file under the line cap; ward-board.tsx re-exports movementForBoardArrival and
// boardArrivalAllowed.
import { acceptedWithoutStay, type AcceptedInboxRow } from "@/components/ward-management/ward-accepted-without-stay";
import { leftOnTransfer } from "@/components/ward-management/ward-left-on-transfer";
import { dischargeDateSlipDays } from "@/components/ward-management/ward-discharge-date-trail";
import { restrictivePracticeInUse } from "@/components/ward-management/seclusion-in-use";
import { leaveReturnPassed } from "@/components/ward-management/ward-model-leave";
import {
  admissionsForUnit,
  bedIsOccupied,
  daysInBed,
  isPastExpectedDischarge,
  stayBand,
  stayDayNumber,
  type Admission,
  type StayBandId,
  type DischargeBarrier,
} from "@/components/ward-management/ward-admissions";
import { tentativeDiagnosisPhrase, type TentativeDiagnosisBlock } from "@/components/ward-management/ward-diagnosis";
import {
  clinicallyReadyOf,
  holdUpChaseOf,
  type ClinicallyReadyLine,
  type HoldUpChase,
} from "@/components/ward-management/ward-delayed-discharge";
import { releaseBand, type ReleaseBand } from "@/components/ward-management/ward-bed-availability";
import { formatInstantWithDay, minuteOfDay, type Instant } from "@/components/ward-management/ward-clock";
import { bedStates, type ReservationReferral } from "@/components/ward-management/ward-bed-states";
import type {
  BedRelease,
  HomeRegion,
  LeaveBed,
  Movement,
  RecordedSex,
  ReferralGender,
  Site,
  Unit,
} from "@/components/ward-management/ward-model";
import { CAPACITY_FIGURE_LABELS } from "@/components/ward-management/ward-morning-rollup";
import { strandedPromptText, type StrandedFlag } from "@/components/ward-management/ward-stranded";
import { daysUntilExpected } from "./ward-daily-sheet-model";

export type Tile =
  | {
      kind: "occupied";
      key: string;
      days: number;
      bandId: StayBandId | null;
      bandLabel: string;
      pastDate: boolean;
      /**
       * Whether this person is currently at an emergency department. **On the TILE, not only in
       * the person panel** — added 2026-08-30 after looking at the rendered board, where the panel
       * carrying this marker is `display: none` at desktop width. The marker existed, every
       * assertion passed, and a charge nurse scanning the grid saw nothing: jsdom applies no
       * stylesheet, so a DOM query finds an element CSS has hidden.
       *
       * The grid is what a ward reads. A fact that only appears once somebody clicks the right
       * bed is not on the board.
       */
      awayAtEd: boolean;
      /** D-115 item 4: the person is absent without leave, shown in red on the tile (D-38). */
      absentWithoutLeave?: boolean;
      /** D-493: that absence is a voluntary patient's: "Not back from leave", never red. */
      absenceVoluntary?: boolean;
      /** MR-05 (D-493 item 1): past the typed return or check-by time, with no return or absence recorded. */
      notBackFromLeave?: boolean;
      /** Clinical sitting 26 Dec 2026, Q8: "Seclusion" or "Restraint" while recorded as in use. */
      inUse?: "Seclusion" | "Restraint";
      who?: string;
    }
  | {
      kind: "waiting";
      key: string;
      /** D-115: a bed named for an accepted referral or open journey, with no stay yet. A bed
       *  class, not a person: the drawer must not read it as an admission record. */
      reserved?: true;
    }
  | { kind: "blocked"; key: string }
  | { kind: "closed"; key: string }
  | {
      kind: "empty";
      key: string;
      /** D-179 item 8: empty, but still being made ready, so not counted as Ready (`bedStates`). */
      preparing?: true;
    };

// Audit two #57 (P53): one filter set for the Ward page's Picture and Grid, in the Picture's order and
// words, so switching the drawing keeps the same choices. Grid adds only its Sort.
export const BOARD_FILTERS = ["all", "look", "leaving", "ready"] as const;
export type BoardFilter = (typeof BOARD_FILTERS)[number];

export const BOARD_FILTER_LABELS: Record<BoardFilter, string> = {
  all: "All",
  look: "To check",
  leaving: "Due out today",
  ready: "Ready",
};

export const BOARD_ORDERS = ["stay", "leaving", "recorded"] as const;
export type BoardOrder = (typeof BOARD_ORDERS)[number];

export const BOARD_ORDER_LABELS: Record<BoardOrder, string> = {
  stay: "Longest stay first",
  leaving: "Soonest to leave first",
  recorded: "Recorded order",
};

export const BOARD_ORDER_NOTES: Record<BoardOrder, string> = {
  stay: "Beds with no recorded stay follow.",
  leaving: "Beds with no expected date follow.",
  recorded: "Recorded order, not bed locations.",
};

export const FLOW_TABS = ["outgoing", "incoming", "since"] as const;
export type FlowTab = (typeof FLOW_TABS)[number];

/**
 * Where a unit's own record lives.
 *
 * ⚠️ **The UNIT comes from live state; only the SITE comes from the network's sites
 * (`useWardNetwork().sites`).** That split is the whole fix for the board disagreeing with the
 * ward screen. A unit's capacity fields are mutated by the reducer on a structural clone (`PULL_PATIENT`, `RECORD_ARRIVAL`, `CONFIRM_CAPACITY`), and
 * the network's sites are the un-mutated seed that no reducer path ever writes — so reading the
 * unit from there produced a permanently seed-valued `held` while the ward screen moved.
 *
 * The site is different in kind: name and code are static reference data, not state, and no event
 * changes them. It is still resolved by walking the network's sites rather than through
 * `unitById`, which `tests/ward-flow-single-source.test.ts` restricts to three named fixture files.
 *
 * Returns `undefined` for an unknown id and never falls back to a different ward.
 */
export function findUnit(
  unitId: string,
  liveUnits: readonly Unit[],
  sites: readonly Site[],
): { unit: Unit; site: Site } | undefined {
  const unit = liveUnits.find((candidate) => candidate.id === unitId);
  if (unit === undefined) return undefined;
  for (const site of sites) {
    if (site.units.some((candidate) => candidate.id === unitId)) return { unit, site };
  }
  return undefined;
}

/**
 * One tile per bed, in `unit.beds` of them.
 *
 * A unit's beds divide into the ruled four (`ward-bed-states.ts`): **occupied**, **pulled** — drawn
 * as the "waiting" tile: the ward gave the bed away and the person may still be in an emergency
 * department — **closed** (physically empty, but the ward is not offering it), and **ready** —
 * drawn as the plain "empty" tile, because that is the bed a coordinator can fill right now. The
 * out-of-service **blocked** tiles are kept as their own kind, but the count is 0 on every unit
 * (owner ruling 2026-09-25) and is folded into Closed wherever the four are counted. Tiles are laid
 * out occupied/pulled, then blocked, then closed, then ready, and they add up to `unit.beds`.
 *
 * **The blocked tiles are the fix for a defect found by rendering this page and looking at it.**
 * The first pass knew only occupied and empty, so it drew `beds − occupied` empty tiles and every
 * out-of-service bed appeared as one a coordinator could fill. On `fsh-adult-secure` that put four
 * fillable-looking tiles under a header saying three beds free — both figures correct, and the
 * board contradicting itself on screen. No test caught it; `tests/ward-board-consistency.test.ts`
 * was written afterwards and pins the arithmetic across all 23 units.
 *
 * **The closed tiles (once called "held") are the same class of fix, for a different unit.** On
 * `rph-adult-secure` the header already said "1 bed you can fill today" (`headlineAvailable`, `min(allocatable, empty)`
 * = `min(1, 2)`), but the first pass still drew BOTH physically-empty beds as plain "Empty" tiles —
 * the header and the grid disagreeing about how many beds a coordinator can actually take someone
 * to. **Closed is not invented here**: `bedStates` (`ward-bed-states.ts`) already partitions every
 * unit into Ready · Pulled · Closed · Occupied, and is the same function the ward screen reads for
 * its own figures — this board reads its `closed` count rather than re-deriving a second,
 * possibly-drifting version of the same split. ⚠️ Reading `unitCapacity().held` here, as this board
 * once did, drew a live pull twice: once as its "waiting" tile and again as an unoffered empty bed.
 *
 * **Which tile is blocked or closed is NOT knowable and is not invented.** `Unit.blocked` is a COUNT
 * and Closed is derived from more counts (`unit.allocatable.value`,
 * `unit.empty.value`) — the model holds no per-bed record and no admission carries a bed number —
 * so these are drawn purely because they have to be drawn somewhere. The claim being made on
 * screen is "this many of this ward's beds are out of service" / "this many are empty but not yet
 * offered", which is exactly what the data supports, and nothing on either tile identifies a
 * particular bed. That is the same discipline the tiles already hold for bed numbering: `unit.beds`
 * tiles in a grid, none of them a bed anybody could name.
 *
 * The tiles carry NO bed identity: an `Admission` records the unit, never a bed number, so
 * numbering these "Bed 1..20" would invent an identity nothing in the model holds and a ward would
 * read it as real. They are a count of beds, in a grid, and nothing more.
 *
 * If a unit somehow holds more occupants than it has beds, every occupant is still drawn — the
 * over-count is the fact worth seeing, and truncating the list to `unit.beds` would hide exactly
 * the people a double-allocation put there. The blocked tiles are drawn in that case too: beds out
 * of service do not stop being out of service because the ward is over-full, and the closed/ready
 * counts floor at zero rather than going negative and cancelling them out.
 */
export function buildTiles(
  unit: Unit,
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
  now: Instant,
  /**
   * D-115: the ward's held beds, so a person absent without leave reads so on their tile, and the
   * named holds (open journeys and accepted referrals), so a bed named for an incoming patient is
   * drawn as given away, not Ready, as the header and every other screen count it.
   */
  extras: {
    leaveBeds?: readonly LeaveBed[];
    holds?: readonly ReservationReferral[];
    /** Stays absent and recorded Voluntary (`voluntaryAbsenceIds`). */
    voluntaryIds?: ReadonlySet<string>;
  } = {},
): Tile[] {
  const occupants = admissionsForUnit(admissions, unit.id).filter(bedIsOccupied);
  const absentIds = new Set(
    (extras.leaveBeds ?? []).filter((bed) => bed.absentWithoutLeave).map((bed) => bed.admissionId),
  );
  const lateIds = new Set(
    (extras.leaveBeds ?? []).filter((bed) => leaveReturnPassed(bed, now)).map((bed) => bed.admissionId),
  );

  const tiles: Tile[] = occupants.map((admission) => {
    const days = daysInBed(admission, now);
    // Rule 2. `daysInBed` is null for a pulled bed nobody has reached yet — the bed is gone, the
    // stay has not started. Never an empty tile, and never a zero-day stay.
    if (days === null) return { kind: "waiting", key: admission.id };
    const band = stayBand(admission, now);
    const inUse = restrictivePracticeInUse(unit.restrictivePractice, admission.id)?.what;
    return {
      kind: "occupied",
      key: admission.id,
      days,
      bandId: band?.id ?? null,
      bandLabel: band?.label ?? "Stay not banded",
      pastDate: isPastExpectedDischarge(admission, now),
      awayAtEd: admission.awayAtEmergencyDepartmentSince !== null,
      ...(absentIds.has(admission.id) ? { absentWithoutLeave: true } : {}),
      ...(absentIds.has(admission.id) && extras.voluntaryIds?.has(admission.id) ? { absenceVoluntary: true } : {}),
      ...(lateIds.has(admission.id) ? { notBackFromLeave: true } : {}),
      ...(inUse ? { inUse } : {}),
    };
  });

  // Guarded against a negative or non-integer count in the fixture rather than trusted: a bad
  // `blocked` would otherwise either throw the loop or silently draw nothing.
  const blockedCount = Math.max(0, Math.floor(unit.blocked));
  for (let index = 0; index < blockedCount; index += 1) {
    tiles.push({ kind: "blocked", key: `blocked-${index}` });
  }

  // Derived by subtraction, NOT read from `unit.empty.value`. The two agree on every seeded unit
  // (that is what the consistency test pins), but the tiles must add up to the beds even if a
  // future feed disagrees with itself — a grid that silently drew a different number of tiles
  // than the ward has beds is a worse failure than one that shows the shortfall as empty.
  const emptyPoolCount = Math.max(0, unit.beds - occupants.length - blockedCount);

  // `bedStates`'s `closed` comes from `unit.allocatable.value`/`unit.empty.value`, not from this
  // function's own admissions-derived `emptyPoolCount` above — so it is clamped into that pool
  // exactly as `blockedCount` already is, in case a future feed disagrees with itself. A closed
  // count that overshot the physically-empty pool would otherwise draw more tiles than the ward has
  // beds, which is the same failure class `blockedCount`'s own guard exists to prevent. Leave beds
  // are passed empty: they only feed the On leave marker, never a tile count.
  const holds = extras.holds ?? [];
  const states = bedStates(unit, admissions, [...bedReleases], [], holds);
  const closedCount = Math.max(0, Math.min(Math.floor(states.closed), emptyPoolCount));
  for (let index = 0; index < closedCount; index += 1) {
    tiles.push({ kind: "closed", key: `closed-${index}` });
  }

  // D-115 item 3: a bed named for an accepted referral or open journey is spoken for. It is drawn
  // as given away (the ruled Pulled box), taken from the physically-empty pool, never as Ready.
  const namedCount =
    holds.length === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            states.pulled - bedStates(unit, admissions, [...bedReleases], [], []).pulled,
            emptyPoolCount - closedCount,
          ),
        );
  for (let index = 0; index < namedCount; index += 1) {
    tiles.push({ kind: "waiting", key: `named-${index}`, reserved: true });
  }

  const emptyCount = Math.max(0, emptyPoolCount - closedCount - namedCount);
  // D-179 item 8: the beds `bedStates` counts as being made ready are drawn empty but not Ready,
  // after the Ready tiles, so the Ready tiles always match the Ready figure.
  const preparingCount = Math.min(states.beingMadeReady, emptyCount);
  for (let index = 0; index < emptyCount; index += 1) {
    tiles.push(
      index < emptyCount - preparingCount
        ? { kind: "empty", key: `empty-${index}` }
        : { kind: "empty", key: `empty-${index}`, preparing: true },
    );
  }
  return tiles;
}

/**
 * One person in one of this ward's beds, as the right-hand panel states them.
 *
 * Every field is copied from the `Admission` or derived from it by an existing helper. Nothing
 * here is looked up, defaulted, or filled in: an absent fact arrives as `null` and is RENDERED as
 * absent, which is the same discipline `isPastExpectedDischarge` and `derivedBedReleases` already
 * hold to a few files away.
 */
export type Occupant = {
  key: string;
  /** Whole days in the bed, or `null` for a bed given away to somebody who has not arrived.
   *  A DURATION. The tile renders it as "N days"; it is 0 for everybody admitted since yesterday. */
  days: number | null;
  /** Which day of the stay today is, arrival day = Day 1, or `null` when there is no stay.
   *  An ORDINAL, and the only thing the handover sheet's "Day N" lead may use. Carried separately
   *  from `days` because printing the duration there read "Day 0" — see `stayDayNumber`. */
  dayNumber: number | null;
  /** The stay band's own label, or `null` when there is no stay to band. */
  bandLabel: string | null;
  pastDate: boolean;
  sex: RecordedSex;
  /** Owner answer 2026-09-25 (R7, Q2): gender identity, shown beside sex. Absent = not recorded. */
  gender?: ReferralGender;
  /** `null` for an admission created by an ED arrival: Task 17, 2026-08-30. The fact does not
   *  exist on a movement and the owner has an open ruling on whether suburb or region is recorded,
   *  so the board says so rather than guessing or hiding the person. */
  homeRegion: HomeRegion | null;
  /**
   * The tentative diagnosis AS IT READS — words and block code together, from
   * `tentativeDiagnosisPhrase` — or `null` where the record holds none.
   *
   * Carried already-phrased rather than as the bare code, so this component never assembles its own
   * wording and the one renderer in `ward-admissions.ts` is the only place a block turns into a
   * sentence. A bare "F30–F39" on a ward board would be a string a reader cannot check.
   */
  tentativeDiagnosis: string | null;
  /**
   * FD-10: the ward's own tentative diagnosis, phrased the same way, with when it was recorded
   * (`formatInstantWithDay`), or `null` while the ward has recorded none. Shown beside
   * `tentativeDiagnosis`, never in place of it.
   */
  wardDiagnosis: { phrase: string; block: TentativeDiagnosisBlock; recordedAt: string; recordedBy: string } | null;
  /**
   * Whole hours this person has been away at an emergency department, or `null` while they are on
   * the ward. Rounded down, and floored at zero so a clock nudged backwards cannot print "-1
   * hours".
   *
   * **The bed is still theirs and nothing here says otherwise.** This is a fact about where the
   * person is, not about the bed: the tile still draws as occupied, the stay still counts, and no
   * capacity figure reads it.
   */
  awayAtEdHours: number | null;
  /** Whole days from `now` to the ward's own expected date — NEGATIVE when it has passed, `null`
   *  when nobody has set one. */
  expectedDays: number | null;
  dischargeDateMoves: number;
  /** Feature 6: whole days the date sits after the first one set; `null` with no date trail. */
  dischargeDriftDays: number | null;
  dischargeDateSetBy: string | null;
  confirmed: boolean;
  dischargeConfirmedBy: string | null;
  blockReason: string | null;
  admissionId: string;
  dischargeBarrier: DischargeBarrier | null;
  /** Item 5: clinically ready since a day, why not gone, and days delayed; null when not recorded. */
  clinicallyReady: ClinicallyReadyLine | null;
  /** FR-18 (D-708): who chases the recorded hold-up and by when, when either is recorded. */
  holdUpChase: HoldUpChase | null;
  stepDownCandidate: boolean;
  /** D-115 item 4: absent without leave (D-38), so the person panel says so in red. */
  absentWithoutLeave?: boolean;
  /** D-493: a voluntary patient's absence, worded "Not back from leave" in amber. */
  absenceVoluntary?: boolean;
};

/** The expected date, or `null` for both of the ways it can be missing — unset, and unusable.
 *  A non-finite instant is exactly as absent as a null one; neither may become a date on screen. */
function expectedInstant(admission: Admission): Instant | null {
  const expected = admission.expectedDischargeAt;
  return expected === null || !Number.isFinite(expected) ? null : expected;
}

/** HTML time inputs accept HH:mm only; the editor stores and saves the departure day separately. */
export function departureTimeInputValue(instant: Instant): string {
  const clockMinutes = minuteOfDay(instant);
  return `${String(Math.floor(clockMinutes / 60)).padStart(2, "0")}:${String(clockMinutes % 60).padStart(2, "0")}`;
}

/**
 * Who is in this ward's beds, soonest expected out first.
 *
 * **Scoped with `admissionsForUnit(admissions, unit.id)` and filtered with `bedIsOccupied` — the
 * same two calls `buildTiles` makes**, so the panel and the grid are looking at one set of people
 * and can never disagree about who is in a bed. That is not a stylistic preference: the sibling
 * destinations panel shipped earlier today reading `admissions` unscoped, and offered "Kimberley
 * 28 people" on a twenty-bed ward. Its derivation was correct and all nine of its assertions
 * passed; the defect was in the CALL, where no test of that derivation could see it. The check
 * that catches this class is arithmetic a ward can do in its head — these rows plus the empty,
 * closed and out-of-service tiles must equal `unit.beds` — and the new suite asserts exactly that.
 *
 * `bedIsOccupied` includes `"pulled"`, so a bed given away to somebody still in an emergency
 * department appears here with no stay rather than being dropped: they hold one of the ward's beds
 * and the grid already draws them.
 *
 * Ordering is total and deterministic — expected date ascending, anyone with no date last, then by
 * id. Ordering by id on a tie is arbitrary but STABLE, which is what the panel needs: two renders
 * of the same fixture must not reshuffle. A passed date sorts to the top on its own, because its
 * instant is the smallest, which is where a flow meeting wants it.
 */
export function buildOccupants(
  unit: Unit,
  admissions: readonly Admission[],
  now: Instant,
  leaveBeds: readonly LeaveBed[] = [],
  /** Stays absent and recorded Voluntary (`voluntaryAbsenceIds`). */
  voluntaryIds?: ReadonlySet<string>,
): Occupant[] {
  const inBeds = admissionsForUnit(admissions, unit.id).filter(bedIsOccupied);
  const absentIds = new Set(leaveBeds.filter((bed) => bed.absentWithoutLeave).map((bed) => bed.admissionId));

  return [...inBeds]
    .sort((a, b) => {
      const aAt = expectedInstant(a);
      const bAt = expectedInstant(b);
      if (aAt !== null && bAt !== null && aAt !== bAt) return aAt - bAt;
      if (aAt === null && bAt !== null) return 1;
      if (aAt !== null && bAt === null) return -1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .map((admission) => ({
      key: admission.id,
      days: daysInBed(admission, now),
      dayNumber: stayDayNumber(admission, now),
      bandLabel: stayBand(admission, now)?.label ?? null,
      pastDate: isPastExpectedDischarge(admission, now),
      sex: admission.sex,
      gender: admission.gender,
      homeRegion: admission.homeRegion,
      tentativeDiagnosis: tentativeDiagnosisPhrase(admission.tentativeDiagnosis),
      wardDiagnosis: wardDiagnosisLine(admission, now),
      awayAtEdHours:
        admission.awayAtEmergencyDepartmentSince === null
          ? null
          : Math.max(0, Math.floor((now - admission.awayAtEmergencyDepartmentSince) / 60)),
      expectedDays: daysUntilExpected(admission, now),
      dischargeDateMoves: admission.dischargeDateMoves,
      dischargeDriftDays: dischargeDateSlipDays(admission),
      dischargeDateSetBy: admission.dischargeDateSetBy,
      // Read as a decision that was TAKEN, never inferred from how close the date is, how long ago
      // it was set, or how often it moved — `ward-discharge-dates.ts` records at length why each
      // of those proxies renders a ward decision nobody made. A non-finite instant is not a
      // decision either, so it degrades to unconfirmed rather than to a confirmation at `NaN`.
      confirmed: admission.dischargeConfirmedAt !== null && Number.isFinite(admission.dischargeConfirmedAt),
      dischargeConfirmedBy: admission.dischargeConfirmedBy,
      blockReason: admission.blockReason,
      admissionId: admission.id,
      dischargeBarrier: admission.dischargeBarrier ?? null,
      clinicallyReady: clinicallyReadyOf(admission, now),
      holdUpChase: holdUpChaseOf(admission, now),
      stepDownCandidate: Boolean(admission.stepDownCandidate),
      ...(absentIds.has(admission.id) ? { absentWithoutLeave: true } : {}),
      ...(absentIds.has(admission.id) && voluntaryIds?.has(admission.id) ? { absenceVoluntary: true } : {}),
    }));
}

/** The expected date in words, counted in Perth calendar days from today. Never a printed date:
 *  this panel speaks relative to now, and a date belongs only where somebody would say one aloud. */
export function expectedPhrase(expectedDays: number | null): string {
  if (expectedDays === null) return "No expected date set";
  // Sign, not magnitude, is what changes the sentence — see `daysUntilExpected` on why the zero
  // floor `arrowTargets` applies would be wrong here.
  if (expectedDays < 0) {
    const past = -expectedDays;
    return `${past} day${past === 1 ? "" : "s"} past the ward's expected date`;
  }
  // A Perth calendar day count (time audit T1), so 0 is today whatever the clock face.
  if (expectedDays === 0) return "Expected out today";
  return `Expected out in ${expectedDays} day${expectedDays === 1 ? "" : "s"}`;
}

/** How many times the WARD moved its own plan. Never a measure of the person — `dischargeDateMoves`
 *  says the plan kept changing, and this sentence must not be readable as saying anybody was slow.
 *  Guarded against a negative or non-integer count rather than trusted, the same way `unit.blocked`
 *  is guarded in `buildTiles`. */
export function movesPhrase(moves: number): string {
  if (!Number.isFinite(moves) || moves < 1) return "not moved since";
  const whole = Math.floor(moves);
  if (whole === 1) return "moved once since";
  if (whole === 2) return "moved twice since";
  return `moved ${whole} times since`;
}

/**
 * The two outgoing bases the triage bar toggles between — the product owner's own words for what
 * he wanted to switch: "daily discharges … and toggles to daily expects". They are the `state`
 * values a derived forward `BedRelease` can carry (`ward-discharge-dates.ts`), so the toggle
 * selects a real field on real records rather than a display mode invented here.
 */
export const OUTGOING_BASES = ["confirmed", "expected"] as const;
export type OutgoingBasis = (typeof OUTGOING_BASES)[number];

/**
 * The basis in the words the HOME PAGE already uses for it.
 *
 * `CAPACITY_FIGURE_LABELS` is the single vocabulary the morning page, the hospital rollup and the
 * ward rollup all render (`ward-morning-rollup.ts`, spec D3/D14), so the toggle names the two
 * figures it switches between with the labels those figures already carry. Typing "Confirmed" and
 * "Expected" here instead would pass every test today and cost the cheap rename tomorrow, which
 * is the exact failure that constant exists to prevent.
 */
export const OUTGOING_BASIS_LABEL: Record<OutgoingBasis, string> = {
  confirmed: CAPACITY_FIGURE_LABELS.confirmedToday,
  expected: CAPACITY_FIGURE_LABELS.expectedToday,
};

/**
 * Each `ReleaseBand` id, in words.
 *
 * A FORMATTING of ids that already exist (`RELEASE_BANDS` in `ward-bed-availability.ts`), never a
 * new vocabulary: "by-1600" and "By 4:00 pm" are the same fact spelled for a reader. Keyed by band
 * id in a total `Record`, the same discipline `BAND_CLASS` holds, so adding a fifth band is a
 * compile error rather than a row that silently renders its raw id.
 */
export const RELEASE_BAND_PHRASE: Record<ReleaseBand, string> = {
  now: "Expected now",
  "by-midday": "Expected by midday",
  "by-1600": "Expected by 4:00 pm",
  tonight: "Expected tonight",
  // WB-DB-7, 2026-08-30. Said plainly rather than folded into "tonight", which is what the four
  // time-of-day bands would have done to it silently.
  tomorrow: "Expected tomorrow",
};

/**
 * The beds this ward expects to free TODAY, on one of the two bases the toggle selects.
 *
 * **Filtered exactly as `capacityBreakdown` counts** — same unit filter, same
 * `releaseBand(...) !== "beyond-today"` cut, same `state` test — so the number of rows this returns
 * is the number printed on the triage bar above them. That equality is the check a reader can
 * perform without trusting anything: the bar says four, the list has four rows. It is asserted
 * across all 23 seeded units in `tests/ward-board-triage.dom.test.tsx`, and it is the reason this
 * function re-uses `releaseBand` rather than comparing instants of its own.
 *
 * **These are BEDS, not people, and the panel says so on screen.** A `BedRelease` deliberately
 * carries nothing whatever about the departing patient — not an id, not a sex, not a destination
 * (see its own field-set doc comment) — so a row here cannot name, and must never appear to name,
 * whoever is leaving. Recovering the person by unpicking the derived release id would defeat the
 * one privacy property that type exists to hold.
 */
export function outgoingToday(
  unit: Unit,
  bedReleases: readonly BedRelease[],
  basis: OutgoingBasis,
  now: Instant,
): BedRelease[] {
  // `state === basis` already excludes `"discharged"` — the two bases are the only other states a
  // `BedRelease` can carry — so `capacityBreakdown`'s explicit `"discharged"` skip needs no separate
  // clause here. It is the same cut, reached by the narrower test.
  return bedReleases.filter(
    (release) => release.unitId === unit.id && release.state === basis && releaseBand(release, now) !== "beyond-today",
  );
}

/**
 * One person on their way into a bed on this ward.
 *
 * Two states, and the difference between them is the whole point of the list: `"pulled"` means the
 * ward has ALREADY GIVEN THE BED AWAY and the person is travelling — that bed is gone from the
 * ward's count and the grid draws it as "Empty, waiting" — while `"waitlisted"` means accepted in
 * principle with no bed given, holding nothing and changing no figure. Presenting them as one
 * undifferentiated "incoming" list would let a reader plan against a bed that is already spoken
 * for, so each row states which it is.
 *
 * **Nothing here is invented and nothing is missing on purpose.** The record holds no arrival
 * time, no transport and no estimated time of arrival; a pulled admission carries `pulledAt` (when
 * the bed went) and that is the only clock there is. `arrivedAt` is null in both states by
 * construction, so no row can show a stay.
 */
export type Incoming = {
  key: string;
  state: "pulled" | "waitlisted";
  sex: RecordedSex;
  /** Owner answer 2026-09-25 (R7, Q2): gender identity, shown beside sex. Absent = not recorded. */
  gender?: ReferralGender;
  /** `null` for an admission created by an ED arrival - see `Occupant.homeRegion`. */
  homeRegion: HomeRegion | null;
  /** Whole hours since the ward gave the bed away, or `null` for a waitlisted person and for a
   *  pull with no usable instant. Never a guess at when anybody will arrive. */
  bedGoneHours: number | null;
  /** Stored pull hold expiry from the linked movement, when present. */
  pullExpiresAt: Instant | null;
};

/**
 * Who is coming in to this ward, bed-already-given first.
 *
 * Scoped with `admissionsForUnit(admissions, unit.id)` — the same call `buildTiles` and
 * `buildOccupants` make, and for the same reason: a per-person panel handed the whole network's
 * 267 records is this feature's most recently shipped defect. `admissionsForUnit` drops departed
 * admissions and keeps waitlisted ones, which is exactly this list's population.
 *
 * Pulled before waitlisted because a given-away bed is the more urgent fact, then longest-waiting
 * first inside the pulled group, then by id — total, deterministic, and stable across renders.
 */
export function buildIncoming(
  unit: Unit,
  admissions: readonly Admission[],
  movements: readonly Movement[],
  now: Instant,
  inbox: readonly AcceptedInboxRow[] = [],
): Incoming[] {
  const arriving = admissionsForUnit(admissions, unit.id).filter(
    (admission) => admission.state === "pulled" || admission.state === "waitlisted",
  );
  const pullByMovementId = new Map(
    movements
      .filter((movement) => movement.pullExpiresAt !== undefined)
      .map((movement) => [movement.id, movement.pullExpiresAt as Instant]),
  );
  // A16-13: a seeded pull is named from the stay's side only (`Movement.admissionId`, no backpointer),
  // so its limit is found that way too rather than reading as a pull with no limit.
  const pullByAdmissionId = new Map(
    movements
      .filter((movement) => movement.pullExpiresAt !== undefined && movement.admissionId !== undefined)
      .map((movement) => [movement.admissionId as string, movement.pullExpiresAt as Instant]),
  );

  const stayRows: Incoming[] = arriving
    .map((admission) => {
      const pulledAt = admission.pulledAt;
      const usablePull =
        admission.state === "pulled" && pulledAt !== null && Number.isFinite(pulledAt) && Number.isFinite(now);
      const pullExpiresAt =
        admission.movementId !== null
          ? (pullByMovementId.get(admission.movementId) ?? null)
          : (pullByAdmissionId.get(admission.id) ?? null);
      return {
        key: admission.id,
        state: admission.state === "pulled" ? ("pulled" as const) : ("waitlisted" as const),
        sex: admission.sex,
        gender: admission.gender,
        homeRegion: admission.homeRegion,
        bedGoneHours: usablePull && pulledAt !== null ? Math.max(0, Math.floor((now - pulledAt) / 60)) : null,
        pullExpiresAt,
      };
    })
    .sort((a, b) => {
      if (a.state !== b.state) return a.state === "pulled" ? -1 : 1;
      const aHours = a.bedGoneHours ?? -1;
      const bHours = b.bedGoneHours ?? -1;
      if (aHours !== bHours) return bHours - aHours;
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
  // D-546(2): accepted with no bed given yet, so they have no stay to be read from.
  const accepted = acceptedWithoutStay(unit.id, admissions, movements, inbox).map((person) => ({
    key: person.id,
    state: "waitlisted" as const,
    sex: person.sex,
    homeRegion: person.homeRegion ?? null,
    bedGoneHours: null,
    pullExpiresAt: null,
  }));
  return [...stayRows, ...accepted];
}

/** How long ago the bed went, in words. Whole hours, floored — the record's own resolution is
 *  minutes and an hour is as fine as anybody reads a board. */
export function bedGonePhrase(hours: number | null): string {
  if (hours === null) return "Bed given away — when is not recorded";
  if (hours === 0) return "Bed given away within the hour";
  return `Bed given away ${hours} hour${hours === 1 ? "" : "s"} ago`;
}

/** The pulled-bed shift tile's short time and tag, from the same hours as `bedGonePhrase`: never
 *  "0h ago", and never "Today" for a time nobody recorded (time audit D15, 13 Nov 2026). */
export function pulledTileTiming(hours: number | null): { when: string; chip: string } {
  if (hours === null) return { when: "Time not recorded", chip: "Pulled" };
  if (hours === 0) return { when: "Within the hour", chip: "Travelling" };
  return { when: `${hours} h ago`, chip: `${hours} h travelling` };
}

/** The DOM id of a tile's own button, so closing the slide-out can hand focus back to exactly the
 *  control that opened it. Derived from the tile key, which is unique within one board. */
export function tileDomId(key: string): string {
  return `ward-board-tile-${key}`;
}

interface ShiftAction {
  word: string;
  tone?: "warn" | "danger" | "good";
  say: string;
}
export interface ShiftTileItem {
  key: string;
  selectableKey?: string;
  label: string;
  tone?: "warn" | "danger" | null;
  when: string;
  chip: string;
  text: string;
  acts: ShiftAction[];
  who?: string;
  /** The bed and person the tile is about ("Bed 4 · Surname, Given"), from `boardCardLine`. Leads
   *  the tile's heading and names each action, so two overdue discharges never read the same. */
  subject?: string;
}

/** Where a Decisions row takes a person's Before handover line and buttons, by admission id. */
export type JoinedRowSlots = ReadonlyMap<string, { line: HTMLElement; acts: HTMLElement }>;

/**
 * Decisions names each person once (SA-03, SA-04): a Before handover row says the days in bed and a
 * missing or waiting date that the "Worth a look" list used to repeat, and a person that list named
 * who has no row of their own gets one, so nobody drops off the page with it.
 */
export function withStayPrompts(
  tiles: readonly ShiftTileItem[],
  flags: readonly StrandedFlag[],
  subjectFor: (admissionId: string) => string | undefined,
  daysFor: (admissionId: string) => number | null,
): ShiftTileItem[] {
  const said = new Set<string>();
  const joined = tiles.map((tile) => {
    const id = tile.selectableKey;
    const days = id === undefined ? null : daysFor(id);
    if (id === undefined || days === null || said.has(id)) return tile;
    said.add(id);
    const flag = flags.find((entry) => entry.admissionId === id);
    return { ...tile, text: `${tile.text} ${flag ? stayPromptText(flag, tile) : daysInBedText(days)}` };
  });
  const extra = flags
    .filter((flag) => !said.has(flag.admissionId))
    .map((flag): ShiftTileItem => ({
      key: `stay-${flag.admissionId}`,
      selectableKey: flag.admissionId,
      subject: subjectFor(flag.admissionId),
      label: flag.waitingOn === null ? "Discharge date" : "Ready but waiting",
      tone: "warn",
      when: "",
      chip: "",
      text: stayPromptText(flag),
      acts: [],
    }));
  return [...joined, ...extra];
}

const daysInBedText = (days: number) => `${days} day${days === 1 ? "" : "s"} in bed.`;

/** "No expected discharge date recorded yet. 3 days in bed." Leaves out what the row already says. */
function stayPromptText(flag: StrandedFlag, row?: ShiftTileItem): string {
  const dateSaid = row?.key.startsWith("discharge-") === true;
  const holdSaid = row !== undefined && /\b(?:awaiting|waiting on)\b/iu.test(row.text);
  const prompt = strandedPromptText({
    ...flag,
    reasons: flag.reasons.filter((reason) => !(dateSaid && reason === "date-passed")),
    waitingOn: holdSaid ? null : flag.waitingOn,
  });
  return [
    prompt ? `${prompt.replaceAll(" · ", ". ")}.` : null,
    flag.barrier === null ? null : `Held up by: ${flag.barrier}.`,
    daysInBedText(flag.days),
  ]
    .filter((part) => part !== null)
    .join(" ");
}

/**
 * Resolve which movement "Patient arrived" should close on the board.
 *
 * Identity only (`admissionId` or movement `id`). A unit-wide `acceptedUnitId`
 * fallback is forbidden: two pulled patients on the same ward is ordinary, and
 * guessing "any accepted movement on this unit" marks the wrong person
 * (ward-model join comment on `admissionId`).
 */
export function movementForBoardArrival<T extends { id: string; admissionId?: string }>(
  movements: T[] | undefined,
  selectableKey: string | undefined,
): T | undefined {
  if (!selectableKey || !movements) return undefined;
  return movements.find((m) => m.admissionId === selectableKey || m.id === selectableKey);
}

/**
 * Whether the reducer would accept "Patient arrived" for this movement (walkthrough T2, 25 Sept
 * 2026). The board used to offer the button on every pulled tile and announce success while the
 * reducer refused. This mirrors `PATIENT_ARRIVED`'s own stage checks in `ward-flow-reducer.ts`:
 * open, not diverted, an accepted destination, and either collected while moving, or no transport
 * needed with no job booked and the bed pulled. `tests/ward-board-truth.test.ts` checks it agrees
 * with the reducer for every seeded movement, so the two cannot drift apart silently.
 */
export function boardArrivalAllowed(movement: Movement): boolean {
  if (movement.closure) return false;
  if (movement.transport?.diversion) return false;
  if (!movement.acceptedUnitId) return false;
  if (leftOnTransfer(movement)) return true;
  const liveTransportJob = movement.transport !== undefined && movement.transport.cancelledAt === undefined;
  const noTransportNeeded =
    (movement.transportNeed?.needed ?? movement.transport?.needed) === false &&
    !liveTransportJob &&
    movement.transport?.collectedAt === undefined;
  if (noTransportNeeded) return movement.stage === "pulled" || movement.stage === "handover_ready";
  return movement.stage === "moving" && movement.transport?.collectedAt !== undefined;
}

/** FD-10: the ward's own block, phrased, with its recorded time; `null` when the ward has none. */
function wardDiagnosisLine(admission: Admission, now: Instant): Occupant["wardDiagnosis"] {
  const recorded = admission.wardDiagnosis;
  if (!recorded) return null;
  const phrase = tentativeDiagnosisPhrase(recorded.block);
  return phrase === null
    ? null
    : {
        phrase,
        block: recorded.block,
        recordedAt: formatInstantWithDay(recorded.recordedAt, now),
        // The coordinator may record for a ward, so the line names who actually did.
        recordedBy: recorded.recordedBy === "coordinator" ? "the coordinator" : "the ward",
      };
}
