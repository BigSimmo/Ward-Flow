import type { Admission } from "./ward-admissions";
import type { Instant } from "./ward-clock";
import type { WardFlowRole } from "./ward-flow-roles";
import type { Movement } from "./ward-model";

/*
 * R2-3-5 and R2-3-6 (Josh: "A named row stays until a person closes it. No time limit or alert").
 *
 * A recorded discharge used to drop off every list after 7 days whatever was still to do. Two kinds
 * of named row now stay: one with no follow-up arranged, closed by recording follow-up as arranged,
 * and a move to another psychiatric ward with no arrival recorded, closed by an arrival or by a
 * person clearing it. Read from the records only; nothing here works out a due date or an alert.
 *
 * Imports types only, so the reducer slices, the access scope and the screens can share it.
 */

/** Why a named discharge still needs someone. */
export type DischargeStillOpen = "follow_up" | "transfer_arrival";

/**
 * How a ward to ward move was settled. `closed`: a person cleared it (a time and a role only).
 * `arrived`: the transfer recorded the arrival in the same step, or `scopeWorkspace` says so on a
 * desk's own copy, because the movement leaves that copy in time. It never says which ward.
 */
export type TransferArrival =
  { readonly state: "arrived" } | { readonly state: "closed"; readonly at: Instant; readonly by: WardFlowRole };

/** A person cleared "No arrival recorded" on a stay that ended in a move to another ward. */
export type CloseTransferArrivalCheckEvent = {
  type: "CLOSE_TRANSFER_ARRIVAL_CHECK";
  role: WardFlowRole;
  now: Instant;
  admissionId: string;
  /** Compared against the stay's own ward, as for `RECORD_LEAVING`. */
  actingUnitId: string;
};

type StayRecords = {
  readonly movements: readonly Pick<Movement, "sourceAdmissionId" | "referralSourceAdmissionId" | "stage">[];
};

/**
 * Whether a movement out of this stay reached a ward. Read from the movement that left this stay and
 * never from the person's other stays: a ward does not look up where else somebody has been (D-14).
 */
function arrivalRecorded(admission: Pick<Admission, "id">, records: StayRecords): boolean {
  return records.movements.some(
    (move) => move.stage === "arrived" && (move.sourceAdmissionId ?? move.referralSourceAdmissionId) === admission.id,
  );
}

/**
 * What this recorded discharge still needs, or `undefined` when nothing does. Only a named row stays
 * listed for it, which each caller checks: an unnamed one has no record to close it on.
 */
export function dischargeStillOpen(admission: Admission, records: StayRecords): DischargeStillOpen | undefined {
  if (admission.state !== "departed") return undefined;
  if (admission.leavingDestination === "transferred-to-another-psychiatric-ward")
    return admission.transferArrival || arrivalRecorded(admission, records) ? undefined : "transfer_arrival";
  if (admission.leavingDestination === "died-on-the-ward") return undefined;
  const arranged =
    admission.followUp?.state === "arranged" || admission.careJourney?.followUp?.appointmentAt !== undefined;
  return arranged ? undefined : "follow_up";
}

/** Says "arrived" on a desk's own copy, from the full records, once the movement has left that copy. */
export function withTransferArrivals(admissions: readonly Admission[], records: StayRecords): Admission[] {
  return admissions.map((admission) =>
    admission.state === "departed" &&
    admission.leavingDestination === "transferred-to-another-psychiatric-ward" &&
    !admission.transferArrival &&
    arrivalRecorded(admission, records)
      ? { ...admission, transferArrival: { state: "arrived" } }
      : admission,
  );
}
