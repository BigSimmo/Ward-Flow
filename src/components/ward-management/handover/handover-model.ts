import { newDestinationLine } from "@/components/ward-management/ward-diversion-destination";
import { wardAskedAt } from "@/components/ward-management/movement-referral-time";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { inboxOwnerRoles } from "../ward-act-now-items";
import type { WardChromeRole } from "../ward-chrome-role";
/**
 * The handover sheet's rows, read from the engine (refined Handover A, 9 Oct 2026).
 *
 * One `HandoverRow` per open movement and one `HandoverWard` per ward. Every value is either a
 * recorded field or derived from one; nothing here is typed by hand. Patients are named by their
 * record and UMRN only (D-39), never by the journey id. Form times are the typed ones (D5): this
 * file never computes a legal time limit.
 */
import { durMinutes } from "@/components/wf";
import {
  deliveredAwaitingWard,
  divertedAwaitingRelease,
  movementStatusLabel,
  stageCopy,
} from "@/components/ward-management/ward-stage-copy";
import { acceptedByPhone, withWardRang } from "@/components/ward-management/ward-rang";
import { escalationContactLabel } from "@/components/ward-management/ward-change-reasons";
import { bedHold, bedHoldLapsed } from "@/components/ward-management/ward-bed-hold";
import { pulledBedText } from "@/components/ward-management/ward-pulled-bed-text";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import {
  type DueSoonThresholds,
  formatClock24WithDay,
  formatInstantWithDay,
  type ClockZoneLabel,
  type Instant,
  isTimePassed,
  minuteOfDay,
  workingDayOf,
  MINUTES_PER_DAY,
} from "@/components/ward-management/ward-clock";
import { riskFlagLabel, riskFlagsWords, withRecordedGuardian } from "@/components/ward-management/referral-risk-flags";
import {
  typedClock,
  typedTimePhrase,
  type LegalClockFace,
} from "@/components/ward-management/ward-legal-time-as-typed";
import {
  isStoppedTransportAwaitingRelease,
  transportLeg,
  transportLegWord,
} from "@/components/ward-management/ward-derivations";
import { arrivalTiming } from "@/components/ward-management/ward-arrival-timing";
import { transportDelay } from "@/components/ward-management/transport-delay";
import type { Patient } from "@/components/ward-management/ward-patients";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import type {
  BedRelease,
  HealthService,
  LegalStatus,
  Movement,
  MovementStage,
  Referral,
  Unit,
} from "@/components/ward-management/ward-model";
import { bedIsOccupied, daysInBed, type Admission } from "@/components/ward-management/ward-admissions";
import { escortText, type EscortType } from "@/components/ward-management/ward-model-movement-parts";
import { edById } from "@/components/ward-management/ward-sites";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { declineReasonLabels } from "@/components/ward-management/movements/movement-workspace-derivations";
import { bedStates, readyBedsNow, type ReservationReferral } from "@/components/ward-management/ward-bed-states";
import { isConstantObservation, observationSummary } from "@/components/ward-management/ward-observation";
import { nonEdOriginLabel, sourceWardName } from "@/components/ward-management/ward-movement-origin";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { RECORDED_END_TIME_PASSED } from "@/components/ward-management/ward-legal-end-time";
import { hasCurrentLegalMismatch, LEGAL_MISMATCH_WARNING } from "@/components/ward-management/ward-stay-legal";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { SHIFT_PATTERN } from "@/components/ward-management/ward-operational-defaults";
import {
  ED_ARRIVAL_NOT_RECORDED,
  edWaitPast,
  edWaitStart,
  edWaitWords,
  leftEdLast,
} from "@/components/ward-management/ward-shared-figures";
import { deskNextStep } from "@/components/ward-management/movements/movement-next-step";
import { awaitingWardAnswer, refusalDeclines } from "@/components/ward-management/ward-waitlist";
import { requestMadeAt } from "@/components/ward-management/ward-ed-arrival-time";

/* ------------------------------------------------------------------ shifts */

export type HandoverShiftId = "am" | "pm" | "ev";

/**
 * The three handovers, at the starts of the app's one shift pattern (`SHIFT_PATTERN`: 07:00, 15:00,
 * 23:00). TC-06 (audit 24 Oct 2026, H-0775): the minutes are read from `SHIFT_PATTERN`, not kept as a
 * second copy here, so a change to the shift times moves every handover with it.
 */
export const HANDOVER_SHIFTS: readonly { id: HandoverShiftId; minute: number; label: string }[] = [
  { id: "am", minute: SHIFT_PATTERN[0].startMinute, label: "Night to day" },
  { id: "pm", minute: SHIFT_PATTERN[1].startMinute, label: "Day to evening" },
  { id: "ev", minute: SHIFT_PATTERN[2].startMinute, label: "Evening to night" },
];

export function handoverShift(id: HandoverShiftId) {
  return HANDOVER_SHIFTS.find((shift) => shift.id === id) ?? HANDOVER_SHIFTS[1]!;
}

const LAST_HANDOVER_MINUTE = HANDOVER_SHIFTS[HANDOVER_SHIFTS.length - 1]!.minute;

/**
 * The instant of a handover: today's, except that once the last one of the day has started the
 * morning handover means tomorrow's, so the next handover can still be chosen and signed. Between
 * midnight and 07:00 the evening handover is the one just held, yesterday's 23:00.
 */
export function handoverAt(id: HandoverShiftId, now: Instant): Instant {
  const today = now - minuteOfDay(now) + handoverShift(id).minute;
  // D-338 item 3: between midnight and the morning handover, the 23:00 one is the one that was just
  // held (yesterday's), not tomorrow's, so a night shift's page reads the right sign-off status.
  if (id === "ev" && minuteOfDay(now) < HANDOVER_SHIFTS[0]!.minute) return today - MINUTES_PER_DAY;
  return id === "am" && minuteOfDay(now) >= LAST_HANDOVER_MINUTE ? today + MINUTES_PER_DAY : today;
}

/** The next handover still to come, which after the last one of the day is tomorrow morning's. */
export function defaultHandoverShift(now: Instant): HandoverShiftId {
  return HANDOVER_SHIFTS.find((shift) => handoverAt(shift.id, now) > now)?.id ?? "am";
}

/** How long after a handover starts the Handover page still opens on it (master audit M19, D-129). */
export const JUST_HELD_HANDOVER_MINUTES = 30;

/**
 * The handover the Handover page opens on. Master audit M19 (D-129): for the first 30 minutes after
 * 07:00, 15:00 and 23:00 it is the handover just held, so a note written at 06:58 is still counted
 * New and shown in "Since" for the shift reading it at 07:01. Otherwise it is the next one to come.
 */
