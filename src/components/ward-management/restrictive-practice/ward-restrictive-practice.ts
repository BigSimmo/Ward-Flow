import { MINUTES_PER_DAY, type Instant } from "../ward-clock";
import { LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES } from "../ward-operational-defaults";
import type { EntryCorrectionReason } from "../ward-clinical-reasons";
import type { WardFlowRole } from "../ward-flow-roles";

/**
 * SECLUSION, RESTRAINT AND INCIDENTS, OPERATIONAL VIEW ONLY (D-72, 21 Oct 2026).
 *
 * What is in use on a ward right now, whether its seclusion room can be used, and which incidents
 * the ward recorded in the last day. Every time is one a person typed, and nothing here computes an
 * order's length, a review time or any other legal limit (R5, D-70). The legal register, with its
 * orders, reviews and examinations, stays in the health service's own system. Fixed lists only, so
 * nothing recorded here is typed text (D-18).
 *
 * Kept on the ward (`Unit.restrictivePractice`), written only by the events in
 * `ward-flow-restrictive-practice-events.ts`.
 */

// The ids only: their labels and the view's helpers are in `restrictive-practice-view.ts`, which only
// the screen loads, so the shared engine every page carries stays small (phone script budget).
export const RESTRICTIVE_PRACTICE_IDS = [
  "seclusion",
  "bodily_restraint_physical",
  "bodily_restraint_mechanical",
] as const;
export type RestrictivePractice = (typeof RESTRICTIVE_PRACTICE_IDS)[number];

export const LATE_POST_DOWNTIME_ENTRY = "late-post-downtime";
export const LATE_POST_DOWNTIME_LABEL = "Late post-downtime entry";
export type RestrictivePracticeLateEntryReason = typeof LATE_POST_DOWNTIME_ENTRY;

export function isLateRestrictivePracticeEntry(at: Instant, now: Instant): boolean {
  return at < now - MINUTES_PER_DAY;
}

/** "late": reason needed. "current": no reason. "boundary": within the tolerance, either is accepted. */
export function restrictivePracticeLateness(at: Instant, now: Instant): "late" | "current" | "boundary" {
  const overBoundary = now - at - MINUTES_PER_DAY;
  if (Math.abs(overBoundary) <= LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES) return "boundary";
  return overBoundary > 0 ? "late" : "current";
}

export const WARD_INCIDENT_CATEGORY_IDS = [
  "aggression_to_staff",
  "aggression_to_patient",
  "self_harm",
  "property_damage",
  "contraband_found",
  "fall",
  "medication",
  "other",
] as const;
export type WardIncidentCategory = (typeof WARD_INCIDENT_CATEGORY_IDS)[number];

export const SECLUSION_ROOM_STATUS_IDS = ["available", "out_of_service"] as const;
export type SeclusionRoomStatus = (typeof SECLUSION_ROOM_STATUS_IDS)[number];

export type RestrictivePracticeEpisode = {
  id: string;
  practice: RestrictivePractice;
  /** The stay on this ward. */
  admissionId: string;
  /** Typed by the person recording it. */
  startedAt: Instant;
  /** Typed by the person recording it. Absent while in use. */
  endedAt?: Instant;
  recordedAt: Instant;
  /** The role label of whoever recorded the start. */
  recordedBy: string;
  lateStartReason?: RestrictivePracticeLateEntryReason;
  lateEndEntry?: { reason: RestrictivePracticeLateEntryReason; recordedAt: Instant };
  /** When the end was entered (5 Dec 2026), so a saved late end can be checked for its reason as the start is. */
  endRecordedAt?: Instant;
  /** Gap list item 9: the finished episode's follow-up tasks marked done. Absent means not yet. */
  followUp?: Partial<Record<RestrictivePracticeFollowUpTask, true>>;
  /** The role label of whoever recorded the end. Absent before 26 Dec 2026. */
  endRecordedBy?: string;
  /** Clinical sitting 26 Dec 2026, Q11: each correction, oldest first, with what the entry said before. */
  corrections?: RestrictivePracticeCorrection<{
    practice: RestrictivePractice;
    startedAt: Instant;
    endedAt?: Instant;
  }>[];
};

/** One correction of a seclusion, restraint or incident entry. Listed reason only, never typed text. */
export type RestrictivePracticeCorrection<Previous> = {
  at: Instant;
  by: WardFlowRole;
  reason: EntryCorrectionReason;
  previous: Previous;
};

/**
 * Gap list item 9 (Josh, 4 Nov 2026): the tasks the OCP Standard for Restrictive Practices 2026
 * measures after an episode ends. Each is a Done or Not yet mark a person sets. No due time is
 * worked out or shown.
 */
export const RESTRICTIVE_PRACTICE_FOLLOW_UP_TASKS = [
  { id: "post_release_exam", label: "Medical examination after release" },
  { id: "sent_to_ocp", label: "Forms sent to the Chief Psychiatrist" },
  { id: "patient_debrief", label: "Debrief offered to the person" },
  { id: "staff_debrief", label: "Staff debrief" },
] as const;
export type RestrictivePracticeFollowUpTask = (typeof RESTRICTIVE_PRACTICE_FOLLOW_UP_TASKS)[number]["id"];
export const RESTRICTIVE_PRACTICE_FOLLOW_UP_TASK_IDS: readonly string[] = RESTRICTIVE_PRACTICE_FOLLOW_UP_TASKS.map(
  (task) => task.id,
);

