import type { Instant } from "./ward-clock";
import type { WardFlowRole } from "./ward-flow-roles";
import type { PatientId } from "./ward-patients";

/**
 * Tier 1 item 6 (Josh, 4 Nov 2026: "Go ahead with all recommendations"): Undo by default, for
 * `UNDO_WINDOW_MINUTES`, wherever the engine can restore a step exactly. These three undo events
 * take back the newest of their listed actions on one subject (`UNDO_STEP_ACTIONS`, ward-undo.ts),
 * including any notice the action raised. They live beside `ward-flow-events.ts` so the event union
 * stays under its line cap. Ids and instants only; nothing typed.
 */

/** The stay-level step kinds `UNDO_BED_STEP` files per stay (`STAY_STEP_KIND`, ward-undo.ts). */
export type StayStepKind =
  | "leave-start"
  | "hold-up"
  | "hold-up-chased"
  | "discharge-date"
  | "seclusion-start"
  | "seclusion-end"
  | "weekend-review"
  | "stay-escalation"
  | "clinically-ready";

/**
 * Takes back a bed closed or reopened, a leave started or ended, a hold-up, a discharge date, a
 * seclusion start or end, a weekend discharge review tick or a long stay's escalation.
 */
type UndoBedStepEvent = {
  type: "UNDO_BED_STEP";
  role: WardFlowRole;
  now: Instant;
  /** The record number of the step this Undo is for; a newer step on the same subject refuses it. */
  recordSeq?: number;
  /** A ward undoing its own step names itself. */
  actingUnitId?: string;
  /** A return from leave: the leave bed record it ended. */
  leaveBedId?: string;
  /** A bed closed or reopened: its ward and number. */
  unitId?: string;
  bedNumber?: number;
  /** A stay-level step (leave start, hold-up, discharge date, seclusion start, weekend review, escalation): the stay and the kind (`STAY_STEP_KIND`). */
  admissionId?: string;
  stayStep?: StayStepKind;
  /** Clinical sitting 26 Dec 2026, Q8: a seclusion or restraint end, filed per episode ("seclusion-end"). */
  episodeId?: string;
};

/**
 * Takes back a pulled or held bed released, a transport cancelled, a ward request withdrawn
 * (each on its movement), a planned admission cancelled (on its booking) or a discharge signed off
 * (on its bed release, M37).
 */
type UndoReleaseStepEvent = {
  type: "UNDO_RELEASE_STEP";
  role: WardFlowRole;
  now: Instant;
  /** The record number of the step this Undo is for; a newer step on the same subject refuses it. */
  recordSeq?: number;
  /** A ward undoing its own step names itself. */
  actingUnitId?: string;
  movementId?: string;
  plannedAdmissionId?: string;
  releaseId?: string;
};

/** Takes back a community treatment order recorded or ended, or a record archived in error. */
type UndoPatientRecordEvent = {
  type: "UNDO_PATIENT_RECORD";
  role: WardFlowRole;
  now: Instant;
  /** The record number of the step this Undo is for; a newer step on the same subject refuses it. */
  recordSeq?: number;
  patientId: PatientId;
};

export type Tier1UndoEvent = UndoBedStepEvent | UndoReleaseStepEvent | UndoPatientRecordEvent;
