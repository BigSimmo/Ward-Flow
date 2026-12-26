import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CapacityScreen } from "@/components/ward-management/capacity/capacity-screen";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { deskFor } from "@/components/ward-management/ward-desk";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { permit } from "@/components/ward-management/ward-permit";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { askedByLabel } from "@/components/ward-management/ward/ward-buzz-keys";
import { WardIndex } from "@/components/ward-management/wards/ward-index";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  resetWardAccessStoreForTests();
  setWardFeatureFlagOnDevice("role-access", null);
});

const seed = seedWardFlowState();
// The site of the synthetic ward whose count is oldest, so there is a count to ask about.
const siteCode = [...seed.units].sort((a, b) => a.allocatable.confirmedAt - b.allocatable.confirmedAt)[0]!.siteCode;
const manager: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode } };
const own = seed.units.filter((unit) => unit.siteCode === siteCode);
const other = seed.units.find((unit) => unit.siteCode !== siteCode)!;

let flow: ReturnType<typeof useWardFlow>;
function Probe() {
  const value = useWardFlow();
  useEffect(() => {
    flow = value;
  }, [value]);
  return null;
}

function renderAt(access: WardAccess, screenNode: ReactNode) {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess(access);
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        {screenNode}
        <Probe />
      </WardAccessScope>
    </WardFlowProvider>,
  );
}

// FR-08 (D-709): the site bed manager asks its own site's wards to update their beds.
describe("Site bed manager asks a ward for an update", () => {
  it("is allowed for a ward at its own site and refused for another site's", () => {
    const desk = deskFor(manager, { routeRole: "bed_manager", canSwitch: false });
    const ask = (unitId: string) =>
      permit(
        desk,
        { type: "REQUEST_CAPACITY_REFRESH", role: "bed_manager", now: NOW_ANCHOR, unitId },
        { state: seed, places: wardPlaceLookup(seed.units) },
      ).kind;
    expect(ask(own[0]!.id)).toBe("allow");
    expect(ask(other.id)).not.toBe("allow");
  });

  it("records the bed manager as the one who asked and moves no bed figure", () => {
    const next = wardFlowReducer(seed, {
      type: "REQUEST_CAPACITY_REFRESH",
      role: "bed_manager",
      now: NOW_ANCHOR,
      unitId: own[0]!.id,
    });
    expect(next.refreshRequests.at(-1)).toMatchObject({ unitId: own[0]!.id, byRole: "bed_manager" });
    expect(next.units).toBe(seed.units);
    expect(askedByLabel("bed_manager")).toBe("Site bed manager");
    expect(askedByLabel(undefined)).toBe("Bed coordinator");
  });

  it("offers Ask on All wards for its own site's old counts only", () => {
    renderAt(manager, <WardIndex />);
    const asks = screen.queryAllByTestId("ward-index-check-ask");
    const names = own.map((unit) => `Ask ${unit.name} to confirm its beds`);
    expect(asks.length).toBeGreaterThan(0);
    for (const button of asks) expect(names).toContain(button.getAttribute("aria-label"));
  });

  it("asks from Capacity as itself, and the ward asked sees it", () => {
    renderAt(manager, <CapacityScreen />);
    fireEvent.click(screen.getByTestId("capacity-hero-ask"));
    const ask = flow.refreshRequests.at(-1)!;
    expect(ask.byRole).toBe("bed_manager");
    expect(own.map((unit) => unit.id)).toContain(ask.unitId);
    act(() => setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [ask.unitId] } }));
    expect(flow.refreshRequests).toEqual([ask]);
    act(() => setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [other.id] } }));
    expect(flow.refreshRequests).toEqual([]);
  });
});
