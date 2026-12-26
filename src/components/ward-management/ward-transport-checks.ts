/**
 * Transport checks (audit fixes, 13 Oct 2026). Pure reads of the movement record, shared by the
 * patient page, the transport officer page and the engine, so each surface reads one rule.
 *
 * Nothing here blocks a step. A check that is not met is shown as a warning, and a person who goes
 * ahead records which checks were open and a coded reason (`TransportException`).
 */
import { CLINICAL_VALUES } from "./ward-clinical-values";
import {
  cadNumberProblem,
  cadNumberToFollow,
  providerNeedsCadNumber,
} from "@/components/ward-management/ward-cad-number";
import {
  minuteOfDay as boardMinuteOfDay,
  minuteOfDayFromClockText,
  MINUTES_PER_DAY,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { legalFormNowWords } from "@/components/ward-management/legal-forms/legal-form-progression";
import { isNotVoluntary } from "@/components/ward-management/ward-legal-meaning";
import { originSiteCode } from "@/components/ward-management/ward-movement-origin";
import {
  legalNowTransportStatus,
  packRequirement,
  TRANSPORT_ORDER_PATTERN,
  TRANSPORT_PAPERWORK_STATUS_WORDS,
  transportOrderMissing,
  transportOrderEndedWords,
  transportOrderOnFile,
  transportOrderSightedWords,
  uploadedTransportOrderUnsighted,
} from "@/components/ward-management/ward-transport-paperwork";
import {
  TRANSPORT_EXCEPTION_GAPS,
  TRANSPORT_EXCEPTION_REASONS,
  type EscortType,
  type Movement,
  type MovementUploadedForm,
  type TransportException,
  type TransportExceptionGap,
  type TransportExceptionReason,
  type TransportLegalStatus,
  type TransportProvider,
  type Unit,
} from "@/components/ward-management/ward-model";
import {
  arrivalGaps,
  fitToTravelGaps,
  type FitToTravelClearance,
} from "@/components/ward-management/ward-arrival-gaps";

export { arrivalGaps, fitToTravelGaps, type FitToTravelClearance };

/** The paperwork rule's reads, kept importable from here (`ward-transport-paperwork.ts`). */
export { legalNowTransportStatus, packRequirement };

export const TRANSPORT_EXCEPTION_GAP_LABELS: Record<TransportExceptionGap, string> = {
  legal_status_differs: "Transport status differs from Legal now",
  // D-170 item 5: no form number. D-189 item 8(b): the paperwork table is not signed, so the check
  // says so (`ward-transport-paperwork.ts`).
  transport_order_missing: `Transport or transfer order not uploaded · ${TRANSPORT_PAPERWORK_STATUS_WORDS}`,
  fit_to_travel_missing: "Fit to travel not recorded",
  // D-205: clearance recorded as not cleared is its own line, never "not recorded".
  fit_to_travel_not_cleared: "Fit to travel: not cleared",
};

/** D-211 (Josh, 14 Nov 2026): not medically cleared stops the transfer; no reason lets it go on. */
export const TRANSFER_PAUSED_TEXT = "Onward transfer is paused until re-clearance.";

/** The step an exception was recorded at, in words: one label per step, never "Booked" for all. */
export const TRANSPORT_EXCEPTION_STEP_LABELS: Record<TransportException["step"], string> = {
  booked: "Booked",
  handover_ready: "Ready to move",
  collected: "Collected",
  arrived: "Arrived",
};

export const TRANSPORT_EXCEPTION_REASON_LABELS: Record<TransportExceptionReason, string> = {
  paper_sighted: "Paper copy sighted",
  treating_team_confirmed: "Confirmed with the treating team",
  urgent_to_follow: "Urgent move, record to follow",
};

/**
 * Legal now in words for the booking form: the status and the form, from the one current legal
 * position (1.1, K1): the form as recorded, or "Form 3B ended" once a person records its end.
 */
export function legalNowText(movement: Pick<Movement, "legalStatus" | "legalForm">): string {
  if (movement.legalStatus === undefined) return "Legal status not recorded";
  const form = legalFormNowWords(movement);
  return form ? `${movement.legalStatus}, ${form}` : movement.legalStatus;
}

/** True when a booked transport status disagrees with Legal now. */
export function transportStatusClashes(
  movement: Pick<Movement, "legalStatus">,
  status: TransportLegalStatus | undefined,
): boolean {
  const inForce = legalNowTransportStatus(movement);
  return status !== undefined && inForce !== undefined && status !== inForce;
}

/* ------------------------------------------------------------------ forms pack */

export type PackSlotKey = "legal" | "order" | "risk";

export const PACK_SLOT_PATTERN: Record<PackSlotKey, RegExp> = {
  // Josh, 4 Dec 2026: Form 3B and 6A also fill "Referral or order"; 4C does not (it is a transport order).
  legal: /\bForm\s*(1A|1B|3B|3D|6A)\b/i,
  // The one order matcher (D-186 item 6): Form 4A or 4C, from the paperwork rule.
  order: TRANSPORT_ORDER_PATTERN,
  risk: /\brisk assessment\b/i,
};

/** The latest recorded form that fills a slot, if any. */
export function packForm(
  movement: Pick<Movement, "uploadedForms">,
  key: PackSlotKey,
): MovementUploadedForm | undefined {
  const forms = movement.uploadedForms ?? [];
  for (let index = forms.length - 1; index >= 0; index -= 1) {
    if (PACK_SLOT_PATTERN[key].test(forms[index]!.formName)) return forms[index];
  }
  return undefined;
}

/**
 * Item 118 (Josh, 19 Dec 2026, D-491): what a booked job still lacks, read from what is already
 * recorded, in this order: the transport order (the one paperwork rule), the CAD number (a dispatched
 * job still "CAD to follow") and the risk form (the forms pack's risk slot, when the pack is needed).
 * Empty when nothing is missing. Words only: no ticks, no rating, never a block.
 */
export function stillMissingForBooking(
  movement: TransportPaperworkRecord & Pick<Movement, "uploadedForms" | "transport">,
  units: TransportSiteUnits,
): string[] {
  const missing: string[] = [];
  if (transportOrderGap(movement, units)) missing.push("transport order");
  if (cadNumberToFollow(movement.transport)) missing.push("CAD number");
  if (packRequirement(movement) !== "not_required" && packForm(movement, "risk") === undefined)
    missing.push("risk form");
  return missing;
}

/** "Still missing for this booking: transport order, CAD number, risk form.", or undefined when complete. */
export function stillMissingLine(missing: readonly string[]): string | undefined {
  return missing.length === 0 ? undefined : `Still missing for this booking: ${missing.join(", ")}.`;
}

/* ------------------------------------------------------------------ bed hold and ETA */

/** The bed hold's end when the quoted ETA falls after it, so the booker can extend or rebook. */
export function holdEndsBeforeEta(
  movement: Pick<Movement, "pullExpiresAt">,
  etaAt: Instant | undefined,
): Instant | undefined {
  const holdEnd = movement.pullExpiresAt;
  if (holdEnd === undefined || etaAt === undefined) return undefined;
  return etaAt > holdEnd ? holdEnd : undefined;
}

/**
 * FE-32: what to do about a pull that ends before the ETA. A desk that may extend a pull is told to;
 * one that may not (`EVENT_ROLE.EXTEND_PULL`) is told who can.
 */
export function extendOrRebookWords(canExtend: boolean): string {
  return canExtend ? "Extend the pull or rebook." : "Ask the ward or bed coordinator to extend the pull, or rebook.";
}

/** A long quoted ETA needs a check with the provider, without refusing the booking. */
export function quotedEtaNeedsReview(etaAt: Instant | undefined, now: Instant): boolean {
  return (
    etaAt !== undefined &&
    Number.isFinite(etaAt) &&
    Number.isFinite(now) &&
    etaAt - now > CLINICAL_VALUES.quotedEtaReview.value
  );
}

/* ------------------------------------------------------------------ collection */

/** The fields the paperwork rule reads from a movement: status, booking, forms and both sites. */
export type TransportPaperworkRecord = Pick<
  Movement,
  "legalStatus" | "transport" | "legalForm" | "uploadedForms" | "originEdId" | "originCommunity" | "acceptedUnitId"
> &
  Partial<Pick<Movement, "referredUnitIds">>;

/** The live wards a caller holds (`state.units`), read for a destination's site. */
export type TransportSiteUnits = readonly Pick<Unit, "id" | "siteCode">[];

/**
 * Both ends of a move as site codes: the origin's, and the accepted (else first referred) ward's,
 * read from the caller's live `units` (never the frozen fixture). A ward not in them leaves the
 * destination unknown, and the paperwork rule then asks for the order.
 */
export function movementTransportSiteCodes(
  movement: TransportPaperworkRecord,
  units: TransportSiteUnits,
): {
  origin: string | undefined;
  destination: string | undefined;
} {
  const destinationId = movement.acceptedUnitId ?? movement.referredUnitIds?.[0];
  return {
    origin: originSiteCode(movement),
    destination: destinationId === undefined ? undefined : units.find((unit) => unit.id === destinationId)?.siteCode,
  };
}

/** The paperwork rule for this movement: an order is needed and none is recorded or uploaded. */
export function transportOrderGap(movement: TransportPaperworkRecord, units: TransportSiteUnits): boolean {
  const sites = movementTransportSiteCodes(movement, units);
  return transportOrderMissing(movement, sites.origin, sites.destination);
}

/**
 * The order fact a crew reads (Movements check-in drawer): the same one rule as the collection
 * check, so a person who passes it never reads "Not recorded" here (review R3, D-189 item 8(b)).
 */
export function transportOrderFactWords(
  movement: TransportPaperworkRecord,
  units: TransportSiteUnits,
  now?: Instant,
  dayZero?: Date,
): string {
  const onFile = transportOrderOnFile(movement);
  // H-31 (Josh, 5 Dec 2026): a sighted upload says who sighted it and when, in place of "Recorded".
  const sighted = onFile && now !== undefined ? transportOrderSightedWords(movement, now) : undefined;
  // D-392 (Josh, 6 Dec 2026): an uploaded order nobody has sighted still passes, and says so.
  const unsighted = onFile && !sighted && uploadedTransportOrderUnsighted(movement);
  const value = transportOrderGap(movement, units)
    ? "Not recorded"
    : onFile
      ? (sighted ?? (unsighted ? "Uploaded, not sighted" : "Recorded"))
      : "Not needed";
  // D-332 item 8: a recorded order whose typed end time has passed says so, information only.
  const ended = onFile && now !== undefined ? transportOrderEndedWords(movement, now, dayZero) : undefined;
  return ended
    ? `${value} · ${ended} · ${TRANSPORT_PAPERWORK_STATUS_WORDS}`
    : `${value} · ${TRANSPORT_PAPERWORK_STATUS_WORDS}`;
}

/**
 * The checks still open when the patient is collected: the transport or transfer order, from the
 * one paperwork rule (A4-11, D-186 item 6), and fit to travel (S-2). Each is a warning with a
 * recorded reason.
 */
export function collectionGaps(
  movement: TransportPaperworkRecord & Pick<Movement, "medicalClearance">,
  units: TransportSiteUnits,
): TransportExceptionGap[] {
  const gaps: TransportExceptionGap[] = [];
  if (transportOrderGap(movement, units)) gaps.push("transport_order_missing");
  gaps.push(...fitToTravelGaps(movement.medicalClearance));
  return gaps;
}

/**
 * D-187 item 10 (Q31): fit to travel at booking and at Mark ready to move. Without medical
 * clearance recorded the screen asks for a reason every time; neither step is blocked, and the
 * engine accepts the press without one (D-189 item 9(e)).
 */

/**
 * The checks open at Mark ready to move: fit to travel, for a journey with a live transport job.
 * A journey with no transport job is asked at arrival instead (`arrivalGaps`), so it is not asked
 * twice, and the reason is kept on the job it describes.
 */
export function handoverReadyGaps(
  movement: Pick<Movement, "transport" | "medicalClearance">,
  clearance: FitToTravelClearance = movement.medicalClearance,
): TransportExceptionGap[] {
  if (movement.transport === undefined || movement.transport.cancelledAt !== undefined) return [];
  return fitToTravelGaps(clearance);
}

/**
 * The engine's check of a submitted exception: known gaps, at least one, and a known reason.
 * Returns the record to store, or the refusal reason.
 */
export function transportExceptionRecord(
  input: { gaps: unknown; reason: unknown },
  at: Instant,
  by: WardFlowRole,
  step: TransportException["step"],
): TransportException | string {
  const gaps = input.gaps;
  if (
    !Array.isArray(gaps) ||
    gaps.length === 0 ||
    !gaps.every((gap) => (TRANSPORT_EXCEPTION_GAPS as readonly unknown[]).includes(gap))
  )
    return "exception gaps must be chosen from TRANSPORT_EXCEPTION_GAPS";
  if (!(TRANSPORT_EXCEPTION_REASONS as readonly unknown[]).includes(input.reason))
    return "exception reason must be chosen from TRANSPORT_EXCEPTION_REASONS";
  return {
    at,
    by,
    step,
    gaps: [...new Set(gaps as TransportExceptionGap[])],
    reason: input.reason as TransportExceptionReason,
  };
}

/** One line per recorded exception, for the job and the movement: "Collected 10:42: ... Reason". */
export function transportExceptionText(exception: TransportException): string {
  const gaps = exception.gaps.map((gap) => TRANSPORT_EXCEPTION_GAP_LABELS[gap]).join("; ");
  return `${gaps}. ${TRANSPORT_EXCEPTION_REASON_LABELS[exception.reason]}`;
}

/* ------------------------------------------------------------------------------------------- *
 * Transport booking answers, shared by the ED, community and out-of-area booking popups.
 * ------------------------------------------------------------------------------------------- */

/**
 * `HH:MM`, or digits only ("0930", the iPhone number pad has no ":"), to minutes since midnight.
 * Refuses rather than guesses: a blank or malformed time returns `undefined`, never a made-up value.
 */
export function minutesFromTimeInput(value: string): number | undefined {
  return minuteOfDayFromClockText(value);
}

/**
 * A typed `HH:MM` plus "today" or "tomorrow" (owner's third ruling, 2026-09-17: a time read off a
 * phone call, not a date picker) as an `Instant`, finding "today" by rounding `now` down to its day.
 * `undefined` when the time cannot be read or no day is chosen.
 */
export function instantFromEstimatedTimeInputs(
  timeValue: string,
  day: "today" | "tomorrow" | undefined,
  now: Instant,
): number | undefined {
  const minuteOfDay = minutesFromTimeInput(timeValue);
  // No day chosen yet (Josh, 31 Oct 2026: the booking form starts with neither Today nor Tomorrow).
  if (minuteOfDay === undefined || day === undefined) return undefined;
  const startOfToday = Math.floor(now / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  return startOfToday + (day === "tomorrow" ? MINUTES_PER_DAY : 0) + minuteOfDay;
}

/**
 * Item 44 (30 Nov 2026 rulings): the booking works the day out from the typed time. A time still to
 * come today is today, and nothing is asked; a time that has already passed today (or this minute)
 * asks Today or Tomorrow, with nothing chosen (Josh, 31 Oct 2026, kept for that case). Returns the
 * day the booking uses, or `undefined` while it is still to be chosen.
 */
export function transportBookingDay(
  draft: Pick<TransportBookingAnswers, "estimatedTime" | "estimatedDay">,
  now: Instant,
): "today" | "tomorrow" | undefined {
  return transportDayIsWorkedOut(draft.estimatedTime, now) ? "today" : draft.estimatedDay;
}

/** Item 44: whether the typed time is still to come today, so the day needs no question. */
export function transportDayIsWorkedOut(timeValue: string, now: Instant): boolean {
  const minute = minutesFromTimeInput(timeValue);
  return minute !== undefined && minute > boardMinuteOfDay(now);
}

/**
 * The patient page's free-text arrival estimate. Up to three digits is minutes from now ("45",
 * "~45m", "+30", "45 min"). Anything else is a clock time read by the same rule as every other
 * time box on the site, with "tomorrow" and "AWST" allowed around it ("0930", "9:30 tomorrow").
 * Returns undefined rather than guessing.
 */
export function instantFromEtaText(value: string, now: Instant): number | undefined {
  const clean = value.trim();
  if (!clean) return undefined;
  const relative = /^[~+]?\s*(\d{1,3})\s*(?:m|min|mins|minutes)?$/i.exec(clean);
  if (relative) return now + Number(relative[1]);
  const day = /tomorrow/i.test(clean) ? "tomorrow" : "today";
  const clockText = clean
    .replace(/\s*tomorrow\s*/i, " ")
    .replace(/\s*AWST\s*/i, " ")
    .trim();
  return instantFromEstimatedTimeInputs(clockText, day, now);
}

/** The answers a transport booking popup collects. `undefined` and `""` mean not yet answered. */
export type TransportBookingAnswers = {
  provider: TransportProvider | undefined;
  escortRequired: boolean | undefined;
  /** Item 14: who escorts when `escortRequired` is true. The picker sets both together. */
  escortType?: EscortType;
  cadNumber: string;
  transportLegalStatus: TransportLegalStatus | undefined;
  estimatedTime: string;
  /**
   * Josh, 31 Oct 2026 (yes): the booking form starts with nothing chosen, so neither Today nor
   * Tomorrow is ticked until the person picks one. `undefined` is a missing answer.
   */
  estimatedDay?: "today" | "tomorrow";
};

/** Answers before anything is chosen. Re-applied on every open, so one patient's answers never reach the next. */
export const BLANK_TRANSPORT_BOOKING: TransportBookingAnswers = {
  provider: undefined,
  escortRequired: undefined,
  cadNumber: "",
  transportLegalStatus: undefined,
  estimatedTime: "",
  // Neither Today nor Tomorrow until the person picks one (Josh, 31 Oct 2026).
  estimatedDay: undefined,
};

/** What each unanswered booking question asks, in the order the popups show them. */
const TRANSPORT_ANSWER_ASKS = {
  provider: "choose who is collecting the patient",
  time: "enter the estimated arrival",
  day: "choose today or tomorrow",
  escort: "answer the escort question",
  legalStatus: "state whether the transport is voluntary or involuntary",
} as const;

export type TransportAnswer = keyof typeof TRANSPORT_ANSWER_ASKS;

/**
 * Whether a booking with this draft's chosen provider will show "CAD to follow" if saved now: a
 * dispatched service with no number typed. A warning beside the box, never a missing answer.
 */
export function transportCadToFollow(draft: Pick<TransportBookingAnswers, "provider" | "cadNumber">): boolean {
  return draft.provider !== undefined && providerNeedsCadNumber(draft.provider) && draft.cadNumber.trim().length === 0;
}

/**
 * The booking questions still unanswered, in the popup's order. Blocker mock-up (Josh approved 26
 * Oct 2026): the ED popup names them and moves to the first. The CAD number is not one of them:
 * a blank books as "CAD to follow" (Josh, 27 Oct 2026), and a typed number the rule refuses is a
 * wrong answer, not a missing one.
 */
export function transportAnswersMissing(draft: TransportBookingAnswers, now: Instant): TransportAnswer[] {
  const missing: TransportAnswer[] = [];
  if (draft.provider === undefined) missing.push("provider");
  // Form rule (design audit W32, Josh's card 3, 5 Nov 2026): a blank estimated time warns
  // (`transportAnswerWarnings`). A typed time must still be readable and have its day (Josh, 31 Oct
  // 2026), so a half-given time is a wrong answer and still blocks.
  if (draft.estimatedTime.trim()) {
    if (instantFromEstimatedTimeInputs(draft.estimatedTime, draft.estimatedDay ?? "today", now) === undefined)
      missing.push("time");
    // Item 44: asked only when a readable typed time has already passed today.
    else if (transportBookingDay(draft, now) === undefined) missing.push("day");
  }
  if (draft.escortRequired === undefined) missing.push("escort");
  if (draft.transportLegalStatus === undefined) missing.push("legalStatus");
  return missing;
}

/** What the ward path says when an involuntary ward-to-ward move has no escort answer yet (37c). */
export const ESCORT_NOT_ANSWERED = "Escort not answered";

/**
 * 37c (Josh, 5 Dec 2026): a ward-to-ward move (it has a sending stay) of a person who is not
 * voluntary, with no escort answer yet: no live booking, or one with no answer recorded. A warning
 * only. Booking and the move are never blocked by it, and an answer of "None" counts as answered.
 */
export function escortNotAnsweredOnWardMove(
  movement: Pick<Movement, "sourceAdmissionId" | "legalStatus" | "transport">,
): boolean {
  if (movement.sourceAdmissionId === undefined || !isNotVoluntary(movement.legalStatus)) return false;
  const job = movement.transport;
  if (job === undefined || job.cancelledAt !== undefined) return true;
  return (job.escortRequired as boolean | undefined) === undefined;
}

/** W32: what a booking is logged without, as warnings. Booking still goes ahead. */
export function transportAnswerWarnings(draft: TransportBookingAnswers): string[] {
  return draft.estimatedTime.trim() ? [] : ["estimated arrival"];
}

/**
 * Why the booking confirm control is unavailable, or `undefined` when every answer is in. Owner's
 * third ruling, 2026-09-17: the CAD number, legal status and time are read off the phone call and
 * none is filled in for the person booking.
 */
export function transportAnswersBlockedReason(draft: TransportBookingAnswers, now: Instant): string | undefined {
  const missing = transportAnswersMissing(draft, now).map((answer) => TRANSPORT_ANSWER_ASKS[answer]);
  const cadProblem = draft.cadNumber.trim().length > 0 ? cadNumberProblem(draft.cadNumber) : undefined;
  // A typed CAD number the rule refuses is a wrong answer, not a missing one, so it gets its own
  // sentence rather than the list of answers still to give.
  const refused = cadProblem !== undefined ? cadNumberSentence(cadProblem) : "";
  if (missing.length === 0) return refused || undefined;
  const unanswered = `Before booking, ${missing.join(", ")}.`;
  return refused ? `${refused} ${unanswered}` : unanswered;
}

/** The CAD rule's reason as a sentence for a form, e.g. "The CAD number looks like a placeholder, ...". */
export function cadNumberSentence(problem: string): string {
  return `${problem.charAt(0).toUpperCase()}${problem.slice(1)}.`;
}
