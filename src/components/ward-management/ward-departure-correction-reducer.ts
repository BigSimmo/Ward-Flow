import { bedIsOccupied, type Admission } from "./ward-admissions";
import { finiteInstant, type AuditDecision } from "./ward-audit";
import type { CorrectDepartureEvent } from "./ward-corrections";
import { adjustSexMix, mixSexOf } from "./ward-eligibility";
import type { reject as Reject, WardFlowState } from "./ward-flow-reducer";
import { replaceAdmission, replaceUnit } from "./ward-flow-state-records";
import type { BedRelease, Unit } from "./ward-model";

/** The refusal when the bed cannot be given back. */
const BED_GIVEN = "The bed has been given to someone else, so this cannot be corrected here";

/**
 * R2-14-7 (Josh, 26 Dec 2026): "Recorded in error, still here". It reverses `departAdmission` after
 * the five minute Undo has closed, and only while the bed has not been given to someone else. The
 * departure stays on the stay as a correction, with the desk and the time. Leave, a hold-up and
 * discharge criteria that ended with the departure are not put back: nobody has said they still hold.
 */
export function reduceDepartureCorrection(
  state: WardFlowState,
  event: CorrectDepartureEvent,
  decision: AuditDecision,
  helpers: {
    reject: typeof Reject;
    bedTakenRefusal: (unit: Unit, admission: Admission) => string | null;
    /** Passed in, so this file neither reads the patient link nor loads the bed events slice early. */
    sameLinkedPatient: (a: Admission, b: Admission) => boolean;
  },
): WardFlowState {
  const refuse = (reason: string) => helpers.reject(state, event, reason);
  if (finiteInstant(event.now) === null) return refuse("The correction needs a finite time");
  const admission = state.admissions.find((stay) => stay.id === event.admissionId);
  if (!admission) return refuse(`no admission found for id ${event.admissionId}`);
  if (event.actingUnitId !== admission.unitId) {
    decision.reasonCode = "scope";
    return refuse("Only the ward they left, or the coordinator, can correct this");
  }
  if (admission.state !== "departed" || admission.leftAt === null)
    return refuse("This person is not recorded as having left");
  const unit = state.units.find((ward) => ward.id === admission.unitId);
  if (!unit) return refuse(`no unit found for id ${admission.unitId}`);
  if (
    state.admissions.some(
      (other) => other.id !== admission.id && helpers.sameLinkedPatient(other, admission) && bedIsOccupied(other),
    )
  )
    return refuse("This person is now in another bed or has one pulled, so this cannot be corrected here");
  if (unit.empty.value < 1 || helpers.bedTakenRefusal(unit, admission) !== null) return refuse(BED_GIVEN);
  const movement = state.movements.find((candidate) => candidate.admissionId === admission.id);
  const empty = unit.empty.value - 1;
  const allocatable = Math.min(empty, Math.max(0, unit.allocatable.value - 1));
  const updatedUnit: Unit = {
    ...unit,
    empty: { ...unit.empty, value: empty },
    allocatable: { ...unit.allocatable, value: allocatable },
    allocatableLocked: Math.max(0, unit.allocatableLocked - (admission.bedKind === "locked" ? 1 : 0)),
    sexMix: adjustSexMix(unit.sexMix, mixSexOf(admission.gender ?? movement?.gender, admission.sex), 1),
  };
  const restored: Admission = {
    ...admission,
    state: "occupied",
    leftAt: null,
    leavingDestination: null,
    departureCorrections: [
      ...(admission.departureCorrections ?? []),
      { at: event.now, by: event.role, leftAt: admission.leftAt },
    ],
  };
  delete restored.waitingForTransport;
  // The leave that ended with this departure never ended: take it off again, so it is not counted as past.
  if (restored.endedLeaves)
    restored.endedLeaves = restored.endedLeaves.filter(
      (leave) => !(leave.stayEnded && leave.endedAt === admission.leftAt),
    );
  const next = replaceAdmission(replaceUnit(state, unit.id, updatedUnit), admission.id, restored);
  decision.outcome = "accepted";
  decision.reasonCode = "none";
  return {
    ...next,
    bedReleases: next.bedReleases.flatMap((release) =>
      release.admissionId === admission.id && release.state === "discharged"
        ? releaseBeforeDeparture(release, admission)
        : [release],
    ),
    // A protected-record command prepared before the correction is then refused as stale.
    dischargeRevisions: {
      ...next.dischargeRevisions,
      [admission.id]: (state.dischargeRevisions[admission.id] ?? 0) + 1,
    },
  };
}

/** The stage the discharge held before the departure completed it; one the departure made itself goes. */
function releaseBeforeDeparture(release: BedRelease, admission: Admission): BedRelease[] {
  const open = { ...release, preparing: false, preparationNote: null };
  if (admission.dischargeConfirmedAt !== null)
    return [{ ...open, state: "confirmed", confirmedAt: admission.dischargeConfirmedAt }];
  return release.expectedAt === admission.leftAt ? [] : [{ ...open, state: "expected" }];
}