export type WardIncident = {
  id: string;
  category: WardIncidentCategory;
  /** When it happened, typed. */
  at: Instant;
  recordedAt: Instant;
  recordedBy: string;
  /** Clinical sitting 26 Dec 2026, Q11: each correction, oldest first, with what the entry said before. */
  corrections?: RestrictivePracticeCorrection<{ at: Instant; category: WardIncidentCategory }>[];
};

type SeclusionRoomRecord = {
  status: SeclusionRoomStatus;
  at: Instant;
  by: string;
};

export type WardRestrictivePractice = {
  episodes: RestrictivePracticeEpisode[];
  incidents: WardIncident[];
  seclusionRoom?: SeclusionRoomRecord;
};

export const EMPTY_WARD_RESTRICTIVE_PRACTICE: WardRestrictivePractice = { episodes: [], incidents: [] };

/**
 * Older restrictive-practice entries need a fixed post-downtime reason. Incidents keep their
 * existing one-day window.
 */
export function typedTimeRefusal(
  at: Instant,
  now: Instant,
  after?: Instant,
  lateEntry?: { reason?: RestrictivePracticeLateEntryReason },
): string | null {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return "The time could not be read";
  if (at > now) return "The time cannot be later than now";
  if (after !== undefined && at < after) return "The end time cannot be before the start time";
  // Incidents (no `lateEntry`) keep their strict one-day window; restrictive-practice entries get the
  // boundary tolerance, so a device and a server that disagree by minutes at 24 hours still agree.
  if (!lateEntry) return isLateRestrictivePracticeEntry(at, now) ? "The time must be within the last 24 hours" : null;
  const lateness = restrictivePracticeLateness(at, now);
  if (lateness === "late" && lateEntry.reason !== LATE_POST_DOWNTIME_ENTRY)
    return `Choose ${LATE_POST_DOWNTIME_LABEL} for a time more than ${MINUTES_PER_DAY / 60} hours ago`;
  if (lateness === "current" && lateEntry.reason !== undefined)
    return `${LATE_POST_DOWNTIME_LABEL} applies only to times more than ${MINUTES_PER_DAY / 60} hours ago`;
  return null;
}

export function openEpisodes(record: WardRestrictivePractice | undefined): RestrictivePracticeEpisode[] {
  return (record?.episodes ?? []).filter((episode) => episode.endedAt === undefined);
}

/**
 * Audit S-3 (26 Oct 2026): a stay cannot leave its ward while seclusion or restraint is still
 * recorded as in use for it. Nothing ends an episode for the ward: the end time is the ward's own
 * typed record, so the leaving step is refused until it is recorded.
 */
export function openRestrictivePracticeRefusal(
  record: WardRestrictivePractice | undefined,
  admissionId: string,
): string | undefined {
  const open = openEpisodes(record).filter((episode) => episode.admissionId === admissionId);
  if (open.length === 0) return undefined;
  const what = open.some((episode) => episode.practice === "seclusion") ? "Seclusion" : "Restraint";
  return `${what} is still recorded as in use for this patient. Record when it ended before they leave the ward`;
}

/** The five events that write `Unit.restrictivePractice`, joined into `WardFlowEvent`. */
export type RestrictivePracticeWardFlowEvent =
  | {
      /**
       * D-72, operational view only (21 Oct 2026): seclusion or bodily restraint has started for a
       * stay on this ward. `practice` from `RESTRICTIVE_PRACTICES`, `startedAt` a time a person typed
       * for the episode. Older entries require a fixed post-downtime reason. No legal limit is computed.
       * The ward for itself (`actingUnitId`), its site bed manager or the coordinator.
       */
      type: "RECORD_RESTRICTIVE_PRACTICE_START";
      role: WardFlowRole;
      now: Instant;
      unitId: string;
      actingUnitId?: string;
      admissionId: string;
      practice: RestrictivePractice;
      startedAt: Instant;
      lateEntryReason?: RestrictivePracticeLateEntryReason;
    }
  | {
      /** D-72: the open episode has ended, at a typed time no earlier than its start. */
      type: "RECORD_RESTRICTIVE_PRACTICE_END";
      role: WardFlowRole;
      now: Instant;
      unitId: string;
      actingUnitId?: string;
      episodeId: string;
      endedAt: Instant;
      lateEntryReason?: RestrictivePracticeLateEntryReason;
    }
  | {
      /**
       * D-72: an incident on this ward, from `WARD_INCIDENT_CATEGORIES`, at a typed time. Names no
       * patient; the incident report itself stays in the health service's own system.
       */
      type: "RECORD_WARD_INCIDENT";
      role: WardFlowRole;
      now: Instant;
      unitId: string;
      actingUnitId?: string;
      category: WardIncidentCategory;
      at: Instant;
    }
  | {
      /**
       * Gap list item 9: marks one follow-up task on a finished episode done (`done: true`) or back
       * to not yet. A mark only, never a time or a compliance claim.
       */
      type: "RECORD_RESTRICTIVE_PRACTICE_FOLLOW_UP";
      role: WardFlowRole;
      now: Instant;
      unitId: string;
      actingUnitId?: string;
      episodeId: string;
      task: RestrictivePracticeFollowUpTask;
      done: boolean;
    }
  | {
      /** D-72: whether the ward's seclusion room can be used, from `SECLUSION_ROOM_STATUSES`. */
      type: "SET_SECLUSION_ROOM_STATUS";
      role: WardFlowRole;
      now: Instant;
      unitId: string;
      actingUnitId?: string;
      status: SeclusionRoomStatus;
    };
