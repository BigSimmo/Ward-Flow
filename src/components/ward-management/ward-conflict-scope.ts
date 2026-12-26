/**
 * P058: after a "changed first" refusal (HTTP 409) only the queued actions on the same record are
 * cancelled; queued actions on other records still go through. The message names the record type
 * and the desk only, never a patient identifier (Josh, Oct 27 2026).
 */
import type { Instant } from "./ward-clock";
import type { EventLogEntry } from "./ward-event-log";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";

const CONFLICT_RECORD_TYPES = ["bed", "stay", "movement", "referral", "alert", "discharge"] as const;
export type ConflictRecordType = (typeof CONFLICT_RECORD_TYPES)[number] | "record";

/** The record an action changes, most specific id first. `null` when it names none. */
const RECORD_FIELDS = [
  "movementId",
  "referralId",
  "alertId",
  "plannedAdmissionId",
  "admissionId",
  "releaseId",
  "leaveBedId",
  "patientId",
  "noticeId",
  "reviewId",
  "unitId",
] as const;

function conflictRecordKey(event: WardFlowEvent): string | null {
  const fields = event as unknown as Record<string, unknown>;
  for (const field of RECORD_FIELDS) {
    const value = fields[field];
    if (typeof value === "string" && value) return `${field}:${value}`;
  }
  return null;
}

/**
 * A queued action is on the conflicting record when it names the same one, or either names none.
 * `exact` (a workflow 422): only an action naming the same record counts. A refused action that
 * names no record stops nothing else, because the server checks each queued save on its own.
 */
export function sameConflictRecord(conflicting: WardFlowEvent, queued: WardFlowEvent, exact = false): boolean {
  const a = conflictRecordKey(conflicting);
  const b = conflictRecordKey(queued);
  return exact ? a !== null && a === b : a === null || b === null || a === b;
}

/** The record type the server named, or "record". */
function conflictRecordType(value: unknown): ConflictRecordType {
  const type = (value as { recordType?: unknown } | null)?.recordType;
  return (CONFLICT_RECORD_TYPES as readonly unknown[]).includes(type) ? (type as ConflictRecordType) : "record";
}

/** The other desk's role label, or "Another desk". Only a short label of words is kept. */
function conflictDesk(value: unknown): string {
  const desk = (value as { desk?: unknown } | null)?.desk;
  return typeof desk === "string" && /^[A-Za-z][A-Za-z ]{0,39}$/u.test(desk.trim()) ? desk.trim() : "Another desk";
}

/** The server named the record type of a "changed first" refusal (P058 servers only). */
const namedConflict = (value: unknown): boolean =>
  (value as { code?: unknown } | null)?.code === "stale" &&
  typeof (value as { recordType?: unknown } | null)?.recordType === "string";

type ClashSnapshot = {
  revision: number;
  now: Instant;
  payload: { state: WardFlowState };
};
/** This desk's own view: what it was looking at, and its own saves. */
type ClashView = { eventLog?: readonly EventLogEntry[]; snapshot: ClashSnapshot | null };
type ClashCommand = { event: WardFlowEvent; expectedRevision: number };
const BOARDS_REMEMBERED = 100;

/**
 * The board's message for a refused action (P1, Josh, 26 Dec 2026): who changed the record, when and
 * what, and the action that was not saved. Each board this tab saw keeps its last History number, so
 * only a line written after the board the person acted on can be named. When none shows, it says
 * "Another desk" and gives no time.
 */
export class ClashText {
  private seen: { revision: number; sequence: number }[] = [];
  /** Call for every board this tab takes on. */
  note({ revision, payload }: Omit<ClashSnapshot, "now">) {
    const kept = this.seen.filter((board) => board.revision < revision);
    this.seen = [...kept, { revision, sequence: payload.state.auditSequence }].slice(-BOARDS_REMEMBERED);
  }
  /** `offline`: the save waited offline (audit M10). */
  async for(value: unknown, command: ClashCommand, { eventLog = [], snapshot: held }: ClashView, offline = false) {
    const type = conflictRecordType(value);
    const generic = `${conflictDesk(value)} changed this ${type} while you were ${offline ? "offline" : "looking"}.`;
    const next = "Check the latest details, then try again.";
    try {
      const words = await import("./ward-conflict-words");
      const snapshot = (value as { snapshot?: ClashSnapshot } | null)?.snapshot;
      const since = this.seen.findLast((each) => each.revision <= command.expectedRevision)?.sequence;
      const who = words.whoChangedText(snapshot?.payload.state, type, command.event, since, eventLog, snapshot?.now);
      const moved = words.movedValuesText(held?.payload.state, snapshot?.payload.state, command.event, snapshot?.now);
      return `${who ?? generic} ${moved ? `${moved} ` : ""}${words.notSavedText(command.event)}`;
    } catch {
      return `${generic} Your action was not applied. ${next}`;
    }
  }
}

/** The settle message for queued actions on the same record that were not sent. */
export const queuedNotSentText = (count: number, value: unknown): string =>
  `${count} queued action${count === 1 ? "" : "s"} on this ${conflictRecordType(value)} ${count === 1 ? "was" : "were"} not sent. Check the board, then try again.`;

/**
 * P058 review: queued actions that survive a conflict keep the revision they were prepared against,
 * so the board adopted from the refusal never rebases them. Open popups start again from the new board.
 */
export function keepBasis<S extends { revision: number; records: Map<string, number> }>(
  queue: { sheets?: readonly object[] }[] | false,
  seen: WeakMap<object, S>,
  sent: number,
): WeakMap<object, S> {
  const kept = new WeakMap<object, S>();
  for (const queued of queue || []) {
    const noted = (queued.sheets ?? []).filter((sheet) => seen.has(sheet));
    if (!noted.length) queued.sheets = [{}];
    for (const sheet of noted.length ? noted : queued.sheets!)
      kept.set(sheet, seen.get(sheet) ?? ({ revision: sent, records: new Map() } as S));
  }
  return kept;
}

/**
 * Audit M10: a definite refusal (a named conflict, or the workflow's own 422) stops only the queued
 * saves on its own record; the server still checks each of the others when it goes.
 */
export const definiteRefusal = (status: number, value: { code?: unknown } | null | undefined): boolean =>
  (status === 409 && namedConflict(value)) || (status === 422 && value?.code !== "role-ended");

/** Audit M10: the board's message line keeps an earlier refusal beside any later note. */
export const joinNotes = (...notes: (string | null)[]): string | null => notes.filter(Boolean).join(" ") || null;