export function openingHandoverShift(now: Instant): HandoverShiftId {
  const minute = minuteOfDay(now);
  const justHeld = HANDOVER_SHIFTS.find(
    (shift) => minute >= shift.minute && minute - shift.minute < JUST_HELD_HANDOVER_MINUTES,
  );
  return justHeld?.id ?? defaultHandoverShift(now);
}

export function handoverHasPassed(id: HandoverShiftId, now: Instant): boolean {
  return handoverAt(id, now) <= now;
}

/** "Due by" reads to the chosen handover, or to the next one still to come when it has passed. */
export function handoverCutoff(id: HandoverShiftId, now: Instant): Instant {
  if (!handoverHasPassed(id, now)) return handoverAt(id, now);
  return handoverAt(defaultHandoverShift(now), now);
}

/** "New since" is the handover before the chosen one. */
export function handoverNewSince(id: HandoverShiftId, now: Instant): Instant {
  return handoverAt(id, now) - 8 * 60;
}

/**
 * Audit TC2-02: the handover a page has chosen, held as the instant it meant when chosen. Re-read
 * against each new "now", a page left open over midnight meant tonight's handover instead, and its
 * "new since" lay in the future, so the page read "Nothing has changed". A held handover more than
 * a day from now (a page left for a day, or a demo jump) starts again from the next one.
 */
export type HeldHandover = { id: HandoverShiftId; at: Instant };

export function holdHandover(id: HandoverShiftId, now: Instant): HeldHandover {
  return { id, at: handoverAt(id, now) };
}

export function currentHeldHandover(held: HeldHandover, now: Instant): HeldHandover {
  return Math.abs(held.at - now) <= MINUTES_PER_DAY ? held : holdHandover(defaultHandoverShift(now), now);
}

/** "Due by" for the handover held at `at`: its own time, or the next one still to come once it has passed. */
export function heldHandoverCutoff(at: Instant, now: Instant): Instant {
  return at > now ? at : handoverAt(defaultHandoverShift(now), now);
}

/** "New since" for the handover held at `at`: the one before it, and never later than now. */
export function heldHandoverNewSince(at: Instant, now: Instant): Instant {
  return Math.min(at - 8 * 60, now);
}

/**
 * When this handover was signed off, or null. Sign-off closes once the handover starts, so a
 * record belongs to the handover whose window (from the one before it up to its start) holds it.
 */
export function handoverSignedAt(
  signOffs: readonly { at: Instant }[],
  id: HandoverShiftId,
  now: Instant,
): Instant | null {
  return handoverSignedBefore(signOffs, handoverAt(id, now));
}

/**
 * The latest sign-off in the window before the handover at `to`, or null. Decision 41 (31 Oct
 * 2026): given a ward, only a sign-off naming that ward counts, so another ward's sign-off, or one
 * that names no ward, never marks this ward's sheet signed.
 */
export function handoverSignedBefore(
  signOffs: readonly { at: Instant; unitId?: string }[],
  to: Instant,
  unitId?: string,
): Instant | null {
  const from = to - 8 * 60;
  let signed: Instant | null = null;
  for (const record of signOffs) {
    if (unitId !== undefined && record.unitId !== unitId) continue;
    if (record.at >= from && record.at < to && (signed === null || record.at > signed)) signed = record.at;
  }
  return signed;
}

/* ------------------------------------------------------------------ rows */

/** H-0807: the stage words every other screen uses (`stageCopy`), never a set of handover's own. */
export const STAGE_LABEL: Record<MovementStage, string> = {
  placement_requested: stageCopy.placement_requested.label,
  destination_review: stageCopy.destination_review.label,
  accepted_awaiting_bed: stageCopy.accepted_awaiting_bed.label,
  pulled: stageCopy.pulled.label,
  moving: stageCopy.moving.label,
  handover_ready: stageCopy.handover_ready.label,
  arrived: stageCopy.arrived.label,
};

const OWNER_SHORT: Record<string, string> = {
  "ED mental health team": "ED team",
  "Bed coordinator": "Coordinator",
  "Ward nurse in charge": "Ward NIC",
};

/** The coordinator using this page. Owner names are role labels in this model. */
export const HANDOVER_ME = "Bed coordinator";

/** Urgent first; otherwise "Constant" for a level that takes observation staff (fix plan item 10). */
export type HandoverObs = "Standard" | "Urgent" | "Constant";

/** The escort in the Transport cell: "Nurse escort" with its type, "Escort required" for an old booking, "No escort" when none was booked, "Escort not recorded" with no answer. */
export function handoverEscortWords(transport: { escort?: boolean; escortType?: EscortType }): string {
  return escortText({ escortRequired: transport.escort, escortType: transport.escortType });
}

export type HandoverRow = {
  movement: Movement;
  id: string;
  name: string;
  umrn: string;
  patientId?: string;
  tier: number;
  edShort: string;
  edFull: string;
  service?: HealthService;
  openedAt: Instant;
  /**
   * Item 2c (D-296): carried from the movement, so every wait reader on this row knows `openedAt`
   * is the raise time, not the ED arrival, and shows "ED arrival time not recorded" instead.
   */
  edArrivalNotRecorded?: true;
  /** D-562 item 10: still in an ED with no referral time recorded. */
  referralTimeNotRecorded?: true;
  /** D-562 item 10: set by the tier order, on the rows it lifts for that reason. */
  markNoReferralTime?: true;
  /** Item 2 (D-296): when the bed request was made (`requestMadeAt`), apart from the ED clock start. */
  requestedAt?: Instant;
  stage: MovementStage;
  owner: string;
  ownerShort: string;
  legalStatus: LegalStatus;
  formCode?: string;
  formDueAt?: Instant;
  formEnded?: boolean;
  /** Permitted status only; never a hidden destination or command capability. */
  destinationStatus?: SenderMovementPartialView["destinationStatus"] | "unavailable";
  obs: HandoverObs;
  /**
   * Audit r1 item 3: the risk flags recorded on this journey's referral intake, read as recorded.
   * `undefined` when no referral intake is linked, so the Assessment says "not recorded".
   */
  riskFlags?: readonly string[];
  /** The sender's own "No known risks" answer, kept apart from nothing ticked (Q2, 26 Dec 2026). */
  noKnownRisks?: boolean;
  /** The referring clinician's high-acuity nursing mark, carried on the movement. */
  highAcuity?: boolean;
  to?: { unitId: string; name: string };
  /** FE-66: the ward rang with the acceptance that stands. */
  wardRang?: boolean;
  /** Wards asked and not declined. `waitlisted`: it answered with its wait list, so it owes nothing. */
  asked: { unitId: string; name: string; waitlisted?: true }[];
  declines: { unitId: string; name: string; reason: string; at: Instant }[];
  pullExpiresAt?: Instant;
  transport?: { provider: string; escort: boolean; escortType?: EscortType; leg?: string };
  escalated: boolean;
  urgent: boolean;
  eta?: Instant;
  /**
   * Whether the shared act-now list (`activeActNowItems`, `ward-act-now-items.ts`, the one the
   * Alerts page and Tasks lead with) holds a row for this journey. Set by the page from the live
   * state; a row built without it falls back to its own recorded times (`isActNow`).
   */
  actNow?: boolean;
  /**
   * L11-6 (approved 1 Dec 2026): Home lists this person as "No eligible bed" (no ward in the network
   * suits them). Set by the page from the same act-now list; the next step then reads "Record
   * escalation", as the placement drawer does, never "Ask a ward".
   */
  noEligibleWard?: boolean;
  /**
   * REG-292: how many people the accepting ward has said yes to who have no bed pulled yet, this
   * person included (`readyBedsPromised`). Set by the page, which holds every journey and referral.
   */
  acceptedAtWard?: number;
};

