// Held PR 1868 gaps: MR-05, R2-37-1, R2-40-03, MR-10, REG-101 and R2-13-09. Synthetic seed only.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MovementAcceptFacts } from "@/components/ward-management/movement-accept-facts";
import { patientWhereWords } from "@/components/ward-management/patients/patient-now-where";
import { recentStayEvents } from "@/components/ward-management/patients/patient-now-ward-recent";
import { rosterStatus } from "@/components/ward-management/statistics/statistics-ward-phone";
import { pastAbsences } from "@/components/ward-management/statistics/past-absences";
import { leaveRows } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { DischargeRowDates } from "@/components/ward-management/discharges/discharge-row-dates";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const flow = vi.hoisted(() => ({ value: {} as Record<string, unknown>, now: 0 }));
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useOptionalWardFlowSelect: () => flow.value,
  useWardFlowClock: () => flow.now,
}));

const NOW = NOW_ANCHOR;
const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (admission) =>
    admission.state === "occupied" &&
    admission.patientId !== null &&
    admission.movementId === null &&
    admission.awayAtEmergencyDepartmentSince === null &&
    !seed.leaveBeds.some((bed) => bed.admissionId === admission.id),
)!;
const ward = { role: "ward" as const, actingUnitId: stay.unitId };

function step(state: WardFlowState, event: WardFlowEvent): WardFlowState {
  const next = wardFlowReducer(state, event);
  expect(next.rejections, `${event.type} is accepted`).toHaveLength(state.rejections.length);
  return next;
}
const onLeave = step(seed, {
  ...ward,
  type: "RECORD_LEAVE_BED",
  now: NOW,
  unitId: stay.unitId,
  admissionId: stay.id,
  expectedReturn: NOW + 60,
} as WardFlowEvent);
const absent = step(onLeave, { ...ward, type: "RECORD_ABSENT_WITHOUT_LEAVE", now: NOW + 70, admissionId: stay.id });
const leaveOf = (state: WardFlowState) => state.leaveBeds.find((bed) => bed.admissionId === stay.id)!;
const stayOf = (state: WardFlowState) => state.admissions.find((admission) => admission.id === stay.id)!;

afterEach(cleanup);

describe("R2-40-03: an absence still open when the stay ends is kept and counted", () => {
  const left = step(absent, {
    ...ward,
    type: "RECORD_LEAVING",
    now: NOW + 100,
    admissionId: stay.id,
    leavingDestination: "discharged-to-the-community",
  });

  it("files it on the stay, never as a return to the ward", () => {
    expect(left.leaveBeds.some((bed) => bed.admissionId === stay.id)).toBe(false);
    expect(stayOf(left).endedLeaves?.at(-1)).toMatchObject({ endedAt: NOW + 100, stayEnded: true });
    expect(pastAbsences(left.admissions, NOW + 100)).toBe(pastAbsences(absent.admissions, NOW + 100) + 1);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(left)) as WardFlowState)).toBe(true);
    const words = recentStayEvents({
      admission: stayOf(left),
      dayZero: new Date(2026, 8, 7),
      now: NOW + 100,
      limit: 20,
    }).map((event) => event.text);
    expect(words).toContain("Stay ended while away");
    expect(words).not.toContain("Back on the ward");
  });

  it("takes it off again when the departure was recorded in error", () => {
    const corrected = step(left, { ...ward, type: "CORRECT_DEPARTURE", now: NOW + 160, admissionId: stay.id });
    expect((stayOf(corrected).endedLeaves ?? []).some((leave) => leave.stayEnded)).toBe(false);
  });
});

describe("MR-05 and R2-37-1: nobody late or absent reads as on leave, and no list says approved", () => {
  it("statistics roster and patient page line", () => {
    expect(rosterStatus(stay, onLeave.leaveBeds, undefined, NOW)).toBe("On leave");
    expect(rosterStatus(stay, onLeave.leaveBeds, undefined, NOW + 61)).toBe("Not back from leave");
    const where = {
      mode: "leave" as const,
      isPhone: false,
      movement: undefined,
      acceptingUnit: undefined,
      stayUnit: { name: "Test Ward" },
      originName: undefined,
      notActive: undefined,
    };
    expect(patientWhereWords(where)).toBe("On leave from Test Ward");
    expect(patientWhereWords({ ...where, lateBack: true })).toBe("Not back from leave to Test Ward");
  });

  it("Ward Home says on leave, not approved leave", () => {
    const [row] = leaveRows([leaveOf(onLeave)], [], NOW);
    expect(row!.lines[0]).toBe("on leave");
  });

  it.each([
    [NOW, /On leave, back /],
    [NOW + 90, /Not back from leave, was due back /],
  ])("Discharges tag at %i", (now, words) => {
    flow.value = { ...onLeave, dayZero: new Date(2026, 8, 7) };
    flow.now = now;
    render(<DischargeRowDates admissionId={stay.id} />);
    expect(screen.getByTestId(`ward-discharge-row-dates-${stay.id}`)).toHaveTextContent(words);
  });
});

describe("REG-101 and R2-13-09: ward rows show the recorded guardian and the tests still owed", () => {
  const movement = { ...seed.movements[0]!, referralId: "synthetic-referral" };
  it("adds both beside the five facts", () => {
    flow.value = {
      wardReferralInbox: () => [
        {
          id: movement.referralId,
          referralRaisedAt: NOW,
          intake: { riskFlags: [], noKnownRisks: true, clearanceChecklist: { ecg: "to_follow" } },
        },
      ],
      resolvePatientIdentity: () => ({ patient: { enduringGuardian: "Synthetic Guardian" } }),
    };
    render(<MovementAcceptFacts movement={movement} unitId={stay.unitId} testId="facts" />);
    expect(screen.getByTestId("facts")).toHaveTextContent("Guardian appointed");
    expect(screen.getByTestId("facts")).toHaveTextContent("ECG to follow");
  });
});
