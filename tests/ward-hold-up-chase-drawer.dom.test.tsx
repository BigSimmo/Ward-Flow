import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createRef, useEffect, type ContextType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/ward/rph-adult-secure",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { hasHoldUp } from "@/components/ward-management/ward-hold-up";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { WardBedDossierDrawer } from "@/components/ward-management/ward/ward-bed-dossier-drawer";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";

/** FE-06: a chase with nobody named still says nobody is named. Synthetic seed data only. */
const stay = seedWardFlowState().admissions.find(
  (row) => row.state === "occupied" && hasHoldUp(row) && !row.delayedDischargeOwner && !row.delayedDischargeChaseBy,
)!;

function Chase() {
  const { dispatch, now } = useWardFlow();
  useEffect(() => {
    dispatch({
      type: "RECORD_HOLD_UP_CHASED",
      role: "bed_manager",
      now,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
    });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

afterEach(cleanup);

/** The drawer open on the hold-up stay's bed, in a signed-in session when one is given. */
function drawer(session: ContextType<typeof SharedSessionContext> = null, withStay = true) {
  const bedItem = {
    bedNumber: 3,
    bedLabel: "Bed 03",
    status: "occupied",
    statusText: "Inpatient",
    patientAlias: "Synthetic Person B",
    ...(withStay ? { admissionId: stay.id, stayAdmissionId: stay.id } : {}),
  } as BedItem;
  return (
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <SharedSessionContext.Provider value={session}>
        <Chase />
        <WardBedDossierDrawer
          selectedBed={3}
          bedItem={bedItem}
          unit={allUnits().find((unit) => unit.id === stay.unitId)!}
          onClose={() => {}}
          drawerLeavingDestination={LEAVING_DESTINATIONS[0].id}
          setDrawerLeavingDestination={() => {}}
          onRecordLeft={() => {}}
          bedDrawerRef={createRef<HTMLElement>()}
          onKeyDown={() => {}}
        />
      </SharedSessionContext.Provider>
    </WardFlowProvider>
  );
}

// Fix 48: a look through the bed panel is in the access log, as the patient page is.
it("logs the person once when their bed is opened, and nobody for a bed with no stay", () => {
  const logRecordView = vi.fn();
  const session = { signOut: vi.fn(), logRecordView };
  const view = render(drawer(session));
  view.rerender(drawer(session));
  expect(logRecordView.mock.calls).toEqual([[stay.patientId, "patient"]]);
  view.unmount();
  render(drawer(session, false));
  expect(logRecordView).toHaveBeenCalledTimes(1);
});

describe("bed drawer, who chases it (FE-06)", () => {
  it("reads 'Not set · chased <time>' when nobody is named, with the time kept whole", () => {
    render(drawer());
    const tab = screen.queryByRole("tab", { name: "Leaving" });
    if (tab) tab.click();
    const line = screen.getAllByTestId("ward-drawer-hold-up-chase")[0]!;
    expect(line.textContent).toMatch(/^Not set · chased \d{1,2}:\d{2}\u00a0[ap]m$/u);
  });
});