/**
 * History's place for a handover sign-off, read only from what the record holds: its ward (decision
 * 41), "Whole network" for a whole-network desk's sign-off (Q67, Josh, 31 Oct 2026), or "Ward not
 * recorded" for one that holds neither, such as any saved before 31 Oct 2026. Never guessed.
 */
export function handoverSignOffPlace(
  record: { unitId?: string; network?: true },
  units: readonly Unit[] | undefined,
): string {
  if (record.unitId !== undefined) return units?.find((unit) => unit.id === record.unitId)?.name ?? "Ward not recorded";
  return record.network === true ? "Statewide" : "Ward not recorded";
}

function unitName(units: Unit[], id: string): string {
  return units.find((unit) => unit.id === id)?.name ?? "Ward not recorded";
}

export function edNames(edId: string): { short: string; full: string } {
  const ed = edById(edId);
  if (ed === undefined) return { short: "ED not recorded", full: "ED not recorded" };
  return { short: `${ed.siteCode} ED`, full: ed.name };
}

export function toHandoverRow(
  movement: Movement,
  units: Unit[],
  patients: Patient[],
  referrals: Referral[],
  admissions: readonly Admission[] = [],
  sender?: SenderMovementPartialView | null,
  now?: Instant,
): HandoverRow {
  const identity = resolveSubjectPatient(movement, { patients, referrals });
  const community = movement.originEdId === undefined ? nonEdOriginLabel(movement) : undefined;
  const sourceName = sourceWardName(movement, admissions, units);
  const ed =
    sourceName !== undefined
      ? { short: sourceName, full: sourceName }
      : community
        ? { short: community, full: community }
        : edNames(movement.originEdId!);
  const accepted = movement.acceptedUnitId;
  const leg = transportLeg(movement.transport);
  const legWord = transportLegWord(movement.transport);
  // D-675 (and P032 before it): who acts next is the Movements rule. The owner typed on the record
  // stands in only for a stopped journey, or when this desk's copy cannot say who is next.
  const stepOwner = deskNextStep(movement, sender, now)?.owner;
  const recordedOwner = stepOwner === "Coordinator" ? HANDOVER_ME : stepOwner || movement.owner;
  const toUnit = accepted === undefined ? undefined : units.find((unit) => unit.id === accepted);
  return {
    movement,
    id: movement.id,
    name: identity.formalName,
    umrn: identity.umrn,
    patientId: identity.patient?.id,
    tier: movement.urgency,
    edShort: ed.short,
    edFull: ed.full,
    service: toUnit === undefined ? undefined : unitHealthService(toUnit),
    openedAt: movement.openedAt,
    ...(movement.edArrivalNotRecorded ? { edArrivalNotRecorded: true as const } : {}),
    requestedAt: requestMadeAt(movement),
    ...(isWaitingInEd(movement) &&
    wardAskedAt(
      movement,
      referrals.find((referral) => referral.id === movement.referralId),
    ) === undefined
      ? { referralTimeNotRecorded: true as const }
      : {}),
    stage: movement.stage,
    owner: recordedOwner || "No owner recorded",
    ownerShort: OWNER_SHORT[recordedOwner] ?? (recordedOwner || "No owner recorded"),
    legalStatus: movement.legalStatus,
    // 1.1 and A1: the one current legal position; ended only when a person recorded it.
    formCode: currentLegalPosition(movement).form?.code,
    formDueAt: currentLegalPosition(movement).dueAt,
    formEnded: currentLegalPosition(movement).ended,
    destinationStatus:
      accepted === undefined && movement.referredUnitIds.length === 0
        ? sender === null
          ? "unavailable"
          : sender?.destinationStatus
        : undefined,
    obs: movement.flaggedUrgent ? "Urgent" : isConstantObservation(movement.observation) ? "Constant" : "Standard",
    riskFlags:
      movement.referralId === undefined
        ? undefined
        : withRecordedGuardian(
            referrals.find((referral) => referral.id === movement.referralId)?.intake?.riskFlags,
            identity.patient,
          ),
    noKnownRisks:
      movement.referralId === undefined
        ? undefined
        : referrals.find((referral) => referral.id === movement.referralId)?.intake?.noKnownRisks,
    highAcuity: movement.highAcuity,
    to: accepted === undefined ? undefined : { unitId: accepted, name: unitName(units, accepted) },
    ...(accepted !== undefined && acceptedByPhone(movement) ? { wardRang: true } : {}),
    asked:
      accepted === undefined
        ? movement.referredUnitIds.map((id) => ({
            unitId: id,
            name: unitName(units, id),
            ...(awaitingWardAnswer(movement, id) ? {} : { waitlisted: true as const }),
          }))
        : [],
    // Fable S4 (item 33): a standing "no bed yet" answer is not a decline.
    declines: refusalDeclines(movement).map((decline) => ({
      unitId: decline.unitId,
      name: unitName(units, decline.unitId),
      reason: (decline.reason && declineReasonLabels[decline.reason]) || "Reason not recorded",
      at: decline.at,
    })),
    pullExpiresAt: movement.pullExpiresAt,
    transport:
      movement.transport !== undefined && isStoppedTransportAwaitingRelease(movement)
        ? {
            provider: movement.transport.provider,
            escort: movement.transport.escortRequired,
            escortType: movement.transport.escortType,
            leg: "Stopped",
          }
        : movement.transport === undefined || leg === "Cancelled"
          ? undefined
          : {
              provider: movement.transport.provider,
              escort: movement.transport.escortRequired,
              escortType: movement.transport.escortType,
              leg: movement.transport.cancelledAt !== undefined ? "Stopped" : legWord,
            },
    escalated: movement.escalation !== undefined,
    urgent: movement.flaggedUrgent,
    eta: movement.arrivalDetails?.estimatedArrivalAt ?? movement.transport?.estimatedAt,
  };
}

/* ------------------------------------------------------------------ groups */

export type HandoverGroupId = "act" | "urg" | "due" | "rel" | "bed" | "acc" | "mov";
export type HandoverTone = "act" | "due" | "calm";

