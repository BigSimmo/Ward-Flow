import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/wf";
import { ReleaseCancelControls } from "@/components/ward-management/ward-release-cancel-controls";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// 154: Release bed and Cancel transport sit beside Extend pull, with one set of reason chips and Undo.
// Synthetic seed data only.
afterEach(() => cleanup());

function pulledMovement() {
  const state = wardFlowReducer(seedWardFlowState(), {
    type: "PULL_PATIENT",
    role: "coordinator",
    now: NOW_ANCHOR,
    movementId: "WF-003",
    unitId: "rph-adult-secure",
  });
  return state.movements.find((movement) => movement.id === "WF-003")!;
}

function renderControls(dispatch: (event: unknown) => unknown) {
  setDeskRole("coordinator");
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <ReleaseCancelControls
          movement={pulledMovement()}
          dispatch={dispatch as never}
          rejections={[]}
          now={NOW_ANCHOR}
          patientName="Test Person"
        />
      </ToastProvider>
    </WardFlowProvider>,
  );
}

describe("Release bed beside Extend pull", () => {
  it("offers Release bed (no transport booked, so no Cancel transport) and records on one chip tap", () => {
    const dispatch = vi.fn((...args: unknown[]) => ({ status: "accepted", args }));
    renderControls(dispatch);
    expect(screen.queryByRole("button", { name: "Cancel transport" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Release bed" }));
    // Nothing is chosen for the person.
    const group = screen.getByRole("group", { name: "Why the bed is released" });
    expect(group.querySelectorAll("[aria-pressed='true']")).toHaveLength(0);
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Pull made in error" }));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]![0]).toMatchObject({
      type: "RELEASE_PULL",
      movementId: "WF-003",
      reason: "pull_made_in_error",
    });
  });
});
