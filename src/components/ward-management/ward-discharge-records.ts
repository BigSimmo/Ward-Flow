import type { AuditEvent } from "./ward-audit";
import { ALREADY_LEFT_REASONS, type AlreadyLeftReason } from "./ward-clinical-reasons";
import type { LateEntry } from "./ward-entered-late";
import { admissionBelongsToTeam, communityTeamById } from "./community/community-derivations";
import { endedInWardTransfer, type Admission } from "./ward-admissions";
import { dischargeStillOpen, type DischargeStillOpen } from "./ward-discharge-still-open";
import { stayIsHeldUp } from "./ward-bed-availability";
import { recordedCommunityTransition } from "./ward-care-journey";
import { criteriaEligibility, communityDischargeCriteria, type CriteriaEligibility } from "./ward-discharge-criteria";
import { legalStatusIsDetained } from "./ward-legal-status";
import { isNotVoluntary } from "@/components/ward-management/ward-legal-meaning";
import type { Movement } from "./ward-model";
import { activeCommunityTreatmentOrder, type Patient } from "./ward-patients";
import type { WardFlowState } from "./ward-flow-reducer";

export type WardRecordActor =
  | { role: "coordinator" }
  | { role: "ward"; actingUnitId: string }
  | { role: "community"; actingTeamId?: string }
  // D-80: the site bed manager reads its own site's records. Its site comes from its access scope,
  // which narrows the records it is given and the commands it may send, as for its other actions.
  | { role: "bed_manager" }
  | { role: "ed" | "officer" | "demo" };
export type RecordRead<T> = { status: "allowed"; value: T } | { status: "denied" };
export type DischargeOpenHandle = Readonly<{ generation: number; requestId: number; requestNamespace?: string }>;
export type DischargeIdentity =
  | { kind: "linked"; patient: Pick<Patient, "id" | "givenName" | "familyName" | "umrn"> }
  | { kind: "legacy-anonymous" }
  | { kind: "unresolved-link" };
export type DischargeRecord = Readonly<
  {
    id: string;
    generation: number;
    revision: number;
    admissionId: string;
    unitId: string;
    identity: DischargeIdentity;
    admissionState: Admission["state"];
    /** D-64: whether criteria led discharge may be used, read the same way as the ward's criteria card. */
    criteriaEligibility: CriteriaEligibility;
    /** PJ-11 (D-764): only on the desks that open Discharges (`HOLD_UP_REASON_ROLES`); absent elsewhere. */
    dischargeBarrier?: Admission["dischargeBarrier"];
    /** PJ-11 (D-764): as above; only while the clinically ready record is complete. */
    delayedDischargeReason?: Admission["delayedDischargeReason"];
    /** R2-3-5, R2-3-6: why this recorded discharge stays listed. Absent when nothing is still to do. */
    stillOpen?: DischargeStillOpen;
  } & Pick<
    Admission,
    | "expectedDischargeAt"
    | "dischargeConfirmedAt"
    | "dischargeDateSetAt"
    | "dischargeDateSetBy"
    | "dischargeConfirmedBy"
    | "blockReason"
    | "leftAt"
    | "leavingDestination"
    | "receivingUnitId"
    | "waitingForTransport"
    | "followUp"
    | "careJourney"
    | "dischargeCriteria"
    | "weekendDischargeReviews"
    | "dischargeDateTrail"
    | "dischargeChecks"
    | "followUpReply"
  >
>;

export const safeCounter = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Exact ID and unique subject only; no fallback to names, array position or UMRN. */
export function uniqueRecord<T extends { id: string }>(records: readonly T[], id: unknown): T | undefined {
  if (typeof id !== "string" || !id) return undefined;
  const matches = records.filter((record) => record.id === id);
  return matches.length === 1 ? matches[0] : undefined;
}

export function validRecordActor(actor: unknown): actor is WardRecordActor {
  if (!actor || typeof actor !== "object" || !("role" in actor)) return false;
  const keys = Object.keys(actor).sort();
  if (actor.role === "community" && "actingTeamId" in actor)
    return (
      keys.join() === "actingTeamId,role" &&
      typeof actor.actingTeamId === "string" &&
      !!communityTeamById(actor.actingTeamId)
    );
  if (actor.role === "ward")
    return (
      keys.join() === "actingUnitId,role" &&
      "actingUnitId" in actor &&
      typeof actor.actingUnitId === "string" &&
      actor.actingUnitId.length > 0
    );
  return (
    keys.join() === "role" &&
    ["coordinator", "bed_manager", "ed", "officer", "community", "demo"].includes(String(actor.role))
  );
}