/**
 * Act now on the sheet. L1 (site review, 12 Oct 2026): Handover read "Act now 3" while Alerts read
 * 2, because the sheet kept its own list. With `actNow` set the sheet reads the shared act-now list
 * (`activeActNowItems`), so a snoozed alert leaves both together. A journey flagged urgent by a
 * person is a human safety call the sheet must not drop: Audit 6 (Josh, 20 Oct 2026) moved it from
 * Act now to its own Flagged urgent group straight beneath, so Act now is exactly Alerts' red rows.
 */
export function isCollected(row: HandoverRow): boolean {
  // A stopped (or cancelled) journey is no longer in transit: its held bed must still be able to lapse.
  const transport = row.movement?.transport;
  if (row.movement?.closure !== undefined || transport?.cancelledAt !== undefined) return false;
  return row.stage === "moving" || transport?.collectedAt !== undefined;
}

/**
 * Owner ruling 2026-10-13 22:13 AWST (PR #279): a journey whose transport was stopped after
 * collection, with its bed still held, is its own row state: "Transport stopped, release pulled bed".
 */
export function isStoppedAwaitingRelease(row: HandoverRow): boolean {
  return row.movement !== undefined && isStoppedTransportAwaitingRelease(row.movement);
}

/**
 * The bed hold the sheet may show. Owner ruling 2026-10-13 22:13 AWST: while the patient is collected
 * and in a live vehicle no "Pull expired" is shown anywhere (table, print, copy, detail).
 */
export function shownBedHold(row: HandoverRow, now: Instant) {
  return isCollected(row) ? null : bedHold(row.pullExpiresAt, now);
}
export function pullHasLapsed(row: HandoverRow, now: Instant): boolean {
  return !isCollected(row) && bedHoldLapsed(row.pullExpiresAt, now);
}

export function isActNow(row: HandoverRow, now: Instant): boolean {
  if (row.actNow !== undefined) return row.actNow;
  return pullHasLapsed(row, now) || isTimePassed(row.formDueAt, now);
}

/** Flagged urgent by a person and not already act now: the sheet's own line beneath Act now. */
export function isFlaggedUrgent(row: HandoverRow, now: Instant): boolean {
  return row.urgent && !isActNow(row, now);
}

/** Drawn in danger: act now, or flagged urgent on its own line. Counts never use this. */
export function isActOrUrgent(row: HandoverRow, now: Instant): boolean {
  return isActNow(row, now) || isFlaggedUrgent(row, now);
}

export function isDueBy(row: HandoverRow, now: Instant, cutoff: Instant): boolean {
  if (isActNow(row, now) || isFlaggedUrgent(row, now)) return false;
  return pullHasLapsed(row, cutoff) || (row.formDueAt !== undefined && row.formDueAt <= cutoff);
}

export const isWaitingForBed = (row: HandoverRow) =>
  row.stage === "placement_requested" || row.stage === "destination_review";
export const isMoving = (row: HandoverRow) => row.stage === "moving" || row.stage === "handover_ready";

export function groupOf(row: HandoverRow, now: Instant, cutoff: Instant): HandoverGroupId {
  if (isActNow(row, now)) return "act";
  if (isFlaggedUrgent(row, now)) return "urg";
  if (isDueBy(row, now, cutoff)) return "due";
  return stageGroupOf(row);
}

/** The group a row's stage alone puts it in, before Act now, Flagged urgent and Due by lift it out. */
export function stageGroupOf(row: HandoverRow): HandoverGroupId {
  if (isStoppedAwaitingRelease(row)) return "rel";
  if (row.destinationStatus === "accepted" && isWaitingForBed(row)) return "acc";
  if (isWaitingForBed(row)) return "bed";
  if (row.stage === "accepted_awaiting_bed" || row.stage === "pulled") return "acc";
  return "mov";
}

export function handoverGroups(cutoff: Instant, now: Instant, face: LegalClockFace = "screen") {
  return [
    { id: "act", title: "Act now", why: "On the act-now alerts" },
    { id: "urg", title: "Flagged urgent", why: "Flagged urgent by a person, not on the act-now alerts" },
    {
      id: "due",
      title: `Due by ${holdClock(cutoff, now, face)}`,
      why: "Bed pulls and typed form times before then",
    },
    {
      id: "rel",
      title: "Transport stopped, release pulled bed",
      why: "Movement stopped after collection; the bed is still pulled",
    },
    { id: "bed", title: "Finding a ward", why: "Referred, or a ward is reviewing" },
    { id: "acc", title: "Accepted, awaiting move", why: "Ward accepted; check the bed and transport status" },
    { id: "mov", title: "Moving", why: "Transport accepted or collected" },
  ] as const satisfies readonly { id: HandoverGroupId; title: string; why: string }[];
}

/* ------------------------------------------------------------------ text */

export function legalShort(row: HandoverRow): string {
  if (row.formCode) return `Form ${row.formCode}${row.formEnded ? " ended" : ""}`;
  if (row.legalStatus === "Referred for psychiatric examination") return "Referred";
  return row.legalStatus;
}

export function legalLong(row: HandoverRow): string {
  return row.formCode ? `${row.legalStatus}, Form ${row.formCode}${row.formEnded ? " ended" : ""}` : row.legalStatus;
}

/** The recorded observation level, with the urgent flag first when set: "Flagged urgent, General, hourly". */
export function obsLong(row: HandoverRow): string {
  const level = observationSummary(row.movement.observation);
  return row.obs === "Urgent" ? `Flagged urgent, ${level}` : level;
}

/** The separate Obs column preserves the recorded level, interval/ratio and urgent flag. */
export function obsShort(row: HandoverRow): string {
  return obsLong(row);
}

/** The wards asked that still owe an answer (D-677). */
function wardsStillOwing(row: HandoverRow): HandoverRow["asked"] {
  return row.asked.filter((ward) => ward.waitlisted !== true);
}

/** "on the wait list at Bentley Adult", "on 2 wait lists", or null when no ward's wait list stands. */
function waitListText(row: HandoverRow): string | null {
  const listed = row.asked.filter((ward) => ward.waitlisted === true);
  if (listed.length === 0) return null;
  return listed.length === 1 ? `on the wait list at ${listed[0]!.name}` : `on ${listed.length} wait lists`;
}

