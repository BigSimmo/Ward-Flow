import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { unitInScope, type WardAccess } from "@/components/ward-management/ward-role-access";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import type { PlannedAdmission } from "@/components/ward-management/ward-admissions";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function bookingsFor(access: WardAccess): readonly PlannedAdmission[] {
  let seen: readonly PlannedAdmission[] = [];
  function Probe() {
    seen = useWardFlow().plannedAdmissions ?? [];
    return null;
  }
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <Probe />
      </WardAccessScope>
    </WardFlowProvider>,
  );
  cleanup();
  return seen;
}

// Fix 58: the demo listed every service's bookings on a service's Home, with the names withheld.
it("gives a service coordinator its own service's planned bookings, as the server copy does", () => {
  const places = wardPlaceLookup(allUnits());
  const all = bookingsFor({ role: "coordinator", scope: { kind: "statewide" } });
  for (const service of ["East Metro", "South Metro"] as const) {
    const scope = { kind: "service", service } as const;
    const own = all.filter((booking) => unitInScope(scope, booking.unitId, places)).map((booking) => booking.id);
    expect(own.length).toBeLessThan(all.length);
    expect(bookingsFor({ role: "coordinator", scope }).map((booking) => booking.id)).toEqual(own);
  }
});
