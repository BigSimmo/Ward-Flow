import { expect, it } from "vitest";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { eligibility } from "../src/components/ward-management/ward-eligibility";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import { isValidStoredWardFlowState } from "../src/components/ward-management/ward-flow-storage-validation";

function setup(linked: boolean) {
  const state = seedWardFlowState();
  const admission = state.admissions.find((a) => a.state === "occupied" && a.patientId)!;
  const movement = structuredClone(
    state.movements.find((m) => m.cohort === state.units.find((u) => u.id === admission.unitId)?.cohort)!,
  );
  movement.id = "WF-RECOVERY-PLACEMENT";
  delete movement.referralId;
  delete movement.sourceAdmissionId;
  delete movement.referralSourceAdmissionId;
  if (linked) {
    state.movements.push(movement);
    movement.closure = { at: NOW_ANCHOR, outcome: "arrived", reason: "Synthetic fixture arrival" };
    movement.admissionId = admission.id;
    movement.patientId = admission.patientId!;
    movement.stage = "arrived";
    movement.acceptedUnitId = admission.unitId;
    admission.movementId = movement.id;
  } else {
    admission.movementId = null;
    state.movements = state.movements.filter((m) => m.patientId !== admission.patientId);
  }
  state.units = state.units.map((u) => ({
    ...u,
    allocatable: { ...u.allocatable, confirmedAt: NOW_ANCHOR },
    empty: { ...u.empty, confirmedAt: NOW_ANCHOR },
  }));
  const targets = state.units.filter(
    (u) =>
      u.id !== admission.unitId &&
      eligibility(movement, u, NOW_ANCHOR).eligible &&
      u.empty.value > 0 &&
      u.allocatableLocked > 0,
  );
  expect(targets.length).toBeGreaterThanOrEqual(2);
  const command = (world: WardFlowState, ward: string, step: string, patch = {}) =>
    ({
      type: "RECORD_ADMISSION_CARE",
      role: "coordinator",
      now: NOW_ANCHOR,
      admissionId: admission.id,
      patientId: admission.patientId!,
      expectedGeneration: world.worldGeneration,
      expectedRevision: world.dischargeRevisions[admission.id] ?? 0,
      change: { kind: "transfer", receivingUnitId: ward, step },
      ...patch,
    }) as WardFlowEvent;
  return { state, admission, targets, command };
}

/** Engine audit item 6 (1 Dec 2026): an accepted care transfer must not outlive the stay it was for. */
function leave(world: WardFlowState, admission: { id: string; unitId: string }, destination: string) {
  return wardFlowReducer(world, {
    type: "RECORD_LEAVING",
    role: "ward",
    actingUnitId: admission.unitId,
    now: NOW_ANCHOR + 5,
    admissionId: admission.id,
    leavingDestination: destination,
  } as WardFlowEvent);
}

it("closes an accepted care transfer when the stay is discharged", () => {
  const { state, admission, targets, command } = setup(true);
  const next = wardFlowReducer(state, command(state, targets[0].id, "accepted"));
  expect(next.admissions.find((row) => row.id === admission.id)?.careJourney?.transfer?.step).toBe("accepted");
  const left = leave(next, admission, "transferred-to-a-general-hospital");
  expect(left.rejections).toEqual(next.rejections);
  const stay = left.admissions.find((row) => row.id === admission.id)!;
  expect(stay.state).toBe("departed");
  expect(stay.careJourney?.transfer).toMatchObject({ receivingUnitId: targets[0].id, step: "cancelled" });
  expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...left, rejections: [] })))).toBe(true);
});

it("leaves a transfer alone when the stay leaves as a transfer to another ward", () => {
  const { state, admission, targets, command } = setup(true);
  const next = wardFlowReducer(state, command(state, targets[0].id, "accepted"));
  const left = leave(next, admission, "transferred-to-another-psychiatric-ward");
  const stay = left.admissions.find((row) => row.id === admission.id)!;
  expect(stay.state).toBe("departed");
  expect(stay.careJourney?.transfer?.step).toBe("accepted");
});
