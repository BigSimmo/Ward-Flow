import { capacityConfirmer } from "@/components/ward-management/ward-capacity-confirmer";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import {
  dailySheetGroups,
  dailySheetPeople,
  heldUpStayKeys,
  type DailySheetPerson,
} from "@/components/ward-management/board/ward-daily-sheet-model";
import {
  bedMeetingSheet,
  type BedMeetingCapacity,
  type BedMeetingDischargeRow,
  type BedMeetingDischarges,
} from "@/components/ward-management/capacity/bed-meeting-derivations";
import {
  bedKindGaps,
  networkWardRows,
  type BedKindGap,
} from "@/components/ward-management/capacity/capacity-derivations";
import {
  ED_HELD_STAGES,
  ED_LEAVING_STAGES,
  ED_STAGE_LABELS,
  edHomeSummaries,
  edArrivalElapsedMinutes,
  edWaitingSeries,
  elapsedOpenMinutes,
  type EdSummary,
  isUnderAForm,
} from "@/components/ward-management/ed/ed-home-derivations";
import {
  acceptedInEdAt,
  acceptedNotPulledInEd,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { groupDischarges } from "@/components/ward-management/discharges/discharge-board-model";
import { edHasNoBedYet } from "@/components/ward-management/ed/ed-no-bed";
import { isEdInitiatedWithdrawal } from "@/components/ward-management/ed/ed-screen-model";
import { BED_COUNT_FRESH_MINUTES } from "@/components/ward-management/ward-clinical-values";
import { isConfirmationFresh } from "@/components/ward-management/capacity/capacity-gap-words";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { type Admission, admissionsForUnit } from "@/components/ward-management/ward-admissions";
import type { ReservationReferral } from "@/components/ward-management/ward-bed-states";
import { type DueSoonThresholds, type Instant, splitDuration } from "@/components/ward-management/ward-clock";
import {
  isOpen,
  isStoppedTransportAwaitingRelease,
  wardServiceOrder,
} from "@/components/ward-management/ward-derivations";
import type {
  BedRelease,
  HealthService,
  LeaveBed,
  Movement,
  Referral,
  Unit,
} from "@/components/ward-management/ward-model";
import {
  edHealthService,
  healthServiceAcronym,
  movementBelongsToService,
  unitHealthService,
} from "@/components/ward-management/ward-service-scope";
import { allEmergencyDepartments, edById, edShortName, siteByCode } from "@/components/ward-management/ward-sites";
import { originPlace } from "@/components/ward-management/origin-place";
import { acceptedWithoutStay } from "@/components/ward-management/ward-accepted-without-stay";
import { wardReferralInboxEntries } from "@/components/ward-management/referrals/referral-inbox";
import { referralsAskingWard, waitingOnWard } from "@/components/ward-management/bed-meeting/tv-referrals-asking";
import { ED_ARRIVAL_NOT_RECORDED } from "@/components/ward-management/ward-shared-figures";
import { nonEdOriginLabel } from "@/components/ward-management/ward-movement-origin";
import {
  BACK_IN_ED_WORDS,
  backInEd,
  collectedOnTheWayAt,
  deliveredAwaitingWard,
  movementStatusLabel,
} from "@/components/ward-management/ward-stage-copy";

/**
 * THE WARD AND ED TV VIEWS (Josh, 15 Oct 2026): the bed meeting TV, narrowed to one ward or one
 * emergency department for the screen in that ward's office or that department's tea room.
 *
 * Like the bed meeting TV, these re-derive nothing. Capacity and discharges come from
 * `bedMeetingSheet` narrowed to one ward, the ward's people from `dailySheetPeople` (the Shift
 * brief's own rows), and the ED figures from `edHomeSummaries` and the ED board's own stage words
 * and "no bed yet" rule. This module only picks rows that fit on a screen and counts the rest.
 */

/** How many named rows a TV panel shows before it says "and N more". */
export const TV_ROW_LIMIT = 8;

/** A person on someone else's ward or in an ED, named in full as on every screen (Josh, 26 Oct 2026). */
export type TvJourneyRow = {
  id: string;
  name: string;
  where: string;
  stage: string;
  /**
   * Shown as "8h 00m waiting"; a transit time is in `stage`. On a ward TV, since the journey opened
   * (time since the request). On an ED TV, since the recorded ED arrival, `null` with `waitNote`
   * when none is recorded (item 2c). `null` for a stay waitlisted with no journey (C16): nothing
   * records when it started, so no wait is shown.
   */
  waitMinutes: number | null;
  /** Said in place of the wait when `waitMinutes` is `null` for a reason staff should read (item 2c). */
  waitNote?: string;
};

type TvInputs = {
  units: Unit[];
  movements: Movement[];
  bedReleases: BedRelease[];
  admissions: Admission[];
  leaveBeds: LeaveBed[];
  now: Instant;
  /** The due-time warnings Settings sets (`useDueSoonThresholds`). */
  thresholds: DueSoonThresholds;
  /** The screen's own name resolver. */
  nameOf: (movement: Movement) => string;
  /** WF-FIG-017: journeys and referrals that may hold a named bed; defaults to `movements`. */
  namedHolds?: readonly ReservationReferral[];
  /** FLOW-1: referrals, so people accepted with no bed pulled count as waiting in their ED. */
  referrals?: readonly Referral[];
};

/** Longest wait first. R2-10-04 (Josh, 26 Dec 2026): no recorded arrival goes first, as on Waiting. */
function byWaitThenId(a: TvJourneyRow, b: TvJourneyRow): number {
  const ranked = (row: TvJourneyRow) => row.waitMinutes ?? Number.MAX_SAFE_INTEGER;
  return ranked(b) - ranked(a) || byRecordOrder(a, b);
}

/**
 * Overall review (20 Oct 2026): a collected patient's stage says how long they have been on the
 * road ("In transit 4m"), so the row's wait, which runs from when the journey opened, is not read
 * as hours in an ambulance. Any other row keeps its stage label.
 */
function stageText(movement: Movement, label: string, now: Instant): string {
  if (isStoppedTransportAwaitingRelease(movement)) return "Transport stopped, release pulled bed";
  if (deliveredAwaitingWard(movement)) return movementStatusLabel(movement);
  const collectedAt = collectedOnTheWayAt(movement);
  if (collectedAt === undefined) return backInEd(movement) ? BACK_IN_ED_WORDS : label;
  return `In transit ${splitDuration(Math.max(0, now - collectedAt))}`;
}

function originLabel(movement: Movement): string {
  if (movement.originEdId === undefined) return nonEdOriginLabel(movement);
  const ed = edById(movement.originEdId);
  return ed ? edShortName(ed) : movement.originEdId;
}

/**
 * CS-10 (Audit 1, Josh 20 Oct 2026): how old the ready figure is. A bed meeting allocates against
 * it, so the TV says when the counted wards last confirmed their beds, by Capacity's own rule
 * (`isConfirmationFresh`: within the one signed bed count time, `bedCountFresh`, owner ruling 14 Nov 2026). `oldestAt` is the oldest
 * confirmation among the wards not confirmed in time when there are any, otherwise among all.
 */
export type TvBedCountAge = {
  wards: number;
  notConfirmed: number;
  oldestAt: Instant | undefined;
  /** The ward with the oldest late count, named on the TV; absent when no count is late. */
  oldestLateWard?: string;
  /** The one signed bed count time (minutes), so the TV can say which it used. */
  staleAfter: number | undefined;
  /** FR-17 (D-711): the role that confirmed it, for one ward's count only. */
  confirmedBy?: string;
};

function bedCountAge(units: Unit[], now: Instant): TvBedCountAge {
  const late = units.filter((unit) => !isConfirmationFresh(unit, now));
  const counted = late.length > 0 ? late : units;
  const oldestAt = counted.length === 0 ? undefined : Math.min(...counted.map((unit) => unit.allocatable.confirmedAt));
  const staleAfter = units.length === 0 ? undefined : BED_COUNT_FRESH_MINUTES;
  const confirmedBy = units.length === 1 ? capacityConfirmer(units[0]!) : undefined;
  const oldestLateWard = late.find((unit) => unit.allocatable.confirmedAt === oldestAt)?.name;
  return {
    wards: units.length,
    notConfirmed: late.length,
    oldestAt,
    oldestLateWard,
    staleAfter,
    ...(confirmedBy === undefined ? {} : { confirmedBy }),
  };
}

/** A bed meeting discharge row, with the person it belongs to from the Shift brief's own rows. */
type WardTvGoingRow = BedMeetingDischargeRow & { person: DailySheetPerson | undefined };

export type WardTvSheet = {
  unit: Unit;
  capacity: BedMeetingCapacity;
  /** Beds still being made ready: not in `capacity.ready` (D-179 item 8), always said beside it. */
  pendingPreparation: number;
  bedCount: TvBedCountAge;
  /**
   * D-115 (Josh, 9 Nov 2026): "Coming in" is the ward board's figure, beds pulled or waitlisted for an
   * admission (`buildIncoming`). `onTheWay` is those of them whose journey has left the department.
   */
  incoming: { total: number; onTheWay: number };
  /** Asked of this ward and not yet answered by anyone. */
  askedCount: number;
  /**
   * Everyone heading for this ward: the ones waiting on its answer first, then the accepted, each longest first.
   * Every stay counted in `incoming.total` has a row here (C16), so the panel never says nobody under a count.
   */
  coming: { rows: TvJourneyRow[]; more: number };
  /** D-115: confirmed discharges only, as the ward board's "Going out today and tomorrow" counts them. */
  discharges: BedMeetingDischarges;
  going: WardTvGoingRow[];
  occupied: number;
  /** D-191 item 5: the people held up by tomorrow, one for each stay the Ward page counts held up. */
  heldUp: DailySheetPerson[];
  overdue: DailySheetPerson[];
  noDate: number;
  away: DailySheetPerson[];
};

/**
 * D-115: the stays in the ward board's "Coming in" (`buildIncoming` in board/ward-board-model.ts): admissions
 * pulled or waitlisted for the ward. Kept here rather than imported so the bed meeting bundle does not carry the board's
 * styles; tests/ward-one-number-across-screens.test.ts holds the two counts equal.
 */
function comingIn(admissions: readonly Admission[], unitId: string): Admission[] {
  return admissionsForUnit(admissions, unitId).filter(
    (admission) => admission.state === "pulled" || admission.state === "waitlisted",
  );
}

/** D-546(2): and those accepted with no stay yet, as the board's "Coming in" counts them. */
function acceptedNoStay(input: Pick<TvInputs, "admissions" | "movements" | "referrals">, unitId: string) {
  // The recorded sex sits on the ward's own arm of the referral.
  const inbox = wardReferralInboxEntries(input.referrals ?? [], unitId).map((entry) => ({
    ...entry,
    sex: entry.destination.sex,
  }));
  return acceptedWithoutStay(unitId, input.admissions, input.movements, inbox);
}

export function wardTvSheet(
  input: TvInputs & {
    unit: Unit;
    /** C16: the name for a stay with no open journey; without it the row says "Patient for this ward". */
    nameOfStay?: (admissionId: string) => string;
    /** PJ-17: the name on a referral that has no journey yet; the same fallback without it. */
    nameOfReferral?: (referral: Referral) => string;
  },
): WardTvSheet {
  const {
    unit,
    movements,
    bedReleases,
    admissions,
    leaveBeds,
    now,
    thresholds,
    nameOf,
    namedHolds,
    nameOfStay,
    nameOfReferral,
  } = input;
  const sheet = bedMeetingSheet({
    units: [unit],
    movements,
    bedReleases,
    admissions,
    leaveBeds,
    now,
    thresholds,
    service: null,
    nameOf,
    namedHolds: namedHolds ?? movements,
  });
  const open = movements.filter(isOpen);
  const row = (movement: Movement, stage: string): TvJourneyRow => ({
    id: movement.id,
    name: nameOf(movement),
    where: originLabel(movement),
    stage: stageText(movement, stage, now),
    waitMinutes: elapsedOpenMinutes(movement, now),
  });
  const acceptedHere = open.filter((movement) => movement.acceptedUnitId === unit.id);
  // D-115: the board's own list, so the two screens print one "Coming in".
  const arriving = comingIn(admissions, unit.id);
  const arrivingMovementIds = new Set(arriving.map((admission) => admission.movementId));
  // C16 (design critique v2, Josh 13 Nov 2026): everyone counted in "Coming in" is listed in the
  // panel. A stay with no open journey here (a waitlisted stay, a pull from a Community referral)
  // was counted in the headline but missing from the list, which then read "Nobody ... accepted".
  const listedAdmissionIds = new Set(acceptedHere.flatMap((movement) => movement.admissionId ?? []));
  const stayRows = arriving
    .filter(
      (admission) =>
        !listedAdmissionIds.has(admission.id) && !acceptedHere.some((movement) => movement.id === admission.movementId),
    )
    .map((admission): TvJourneyRow => ({
      id: admission.id,
      name: nameOfStay?.(admission.id) || "Patient for this ward",
      where: "",
      // The ward board's own words for these two states (`ward-board-flow-column.tsx`).
      stage: admission.state === "pulled" ? ED_STAGE_LABELS.pulled : "Waiting, no bed given",
      waitMinutes:
        admission.state === "pulled" && admission.pulledAt !== null && Number.isFinite(admission.pulledAt)
          ? Math.max(0, now - admission.pulledAt)
          : null,
    }));
  const notYetStayed = acceptedNoStay(input, unit.id);
  // Accepted with no journey yet: counted, so listed too (C16).
  const referralRows = notYetStayed
    .filter((person) => !person.movement)
    .map((person): TvJourneyRow => {
      const referral = input.referrals!.find((candidate) => candidate.id === person.id)!;
      return {
        id: referral.id,
        name: nameOfReferral?.(referral) || "Patient for this ward",
        where: originPlace(referral),
        stage: "Accepted, no bed yet",
        waitMinutes: null,
      };
    });
  const incoming = [
    ...acceptedHere.map((movement) => row(movement, ED_STAGE_LABELS[movement.stage])),
    ...stayRows,
    ...referralRows,
  ].sort(byWaitThenId);
  for (const person of notYetStayed) if (person.movement) arrivingMovementIds.add(person.movement.id);
  const onTheWay = open.filter(
    (movement) =>
      arrivingMovementIds.has(movement.id) &&
      ED_LEAVING_STAGES.includes(movement.stage) &&
      !deliveredAwaitingWard(movement) &&
      !isStoppedTransportAwaitingRelease(movement) &&
      !backInEd(movement),
  ).length;
  // D-115: "Going out" counts confirmed discharges only, so an expected release is left out of it.
  const { discharges } = bedMeetingSheet({
    units: [unit],
    movements,
    bedReleases: bedReleases.filter((release) => release.state !== "expected"),
    admissions,
    leaveBeds,
    now,
    thresholds,
    service: null,
    nameOf,
    namedHolds: namedHolds ?? movements,
  });
  const asked = [
    ...open
      .filter((movement) => waitingOnWard(movement, unit.id))
      .map((movement) => row(movement, "Waiting on this ward's answer")),
    ...referralsAskingWard(input.referrals, open, unit.id).map(({ referral, askedAt }): TvJourneyRow => ({
      id: referral.id,
      name: nameOfReferral?.(referral) || "Patient for this ward",
      where: originPlace(referral),
      stage: "Waiting on this ward's answer",
      waitMinutes: Math.max(0, now - askedAt),
    })),
  ].sort(byWaitThenId);
  const coming = [...asked, ...incoming];
  const people = dailySheetPeople(admissions, unit.id, now);
  // D-191 item 5 (F-105): the held-up list is the stays held up by tomorrow, as the Ward page counts.
  const groups = dailySheetGroups(people, heldUpStayKeys(bedReleases, now));
  return {
    unit,
    capacity: sheet.capacity,
    pendingPreparation: bedsPendingPreparationToOffer(unit, bedReleases),
    bedCount: bedCountAge([unit], now),
    incoming: { total: arriving.length + notYetStayed.length, onTheWay },
    askedCount: asked.length,
    coming: { rows: coming.slice(0, TV_ROW_LIMIT), more: Math.max(0, coming.length - TV_ROW_LIMIT) },
    discharges,
    going: discharges.rows.map((row) => {
      // A release's admission is a join key, never shown: it only finds the person's de-identified line.
      const admissionId = bedReleases.find((release) => release.id === row.id)?.admissionId;
      return { ...row, person: people.find((person) => person.key === admissionId) };
    }),
    occupied: people.length,
    heldUp: groups.heldUp,
    overdue: groups.overdue,
    noDate: groups.noDate.length,
    away: groups.awayFromWard,
  };
}

type EdTvWard = { id: string; name: string; ready: number; lockedReady: number };

export type EdTvSheet = {
  summary: EdSummary;
  service: HealthService | undefined;
  accessTargetMinutes: number;
  noBed: number;
  /** TV-04: under a form, by the ED board's own test (a form recorded, not an ED withdrawal). */
  underForm: number;
  held: number;
  leaving: number;
  people: TvJourneyRow[];
  morePeople: number;
  /** Waiting at each point over `ED_TREND_SPAN_MINUTES`, the last point now (`edWaitingSeries`). */
  trend: number[];
  /** Wards in this department's health service with a bed ready now, A to Z by ward name (D-126). */
  wards: EdTvWard[];
  moreWards: number;
  readyInService: number;
  /** Of `readyInService`, the beds still being made ready. */
  pendingPreparation: number;
  bedCount: TvBedCountAge;
};

export function edTvSheet(input: TvInputs & { edId: string; accessTargetMinutes: number }): EdTvSheet | undefined {
  const { edId, units, movements, bedReleases, admissions, leaveBeds, now, nameOf, accessTargetMinutes } = input;
  const found = edHomeSummaries(movements, now, accessTargetMinutes).find((row) => row.ed.id === edId);
  if (!found) return undefined;
  // FLOW-1: accepted, bed not pulled, in this department: waiting there, as Home counts them.
  const accepted = acceptedInEdAt(
    acceptedNotPulledInEd(acceptedReferralsAwaitingPull(input.referrals ?? [], units, movements)),
    found.ed.siteCode,
  );
  const summary = { ...found, waiting: found.waiting + accepted };
  const unitName = (unitId: string | undefined) =>
    unitId === undefined ? undefined : units.find((unit) => unit.id === unitId)?.name;
  const people = summary.open
    .map((movement) => {
      const destination = unitName(movement.acceptedUnitId);
      const stage = stageText(movement, ED_STAGE_LABELS[movement.stage], now);
      // The ED's own wall lists the people waiting in it, so the wait is an ED-arrival measure, as
      // the bed meeting board's "Longest ED waits": never timed from the raise (item 2c, D-296).
      const waitMinutes = edArrivalElapsedMinutes(movement, now) ?? null;
      return {
        id: movement.id,
        name: nameOf(movement),
        where: destination ?? "",
        stage,
        waitMinutes,
        waitNote: waitMinutes === null ? ED_ARRIVAL_NOT_RECORDED : undefined,
      };
    })
    // No arrival recorded sorts first (`byWaitThenId`), as on the bed meeting board.
    .sort(byWaitThenId);
  const trend = edWaitingSeries(movements, edId, now);
  // The last point is now: the same open count as the tiles, as the ED index does.
  trend[trend.length - 1] = summary.waiting;

  const service = edHealthService(edId);
  const serviceUnits = service === undefined ? [] : units.filter((unit) => unitHealthService(unit) === service);
  // WF-FIG-017: a journey holding a named bed takes it off Ready, as on Capacity.
  const rows = networkWardRows(serviceUnits, now, bedReleases, admissions, leaveBeds, input.namedHolds ?? movements);
  // D-126 (10 Nov 2026): A to Z, never most ready first, so the wall screen beside the waiting
  // list does not read as "send them here", and the row cut does not favour the fullest wards.
  const withBeds = rows
    .filter((row) => row.ready > 0)
    .sort((a, b) => a.unit.name.localeCompare(b.unit.name))
    .map((row) => ({ id: row.unit.id, name: row.unit.name, ready: row.ready, lockedReady: row.lockedReady }));
  const inStages = (stages: readonly Movement["stage"][]) =>
    summary.open.filter((movement) => stages.includes(movement.stage)).length;

  return {
    summary,
    service,
    accessTargetMinutes,
    noBed: summary.open.filter(edHasNoBedYet).length,
    underForm: summary.open.filter((movement) => isUnderAForm(movement) && !isEdInitiatedWithdrawal(movement)).length,
    held: inStages(ED_HELD_STAGES),
    leaving: inStages(ED_LEAVING_STAGES),
    people: people.slice(0, TV_ROW_LIMIT),
    morePeople: Math.max(0, people.length - TV_ROW_LIMIT),
    trend,
    wards: withBeds.slice(0, TV_ROW_LIMIT),
    moreWards: Math.max(0, withBeds.length - TV_ROW_LIMIT),
    readyInService: rows.reduce((sum, row) => sum + row.ready, 0),
    pendingPreparation: serviceUnits.reduce((sum, unit) => sum + bedsPendingPreparationToOffer(unit, bedReleases), 0),
    bedCount: bedCountAge(serviceUnits, now),
  };
}

/* --------------------------------------------------------------------------------------------- *
 * The bed meeting views: the whole state, or one health service (Josh, 15 Oct 2026: "a TV
 * version for each health service, for the overall view, good for handover meetings").
 * --------------------------------------------------------------------------------------------- */

/** The services a TV can show: every one in the Capacity screen's order that has a ward or an ED. */
export function tvHealthServices(units: Unit[]): HealthService[] {
  const eds = allEmergencyDepartments();
  return wardServiceOrder.filter(
    (service) =>
      units.some((unit) => unitHealthService(unit) === service) || eds.some((ed) => edHealthService(ed.id) === service),
  );
}

/** `?service=nmhs` (any case) or `all`. `undefined` when the link names no service the network has. */
export function tvServiceFromParam(value: string, units: Unit[]): HealthService | null | undefined {
  const wanted = value.trim().toUpperCase();
  if (wanted === "ALL") return null;
  return tvHealthServices(units).find((service) => healthServiceAcronym(service) === wanted);
}

/** The link form of a service: its acronym in lower case, or `all`. */
export function tvServiceParam(service: HealthService | null): string {
  return service === null ? "all" : healthServiceAcronym(service).toLowerCase();
}

/** A site bed manager's bed meeting: that site's name, code, service and wards. */
export type TvSiteScope = { siteCode: string; name: string; service: HealthService; units: Unit[] };

/**
 * A9-16 (Q12, Josh 13 Nov 2026): a site bed manager's bed meeting TV shows only that site, and its
 * title says so. That desk's workspace holds only its own site's people (D-80), so the network's
 * ready beds set against them read as spare beds that are not there. The wards are the site's own,
 * as on that desk's Capacity (`capacity-model.ts`). `undefined` for every other desk, and for a
 * site this network does not have.
 */
export function tvSiteScope(
  access: { role: string; scope: { kind: string; siteCode?: string } },
  units: readonly Unit[],
): TvSiteScope | undefined {
  if (access.role !== "bed_manager" || access.scope.kind !== "site" || access.scope.siteCode === undefined)
    return undefined;
  const site = siteByCode(access.scope.siteCode);
  if (!site) return undefined;
  return {
    siteCode: site.code,
    name: site.name,
    service: site.service,
    units: units.filter((unit) => unit.siteCode === site.code),
  };
}

/** One health service's line on the state screen, every figure from that service's own bed meeting sheet. */
type TvServiceRow = {
  service: HealthService;
  ready: number;
  lockedReady: number;
  edWaiting: number;
  longestWaitMinutes: number;
  going: number;
};

/** One ward's line on a health service screen, every figure from that ward's own TV sheet. */
type TvWardRow = {
  id: string;
  name: string;
  ready: number;
  lockedReady: number;
  asked: number;
  coming: number;
  going: number;
};

export type MeetingTvExtras = {
  /** The state screen: one line per health service. Empty on a health service screen. */
  services: TvServiceRow[];
  /** A health service screen: every ward, by name. A service has about a dozen at most. Empty on the state screen. */
  wards: TvWardRow[];
  /**
   * Capacity's `bedKindGaps` rows. On the state screen these are Capacity's own network figures. On
   * a health service screen they are narrowed to that service's wards and people, and the screen
   * says so, because that meeting decides what its own service can take.
   */
  gaps: BedKindGap[];
  /** Beds in scope still being made ready: not in the ready figure (D-179 item 8), always said beside it. */
  pendingPreparation: number;
  bedCount: TvBedCountAge;
};

type MeetingInputs = TvInputs & {
  service: HealthService | null;
  /** REG-41 (D-672): a service desk's own wards, for "Beds that fit" on the all-services view. */
  gapUnits?: readonly Unit[];
};

/**
 * One pass for the whole service rather than a ward sheet each: ready and locked from Capacity's
 * `networkWardRows`, discharges from the Discharges board's `groupDischarges` (the source the ward
 * sheet's own figures come from), and asked and coming from the open movements.
 */
function serviceWardRows(input: MeetingInputs, scopedUnits: Unit[]): TvWardRow[] {
  const { movements, bedReleases, admissions, leaveBeds, now } = input;
  const unitIds = new Set(scopedUnits.map((unit) => unit.id));
  const capacity = networkWardRows(
    scopedUnits,
    now,
    bedReleases.filter((release) => unitIds.has(release.unitId)),
    admissions,
    leaveBeds,
    input.namedHolds ?? movements,
  );
  // D-115: going out is confirmed discharges only (held up or not), as on the ward board and ward TV.
  const groups = groupDischarges(
    bedReleases.filter((release) => unitIds.has(release.unitId) && release.state !== "expected"),
    now,
  );
  const due = [...groups.blocked, ...groups.confirmed];
  const open = movements.filter(isOpen);
  return capacity
    .map((row) => ({
      id: row.unit.id,
      // Smart features idea 7: a closed ward says so with its name, the one text cell on the row.
      name: row.unit.isClosed ? `${row.unit.name} (closed to admissions)` : row.unit.name,
      ready: row.ready,
      lockedReady: row.lockedReady,
      asked:
        open.filter((movement) => waitingOnWard(movement, row.unit.id)).length +
        referralsAskingWard(input.referrals, open, row.unit.id).length,
      // D-115: the ward board's "Coming in", beds pulled or waitlisted for an admission.
      coming: comingIn(admissions, row.unit.id).length + acceptedNoStay(input, row.unit.id).length,
      going: due.filter((release) => release.unitId === row.unit.id).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function serviceRow(input: MeetingInputs, service: HealthService): TvServiceRow {
  const sheet = bedMeetingSheet({ ...input, service, namedHolds: input.namedHolds ?? input.movements });
  const { heldUp, confirmed, expected } = sheet.discharges;
  return {
    service,
    ready: sheet.capacity.ready,
    lockedReady: sheet.capacity.lockedReady,
    edWaiting: sheet.ed.waiting,
    longestWaitMinutes: sheet.ed.departments.reduce((longest, row) => Math.max(longest, row.longestWaitMinutes), 0),
    going: heldUp + confirmed + expected,
  };
}

export function meetingTvExtras(input: MeetingInputs): MeetingTvExtras {
  const { service, units, movements, bedReleases, now } = input;
  const scopedUnits = service === null ? units : units.filter((unit) => unitHealthService(unit) === service);
  const scopedMovements =
    service === null ? movements : movements.filter((movement) => movementBelongsToService(movement, service, units));
  return {
    services: service === null ? tvHealthServices(units).map((each) => serviceRow(input, each)) : [],
    wards: service === null ? [] : serviceWardRows(input, scopedUnits),
    gaps: bedKindGaps(
      scopedMovements,
      service === null && input.gapUnits ? [...input.gapUnits] : scopedUnits,
      now,
      input.admissions,
      input.namedHolds ?? [],
      bedReleases,
    ),
    pendingPreparation: scopedUnits.reduce((sum, unit) => sum + bedsPendingPreparationToOffer(unit, bedReleases), 0),
    bedCount: bedCountAge(scopedUnits, now),
  };
}
