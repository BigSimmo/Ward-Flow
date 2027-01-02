// Fix 19 (D-222 item 1): a ward's History tab lists the changes the ward itself saved, as the
// coordinator's does, and another ward's desk reads none of them. Synthetic seed only.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { PatientHistoryTab } from "@/components/ward-management/patients/patient-history-tab";
import type { PatientNowRecord } from "@/components/ward-management/patients/patient-now-records";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (admission) => admission.state === "occupied" && admission.patientId !== null && admission.movementId === null,
)!;
const otherUnit = seed.units.find((unit) => unit.id !== stay.unitId)!;
const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

let flow: ReturnType<typeof useWardFlow>;
function Desk() {
  // eslint-disable-next-line react-hooks/globals -- test probe
  flow = useWardFlow();
  return (
    <PatientHistoryTab
      record={{ id: stay.patientId, presentations: [] } as unknown as PatientNowRecord}
      patientId={stay.patientId!}
      dayZero={perthMidnight(2026, 9, 7)}
      unitName={() => "Ward"}
      stays={[stay]}
      open
      onBackToNow={() => undefined}
    />
  );
}

it("lists the ward's own saved date change, and only to a desk that holds the stay", async () => {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess(ward(stay.unitId));
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <Desk />
      </WardAccessScope>
    </WardFlowProvider>,
  );
  expect(screen.queryByTestId("pn-history-saved-changes")).toBeNull();
  await act(async () => {
    const outcome = await flow.dispatch({
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW_ANCHOR,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedDischargeAt: NOW_ANCHOR + 3 * 24 * 60,
    });
    expect(outcome).toMatchObject({ status: "accepted" });
  });
  expect(screen.getByTestId("pn-history-saved-changes")).toHaveTextContent(/discharge/iu);
  act(() => setWardAccess(ward(otherUnit.id)));
  expect(screen.queryByTestId("pn-history-saved-changes")).toBeNull();
});
