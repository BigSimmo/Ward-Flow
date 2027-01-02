"use client";

import { useState } from "react";

import type { Admission } from "./ward-admissions";
import { formatInstantWithDay, type Instant } from "./ward-clock";
import type { EventLogEntry } from "./ward-event-log";
import { WARD_FLOW_ROLE_LABELS } from "./ward-flow-roles";
import { currentLegalPosition } from "./ward-legal-form-progression";
import type { BedRelease, LeaveBed, Movement } from "./ward-model";

/**
 * R2-11-2 (Josh, 26 Dec 2026): "You see what a colleague saved before replacing it." When what is
 * recorded changes while a form is open, the form says what is now there, when and by which role
 * (never a name), and its save button reads Replace.
 */
export type RecordedEntry = { value: string; by?: string | null; at?: Instant | null };

export const REPLACE_LABEL = "Replace";

/**
 * The entry a colleague saved since this form opened, or null. `formKey` names the open form (null
 * while closed). `null` for `entry` is nothing recorded, which can itself be the change.
 */
export function useColleagueEntry(formKey: string | null, entry: RecordedEntry | null): RecordedEntry | null {
  const mark = entry ? `${entry.value}|${entry.at ?? ""}|${entry.by ?? ""}` : "";
  const [opened, setOpened] = useState({ formKey, mark });
  if (opened.formKey !== formKey) {
    setOpened({ formKey, mark });
    return null;
  }
  return formKey === null || opened.mark === mark ? null : (entry ?? { value: "nothing" });
}

/** "Now recorded: Fri 1 Jan, 10:00. Ward, 10:42." */
export function ColleagueEntryLine({ entry, now }: { entry: RecordedEntry | null; now: Instant }) {
  if (!entry) return null;
  const who = [entry.by, entry.at == null ? null : formatInstantWithDay(entry.at, now)].filter(Boolean).join(", ");
  return (
    <p role="status" data-testid="ward-now-recorded">
      Now recorded: {entry.value}.{who ? ` ${who}.` : null}
    </p>
  );
}

/** A stay's expected discharge. Leave that has started or ended counts as a change (R2-11-5). */
export function dischargeDateEntry(
  stay: Pick<Admission, "id" | "expectedDischargeAt" | "dischargeDateSetAt" | "dischargeDateSetBy"> | undefined,
  leaveBeds: readonly LeaveBed[],
  now: Instant,
): RecordedEntry | null {
  if (!stay) return null;
  const leave = leaveBeds.find((bed) => bed.admissionId === stay.id);
  const date =
    stay.expectedDischargeAt === null
      ? "no discharge date"
      : `discharge ${formatInstantWithDay(stay.expectedDischargeAt, now)}`;
  return {
    value: leave?.absentWithoutLeave
      ? `${date}, absent since ${formatInstantWithDay(leave.absentWithoutLeave.since, now)}`
      : leave
        ? `${date}, on leave until ${formatInstantWithDay(leave.expectedReturn, now)}`
        : date,
    by: stay.dischargeDateSetBy,
    at: stay.dischargeDateSetAt,
  };
}

/** The hold-up on a stay, or on its own live discharge. */
export function holdUpEntry(
  stay: Pick<Admission, "blockReason" | "stayBlockRecords"> | undefined,
  release?: Pick<BedRelease, "blocker" | "blockedBy" | "blockerRecordedAt">,
): RecordedEntry | null {
  if (release?.blocker) return { value: release.blocker, by: release.blockedBy, at: release.blockerRecordedAt };
  if (!stay?.blockReason) return null;
  const last = stay.stayBlockRecords?.at(-1);
  return last?.blocker === stay.blockReason
    ? { value: stay.blockReason, by: WARD_FLOW_ROLE_LABELS[last.by], at: last.at }
    : { value: stay.blockReason };
}

/** Who last recorded one of these steps on a journey, from the activity log. */
function lastRecorder(log: readonly EventLogEntry[], movementId: string, types: readonly EventLogEntry["type"][]) {
  const last = log.findLast((step) => step.accepted && step.movementId === movementId && types.includes(step.type));
  return last ? { by: last.role && WARD_FLOW_ROLE_LABELS[last.role], at: last.now } : {};
}

/** The hold-up on a journey. */
export function movementHoldUpEntry(
  movement: Movement | undefined,
  log: readonly EventLogEntry[],
): RecordedEntry | null {
  const value = movement?.blocker.trim();
  return movement && value ? { value, ...lastRecorder(log, movement.id, ["RECORD_MOVEMENT_BLOCKER"]) } : null;
}

/** The legal form on a journey, with the time written on it as typed. */
export function legalFormEntry(
  movement: Movement | undefined,
  log: readonly EventLogEntry[],
  now: Instant,
): RecordedEntry | null {
  const { formWords } = currentLegalPosition(movement);
  if (!movement || !formWords) return null;
  const written = movement.formedAt === undefined ? "" : `, written ${formatInstantWithDay(movement.formedAt, now)}`;
  return {
    value: `${formWords}${written}`,
    ...lastRecorder(log, movement.id, ["RECORD_LEGAL_FORM_WRITTEN", "RECORD_LEGAL_FORM_CODE"]),
  };
}