export function destinationText(row: HandoverRow): string {
  if (row.to) return row.to.name;
  if (row.destinationStatus === "accepted" || row.stage === "accepted_awaiting_bed")
    return "Accepted, destination not available";
  if (row.destinationStatus === "awaiting_answer") return "Awaiting a destination decision";
  if (row.destinationStatus === "unavailable") return "Destination status not available";
  if (row.destinationStatus === "withdrawn") return "Destination request withdrawn";
  if (row.destinationStatus === "none_found") return "No destination found";
  const owing = wardsStillOwing(row);
  const listed = waitListText(row);
  if (owing.length === 1) return [`${owing[0]!.name} reviewing`, listed].filter(Boolean).join(", ");
  if (owing.length > 1) return [`${owing.length} wards reviewing`, listed].filter(Boolean).join(", ");
  if (listed) return `On ${listed.slice("on ".length)}`;
  if (row.declines.length) return `${row.declines.length} declined, none asked`;
  return "No ward yet";
}

/** A time on the reader's clock face: am/pm on screen, 24-hour on a printed sheet (D-254). */
function holdClock(at: Instant, now: Instant, face: LegalClockFace): string {
  return face === "sheet" ? formatClock24WithDay(at, now) : formatInstantWithDay(at, now);
}

/** Short due text for the table: whichever comes first of a bed hold and a typed form time. */
export function dueShort(
  row: HandoverRow,
  now: Instant,
  dayZero?: Date,
  face: LegalClockFace = "screen",
): string | null {
  const collected = isCollected(row);
  const hold = collected ? null : bedHold(row.pullExpiresAt, now);
  if (hold !== null && (row.formDueAt === undefined || hold.expiresAt <= row.formDueAt)) {
    return hold.state === "lapsed" ? hold.label : `Pull ends ${holdClock(hold.expiresAt, now, face)}`;
  }
  if (row.formDueAt !== undefined)
    return `${row.formCode ?? "Form"} ${typedTimePhrase(row.formDueAt, now, dayZero, face)}`;
  // AR-1: a delivered journey is still `moving` until the ward confirms, but is no longer in transit.
  if (collected && deliveredAwaitingWard(row.movement)) return movementStatusLabel(row.movement);
  if (collected && divertedAwaitingRelease(row.movement)) return "Diverted";
  return collected ? "In transit" : null;
}

/**
 * The Due cell in two parts: the time or length on its own line, which is never cut, and what it is
 * ("Pull over by", "Pull ends", "1A ends"), which may truncate (device audit 11 Oct 2026).
 */
export function dueParts(
  row: HandoverRow,
  now: Instant,
  dayZero?: Date,
  thresholds?: DueSoonThresholds,
  face: LegalClockFace = "screen",
): { when: string; what: string; atRisk?: boolean } | null {
  const collected = isCollected(row);
  if (
    !collected &&
    row.pullExpiresAt !== undefined &&
    (row.formDueAt === undefined || row.pullExpiresAt <= row.formDueAt)
  ) {
    // Audit A4-3: the one bed-hold rule. The Settings act-now warning or less left carries the amber
    // at-risk dot (not Act now); audit L3, D-210 (Josh, 14 Nov 2026).
    // A pull time that is not a real instant (NaN, Infinity) yields no hold; fall through to the form.
    const hold = bedHold(row.pullExpiresAt, now, thresholds);
    if (hold !== null) {
      if (hold.state === "lapsed") {
        return { when: durMinutes(hold.minutes), what: "Pull expired" };
      }
      return {
        when: holdClock(hold.expiresAt, now, face),
        ...(hold.state === "at-risk" ? { what: "Pull ends soon", atRisk: true } : { what: "Pull ends" }),
      };
    }
  }
  if (row.formDueAt !== undefined)
    return {
      when: typedClock(row.formDueAt, now, dayZero, face),
      what: `${row.formCode ?? "Form"} ${isTimePassed(row.formDueAt, now) ? "ended" : "ends"}`,
    };
  // AR-1: the delivered wording, split as movementStatusLabel reads it.
  if (collected && deliveredAwaitingWard(row.movement)) return { when: "Arrived", what: "Ward to check in" };
  if (collected && divertedAwaitingRelease(row.movement)) return { when: "Diverted", what: "Bed to release" };
  return collected ? { when: "In transit", what: "Collected" } : null;
}

/** Long due text for the panel: the bed hold and the typed form time, both when both are held. */
export function dueLong(
  row: HandoverRow,
  now: Instant,
  dayZero?: Date,
  face: LegalClockFace = "screen",
): string | null {
  const parts: string[] = [];
  const hold = shownBedHold(row, now);
  if (hold) {
    parts.push(
      hold.state === "lapsed" ? hold.label : `Pull ends ${holdClock(hold.expiresAt, now, face)}, ${hold.short}`,
    );
  }
  if (row.formDueAt !== undefined) {
    parts.push(
      `Form ${row.formCode} ${typedTimePhrase(row.formDueAt, now, dayZero, face)}` +
        (isTimePassed(row.formDueAt, now) ? `. ${RECORDED_END_TIME_PASSED.replace(/\.$/u, "")}` : ""),
    );
  }
  return parts.length ? parts.join(". ") : null;
}

/** PJ-16: booked, not collected, never accepted, and either late or past the time to accept (feature 25). */
export function transportNotAccepted(row: HandoverRow, now: Instant): boolean {
  const job = row.movement.transport;
  if (!job || job.acceptedAt !== undefined || job.collectedAt !== undefined) return false;
  return transportDelay(row.movement, now) !== null;
}

/**
 * PJ-16 (D-221): the shared late arrival rule and the officer's "not accepted", said ahead of the
 * step, so a move that failed overnight never reads as an ordinary one. Empty when neither holds.
 */
function transportTrouble(row: HandoverRow, now: Instant, face: LegalClockFace): string {
  const timing = arrivalTiming(row.movement, now);
  const parts = [
    ...(timing.state === "late" ? [`late arrival, expected ${holdClock(timing.eta, now, face)}`] : []),
    ...(transportNotAccepted(row, now) ? ["transport not accepted"] : []),
  ];
  const words = parts.join(", ");
  return words === "" ? "" : `${words[0]!.toUpperCase()}${words.slice(1)}. `;
}

/**
 * R2-7-08: recording an escalation tells nobody, so the handover names who was chosen and says the
 * call is still owed (`ESCALATION_RECORDED_ONLY`, in one line).
 */
function escalationWords(row: HandoverRow): string {
  const contact = row.movement.escalation?.contact;
  const to = contact ? ` to ${escalationContactLabel(contact)}` : "";
  return `Escalation${to} recorded only, someone still needs to ring`;
}

