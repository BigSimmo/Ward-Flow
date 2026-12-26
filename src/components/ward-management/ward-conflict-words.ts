/**
 * What a "changed first" refusal says: who changed the record, when and what, from the History lines
 * the refreshed board already holds (D-222), and which action was not saved. Role, ward and fixed
 * wording only, never a patient or anything typed. Loaded only when a save is refused this way.
 */
import { sharedHistoryLine, type AuditEvent, type AuditSubject } from "./ward-audit";
import { formatInstantWithDay, type Instant } from "./ward-clock";
import type { EventLogEntry } from "./ward-event-log";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import { historyActorLabel, historyLineWording, type HistoryLineDetails } from "./ward-history-lines";

type ClashBoard = Pick<WardFlowState, "auditEvents" | "units" | "worldGeneration">;

const SUBJECT_FIELD = {
  admission: "admissionId",
  movement: "movementId",
  referral: "referralId",
  "bed-release": "releaseId",
  patient: "patientId",
  unit: "unitId",
  alert: "alertId",
} as const satisfies Partial<Record<AuditSubject["kind"], string>>;

/** The record a line is about, as the field and id an action names it by. */
function subjectId(subject: AuditSubject): readonly [string, unknown] | null {
  if (!Object.hasOwn(SUBJECT_FIELD, subject.kind)) return null;
  const field = SUBJECT_FIELD[subject.kind as keyof typeof SUBJECT_FIELD];
  return [field, (subject as unknown as Record<string, unknown>)[field]];
}

const names = (record: object, [field, id]: readonly [string, unknown]) =>
  typeof id === "string" && (record as Record<string, unknown>)[field] === id;

/** The newest accepted change to the action's own record after `since`, leaving out this tab's own saves. */
function changeSince(
  board: ClashBoard,
  event: WardFlowEvent,
  since: number,
  own: readonly EventLogEntry[],
): AuditEvent | null {
  for (let index = board.auditEvents.length - 1; index >= 0; index -= 1) {
    const line = board.auditEvents[index]!;
    if (line.sequence <= since) break;
    const about = subjectId(line.subject);
    if (line.generation !== board.worldGeneration || line.at === null || !about || !names(event, about)) continue;
    const mine = own.some((entry) => entry.accepted && entry.type === line.action && names(entry, about));
    const shared = mine ? null : sharedHistoryLine(line);
    if (shared) return shared;
  }
  return null;
}

/** The action that was not saved, in History's words. */
export const notSavedText = (event: WardFlowEvent): string =>
  `Your action was not saved: ${historyLineWording(event.type)}.`;

/** "Moodjar nurse in charge changed this bed at 10:41 am: Bed numbers updated.", or null when the board does not say. */
export function whoChangedText(
  board: ClashBoard | undefined,
  recordType: string,
  event: WardFlowEvent,
  since: number | undefined,
  own: readonly EventLogEntry[],
  now: Instant | undefined,
): string | null {
  const line = board && since !== undefined ? changeSince(board, event, since, own) : null;
  if (!board || !line || now === undefined) return null;
  const places = { unit: (id: string) => board.units.find((unit) => unit.id === id)?.name };
  const details = line.details as { kind?: unknown; line?: HistoryLineDetails | null };
  const what = historyLineWording(
    line.action as WardFlowEvent["type"],
    details.kind === "history-line" ? details.line : null,
    places,
  );
  return `${historyActorLabel(line.actor, places)} changed this ${recordType} at ${formatInstantWithDay(line.at!, now)}: ${what}.`;
}