/** Earlier saves retain the authoritative status on the converted booking rather than the stay. */
export function plannedAdmissionLegalStatus(
  state: Partial<Pick<WardFlowState, "plannedAdmissions">>,
  admission: Admission,
): Admission["plannedLegalStatus"] {
  return (
    admission.plannedLegalStatus ??
    state.plannedAdmissions?.find((booking) => booking.state === "arrived" && booking.admissionId === admission.id)
      ?.legalStatus
  );
}

/**
 * Whether the stay's own legal record (its linked movement, else the converted booking) makes it
 * involuntary: anything recorded other than "Voluntary", the named `isNotVoluntary` rule (D-186
 * item 4). No record is not involuntary here; the patient record is checked separately by
 * `patientRecordIsInvoluntary`.
 */
export function stayLegalStatusIsInvoluntary(
  state: Pick<WardFlowState, "movements"> & Partial<Pick<WardFlowState, "plannedAdmissions">>,
  admission: Admission,
  movement: Movement | undefined = dischargeMovement(state, admission),
): boolean {
  const status = movement?.legalStatus ?? plannedAdmissionLegalStatus(state, admission);
  return isNotVoluntary(status);
}

/** Legal-status readers pass the bookings too, so an older converted stay keeps its status (review: CodeRabbit). */
export type LegalStatusRecords = Pick<WardFlowState, "movements" | "patients"> &
  Partial<Pick<WardFlowState, "plannedAdmissions">>;

/** A previous stay must never decide this admission's discharge or transport state. */
export function dischargeMovement(
  state: Pick<WardFlowState, "movements"> & Partial<Pick<WardFlowState, "plannedAdmissions">>,
  admission: Admission,
): Movement | undefined {
  const plannedStatus = plannedAdmissionLegalStatus(state, admission);
  return (
    state.movements.find((movement) => movement.admissionId === admission.id) ??
    state.movements.find(
      (movement) =>
        plannedStatus === undefined &&
        admission.patientId !== null &&
        movement.patientId === admission.patientId &&
        movement.admissionId === undefined &&
        movement.closure === undefined,
    )
  );
}

/** The single legal-status lookup used by the ward card, the command reducer and the Discharges list. */
export function admissionCriteriaEligibility(state: LegalStatusRecords, admission: Admission): CriteriaEligibility {
  const movement = dischargeMovement(state, admission);
  const patient = uniqueRecord(state.patients, admission.patientId);
  return criteriaEligibility(
    patient?.legalStatus,
    movement?.legalStatus ?? plannedAdmissionLegalStatus(state, admission),
    activeCommunityTreatmentOrder(patient) !== undefined,
  );
}

/** Q27e (26 Dec 2026): how a departure may be recorded late, and for someone who has already gone. */
export type DepartureEntry = LateEntry & { alreadyLeftReason?: AlreadyLeftReason; receivingUnitId?: string };

/** MR-24 (26 Dec 2026): a receiving ward goes only with a transfer, names a held ward, and never this one. */
export function receivingWardRefusal(
  units: readonly { id: string }[],
  admission: Pick<Admission, "unitId">,
  event: { leavingDestination: Admission["leavingDestination"]; receivingUnitId?: string },
): string | null {
  if (event.receivingUnitId === undefined) return null;
  if (!endedInWardTransfer(event)) return "A receiving ward is only for a move to another psychiatric ward.";
  return event.receivingUnitId !== admission.unitId && units.some((unit) => unit.id === event.receivingUnitId)
    ? null
    : "Choose a different receiving ward.";
}

/** The reason an involuntary person who has already left is recorded with no paper, when it is a listed one. */
export function readAlreadyLeftReason(value: unknown): AlreadyLeftReason | undefined {
  return ALREADY_LEFT_REASONS.find((reason) => reason === value);
}

/** What the ward is told when an involuntary stay is recorded as leaving without that paper. */
export const INVOLUNTARY_DEPARTURE_REFUSAL =
  "This patient is recorded as involuntary. Record the revocation, Form 5A or Form 5B from the paper before recording that they have left.";

/** Q27e (26 Dec 2026): said when the step is refused, away from the box that records the paper. */
export const INVOLUNTARY_DEPARTURE_NEXT_STEP =
  "Both are on the bed's panel in My ward, under Going to. If they have already left, choose a reason there.";

/**
 * WA Mental Health Act 2014 boundary: an involuntary stay leaves for the community, or against
 * advice, only once a revocation or community treatment order transition is recorded from the
 * paper. `RECORD_LEAVING` refuses without it, and the ward bed drawer asks for it first (WT-02).
 */
