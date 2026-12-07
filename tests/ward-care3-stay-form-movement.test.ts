import { describe, expect, it } from "vitest";

import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { commandScopeRefusal } from "@/components/ward-management/ward-access-state";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  isValidStoredWardFlowState,
  storedStateRestoreProblem,
} from "@/components/ward-management/ward-flow-storage-validation";
import { admittedOnAForm } from "@/components/ward-management/ward-legal-admitted";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { legalStatusesDiffer, stayLegalStatus } from "@/components/ward-management/ward-stay-legal";
import {
  stayMovementId,
  stayStandInById,
  stayStandInMovements,
} from "@/components/ward-management/ward-stay-form-movement";

/**
 * CARE-3: recording a form for a person already on a ward with no journey. The first form saved
 * makes the stay's Movement, linked both ways, and records the form on it through the ordinary
 * `RECORD_LEGAL_FORM_WRITTEN` path. Synthetic seed data only.
 */
const seed = seedWardFlowState();
const standIns = stayStandInMovements(seed);
const target = standIns[0]!;
const stayId = target.admissionId!;
const stay = () => seed.admissions.find((admission) => admission.id === stayId)!;

function record(state: WardFlowState, overrides: Partial<Record<string, unknown>> = {}): WardFlowState {
  return wardFlowReducer(state, {
    type: "RECORD_LEGAL_FORM_WRITTEN",
    role: "ward",
    now: NOW_ANCHOR,
    movementId: target.id,
    formCode: "6A",
    writtenAt: NOW_ANCHOR - 30,
    ...overrides,
  } as WardFlowEvent);
}

describe("CARE-3 stand-ins", () => {
  it("lists only occupied stays with no Movement by either link and no open journey", () => {
    expect(standIns.length).toBeGreaterThan(0);
    for (const movement of standIns) {
      const admission = seed.admissions.find((candidate) => candidate.id === movement.admissionId)!;
      expect(admission.state).toBe("occupied");
      expect(admission.movementId).toBeNull();
      expect(movement.id).toBe(stayMovementId(admission.id));
      expect(movement.acceptedUnitId).toBe(admission.unitId);
      expect(seed.movements.some((candidate) => candidate.admissionId === admission.id)).toBe(false);
      expect(
        seed.movements.some((candidate) => candidate.patientId === admission.patientId && !candidate.closure),
      ).toBe(false);
    }
  });

  it("a stay that already has a Movement takes no stand-in", () => {
    const linked: WardFlowState = {
      ...seed,
      movements: [...seed.movements, { ...seed.movements[0]!, id: "WF-LINKED", admissionId: stayId }],
    };
    expect(stayStandInById(linked, target.id)).toBeUndefined();
    expect(stayStandInMovements(linked).some((movement) => movement.admissionId === stayId)).toBe(false);
  });
});

describe("CARE-3 saving a form for a stay with no journey", () => {
  const saved = record(seed);
  const movement = saved.movements.find((candidate) => candidate.id === target.id);

  it("makes the stay's Movement and records the form on it, with an audit entry", () => {
    expect(saved.rejections).toHaveLength(seed.rejections.length);
    expect(movement?.legalForm?.code).toBe("6A");
    expect(movement?.formedAt).toBe(NOW_ANCHOR - 30);
    expect(movement?.closure?.outcome).toBe("arrived");
    expect(movement?.admissionId).toBe(stayId);
    expect(saved.admissions.find((admission) => admission.id === stayId)?.movementId).toBe(target.id);
    expect(saved.auditEvents).toHaveLength(seed.auditEvents.length + 1);
    expect(JSON.stringify(saved.auditEvents.at(-1))).toContain("RECORD_LEGAL_FORM_WRITTEN");
  });

  it("keeps the stay's recorded legal status rather than inferring one from the form", () => {
    const before = stayLegalStatus(stay(), seed);
    expect(movement?.legalStatus).toBe(before ?? "Not recorded");
    const patient = seed.patients.find((candidate) => candidate.id === stay().patientId);
    expect(legalStatusesDiffer(movement, patient)).toBe(false);
  });

  it("the stay then reads the form everywhere, and the stand-in is gone", () => {
    const admitted = admittedOnAForm(saved.movements, saved.admissions);
    expect(admitted.map((candidate) => candidate.id)).toContain(target.id);
    expect(currentLegalPosition(movement).formWords).toBe("Form 6A");
    expect(stayStandInMovements(saved).some((candidate) => candidate.admissionId === stayId)).toBe(false);
  });

  it("is a state the shared store accepts", () => {
    const stored = (state: WardFlowState) => JSON.parse(JSON.stringify(state)) as unknown;
    expect(isValidStoredWardFlowState(stored(seed))).toBe(true);
    expect(storedStateRestoreProblem(stored(saved))).toBeUndefined();
    expect(isValidStoredWardFlowState(stored(saved))).toBe(true);
  });

  it("a second form goes on the same Movement", () => {
    const again = record(saved, { formCode: "6B", writtenAt: NOW_ANCHOR - 10 });
    expect(again.rejections).toHaveLength(saved.rejections.length);
    expect(again.movements.filter((candidate) => candidate.admissionId === stayId)).toHaveLength(1);
    expect(again.movements.find((candidate) => candidate.id === target.id)?.legalForm?.code).toBe("6B");
  });

  it("Undo takes back the form and the Movement it made, filed against the stay's ward", () => {
    expect(saved.undoRecords?.at(-1)).toMatchObject({ subjectId: target.id, unitId: stay().unitId });
    const undone = wardFlowReducer(saved, {
      type: "UNDO_LEGAL_FORM_RECORD",
      role: "ward",
      now: NOW_ANCHOR + 1,
      movementId: target.id,
    } as WardFlowEvent);
    expect(undone.rejections).toHaveLength(saved.rejections.length);
    expect(undone.movements.some((candidate) => candidate.id === target.id)).toBe(false);
    expect(undone.admissions.find((admission) => admission.id === stayId)?.movementId).toBeNull();
  });

  it("a refused save leaves no Movement behind", () => {
    const refused = record(seed, { formCode: "not-a-form" });
    expect(refused.rejections).toHaveLength(seed.rejections.length + 1);
    expect(refused.movements).toBe(seed.movements);
    expect(refused.admissions).toBe(seed.admissions);
  });
});

describe("CARE-3 place checks", () => {
  const places = wardPlaceLookup(seed.units);
  const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
  const command = {
    type: "RECORD_LEGAL_FORM_WRITTEN",
    role: "ward",
    now: NOW_ANCHOR,
    movementId: target.id,
    formCode: "6A",
    writtenAt: NOW_ANCHOR - 30,
  };

  it("the stay's own ward may record; another ward may not", () => {
    const other = seed.units.find((unit) => unit.id !== stay().unitId)!;
    expect(commandScopeRefusal(seed, ward(stay().unitId), command, { now: NOW_ANCHOR, places })).toBeNull();
    expect(commandScopeRefusal(seed, ward(other.id), command, { now: NOW_ANCHOR, places })).not.toBeNull();
  });
});