/** The one next step each journey is waiting on, from its stage and the times it holds. */
export function nextStep(
  row: HandoverRow,
  now: Instant,
  cutoff: Instant,
  readyBeds: (unitId: string) => number,
  face: LegalClockFace = "screen",
): { text: string; tone: HandoverTone } {
  const tone: HandoverTone = isActOrUrgent(row, now) ? "act" : isDueBy(row, now, cutoff) ? "due" : "calm";
  let text: string;
  const hold = shownBedHold(row, now);
  if (isStoppedAwaitingRelease(row)) {
    text = `Transport stopped. Release the pulled bed at ${row.to?.name ?? "the ward"}`;
  } else if (deliveredAwaitingWard(row.movement)) {
    text = `Confirm ward arrival at ${row.to?.name ?? "the ward"}`;
  } else if (row.stage === "pulled") {
    text =
      hold?.state === "lapsed"
        ? `${hold.label}. ${hold.nextStep}`
        : hold
          ? `Move by ${holdClock(hold.expiresAt, now, face)}, ${hold.short}`
          : "Move to the pulled bed";
  } else if (divertedAwaitingRelease(row.movement)) {
    text = `Transport diverted. Review the bed at ${row.to?.name ?? "the ward"}`;
  } else if (row.stage === "moving") {
    text =
      row.transport?.leg === "Diverted"
        ? `Release the bed pulled at ${row.to?.name ?? "the ward"}`
        : row.transport?.leg === "Collected"
          ? `Check in at ${row.to?.name ?? "the ward"}`
          : `Confirm collection for ${row.to?.name ?? "the ward"}`;
  } else if (row.stage === "handover_ready") {
    text = `Send to ${row.to?.name ?? "the ward"}`;
  } else if (row.stage === "accepted_awaiting_bed") {
    const ready = row.to ? readyBeds(row.to.unitId) : 0;
    text =
      ready > 0
        ? `Pull the bed, ${row.to!.name} shows ${ready} ready${(row.acceptedAtWard ?? 0) > 1 ? `, ${row.acceptedAtWard} people accepted` : ""}`
        : `Wait for a bed at ${row.to?.name ?? "the ward"}`;
  } else if (row.destinationStatus === "accepted") {
    text = "Accepted, await destination details";
  } else if (row.destinationStatus === "awaiting_answer" || row.destinationStatus === "unavailable") {
    text = "Await destination status";
  } else if (wardsStillOwing(row).length) {
    const owing = wardsStillOwing(row);
    text = owing.length === 1 ? `Chase ${owing[0]!.name} for a decision` : `Chase ${owing.length} wards for a decision`;
  } else if (row.asked.length) {
    // D-677: every ward still asked has answered with its wait list, so the next step is to ask more.
    text = `Wait-listed by ${row.asked.length} ${row.asked.length === 1 ? "ward" : "wards"}. Ask more wards`;
  } else if (row.declines.length) {
    // REG-59 (D-675): the Movements rule. Every ward asked declined, so escalate, never "ask another".
    text = row.escalated
      ? `${escalationWords(row)}. ${row.declines.length} declined`
      : `Escalate, ${row.declines.length} declined`;
  } else if (row.noEligibleWard) {
    text = row.escalated ? `No ward suits. ${escalationWords(row)}` : "Record escalation";
  } else {
    text = row.escalated ? `Ask a ward. ${escalationWords(row)}` : "Ask a ward";
  }
  text = `${transportTrouble(row, now, face)}${text}`;
  // Master stress test D1a-E-2 (14 Nov 2026): a recorded legal mismatch leads the step, so "Pull the
  // bed" is never read without it. Words only; the step itself is unchanged (D-16).
  if (hasCurrentLegalMismatch(row.movement)) text = `${LEGAL_MISMATCH_WARNING} ${text}`;
  if (isTimePassed(row.formDueAt, now)) text = `${RECORDED_END_TIME_PASSED} ${text}`;
  return { text, tone };
}

/** FE-66 (D-651): "Ward rang" shows wherever the ward's answer does. */
function acceptedByWords(row: HandoverRow, ward: string): string {
  return withWardRang(`Accepted by ${ward}`, acceptedByPhone(row.movement));
}

function backgroundLine(row: HandoverRow, now: Instant, face: LegalClockFace): string {
  if (row.declines.length) {
    const last = row.declines[row.declines.length - 1]!;
    return `${row.declines.length} declined, last ${last.name} ${holdClock(last.at, now, face)}${row.escalated ? ", escalation recorded only" : ""}`;
  }
  if (row.to) return withWardRang(`Accepted by ${row.to.name}`, row.wardRang);
  if (row.destinationStatus && row.destinationStatus !== "not_requested") return destinationText(row);
  if (row.asked.length) {
    const owing = wardsStillOwing(row);
    const asked = owing.length ? `asked ${owing.map((ward) => ward.name).join(", ")}` : null;
    const text = [asked, waitListText(row)].filter(Boolean).join(", ");
    return `${text[0]!.toUpperCase()}${text.slice(1)}${row.escalated ? ", escalation recorded only" : ""}`;
  }
  return row.escalated ? escalationWords(row) : "No ward yet";
}

/**
 * Audit A4-26: the Situation from the journey's latest state, never the bare stage label, which
 * went stale ("Ward reviewing" with every ward declined, "Bed pulled" after the pull expired).
 */
/** Current phase for every screen, copy and configured print consumer. */
export function handoverStatusLabel(row: HandoverRow): string {
  if (isStoppedAwaitingRelease(row)) return "Transport stopped, release pulled bed";
  return row.movement.stage === undefined ? STAGE_LABEL[row.stage] : movementStatusLabel(row.movement);
}

/** " since <ED arrival>", or ", ED arrival time not recorded" when none is recorded (item 2c). */
function sinceArrival(row: HandoverRow, now: Instant, face: LegalClockFace): string {
  const start = edWaitStart(row);
  return start === undefined ? `, ${ED_ARRIVAL_NOT_RECORDED}` : ` since ${holdClock(start, now, face)}`;
}

export function situationState(row: HandoverRow, now: Instant, face: LegalClockFace = "screen"): string {
  const to = row.to?.name ?? "the ward";
  if (isStoppedAwaitingRelease(row)) return `Transport stopped, bed pulled at ${to} awaiting release`;
  if (deliveredAwaitingWard(row.movement)) return movementStatusLabel(row.movement);
  const diversion = divertedAwaitingRelease(row.movement) ? row.movement.transport?.diversion : undefined;
  if (diversion) return `Diverted, not going to ${to}. ${newDestinationLine(diversion)}`;
  if (row.stage === "pulled") return pulledBedText(to, row.pullExpiresAt, now, face);
  if (row.stage === "placement_requested" || row.stage === "destination_review") return destinationText(row);
  if (row.stage === "accepted_awaiting_bed") return `${acceptedByWords(row, to)}, awaiting a bed`;
  if (row.stage === "moving")
    return row.transport?.leg === "Collected" ? `Collected, on the way to ${to}` : `Awaiting collection for ${to}`;
  if (row.stage === "handover_ready") return `Ready to send to ${to}`;
  return STAGE_LABEL[row.stage];
}

/**
 * Audit r1 item 3 (wording for Josh's sign-off): the Assessment names the recorded risk flags and
 * high-acuity mark in neutral words, never a derived score.
 */