export function departureNeedsPaperAuthority(
  state: LegalStatusRecords,
  admission: Admission,
  destination: Admission["leavingDestination"],
): boolean {
  if (destination !== "discharged-to-the-community" && destination !== "left-against-advice") return false;
  const movement = dischargeMovement(state, admission);
  const involuntary =
    legalStatusIsDetained(uniqueRecord(state.patients, admission.patientId)?.legalStatus) ||
    stayLegalStatusIsInvoluntary(state, admission, movement);
  return involuntary && !recordedCommunityTransition(admission, movement?.statusChanges.at(-1)?.at, destination);
}

export function dischargeIdentity(state: WardFlowState, admission: Admission): DischargeIdentity {
  if (admission.patientId === null) return { kind: "legacy-anonymous" };
  const patient = uniqueRecord(state.patients, admission.patientId);
  if (!patient) return { kind: "unresolved-link" };
  const { id, givenName, familyName, umrn } = patient;
  return { kind: "linked", patient: { id, givenName, familyName, umrn } };
}

function readableScope(state: WardFlowState, actor: WardRecordActor, unitId?: string): boolean {
  if (!validRecordActor(actor) || !safeCounter(state.worldGeneration)) return false;
  if (unitId !== undefined && !uniqueRecord(state.units, unitId)) return false;
  if (actor.role === "coordinator" || actor.role === "bed_manager") return true;
  if (actor.role === "community") return !!actor.actingTeamId && !!communityTeamById(actor.actingTeamId);
  return (
    actor.role === "ward" &&
    !!uniqueRecord(state.units, actor.actingUnitId) &&
    (unitId === undefined || unitId === actor.actingUnitId)
  );
}

/**
 * Typed patient specific criteria (D-65) stay with the ward and the coordinator. A community or
 * bed manager reader (D-80) sees each one only as a numbered placeholder, so the count and tick
 * times still match the ward's.
 */
function criteriaFor(
  actor: WardRecordActor,
  record: Admission["dischargeCriteria"],
): DischargeRecord["dischargeCriteria"] {
  if (!record || (actor.role !== "community" && actor.role !== "bed_manager")) return record ?? null;
  return communityDischargeCriteria(record);
}

/**
 * PJ-11 (D-764, Josh, 26 Dec 2026): the desks that open Discharges, and so read the long-stay and
 * ready-delay reasons. A community reader gets neither. Owner and chase-by day are never projected.
 */
const HOLD_UP_REASON_ROLES: ReadonlySet<WardRecordActor["role"]> = new Set(["coordinator", "ward", "bed_manager"]);

function holdUpReasonsFor(
  actor: WardRecordActor,
  admission: Admission,
): Pick<DischargeRecord, "dischargeBarrier" | "delayedDischargeReason"> {
  if (!HOLD_UP_REASON_ROLES.has(actor.role)) return {};
  return {
    dischargeBarrier: admission.dischargeBarrier ?? null,
    delayedDischargeReason: Number.isFinite(admission.clinicallyReadySince ?? Number.NaN)
      ? (admission.delayedDischargeReason ?? null)
      : null,
  };
}

function project(state: WardFlowState, admission: Admission, actor: WardRecordActor): DischargeRecord {
  const identity = dischargeIdentity(state, admission);
  const stillOpen = identity.kind === "linked" ? dischargeStillOpen(admission, state) : undefined;
  return structuredClone({
    id: `discharge-${admission.id}`,
    generation: state.worldGeneration,
    revision: state.dischargeRevisions[admission.id] ?? 0,
    admissionId: admission.id,
    unitId: admission.unitId,
    identity,
    admissionState: admission.state,
    expectedDischargeAt: admission.expectedDischargeAt,
    dischargeConfirmedAt: admission.dischargeConfirmedAt,
    dischargeDateSetAt: admission.dischargeDateSetAt,
    dischargeDateSetBy: admission.dischargeDateSetBy,
    dischargeConfirmedBy: admission.dischargeConfirmedBy,
    blockReason: admission.blockReason,
    ...holdUpReasonsFor(actor, admission),
    leftAt: admission.leftAt,
    leavingDestination: admission.leavingDestination,
    ...(admission.receivingUnitId ? { receivingUnitId: admission.receivingUnitId } : {}),
    // Item 18: left the ward, still on site waiting for transport. A time and a role only.
    ...(admission.waitingForTransport ? { waitingForTransport: admission.waitingForTransport } : {}),
    followUp: admission.followUp,
    careJourney: admission.careJourney,
    weekendDischargeReviews: admission.weekendDischargeReviews,
    // Fixed-list criteria, typed patient specific criteria (D-65) and times. A community reader gets
    // placeholders for the typed ones (criteriaFor).
    dischargeCriteria: criteriaFor(actor, admission.dischargeCriteria),
    criteriaEligibility: admissionCriteriaEligibility(state, admission),
    // Features 6, 37 and 13 (9 Nov 2026): times, listed values and roles only.
    ...(admission.dischargeDateTrail ? { dischargeDateTrail: admission.dischargeDateTrail } : {}),
    ...(admission.dischargeChecks ? { dischargeChecks: admission.dischargeChecks } : {}),
    ...(admission.followUpReply ? { followUpReply: admission.followUpReply } : {}),
    ...(stillOpen ? { stillOpen } : {}),
  });
}

