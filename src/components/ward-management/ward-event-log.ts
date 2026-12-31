import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import { readLateReason } from "@/components/ward-management/ward-entered-late";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";

/**
 * Event log, step 1 (25 Sept 2026): an in-memory record of every event dispatched in this browser
 * session — its type, role, time, whether the engine accepted it, and the ids it touches. Nothing
 * else: typed free text (reasons, notes, names) is deliberately NOT copied, and the log is never
 * written to storage. `acceptedEventsForHistory` shapes it for the history selectors.
 */
export type EventLogEntry = {
  /** Monotonic within a scenario, so consumers can track entries across retention trims. */
  sequence: number;
  type: WardFlowEvent["type"];
  role: WardFlowRole | undefined;
  now: Instant | undefined;
  /** False when the engine refused the event (a rejection was recorded). */
  accepted: boolean;
  movementId?: string;
  admissionId?: string;
  // No patientId: archived D-14 keeps the patient link out of everything but its allowlisted readers.
  referralId?: string;
  unitId?: string;
  actingUnitId?: string;
  bedId?: string;
  releaseId?: string;
  /** The booking a planned-admission event acts on (stream D). An id, never the initials. */
  plannedAdmissionId?: string;
  /** D-72: the seclusion or restraint episode an end names; the chronology finds its stay. */
  episodeId?: string;
  /**
   * H1 (D-210 (Josh, 14 Nov 2026), ruling 1): a step that waited (offline, or for Retry) and was
   * recorded at the time the person acted (`now`): the board minute it reached the server. History
   * says "entered offline, sent 10:45".
   */
  sentAt?: Instant;
  /** D-339 item 3: the typed real time of a step entered late after an outage (`ward-entered-late.ts`). */
  happenedAt?: Instant;
  /** Q12 (26 Dec 2026): the listed reason, when it was entered more than 24 hours late. */
  lateReason?: LateEntryReason;
};

/** Matches the provider: keep the newest entries and advance sequence past dropped ones. */
const MAX_SHARED_EVENT_LOG_ENTRIES = 1000;

export function appendSharedCommandLog(
  previous: readonly EventLogEntry[] = [],
  event: WardFlowEvent,
  accepted: boolean,
  offlineNote: unknown,
): EventLogEntry[] {
  const logged = {
    ...eventLogEntryFor(event, accepted),
    ...enteredOfflineLog(accepted ? offlineNote : undefined),
    sequence: (previous.at(-1)?.sequence ?? -1) + 1,
  };
  return [...previous.slice(-(MAX_SHARED_EVENT_LOG_ENTRIES - 1)), logged];
}

/** History's note on a step that waited: "entered offline, sent 10:45". */
export function enteredOfflineNote(sentAt: Instant, now: Instant): string {
  return `entered offline, sent ${formatInstantWithDay(sentAt, now)}`;
}

/** The server's note on an accepted save that waited, as the log entry's `now` and `sentAt`. */
export function enteredOfflineLog(note: unknown): { now: Instant; sentAt: Instant } | Record<string, never> {
  if (!note || typeof note !== "object") return {};
  const { actedAt, sentAt } = note as { actedAt?: unknown; sentAt?: unknown };
  return Number.isSafeInteger(actedAt) && Number.isSafeInteger(sentAt) && (sentAt as number) > (actedAt as number)
    ? { now: actedAt as number, sentAt: sentAt as number }
    : {};
}

const ID_FIELDS = [
  "movementId",
  "admissionId",
  "referralId",
  "unitId",
  "actingUnitId",
  "bedId",
  "releaseId",
  "plannedAdmissionId",
  "episodeId",
] as const;

export function eventLogEntryFor(event: WardFlowEvent, accepted: boolean): EventLogEntry {
  const role = "role" in event && typeof event.role === "string" ? (event.role as WardFlowRole) : undefined;
  const now = "now" in event && typeof event.now === "number" ? event.now : undefined;
  const entry: EventLogEntry = {
    sequence: 0,
    type: event.type,
    role,
    now,
    accepted,
  };
  for (const field of ID_FIELDS) {
    if (field in event) {
      const value = Reflect.get(event, field);
      if (typeof value === "string" && value.length > 0) entry[field] = value;
    }
  }
  // D-339 item 3: a step entered late keeps its typed real time, so history can mark it.
  const happenedAt = Reflect.get(event, "happenedAt");
  if (typeof happenedAt === "number" && Number.isSafeInteger(happenedAt)) entry.happenedAt = happenedAt;
  const lateReason = readLateReason(event);
  if (lateReason !== null) entry.lateReason = lateReason;
  // Observation commands name their record inside a closed target, not at the top level.
  if (event.type === "RECORD_OBSERVATION_LEVEL" && event.target && typeof event.target === "object") {
    if (event.target.kind === "movement" && typeof event.target.movementId === "string")
      entry.movementId = event.target.movementId;
    else if (event.target.kind === "admission" && typeof event.target.admissionId === "string")
      entry.admissionId = event.target.admissionId;
    if (typeof event.target.actingUnitId === "string") entry.actingUnitId = event.target.actingUnitId;
  }
  return entry;
}

/**
 * The ACCEPTED entries, as the log records them (ids only, no typed payload), for the history selectors. A refused
 * event changed nothing, so it is not history. Reasons read as "Not recorded", because no free text
 * is kept.
 */
export function acceptedEventsForHistory(log: readonly EventLogEntry[]): EventLogEntry[] {
  return log.filter((entry) => entry.accepted);
}