export function riskWords(row: HandoverRow): string {
  const acuity = row.highAcuity ? ", high acuity nursing" : "";
  if (row.riskFlags === undefined) return `${acuity}, risk flags not recorded`;
  // Clinical sitting 26 Dec 2026, Q2: the same words as the patient page and the TV.
  if (row.riskFlags.length === 0) return `${acuity}, risks: ${riskFlagsWords([], row.noKnownRisks)}`;
  return `${acuity}, risk flags ${row.riskFlags.map(riskFlagLabel).join(", ")}`;
}

/** Audit A4-26: the Recommendation is the owner and the one next step, from the same rule as the sheet. */
function recommendationLine(
  row: HandoverRow,
  now: Instant,
  readyBeds: (unitId: string) => number,
  face: LegalClockFace,
): string {
  return `${row.ownerShort}: ${nextStep(row, now, now, readyBeds, face).text}`;
}

export type IsbarLine = { key: "I" | "S" | "B" | "A" | "R"; label: string; text: string };

export function isbarLines(
  row: HandoverRow,
  now: Instant,
  readyBeds: (unitId: string) => number = () => 0,
  dayZero?: Date,
  face: LegalClockFace = "screen",
): IsbarLine[] {
  const form =
    row.formCode && row.formEnded
      ? `, Form ${row.formCode} ended`
      : row.formCode && row.formDueAt !== undefined
        ? `, Form ${row.formCode} ${typedTimePhrase(row.formDueAt, now, dayZero, face)}`
        : row.formCode
          ? `, Form ${row.formCode}, no end time recorded`
          : "";
  return [
    { key: "I", label: "Identify", text: `${row.umrn}, ${legalLong(row)}` },
    {
      key: "S",
      label: "Situation",
      text: `${row.edShort}${sinceArrival(row, now, face)}, ${situationState(row, now, face)}`,
    },
    { key: "B", label: "Background", text: backgroundLine(row, now, face) },
    { key: "A", label: "Assessment", text: `${obsLong(row)}${riskWords(row)}${form}` },
    { key: "R", label: "Recommendation", text: recommendationLine(row, now, readyBeds, face) },
  ];
}

export function isbarText(
  row: HandoverRow,
  now: Instant,
  readyBeds: (unitId: string) => number = () => 0,
  dayZero?: Date,
): string {
  return [
    "Synthetic demonstration · Not approved for clinical use",
    `${row.name} ${row.umrn}`,
    // D-262: a copied sheet keeps the 24-hour clock, as print does.
    ...isbarLines(row, now, readyBeds, dayZero, "sheet").map((line) => `${line.label}: ${line.text}`),
  ].join("\n");
}

/* ------------------------------------------------------------------ highlight, sort, group */

export type HandoverPill = "act" | "urg" | "due" | "bed" | "mov" | "new";
export type HandoverChip = "spec" | "form" | "dec" | "day" | "mine" | "esc";

export const HANDOVER_CHIPS: {
  id: HandoverChip;
  label: string;
  test: (row: HandoverRow, now: Instant, role?: WardChromeRole) => boolean;
}[] = [
  { id: "spec", label: "Constant obs", test: (row) => isConstantObservation(row.movement.observation) },
  { id: "form", label: "Form recorded", test: (row) => row.formCode !== undefined },
  { id: "dec", label: "Declined", test: (row) => row.declines.length > 0 },
  { id: "day", label: "Over a day", test: (row, now) => edWaitPast(row, now, MINUTES_PER_DAY) },
  { id: "mine", label: "Mine", test: (row, _now, role = "coordinator") => inboxOwnerRoles(row.owner).includes(role) },
  { id: "esc", label: "Escalated", test: (row) => row.escalated },
];

export function pillTest(pill: HandoverPill, row: HandoverRow, now: Instant, cutoff: Instant, newSince: Instant) {
  switch (pill) {
    case "act":
      return groupOf(row, now, cutoff) === "act";
    case "urg":
      return groupOf(row, now, cutoff) === "urg";
    case "due":
      return groupOf(row, now, cutoff) === "due";
    // Waiting and Moving name their meeting group, so a highlight, its count and the group heading
    // agree (device audit 11 Oct 2026: hero 40 and 13 against groups 39 and 9).
    case "bed":
      return groupOf(row, now, cutoff) === "bed";
    case "mov":
      return groupOf(row, now, cutoff) === "mov";
    case "new":
      return (row.requestedAt ?? row.openedAt) >= newSince;
  }
}

export type HandoverSort = "wait" | "tier" | "due";
export type HandoverGrouping = "meet" | "ed" | "ward" | "owner" | "none";

/** Item 2c: where a row sorts by wait; an unknown ED arrival sorts from the request time. */
function waitSortKey(row: HandoverRow): Instant {
  return edWaitStart(row) ?? requestMadeAt(row);
}

export function sortRows(rows: HandoverRow[], sort: HandoverSort): HandoverRow[] {
  const dueKey = (row: HandoverRow) =>
    Math.min(row.pullExpiresAt ?? Number.MAX_SAFE_INTEGER, row.formDueAt ?? Number.MAX_SAFE_INTEGER);
  const compare: Record<HandoverSort, (a: HandoverRow, b: HandoverRow) => number> = {
    // Item 2c: an unknown ED arrival sorts from when the request was made, never last.
    // REG-18: people already on their way sort after those still in an ED.
    wait: (a, b) => leftEdLast(a.movement, b.movement) || waitSortKey(a) - waitSortKey(b) || byRecordOrder(a, b),
    // D-562 item 10: no referral time recorded goes to the top of its tier, so it is not missed.
    tier: (a, b) =>
      a.tier - b.tier ||
      Number(b.referralTimeNotRecorded ?? false) - Number(a.referralTimeNotRecorded ?? false) ||
      a.openedAt - b.openedAt ||
      byRecordOrder(a, b),
    due: (a, b) => dueKey(a) - dueKey(b) || a.openedAt - b.openedAt || byRecordOrder(a, b),
  };
  const sorted = [...rows].sort(compare[sort]);
  if (sort !== "tier") return sorted;
  return sorted.map((row) => (row.referralTimeNotRecorded ? { ...row, markNoReferralTime: true as const } : row));
}

/** `sheetTitle` is the title on paper or in a copy, where it names a time (24-hour, D-254). */
export type RowGroup = {
  id: string;
  title: string;
  sheetTitle?: string;
  why: string;
  tone?: HandoverGroupId;
  rows: HandoverRow[];
};