/** Plumbing only. Screens receive these through the provider's guarded methods. */
export function selectDischargeRecord(
  state: WardFlowState,
  actor: WardRecordActor,
  admissionId: string,
): RecordRead<DischargeRecord> {
  if (!readableScope(state, actor)) return { status: "denied" };
  const admission = uniqueRecord(state.admissions, admissionId);
  if (
    !admission ||
    !readableScope(state, actor, admission.unitId) ||
    !safeCounter(state.dischargeRevisions[admission.id] ?? 0)
  )
    return { status: "denied" };
  if (actor.role === "community") {
    const team = actor.actingTeamId ? communityTeamById(actor.actingTeamId) : undefined;
    if (!team || !admissionBelongsToTeam(admission, team, state.referrals)) return { status: "denied" };
  }
  return { status: "allowed", value: project(state, admission, actor) };
}

export function selectDischargeRecords(
  state: WardFlowState,
  actor: WardRecordActor,
  unitId?: string,
): RecordRead<readonly DischargeRecord[]> {
  if (!readableScope(state, actor, unitId)) return { status: "denied" };
  const scopedUnit = unitId ?? (actor.role === "ward" ? actor.actingUnitId : undefined);
  const value: DischargeRecord[] = [];
  for (const admission of state.admissions) {
    if (scopedUnit !== undefined && admission.unitId !== scopedUnit) continue;
    // N-07: a held-up current stay is a discharge record even with no date yet, for the desks that chase
    // it. A community team's list is unchanged.
    const heldUpNow = actor.role !== "community" && admission.state !== "departed" && stayIsHeldUp(admission);
    if (
      !heldUpNow &&
      admission.expectedDischargeAt === null &&
      admission.dischargeConfirmedAt === null &&
      admission.leftAt === null
    )
      continue;
    const result = selectDischargeRecord(state, actor, admission.id);
    if (result.status === "allowed") value.push(result.value);
  }
  return { status: "allowed", value };
}

/** New clients namespace local counters; legacy absent namespaces retain their replay identity. */
export const validDischargeRequestNamespace = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** getRandomValues remains available for local HTTP device previews without randomUUID. */
export function newDischargeRequestNamespace(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isDischargeOpenReceipt(entry: AuditEvent, handle: DischargeOpenHandle): boolean {
  return (
    entry.action === "OPEN_DISCHARGE_RECORD" &&
    entry.generation === handle.generation &&
    entry.details.requestId === handle.requestId &&
    entry.details.requestNamespace === handle.requestNamespace
  );
}

export function readOpenedDischargeRecord(
  state: WardFlowState,
  actor: WardRecordActor,
  admissionId: string,
  handle: DischargeOpenHandle | null,
): RecordRead<DischargeRecord> {
  if (
    !handle ||
    !safeCounter(handle.generation) ||
    !safeCounter(handle.requestId) ||
    (handle.requestNamespace !== undefined && !validDischargeRequestNamespace(handle.requestNamespace)) ||
    handle.generation !== state.worldGeneration ||
    !validRecordActor(actor)
  )
    return { status: "denied" };
  const receipt = state.auditEvents.find((entry) => isDischargeOpenReceipt(entry, handle));
  if (
    !receipt ||
    receipt.outcome !== "accepted" ||
    receipt.subject.kind !== "admission" ||
    receipt.subject.admissionId !== admissionId ||
    receipt.actor.role !== actor.role ||
    (actor.role === "community" && receipt.actor.actingTeamId !== actor.actingTeamId) ||
    receipt.actor.actingUnitId !== (actor.role === "ward" ? actor.actingUnitId : null)
  )
    return { status: "denied" };
  const result = selectDischargeRecord(state, actor, admissionId);
  if (result.status === "denied") return result;
  const identity = result.value.identity;
  if (
    identity.kind === "unresolved-link" ||
    receipt.subject.patientId !== (identity.kind === "linked" ? identity.patient.id : null)
  )
    return { status: "denied" };
  return result;
}
