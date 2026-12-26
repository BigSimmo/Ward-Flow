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

type ClashBoard = Pick<
  WardFlowState,
  "auditEvents" | "units" | "worldGeneration" | "leaveBeds" | "bedReleases" | "admissions"
>;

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
  `Your action was not saved: ${historyLineWording(event.type)}. Check the latest details, then try again.`;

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

/** What an action's own record holds that a person can act on: its words, and the value to compare. */
function valuesOf(board: ClashBoard, event: WardFlowEvent, now: Instant): Map<string, string> {
  const ids = event as unknown as Record<string, unknown>;
  const at = (instant: Instant | null | undefined) =>
    instant === null || instant === undefined ? "not recorded" : formatInstantWithDay(instant, now);
  const found = new Map<string, string>();
  const leave = board.leaveBeds.find((bed) => bed.id === ids.leaveBedId || bed.admissionId === ids.admissionId);
  if (leave) found.set("return time", at(leave.expectedReturn));
  const release = board.bedReleases.find((item) => item.id === ids.releaseId);
  if (release) found.set("leaving time", at(release.expectedAt));
  const stay = board.admissions.find((item) => item.id === ids.admissionId);
  if (stay) found.set("expected discharge", at(stay.expectedDischargeAt));
  const unit = board.units.find((item) => item.id === ids.unitId);
  if (unit) found.set("bed count", `${unit.allocatable.value} ready`);
  return found;
}

/**
 * "The return time was 1:42 pm and is now 2:30 pm.", from the board this desk was already looking at
 * and the refreshed one, so it shows nothing the desk could not see. Null when no such value moved.
 */
export function movedValuesText(
  seen: ClashBoard | undefined,
  board: ClashBoard | undefined,
  event: WardFlowEvent,
  now: Instant | undefined,
): string | null {
  if (!seen || !board || now === undefined || seen.worldGeneration !== board.worldGeneration) return null;
  const before = valuesOf(seen, event, now);
  const lines = [...valuesOf(board, event, now)]
    .filter(([label, value]) => before.has(label) && before.get(label) !== value)
    .map(([label, value]) => `The ${label} was ${before.get(label)} and is now ${value}.`);
  return lines.length > 0 ? lines.join(" ") : null;
}
