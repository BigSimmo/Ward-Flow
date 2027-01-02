/**
 * THE PATIENTS CENSUS — every person the app holds, by where they are now (Josh's pick, 9 Oct 2026,
 * direction A with search bar 1).
 *
 * The old Patients list showed open movements and queued referrals only, so the people on a ward
 * and the people with nothing open were never in the visible list. This builds one row per person
 * across all four records the engine holds:
 *
 *   - an open movement (Waiting for a bed, Bed found or Moving),
 *   - a queued referral (Waiting for a bed),
 *   - an occupied admission (On a ward),
 *   - a patient record with none of those open (Not active).
 *
 * Every word on a row is read from the record. The next step and who owns it come from the Delays
 * page's own cause ranking (`delayGroups` and `ownerOf`), so the two pages never disagree about why
 * somebody is waiting. Nothing here ranks people by need; the sort is wait, tier or name only.
 */
import { wardAskedAt } from "@/components/ward-management/movement-referral-time";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { handoverFormEnd } from "@/components/ward-management/handover/handover-form-warning";
import { admittedOnAForm } from "@/components/ward-management/ward-legal-admitted";
import { voluntaryAbsence } from "@/components/ward-management/ward-absence-words";
import { RECORDED_END_TIME_PASSED_SHORT } from "@/components/ward-management/ward-legal-end-time";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { noWardText } from "@/components/ward-management/ward-withheld";
import { ORIGIN_NOT_RECORDED, leaveStateWords } from "@/components/ward-management/ward-model";
import {
  delayGroups,
  ownerOf,
  type DelayCause,
  type DelayOwnerId,
} from "@/components/ward-management/delays/delays-derivations";
import {
  admittedStayForArrival,
  isPastExpectedDischarge,
  LEAVING_DESTINATIONS,
  type Admission,
  type PlannedAdmission,
} from "@/components/ward-management/ward-admissions";
import {
  dayOf,
  type DueSoonThresholds,
  formatClock24WithDay,
  formatInstantWithDay,
  type Instant,
  MINUTES_PER_DAY,
} from "@/components/ward-management/ward-clock";
import { noFormWords } from "@/components/ward-management/ward-legal-status";
import { typedTimeLine, type LegalClockFace } from "@/components/ward-management/ward-legal-time-as-typed";
import { acceptedReferralAwaitingMovement, isOpen } from "@/components/ward-management/ward-derivations";
import type { LeaveBed, Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { escortText } from "@/components/ward-management/ward-model-movement-parts";
import { hasCurrentLegalMismatch } from "@/components/ward-management/ward-stay-legal";
import { isUndonePullJourney } from "@/components/ward-management/ward-undone-pull";
import {
  currentLegalPosition,
  FORM_RECORDED_ENDED,
  legalEndMissing,
  legalFormNowWords,
  NO_END_TIME_RECORDED,
} from "@/components/ward-management/ward-legal-form-progression";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { compareFormalNames } from "@/components/ward-management/ward-name-collation";
import {
  foldPatientSearchHaystack,
  foldPatientSearchText,
  patientAgeYears,
  patientGoesBy,
  type Patient,
} from "@/components/ward-management/ward-patients";
import { edStillHoldsPerson, isAwaitingAnswer, referralState } from "@/components/ward-management/ward-referrals";
import { edById, siteByCode } from "@/components/ward-management/ward-sites";
import { nonEdOriginLabel } from "@/components/ward-management/ward-movement-origin";
import { LONG_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { DIVERTED_STATUS_LABEL, divertedAwaitingRelease } from "@/components/ward-management/ward-stage-copy";
import { hasNewerJourney, stillInEdAfterClosure } from "@/components/ward-management/ward-still-listed";
import { isEdOriginJourney, referralPersonInEd } from "@/components/ward-management/ward-ed-presence";
import {
  ED_ARRIVAL_NOT_RECORDED,
  inEdOver,
  minutesInEd,
  minutesInEdToDeparture,
  requestMadeAt,
} from "@/components/ward-management/ward-shared-figures";
import { durMinutes } from "@/components/wf";

import { movementOriginService, movementSearchState, referralOriginService } from "./search-operational-state";
import { isCommunityReferral } from "./community-referral";

export type CensusGroup = "ask" | "wait" | "found" | "move" | "ward" | "off";

/** The six glyph shapes (v6 rule 7), plus `off` for a record with nothing open. */
export type CensusGlyph = "act" | "risk" | "done" | "move" | "wait" | "off";

export const CENSUS_GROUPS: readonly { id: CensusGroup; label: string; short: string; glyph: CensusGlyph }[] = [
  // L1 (site review, 12 Oct 2026): "Waiting" here read as Home's "70 waiting" (people waiting in an
  // ED). This group is people with no bed yet: ED waits with no accepted ward, queued referrals and
  // ward waiting lists, so it carries its own noun.
  // P027 (Josh, 27 Oct 2026): "No bed yet" splits by whether a ward has been asked. A bed request
  // with no ward asked is "ask"; one sent to a ward, a queued referral and a ward waiting list stay
  // "wait".
  // Mock-up U22 (30 Nov 2026): the same stage names as Movements (Referred, Review, Accepted).
  { id: "ask", label: "Referred", short: "Referred", glyph: "wait" },
  { id: "wait", label: "Review", short: "Review", glyph: "wait" },
  { id: "found", label: "Accepted", short: "Accepted", glyph: "done" },
  { id: "move", label: "Moving", short: "Moving", glyph: "move" },
  { id: "ward", label: "On a ward", short: "On a ward", glyph: "done" },
  { id: "off", label: "Not active", short: "Not active", glyph: "off" },
];

type CensusTimelineEntry = { at: Instant; glyph: CensusGlyph; text: string };

export type CensusRow = {
  /** The movement or referral id for those rows (so existing row test ids hold), else a prefixed id. */
  key: string;
  kind: "movement" | "referral" | "admission" | "person";
  group: CensusGroup;
  unitId?: string;
  bedNumber?: number;
  tier: 1 | 2 | 3 | null;
  name: string;
  umrn: string;
  age: number | null;
  sex: string | null;
  /** Recorded date of birth, ISO `YYYY-MM-DD`, or `null`. */
  dob: string | null;
  patientRecordId: string | null;
  /** The recorded preferred name, shown as "Goes by" while a search runs. */
  goesBy?: string;
  communityTeam: string | null;
  /** The origin's health service for a movement or referral ("North Metro"), else `null`. */
  service: string | null;
  /** The transport job's own status on a movement, else `null`. */
  transport: string | null;
  escort: boolean;
  /** R-LEGAL-4 (D-214 item 3): the recorded legal status does not fit the ward that accepted the person. */
  legalMismatch?: boolean;
  /** Who escorts, as booked ("Security escort"); empty when no escort is needed (RR-04). */
  escortWords?: string;
  where: string;
  whereSub: string;
  to: string;
  toSub: string;
  next: string;
  nextWho: string;
  glyph: CensusGlyph;
  legal: string;
  legalSub: string;
  formCode: string | null;
  formDueAt: Instant | null;
  /** P-251: a current form with no end time typed, shown in amber and counted. */
  formEndMissing?: boolean;
  /** D-544: a typed form end near or past, the same words and tone as Handover's. */
  formEnd?: ReturnType<typeof handoverFormEnd>;
  /**
   * Minutes waited on an open movement or referral; `null` for everybody else, and for a movement
   * with no ED arrival time recorded (item 2c, D-296), whose `timeText` then says so.
   */
  waitMinutes: number | null;
  /** Item 2c: the sort key for such a movement, counted from when the request was made. */
  waitSortMinutes?: number;
  /** Item 2c: set on a movement with no ED arrival time recorded. */
  edArrivalNotRecorded?: true;
  /** D-562 item 10: still in an ED with no referral time recorded. */
  referralTimeNotRecorded?: true;
  /** D-562 item 10: set by the tier order, on the rows it lifts for that reason. */
  markNoReferralTime?: true;
  timeText: string;
  timeSub: string;
  longWait: boolean;
  pastExpected: boolean;
  awayAtEd: boolean;
  /**
   * Overall review (20 Oct 2026), the search questions: set only on the rows they can be true of.
   * A bed request whose next step is booking transport (none booked, or the booking cancelled).
   */
  transportNotBooked?: boolean;
  /** A live destination bed hold, distinct from acceptance alone. */
  bedReserved?: boolean;
  /** A ward stay whose recorded expected discharge falls on today's date. */
  leavingToday?: boolean;
  /** A ward stay with its bed held for leave (`leaveBeds`), absent without leave not included. */
  onLeave?: boolean;
  /** A ward stay recorded absent without leave (`LeaveBed.absentWithoutLeave`). */
  absentWithoutLeave?: boolean;
  reservedTimePassed: boolean;
  /** The accepted ward on a reservation that has passed, for the shift summary. */
  acceptedUnitName: string | null;
  timeline: CensusTimelineEntry[];
  /** Name and UMRN folded the same way the search folds what is typed. */
  searchText: string;
  /** Places on the row, folded, so "Joondalup" or "RPH" finds the people there. */
  placeText: string;
};

export type ClosedTodayRow = {
  key: string;
  name: string;
  umrn: string;
  outcome: "Arrived" | "Did not proceed" | "Discharged" | "Transferred";
  detail: string;
  at: Instant;
  patientRecordId: string | null;
};

export type Census = {
  rows: CensusRow[];
  closedToday: ClosedTodayRow[];
  /** Whether leave beds were given, so "on leave" and absence questions have an honest answer. */
  leaveKnown?: boolean;
};

const OWNER_WORDS: Record<DelayOwnerId, string> = {
  yours: "State bed desk",
  wards: "Ward",
  ed: "ED team",
  transport: "Transport",
  other: "Other",
};

function nextStepFor(cause: DelayCause | undefined, movement: Movement, moving: boolean): [string, CensusGlyph] {
  switch (cause) {
    case "legal_breached":
      return [RECORDED_END_TIME_PASSED_SHORT, "act"];
    case "legal_expiring":
      return ["Form ends within the hour", "risk"];
    case "no_eligible_bed":
      return ["No suitable bed", "risk"];
    case "awaiting_ward_answer":
      return ["Ward to answer", "wait"];
    case "bed_pull_expired":
      return ["Pull expired", "act"];
    case "awaiting_bed_ready":
      return ["Bed not ready", "wait"];
    case "awaiting_transport": {
      if (moving) return ["In transit", "move"];
      // A live job is already booked: the step is the provider's, not another booking.
      const job = movement.transport;
      if (!job || job.cancelledAt !== undefined) return ["Record transport booking", "wait"];
      return [job.acceptedAt !== undefined ? "Awaiting pickup" : "Provider to accept", "wait"];
    }
    case "patient_or_family":
      return ["Patient or family", "wait"];
    case "awaiting_coordinator":
      return [movement.acceptedUnitId ? "Confirm the bed" : "Find a bed", "wait"];
    default:
      return [moving ? "In transit" : "Waiting", moving ? "move" : "wait"];
  }
}

function tierOf(urgency: unknown): 1 | 2 | 3 | null {
  const n = Number(urgency);
  return n === 1 || n === 2 || n === 3 ? n : null;
}

function shortLegal(text: string | undefined): string {
  if (!text) return "Not recorded";
  if (/^Referred for psychiatric examination/i.test(text)) return "Referred for exam";
  return text.replace(/ \(recorded\)$/i, "").replace(/ (inpatient|patient)$/i, "");
}

function siteName(code: string | undefined): string {
  if (!code) return "";
  return siteByCode(code)?.name ?? code;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function daysText(minutes: number): string {
  return `${Math.max(1, Math.floor(minutes / MINUTES_PER_DAY))} d`;
}

export function buildCensus(state: {
  movements: Movement[];
  referrals: Referral[];
  units: Unit[];
  patients: Patient[];
  admissions: readonly Admission[];
  plannedAdmissions?: readonly PlannedAdmission[];
  /** Beds held for leave; without them no row says whether a person is on leave. */
  leaveBeds?: readonly LeaveBed[];
  now: Instant;
  thresholds: DueSoonThresholds;
  dayZero: Date;
  /** "sheet" while the page prints: every clock time in a row takes the 24-hour face (D-254). */
  face?: LegalClockFace;
}): Census {
  const { movements, referrals, units, patients, admissions, plannedAdmissions = [], now, dayZero } = state;
  const face = state.face ?? "screen";
  const leaveByAdmission = new Map((state.leaveBeds ?? []).map((bed) => [bed.admissionId, bed]));
  const resolve = createPatientResolver({ patients, referrals, movements, plannedAdmissions });
  const unitOf = new Map(units.map((unit) => [unit.id, unit]));
  const today = new Date(dayZero.getTime() + Math.floor(now / MINUTES_PER_DAY) * MINUTES_PER_DAY * 60_000);
  const causeById = new Map<string, DelayCause>();
  for (const group of delayGroups(movements, units, now, state.thresholds)) {
    for (const movement of group.movements) causeById.set(movement.id, group.cause);
  }

  // D-544: an admitted person keeps the typed end of the form they arrived on.
  const formEndByStay = new Map<string, CensusRow["formEnd"]>();
  for (const movement of admittedOnAForm(movements, admissions)) {
    const stay = admittedStayForArrival(movement, admissions);
    const end = handoverFormEnd({ movement }, now, state.thresholds);
    if (stay && end) formEndByStay.set(stay.id, end);
  }

  const busy = new Set<string>();
  // A ward patient on an open transfer is shown by that movement, so their ward bed adds no row.
  const coveredAdmissions = new Set<string>();
  const rows: CensusRow[] = [];

  const person = (subject: Movement | Referral | Admission) => {
    const info = resolve(subject);
    const patient = info.patient;
    if (patient) busy.add(patient.id);
    const age = patient ? patientAgeYears(patient, today) : NaN;
    return {
      name: info.formalName,
      umrn: info.umrn,
      age: Number.isFinite(age) && age >= 0 ? age : null,
      sex: patient?.sex ?? patient?.gender ?? null,
      dob: patient?.dateOfBirth ?? null,
      patientRecordId: patient?.id ?? null,
      goesBy: patientGoesBy(patient),
      communityTeam: patient?.catchmentCommunityTeam ?? null,
      searchText: foldPatientSearchHaystack(`${info.displayName} ${info.formalName} ${info.umrn}`),
    };
  };
  // D-493: a voluntary patient's absence reads "Not back from leave".
  const leaveWords = (leave: LeaveBed) =>
    leaveStateWords(leave, now, voluntaryAbsence(leave, { admissions, movements, patients }));
  const legalOnRecord = (subject: Admission) => resolve(subject).patient?.legalStatus;

  // `held`: the journey has ended and the person is still in the ED, as that ED's own board lists them.
  const addMovement = (movement: Movement, held = false) => {
    const who = person(movement);
    const operational = movementSearchState(movement, admissions);
    if (operational.sourceAdmission) coveredAdmissions.add(operational.sourceAdmission.id);
    const moving = operational.holdStatus === "In-Transit";
    // Collected and then stopped without arriving: nobody recorded where the person is now.
    const lost = operational.setting === "unknown" && movement.transport?.collectedAt !== undefined;
    const accepted =
      movement.acceptedUnitId && (!held || operational.hasBedHold) ? unitOf.get(movement.acceptedUnitId) : undefined;
    const cause = causeById.get(movement.id);
    // Diverted back to this ED: the bed waits to be released, and no crew is coming.
    const returned = !moving && divertedAwaitingRelease(movement);
    const [next, glyph]: [string, CensusGlyph] = held
      ? ["ED to decide", "wait"]
      : returned
        ? [DIVERTED_STATUS_LABEL, "wait"]
        : nextStepFor(cause, movement, moving);
    const ed = edById(movement.originEdId);
    const edText = ed
      ? `${ed.siteCode} ED`
      : movement.originCommunity || movement.originUnitId
        ? nonEdOriginLabel(movement)
        : "ED not recorded";
    const source = operational.sourceAdmission ? unitOf.get(operational.sourceAdmission.unitId) : undefined;
    const sourceLeave = operational.sourceAdmission ? leaveByAdmission.get(operational.sourceAdmission.id) : undefined;
    const sourceAway = operational.sourceAdmission?.awayAtEmergencyDepartmentSince != null;
    const sourceAbsent = sourceLeave?.absentWithoutLeave !== undefined;
    const sourceOnLeave = sourceLeave !== undefined && !sourceAbsent;
    // Item 2c (D-296): undefined when no ED arrival is recorded; never counted from the raise time.
    // Review 20 Dec 2026: the ED board row's own in-ED time, stopped at the recorded departure, so a
    // person in transit does not read "15 h 48 min in ED" on the board and "1 d 15 h" here.
    // Community journeys (D-76) and ward transfers never waited in an ED: they keep "waiting".
    const edOrigin = isEdOriginJourney(movement);
    const waited = edOrigin ? minutesInEdToDeparture(movement, now) : minutesInEd(movement, now);
    // 1.1 (K1): the one current legal position; no typed end in force once a person records the end.
    const legalPosition = currentLegalPosition(movement);
    const form = legalPosition.form;
    const declines = movement.declines?.length ?? 0;
    const asked = movement.referredUnitIds.length;
    // P027 (Josh, 27 Oct 2026, 11:03 PM): a decline or withdrawal takes the ward off
    // `referredUnitIds`, so "ever asked" also reads what those answers leave behind.
    const everAsked =
      asked > 0 ||
      movement.referredAt !== undefined ||
      declines > 0 ||
      (movement.withdrawnReferrals?.length ?? 0) > 0 ||
      (movement.waitlistedUnitIds?.length ?? 0) > 0;
    const timeline: CensusTimelineEntry[] = [
      { at: movement.openedAt, glyph: "wait", text: `Movement opened at ${edText}` },
    ];
    if (movement.formedAt !== undefined) {
      timeline.push({ at: movement.formedAt, glyph: "done", text: "Referred for examination" });
    }
    if (moving && movement.transport?.collectedAt !== undefined) {
      timeline.push({ at: movement.transport.collectedAt, glyph: "move", text: `Left ${edText}` });
    }
    rows.push({
      key: movement.id,
      kind: "movement",
      group: moving ? "move" : accepted ? "found" : everAsked ? "wait" : "ask",
      tier: tierOf(movement.urgency),
      ...(isWaitingInEd(movement) &&
      wardAskedAt(
        movement,
        referrals.find((referral) => referral.id === movement.referralId),
      ) === undefined
        ? { referralTimeNotRecorded: true as const }
        : {}),
      ...who,
      service: movementOriginService(movement),
      transport: operational.transportStatus,
      escort: Boolean(movement.transport?.escortRequired),
      legalMismatch: hasCurrentLegalMismatch(movement),
      escortWords: movement.transport?.escortRequired ? escortText(movement.transport) : "",
      where: moving
        ? "In transit"
        : lost
          ? "Location not recorded"
          : sourceAway
            ? "At ED"
            : sourceLeave
              ? leaveWords(sourceLeave)
              : source
                ? source.name
                : edText,
      whereSub: moving
        ? `From ${edText}`
        : lost
          ? `Movement stopped after leaving ${edText}`
          : sourceAway || sourceLeave
            ? `${source?.name ?? "Ward"} bed kept`
            : source
              ? "Ward transfer"
              : movementOriginService(movement),
      to: accepted
        ? accepted.name
        : held
          ? "No bed request"
          : asked > 0
            ? `Asked ${plural(asked, "ward")}`
            : "No ward yet",
      toSub: accepted
        ? moving
          ? siteName(accepted.siteCode)
          : operational.holdStatus
        : held
          ? "With the ED"
          : declines > 0
            ? `${declines} declined`
            : "",
      next,
      transportNotBooked:
        Boolean(movement.acceptedUnitId) &&
        !held &&
        !moving &&
        movement.transportNeed?.needed !== false &&
        (!movement.transport || movement.transport.cancelledAt !== undefined),
      bedReserved: operational.hasBedHold,
      nextWho: held ? "ED" : cause && !returned ? OWNER_WORDS[ownerOf(cause)] : "State bed desk",
      glyph,
      // A movement with no legal status of its own shows the person's recorded status, not "Not recorded".
      legal: legalFormNowWords(movement) ?? shortLegal(movement.legalStatus ?? resolve(movement).patient?.legalStatus),
      // D5: only 4A and 4C forms carry a due time. Every other form says so rather than inventing one.
      legalSub: legalPosition.ended
        ? FORM_RECORDED_ENDED
        : legalPosition.dueAt !== undefined
          ? typedTimeLine(legalPosition.dueAt, now, dayZero, face)
          : form
            ? NO_END_TIME_RECORDED
            : // Clinical sitting 26 Dec 2026, Q2 (D-100): "No form" is a recorded Voluntary person only.
              noFormWords(movement.legalStatus ?? resolve(movement).patient?.legalStatus),
      formCode: form?.code ?? null,
      formDueAt: legalPosition.dueAt ?? null,
      formEndMissing: legalEndMissing(movement),
      formEnd:
        handoverFormEnd({ movement }, now, state.thresholds) ??
        (operational.sourceAdmission ? formEndByStay.get(operational.sourceAdmission.id) : undefined),
      ...(waited === undefined
        ? {
            waitMinutes: null,
            waitSortMinutes: Math.max(0, now - requestMadeAt(movement)),
            edArrivalNotRecorded: true as const,
            timeText: ED_ARRIVAL_NOT_RECORDED,
            timeSub: "",
          }
        : // WF-02: a figure counted from the ED arrival always carries the words "in ED".
          { waitMinutes: waited, timeText: durMinutes(waited), timeSub: edOrigin ? "in ED" : "waiting" }),
      // D-220 item 3: over 24 hours counts the people still waiting in an ED, as the ED board does
      // (`inEdOver`): never a person in transit, or one whose ED departure is recorded.
      longWait: inEdOver(movement, now, LONG_WAIT_MINUTES),
      pastExpected: false,
      awayAtEd: sourceAway,
      onLeave: sourceOnLeave,
      absentWithoutLeave: sourceAbsent,
      reservedTimePassed: cause === "bed_pull_expired",
      acceptedUnitName: accepted?.name ?? null,
      timeline: timeline.sort((a, b) => b.at - a.at),
      placeText: foldPatientSearchText(`${edText} ${ed?.name ?? ""} ${source?.name ?? ""}`),
    });
  };
  for (const movement of movements) if (isOpen(movement)) addMovement(movement);

  for (const referral of referrals) {
    const outcome = referralState(referral);
    // Withdrawn arms are settled, so only arms still awaiting an answer keep a referral open. An
    // accepted referral with no movement yet still has a person waiting for that movement.
    const awaiting = referral.destinations.filter(isAwaitingAnswer);
    const accepted = outcome === "accepted" ? referral.destinations.find((arm) => arm.state === "accepted") : undefined;
    // R2-15-07: the ED closed its review and no bed journey stands for the person, so they stay listed.
    const heldByEd = accepted === undefined && awaiting.length === 0 && edStillHoldsPerson(referral, movements);
    if (accepted === undefined && !heldByEd && (outcome !== "queued" || awaiting.length === 0)) continue;
    const linked = resolve(referral).patient;
    if (linked && busy.has(linked.id)) continue;
    // Completion belongs to this referral episode, never to the person's lifetime history.
    if (accepted && !acceptedReferralAwaitingMovement(referral, movements, admissions)) continue;
    const who = person(referral);
    const community = isCommunityReferral(referral);
    const occupied = linked
      ? admissions.find((stay) => stay.state === "occupied" && resolve(stay).patient?.id === linked.id)
      : undefined;
    const occupiedUnit = occupied ? unitOf.get(occupied.unitId) : undefined;
    const leave = occupied ? leaveByAdmission.get(occupied.id) : undefined;
    const away = occupied?.awayAtEmergencyDepartmentSince != null;
    const absent = leave?.absentWithoutLeave !== undefined;
    const onLeave = leave !== undefined && !absent;
    // Review 20 Dec 2026: the ED board's own rule for who is in the department
    // (`referralPersonInEd`). A person not there yet, such as a crisis service's expect, is not
    // placed "at RPH ED" or counted In ED here while that ED's board lists them under Expects.
    const inEdNow = !occupied && referralPersonInEd(referral);
    // FORM-REF: a referral may be sent without its location; say so rather than print "undefined".
    const referralOrigin =
      referral.originSiteCode === undefined
        ? ORIGIN_NOT_RECORDED
        : inEdNow
          ? `${referral.originSiteCode} ED`
          : community
            ? `${referral.originSiteCode} Community`
            : `${referral.originSiteCode}, not arrived`;
    const where = away
      ? "At ED"
      : leave
        ? leaveWords(leave)
        : occupied
          ? (occupiedUnit?.name ?? "Ward not recorded")
          : referralOrigin;
    const waited = Math.max(0, now - referral.raisedAt);
    const wards = awaiting.filter((arm) => arm.destination.kind === "psychiatric_ward").length;
    const others = awaiting.length - wards;
    const acceptedUnit = accepted?.acceptedUnitId ? unitOf.get(accepted.acceptedUnitId) : undefined;
    const answerer = heldByEd
      ? "ED"
      : wards > 0
        ? "Ward"
        : awaiting[0]?.destination.kind === "emergency_department"
          ? "ED"
          : "Team";
    rows.push({
      key: referral.id,
      kind: "referral",
      group: accepted ? "found" : "wait",
      tier: tierOf(referral.urgency),
      ...who,
      service: referralOriginService(referral.originSiteCode),
      transport: null,
      escort: false,
      where,
      whereSub: occupied
        ? away || leave
          ? `${occupiedUnit?.name ?? "Ward"} bed kept`
          : siteName(occupiedUnit?.siteCode)
        : referralOriginService(referral.originSiteCode),
      to: accepted
        ? (acceptedUnit?.name ?? "Accepted")
        : heldByEd
          ? "No bed request"
          : wards > 0 && others === 0
            ? `Sent to ${plural(wards, "ward")}`
            : `Sent to ${plural(awaiting.length, "place")}`,
      toSub: accepted ? "Accepted, no movement yet" : heldByEd ? "With the ED" : "Awaiting answer",
      next: accepted ? "Arrange the move" : heldByEd ? "ED to decide" : `${answerer} to answer`,
      nextWho: accepted ? "State bed desk" : answerer,
      glyph: "wait",
      // The referral's own legal status first, then the person's record; "Not recorded" only when neither has one.
      legal: shortLegal(referral.intake?.legalStatus?.trim() || linked?.legalStatus),
      legalSub: referral.intake?.legalStatus?.trim() || !linked?.legalStatus ? "On the referral" : "On the record",
      formCode: null,
      formDueAt: null,
      waitMinutes: waited,
      timeText: durMinutes(waited),
      timeSub: "waiting",
      // D-220 item 3: only a person waiting in an ED counts over 24 hours.
      longWait: inEdNow && waited >= LONG_WAIT_MINUTES,
      pastExpected: false,
      awayAtEd: away,
      onLeave,
      absentWithoutLeave: absent,
      reservedTimePassed: false,
      acceptedUnitName: acceptedUnit?.name ?? null,
      timeline: [{ at: referral.raisedAt, glyph: "wait", text: `Referral raised at ${referralOrigin}` }],
      placeText: foldPatientSearchText(`${where} ${siteName(referral.originSiteCode)}`),
    });
  }

  for (const admission of admissions) {
    if (admission.state === "departed" || coveredAdmissions.has(admission.id)) continue;
    if (admission.state !== "occupied") {
      // A waitlisted or pulled bed for somebody already on an open movement adds no second row.
      // Without one (a community admission) the bed is the only open record, so it is their row.
      const linked = resolve(admission).patient;
      if (linked && busy.has(linked.id)) continue;
      const who = person(admission);
      const unit = unitOf.get(admission.unitId);
      const pulled = admission.state === "pulled";
      const since = pulled && admission.pulledAt !== null ? Math.max(0, now - admission.pulledAt) : null;
      rows.push({
        key: `adm:${admission.id}`,
        kind: "admission",
        group: pulled ? "found" : "wait",
        unitId: admission.unitId,
        bedNumber: admission.bedNumber,
        tier: null,
        ...who,
        service: null,
        transport: null,
        escort: false,
        where: "Not in hospital",
        whereSub: who.communityTeam ?? "No team recorded",
        to: unit?.name ?? noWardText(admission.unitId),
        // F-91 (K23): a bed for an incoming patient is pulled, never "reserved".
        toSub: pulled ? "Bed pulled" : "On the waiting list",
        bedReserved: pulled,
        next: pulled ? "Bed pulled" : "On the waiting list",
        nextWho: "Ward",
        glyph: pulled ? "done" : "wait",
        legal: shortLegal(legalOnRecord(admission)),
        legalSub: "On the record",
        formCode: null,
        formDueAt: null,
        waitMinutes: null,
        timeText: since === null ? "" : durMinutes(since),
        timeSub: since === null ? "" : "pulled",
        longWait: false,
        pastExpected: false,
        awayAtEd: false,
        reservedTimePassed: false,
        acceptedUnitName: unit?.name ?? null,
        timeline:
          since !== null && admission.pulledAt !== null
            ? [{ at: admission.pulledAt, glyph: "done", text: `Bed pulled on ${unit?.name ?? "the ward"}` }]
            : [],
        // D-23: the bed is where they are going, not where they are, so the ward does not find them.
        placeText: "",
      });
      continue;
    }
    // One row per person: someone already shown by an open movement or referral adds no ward row.
    const occupant = resolve(admission).patient;
    if (occupant && busy.has(occupant.id)) continue;
    const who = person(admission);
    const unit = unitOf.get(admission.unitId);
    const past = isPastExpectedDischarge(admission, now);
    const away = admission.awayAtEmergencyDepartmentSince !== null;
    const [next, glyph]: [string, CensusGlyph] = away
      ? ["At ED for review", "move"]
      : admission.blockReason
        ? [admission.blockReason.replace(/^Awaiting /, "Waiting on "), past ? "risk" : "wait"]
        : past
          ? ["Past expected date", "risk"]
          : ["On ward", "done"];
    const edd = admission.expectedDischargeAt;
    const since = admission.arrivedAt !== null ? Math.max(0, now - admission.arrivedAt) : null;
    const leave = leaveByAdmission.get(admission.id);
    rows.push({
      key: `adm:${admission.id}`,
      kind: "admission",
      group: "ward",
      unitId: admission.unitId,
      bedNumber: admission.bedNumber,
      tier: null,
      ...who,
      service: null,
      transport: null,
      escort: false,
      // At ED for review the person is in ED while the ward keeps their bed.
      where: away ? "At ED" : leave ? leaveWords(leave) : (unit?.name ?? noWardText(admission.unitId)),
      whereSub: away || leave ? `${unit?.name ?? "Ward"} bed kept` : siteName(unit?.siteCode),
      to:
        edd === null
          ? "No date set"
          : dayOf(edd) === dayOf(now)
            ? `Expected today ${face === "sheet" ? formatClock24WithDay(edd, now) : formatInstantWithDay(edd, now)}`
            : edd < now
              ? `Expected ${dayOf(now) - dayOf(edd)}d ago`
              : `Expected in ${dayOf(edd) - dayOf(now)}d`,
      toSub: "Expected discharge",
      next,
      nextWho: glyph === "done" ? "" : "Ward",
      glyph,
      legal: shortLegal(legalOnRecord(admission)),
      legalSub: "On the record",
      formCode: null,
      formDueAt: null,
      formEnd: formEndByStay.get(admission.id),
      waitMinutes: null,
      timeText: since === null ? "Not recorded" : since < MINUTES_PER_DAY ? durMinutes(since) : daysText(since),
      timeSub: "on ward",
      longWait: false,
      pastExpected: past,
      awayAtEd: away,
      leavingToday: edd !== null && dayOf(edd) === dayOf(now),
      onLeave: leave !== undefined && leave.absentWithoutLeave === undefined,
      absentWithoutLeave: leave?.absentWithoutLeave !== undefined,
      reservedTimePassed: false,
      acceptedUnitName: null,
      timeline:
        admission.arrivedAt !== null
          ? [{ at: admission.arrivedAt, glyph: "done", text: `Arrived on ${unit?.name ?? "the ward"}` }]
          : [],
      placeText: foldPatientSearchText(`${unit?.name ?? ""} ${unit?.siteCode ?? ""} ${siteName(unit?.siteCode)}`),
    });
  }

  // Last, so anything newer for the same person (a stay, a referral, a journey) is their one row.
  for (const movement of movements) {
    if (!stillInEdAfterClosure(movement) || hasNewerJourney(movement, movements, (each) => resolve(each).umrn))
      continue;
    const linked = resolve(movement).patient;
    if (!linked || !busy.has(linked.id)) addMovement(movement, true);
  }

  for (const patient of patients) {
    if (busy.has(patient.id)) continue;
    const name = `${patient.familyName}, ${patient.givenName}`;
    const age = patientAgeYears(patient, today);
    rows.push({
      key: `pt:${patient.id}`,
      kind: "person",
      group: "off",
      tier: null,
      name,
      umrn: patient.umrn,
      age: Number.isFinite(age) && age >= 0 ? age : null,
      sex: patient.sex ?? patient.gender ?? null,
      dob: patient.dateOfBirth ?? null,
      patientRecordId: patient.id,
      goesBy: patientGoesBy(patient),
      communityTeam: patient.catchmentCommunityTeam ?? null,
      service: null,
      transport: null,
      escort: false,
      // PS1 (3 Nov 2026): someone a community team follows reads as in the community, not as
      // inactive, so the register's Community state never lists a row that says "Not active".
      where: patient.catchmentCommunityTeam ? "Community" : "Not in hospital",
      whereSub: patient.catchmentCommunityTeam ?? "No team recorded",
      to: "No open record",
      toSub: "",
      next: patient.catchmentCommunityTeam ? "With their team" : "Not active",
      nextWho: "",
      glyph: "off",
      legal: shortLegal(patient.legalStatus),
      legalSub: "On the record",
      formCode: null,
      formDueAt: null,
      waitMinutes: null,
      timeText: "",
      timeSub: "",
      longWait: false,
      pastExpected: false,
      awayAtEd: false,
      reservedTimePassed: false,
      acceptedUnitName: null,
      timeline: [],
      searchText: foldPatientSearchHaystack(`${patient.givenName} ${patient.familyName} ${name} ${patient.umrn}`),
      placeText: foldPatientSearchText(patient.catchmentCommunityTeam ?? ""),
    });
  }

  const closedToday: ClosedTodayRow[] = [];
  const day = dayOf(now);
  for (const movement of movements) {
    const closure = movement.closure;
    if (!closure || dayOf(closure.at) !== day || closure.at > now) continue;
    // N-12: a pull taken back by Undo never started a journey, so nothing closed today.
    if (isUndonePullJourney(movement)) continue;
    const info = resolve(movement);
    const accepted = movement.acceptedUnitId ? unitOf.get(movement.acceptedUnitId) : undefined;
    closedToday.push({
      key: `mv:${movement.id}`,
      name: info.formalName,
      umrn: info.umrn,
      outcome: closure.outcome === "arrived" ? "Arrived" : "Did not proceed",
      detail: closure.outcome === "arrived" ? (accepted?.name ?? "Ward not recorded") : closure.reason,
      at: closure.at,
      patientRecordId: info.patient?.id ?? null,
    });
  }
  // REG-135: a ward stay that began today is an arrival too (a person brought straight to the ward has
  // no movement). Each person counts once: a move that closed as arrived today already names them.
  const arrivedToday = new Set<string | null>(
    closedToday.filter((row) => row.outcome === "Arrived").map((row) => row.patientRecordId),
  );
  const newestStayFirst = [...admissions].sort((a, b) => (b.arrivedAt ?? 0) - (a.arrivedAt ?? 0));
  for (const admission of newestStayFirst) {
    if (admission.arrivedAt === null || dayOf(admission.arrivedAt) !== day || admission.arrivedAt > now) continue;
    const info = resolve(admission);
    const personId = info.patient?.id;
    if (personId !== undefined && arrivedToday.has(personId)) continue;
    if (personId !== undefined) arrivedToday.add(personId);
    closedToday.push({
      key: `arr:${admission.id}`,
      name: info.formalName,
      umrn: info.umrn,
      outcome: "Arrived",
      detail: unitOf.get(admission.unitId)?.name ?? "Ward not recorded",
      at: admission.arrivedAt,
      patientRecordId: info.patient?.id ?? null,
    });
  }
  for (const admission of admissions) {
    if (admission.state !== "departed" || admission.leftAt === null) continue;
    if (dayOf(admission.leftAt) !== day || admission.leftAt > now) continue;
    const info = resolve(admission);
    const unit = unitOf.get(admission.unitId);
    const leaving = LEAVING_DESTINATIONS.find((d) => d.id === admission.leavingDestination);
    closedToday.push({
      key: `adm:${admission.id}`,
      name: info.formalName,
      umrn: info.umrn,
      outcome: leaving && /^Transferred/.test(leaving.label) ? "Transferred" : "Discharged",
      detail: `Left ${unit?.name ?? "the ward"}${leaving ? `, ${leaving.label.toLowerCase()}` : ""}`,
      at: admission.leftAt,
      patientRecordId: info.patient?.id ?? null,
    });
  }
  closedToday.sort((a, b) => b.at - a.at);

  return { rows, closedToday, leaveKnown: state.leaveBeds !== undefined };
}

/** Highlight chips. They tint and lift matching rows; they never hide one. */
/**
 * Item 16 (Josh, 19 Dec 2026, D-491): "Has gaps" on the Patients list. A person with an open record
 * whose row shows nothing recorded on it yet (no update), no recorded time, or no legal status. Read
 * from the row's own words, so the chip and the row never disagree. Not active people are left out:
 * they have nothing open to record.
 */
export function censusRowHasGaps(row: CensusRow): boolean {
  if (row.group === "off") return false;
  return (
    row.timeline.length === 0 ||
    row.edArrivalNotRecorded === true ||
    row.timeText === "Not recorded" ||
    row.legal === "Not recorded"
  );
}

export const CENSUS_HIGHLIGHTS = [
  { id: "t1", label: "Tier 1", glyph: null, test: (row: CensusRow) => row.tier === 1 },
  { id: "long", label: `Over ${LONG_WAIT_MINUTES / 60} h`, glyph: null, test: (row: CensusRow) => row.longWait },
  { id: "form", label: "Form recorded", glyph: null, test: (row: CensusRow) => row.formCode !== null },
  { id: "edd", label: "Past expected date", glyph: "risk", test: (row: CensusRow) => row.pastExpected },
  { id: "aed", label: "Away at an ED", glyph: null, test: (row: CensusRow) => row.awayAtEd },
  { id: "gaps", label: "Has gaps", glyph: null, test: censusRowHasGaps },
] as const satisfies readonly {
  id: string;
  label: string;
  glyph: CensusGlyph | null;
  test: (row: CensusRow) => boolean;
}[];

export type CensusHighlight = (typeof CENSUS_HIGHLIGHTS)[number]["id"];

export type CensusSort = "wait" | "tier" | "name";

export function sortCensusRows(rows: readonly CensusRow[], sort: CensusSort, lifted: (row: CensusRow) => boolean) {
  // Item 2c (D-296): no recorded ED arrival sorts by when the request was made, never last.
  const waitOf = (row: CensusRow) => row.waitMinutes ?? row.waitSortMinutes ?? -1;
  const byWait = (a: CensusRow, b: CensusRow) => waitOf(b) - waitOf(a) || byRecordOrder({ id: a.key }, { id: b.key });
  const by =
    sort === "tier"
      ? (a: CensusRow, b: CensusRow) =>
          (a.tier ?? 9) - (b.tier ?? 9) ||
          // D-562 item 10: no referral time recorded goes to the top of its tier.
          Number(b.referralTimeNotRecorded ?? false) - Number(a.referralTimeNotRecorded ?? false) ||
          byWait(a, b)
      : sort === "name"
        ? (a: CensusRow, b: CensusRow) => compareFormalNames(a.name, b.name)
        : byWait;
  const sorted = [...rows].sort(
    (a, b) => Number(lifted(b)) - Number(lifted(a)) || by(a, b) || compareFormalNames(a.name, b.name),
  );
  if (sort !== "tier") return sorted;
  return sorted.map((row) => (row.referralTimeNotRecorded ? { ...row, markNoReferralTime: true as const } : row));
}

/**
 * "16/07/1987", "16.7.1987", "1987-07-16" or digits only "16071987" (DDMMYYYY, because the iPhone
 * number pad has no "/") as ISO, or `null` when it is not a whole date yet or is not a real date.
 */
export function parseDob(text: string): string | null {
  const trimmed = text.trim();
  const dmy = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/) ?? trimmed.match(/^(\d{2})(\d{2})(\d{4})$/);
  const [year, month, day] = dmy
    ? [dmy[3]!, dmy[2]!, dmy[1]!]
    : (trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)?.slice(1) ?? []);
  if (!year || !month || !day) return null;
  // A date that cannot exist ("99999999", 31 April, 29 February 1990) is refused, not searched for.
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/**
 * Audit three #62 (Josh, 28 Nov 2026): a date of birth typed into the one search. A word written
 * as a whole date with separators (16/07/1987, 16.07.1987, 16-07-1987 or 1987-07-16) that names a
 * real day is the date of birth; the other words stay the name search. Strict as D-113: a half or
 * impossible date is not read as one, and a bare run of digits stays text (it may be a UMRN).
 */
export function splitTypedDob(text: string): { rest: string; dob: string | null } {
  const words = text.split(/\s+/u);
  const index = words.findIndex((word) => /[/.-]/u.test(word) && parseDob(word) !== null);
  if (index < 0) return { rest: text, dob: null };
  const dob = words[index]!;
  return {
    rest: words
      .filter((_, at) => at !== index)
      .join(" ")
      .trim(),
    dob,
  };
}

/** "1987-07-16" as "16/07/1987". */
export function dobText(iso: string | null): string {
  if (!iso) return "DOB not recorded";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** One plain line per person, for Copy summary and Copy list. */
export function censusLine(row: CensusRow): string {
  const who = row.nextWho ? ` (${row.nextWho})` : "";
  const time = row.timeText ? `, ${row.timeText} ${row.timeSub}` : "";
  const form = row.formCode ? `, Form ${row.formCode}` : "";
  return `${row.name} ${row.umrn}, ${row.where}, ${row.next}${who}${time}${form}`;
}

/** The person panel's facts: a label, its value and a quiet second line. */
export function censusFacts(row: CensusRow): [string, string, string][] {
  return row.kind === "admission" && row.group === "ward"
    ? [
        ["Ward", row.where, row.whereSub],
        [
          "Expected discharge",
          row.to,
          row.next.startsWith("Waiting on") ? row.next : row.pastExpected ? "Date has passed" : "",
        ],
        ["Legal", row.legal, "As recorded"],
        ["Community team", row.communityTeam ?? "Not recorded", ""],
      ]
    : row.kind === "person"
      ? [
          ["Date of birth", dobText(row.dob), row.age === null ? "Age not recorded" : `${row.age}y`],
          ["Community team", row.communityTeam ?? "Not recorded", ""],
          ["Legal", row.legal, "As recorded"],
          ["Open records", "None", ""],
        ]
      : [
          ["Where now", row.where, row.whereSub],
          ["Heading to", row.to, row.toSub],
          ["Legal", row.legal, row.legalSub],
          row.kind === "movement"
            ? ["Transport", row.transport ?? "Not recorded", row.escortWords ?? ""]
            : ["Community team", row.communityTeam ?? "Not recorded", ""],
        ];
}
