import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/movements",
  useRouter: () => ({ back: vi.fn(), replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { ToastProvider } from "@/components/wf";
import { buildActionInbox } from "@/components/ward-management/ward-derivations";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { MovementCheckInDrawer } from "@/components/ward-management/movements/movement-check-in-drawer";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * MR-21: staff always get the bed choice at check-in; no silent bed pick. WF-006 travels with no pulled
 * bed. The crew's check-in (Movements drawer and officer screen) ends the transport leg only, so no bed
 * is taken until the ward confirms. The pulled-bed alert exists only for a journey with a pulled bed.
 */
const ID = "WF-006";
let latest: ReturnType<typeof useWardFlow>;

function Probe() {
  const flow = useWardFlow();
  useEffect(() => {
    latest = flow;
  });
  return null;
}

const beds = () => ({ admissions: latest.admissions, units: latest.units });

function expectNoBedTaken(before: ReturnType<typeof beds>) {
  const movement = latest.movements.find((candidate) => candidate.id === ID)!;
  expect(movement.transport?.arrivedAt).toBeDefined();
  expect(movement.stage).toBe("moving");
  expect(movement.closure).toBeUndefined();
  expect(movement.admissionId).toBeUndefined();
  expect(beds()).toEqual(before);
}

describe("MR-21: a check-in with no pulled bed takes no bed", () => {
  it("Movements check-in drawer ends the transport leg only", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Probe />
          <MovementCheckInDrawer movementId={ID} now={NOW_ANCHOR} onClose={() => {}} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const before = beds();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record check-in" })));
    expectNoBedTaken(before);
  });

  it("officer screen Check in ends the transport leg only", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Probe />
        <OfficerScreen />
      </WardFlowProvider>,
    );
    const select = screen.queryByTestId(`ward-officer-select-${ID}`);
    if (select) fireEvent.click(select);
    const card = screen.getByTestId("ward-officer-detail");
    const before = beds();
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "Check in" })));
    expectNoBedTaken(before);
  });

  it("raises no pulled-bed alert for a ready-to-move journey with no pulled bed", () => {
    // WF-005 is authored ready to move with no pulled stay, the one shape the engine would seat itself.
    const id = "WF-005";
    let state: WardFlowState = seedWardFlowState();
    for (const step of [
      { type: "CANCEL_TRANSPORT", reason: "patient_not_ready" },
      { type: "RECORD_TRANSPORT_NEED", needed: false },
    ]) {
      state = wardFlowReducer(state, {
        ...step,
        role: "coordinator",
        now: NOW_ANCHOR,
        movementId: id,
      } as WardFlowEvent);
    }
    expect(state.rejections).toHaveLength(seedWardFlowState().rejections.length);
    const movement = state.movements.find((candidate) => candidate.id === id)!;
    expect(movement.admissionId).toBeUndefined();
    const weekLater = NOW_ANCHOR + 7 * 24 * 60;
    const items = buildActionInbox(state.movements, weekLater, state.units);
    expect(items.filter((item) => item.id === `bed-pull-${id}`)).toEqual([]);
    // Every pulled-bed alert names a journey that has its pulled stay.
    for (const item of items.filter((entry) => entry.id.startsWith("bed-pull-"))) {
      const pulled = state.movements.find((candidate) => candidate.id === item.movementId)!;
      expect(state.admissions.find((stay) => stay.id === pulled.admissionId)?.state).toBe("pulled");
    }
    expect(items.some((entry) => entry.id.startsWith("bed-pull-"))).toBe(true);
  });
});
