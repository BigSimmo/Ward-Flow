/*
 * FLOW-15 (D-441 item 4, Josh, 14 Dec 2026, mock-up first): the pure rules behind changing a booked
 * transport's CAD number and ETA in place, and the words the record shows for each change. Kept
 * out of the form so the patient page and the transport officer page share one rule, and tests
 * drive it directly.
 */
import { cadNumberProblem } from "@/components/ward-management/ward-cad-number";
import { formatClockAmPmWithDay } from "@/components/ward-management/ward-clock-am-pm";
import { formatInstant, type Instant } from "@/components/ward-management/ward-clock";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import type { TransportAmendment, TransportJob } from "@/components/ward-management/ward-model-movement-parts";
import {
  cadNumberSentence,
  instantFromEstimatedTimeInputs,
  minutesFromTimeInput,
  transportDayIsWorkedOut,
} from "@/components/ward-management/ward-transport-checks";

/** Whether this desk may change the booking now: a live job that is not yet collected. */
export function bookingCanBeAmended(job: TransportJob | undefined, closed: boolean): boolean {
  return (
    job !== undefined &&
    !closed &&
    job.cancelledAt === undefined &&
    job.arrivedAt === undefined &&
    job.collectedAt === undefined
  );
}

/**
 * The typed ETA as an instant: today when the time is still to come, otherwise tomorrow (the same
 * day rule as the booking form, item 44). `undefined` when blank or unreadable.
 */
export function amendedEtaInstant(typed: string, now: Instant): Instant | undefined {
  if (minutesFromTimeInput(typed.trim()) === undefined) return undefined;
  return instantFromEstimatedTimeInputs(
    typed.trim(),
    transportDayIsWorkedOut(typed.trim(), now) ? "today" : "tomorrow",
    now,
  );
}

export type AmendDraft = { cad: string; eta: string };

/** What the form sends, or why it cannot be sent yet. Blank boxes keep the booked value. */
export function amendSubmission(
  draft: AmendDraft,
  job: Pick<TransportJob, "cadNumber" | "estimatedAt">,
  now: Instant,
): { ok: true; change: { cadNumber?: string; estimatedAt?: Instant } } | { ok: false; reason: string } {
  const change: { cadNumber?: string; estimatedAt?: Instant } = {};
  const cad = draft.cad.trim();
  if (cad !== "") {
    const problem = cadNumberProblem(cad);
    if (problem !== undefined) return { ok: false, reason: cadNumberSentence(problem) };
    if (cad !== job.cadNumber?.trim()) change.cadNumber = cad;
  }
  const eta = draft.eta.trim();
  // The box is prefilled with the booked clock time, so only a changed text is read again: a
  // CAD-only change must not move an overdue or next-day ETA by a day.
  const prefilled = job.estimatedAt === undefined ? "" : formatInstant(job.estimatedAt);
  if (eta !== "" && eta !== prefilled.trim()) {
    const at = amendedEtaInstant(eta, now);
    if (at === undefined) return { ok: false, reason: `${eta} is not a clock time. Type it like 2:40 pm or 14:40.` };
    if (at !== job.estimatedAt) change.estimatedAt = at;
  }
  if (change.cadNumber === undefined && change.estimatedAt === undefined) {
    return { ok: false, reason: "Change the CAD number or the ETA first" };
  }
  return { ok: true, change };
}

/** "CAD number changed from 55120 to 55121", "ETA changed from Mon 2:40 pm to Mon 3:10 pm", newest first. */
export function amendmentLines(
  amendments: readonly TransportAmendment[] | undefined,
  now: Instant,
): { key: string; what: string; when: string }[] {
  const lines: { key: string; what: string; when: string }[] = [];
  for (const [index, amendment] of (amendments ?? []).entries()) {
    const when = `${formatClockAmPmWithDay(amendment.at, now)}, ${WARD_FLOW_ROLE_LABELS[amendment.by] ?? amendment.by}`;
    if (amendment.cadNumber !== undefined) {
      lines.push({
        key: `${index}-cad`,
        what: `CAD number changed from ${amendment.previousCadNumber ?? "none"} to ${amendment.cadNumber}`,
        when,
      });
    }
    if (amendment.estimatedAt !== undefined) {
      lines.push({
        key: `${index}-eta`,
        what:
          amendment.previousEstimatedAt === undefined
            ? `ETA set to ${formatClockAmPmWithDay(amendment.estimatedAt, now)}`
            : `ETA changed from ${formatClockAmPmWithDay(amendment.previousEstimatedAt, now)} to ${formatClockAmPmWithDay(amendment.estimatedAt, now)}`,
        when,
      });
    }
  }
  return lines.reverse();
}