export function groupRows(
  rows: HandoverRow[],
  grouping: HandoverGrouping,
  sort: HandoverSort,
  { now, cutoff, thresholds }: { now: Instant; cutoff: Instant; thresholds?: DueSoonThresholds },
): RowGroup[] {
  if (grouping === "none") return [{ id: "all", title: "All open", why: "", rows: sortRows(rows, sort) }];
  if (grouping === "meet") {
    // REG-14: a pull about to run out leads the Due by group; each part keeps the chosen order.
    const pullEndsSoon = (row: HandoverRow) =>
      !isCollected(row) && bedHold(row.pullExpiresAt, now, thresholds)?.state === "at-risk";
    const sheetTitles = handoverGroups(cutoff, now, "sheet").map((group) => group.title);
    return handoverGroups(cutoff, now).map((group, index) => {
      const sorted = sortRows(
        rows.filter((row) => groupOf(row, now, cutoff) === group.id),
        sort,
      );
      return {
        id: group.id,
        title: group.title,
        sheetTitle: sheetTitles[index],
        why: group.why,
        tone: group.id,
        rows:
          group.id === "due" ? [...sorted.filter(pullEndsSoon), ...sorted.filter((row) => !pullEndsSoon(row))] : sorted,
      };
    });
  }
  const key = (row: HandoverRow) =>
    grouping === "ed" ? row.edShort : grouping === "ward" ? (row.to?.name ?? "No ward yet") : row.ownerShort;
  const keys = [...new Set(rows.map(key))].sort((a, b) => a.localeCompare(b));
  return keys.map((value) => ({
    id: `g-${value}`,
    title: value,
    why: "",
    rows: sortRows(
      rows.filter((row) => key(row) === value),
      sort,
    ),
  }));
}

/* ------------------------------------------------------------------ wards */

export type HandoverWard = {
  unit: Unit;
  id: string;
  name: string;
  service: HealthService | "Not recorded";
  beds: number;
  occupied: number;
  empty: number;
  ready: number;
  /** Free beds still being made ready: not counted in ready (D-179 item 8), but may still be pulled. */
  pendingPreparation: number;
  confirmedAt: Instant;
  staleAfter: number;
  held: number;
  longStays: number;
  pastEdd: number;
  outToday: number;
  holds: number;
};

export function toHandoverWard(
  unit: Unit,
  admissions: Admission[],
  now: Instant,
  bedReleases: BedRelease[] = [],
  holds: readonly ReservationReferral[] = [],
): HandoverWard {
  const here = admissions.filter((admission) => admission.unitId === unit.id && bedIsOccupied(admission));
  return {
    unit,
    id: unit.id,
    name: unit.name,
    service: unitHealthService(unit) ?? "Not recorded",
    beds: unit.beds,
    occupied: here.length,
    empty: unit.empty.value,
    // Audit 6 (Josh, 20 Oct 2026): the one ready figure, leaving out beds pulled for an incoming patient.
    ready: readyBedsNow(unit, admissions, bedReleases, holds),
    pendingPreparation: bedsPendingPreparationToOffer(unit, bedReleases),
    // REG-42: the bed count every other screen dates, not the physical empty count beside it.
    confirmedAt: unit.allocatable.confirmedAt,
    staleAfter: CLINICAL_VALUES.bedCountFresh.value,
    // Audit 24-4 NA2-03: the Pulled box Capacity and Home print, never closed beds.
    held: bedStates(unit, admissions, bedReleases, [], holds).pulled,
    longStays: here.filter((admission) => (daysInBed(admission, now) ?? 0) >= CLINICAL_VALUES.longStayPrompt.value)
      .length,
    pastEdd: here.filter((admission) => admission.expectedDischargeAt !== null && admission.expectedDischargeAt < now)
      .length,
    outToday: here.filter(
      (admission) =>
        admission.expectedDischargeAt !== null &&
        admission.expectedDischargeAt >= now &&
        // D-338 item 3: "today" runs 7:00 am to 7:00 am, as All wards counts it.
        workingDayOf(admission.expectedDischargeAt) === workingDayOf(now),
    ).length,
    holds: here.filter((admission) => admission.blockReason !== null).length,
  };
}

/**
 * D-126 (Josh, 10 Nov 2026): handover lists wards by health service, each service's wards A to Z by
 * name, never most ready beds first. Desktop and phone handover both read this, so they match.
 */
export function wardsByService<W extends Pick<HandoverWard, "name" | "service">>(
  wards: readonly W[],
): { service: W["service"]; wards: W[] }[] {
  const services = [...new Set(wards.map((ward) => ward.service))];
  return services.map((service) => ({
    service,
    wards: wards.filter((ward) => ward.service === service).sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export const wardIsStale = (ward: HandoverWard, now: Instant) => !(now - ward.confirmedAt <= ward.staleAfter);

export type HeldDischarge = {
  admission: Admission;
  name: string;
  umrn: string;
  ward: string;
  days: number | null;
  reason: string;
};

export function heldDischarges(
  admissions: Admission[],
  wards: HandoverWard[],
  patients: Patient[],
  referrals: Referral[],
  now: Instant,
): HeldDischarge[] {
  const byId = new Map(wards.map((ward) => [ward.id, ward]));
  return admissions
    .filter((admission) => bedIsOccupied(admission) && admission.blockReason !== null && byId.has(admission.unitId))
    .map((admission) => {
      const identity = resolveSubjectPatient(admission, { patients, referrals });
      return {
        admission,
        name: identity.formalName,
        umrn: identity.umrn,
        ward: byId.get(admission.unitId)!.name,
        days: daysInBed(admission, now),
        reason: admission.blockReason ?? "",
      };
    })
    .sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
}

/* ------------------------------------------------------------------ copy summary */

export function summaryText(
  groups: RowGroup[],
  scopeLabel: string,
  shiftLabel: string,
  takenAt: Instant,
  now: Instant,
  zone: ClockZoneLabel,
  dayZero?: Date,
  /** Q7 (26 Dec 2026): one line for each person under "Needs watching", which opens the sheet. */
  watching: readonly string[] = [],
): string {
  const lines = [
    `Handover sheet, ${scopeLabel}, ${shiftLabel}`,
    `Taken ${formatClock24WithDay(takenAt, now)} ${zone}. Synthetic data.`,
  ];
  if (watching.length > 0) {
    lines.push("", `Needs watching (${watching.length})`, ...watching.map((line) => `- ${line}`));
  }
  for (const group of groups) {
    if (group.rows.length === 0) continue;
    lines.push("", `${group.sheetTitle ?? group.title} (${group.rows.length})`);
    for (const row of group.rows) {
      // D-254: the handover sheet text is a printed or exported copy, so its legal times are 24-hour.
      const due = dueLong(row, now, dayZero, "sheet");
      lines.push(
        `- ${row.name} ${row.umrn}, T${row.tier}, ${row.edShort}, ${edWaitWords(row.movement, now, durMinutes, (minutes) => `waiting ${durMinutes(minutes)}`)}, ${handoverStatusLabel(
          row,
        )}, ${row.ownerShort}${due ? `, ${due}` : ""}`,
      );
    }
  }
  return lines.join("\n");
}
