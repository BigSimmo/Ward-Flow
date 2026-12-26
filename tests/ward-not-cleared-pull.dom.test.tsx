import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NotClearedPullDialog } from "@/components/ward-management/not-cleared-pull-dialog";
import { NOT_CLEARED_PULL_REASONS } from "@/components/ward-management/ward-clinical-reasons";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  notClearedPullRefusal,
  PULL_NEEDS_NOT_CLEARED_REASON,
} from "@/components/ward-management/ward-medical-clearance";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/* Clinical sitting 26 Dec 2026, Q27a: a bed pull for someone not medically cleared. Synthetic data only. */
afterEach(cleanup);

const seed = seedWardFlowState();
const pull = (state: WardFlowState, movement: Movement, notClearedReason?: string) =>
  wardFlowReducer(state, {
    type: "PULL_PATIENT",
    role: "ward",
    now: NOW_ANCHOR,
    movementId: movement.id,
    unitId: movement.acceptedUnitId!,
    actingUnitId: movement.acceptedUnitId!,
    ...(notClearedReason === undefined ? {} : { notClearedReason }),
  } as unknown as WardFlowEvent);
// Someone this seed lets the ward pull today, so only the clearance rule is under test.
const target = seed.movements.find(
  (movement) =>
    movement.stage === "accepted_awaiting_bed" &&
    movement.acceptedUnitId !== undefined &&
    pull(
      {
        ...seed,
        movements: seed.movements.map((m) => (m.id === movement.id ? { ...m, medicalClearance: undefined } : m)),
      },
      movement,
    ).movements.find((m) => m.id === movement.id)?.stage === "pulled",
)!;
const notCleared: WardFlowState = {
  ...seed,
  movements: seed.movements.map((movement) =>
    movement.id === target.id
      ? {
          ...movement,
          medicalClearance: { cleared: false, at: NOW_ANCHOR - 5, by: "ed" as const } as Movement["medicalClearance"],
        }
      : movement,
  ),
};
const after = (state: WardFlowState) => state.movements.find((movement) => movement.id === target.id)!;

describe("pulling a bed for someone not medically cleared", () => {
  it("is refused without a reason, and with one that is not on the list", () => {
    const bare = pull(notCleared, target);
    expect(after(bare).stage).toBe("accepted_awaiting_bed");
    expect(bare.rejections.at(-1)?.reason).toBe(PULL_NEEDS_NOT_CLEARED_REASON);
    expect(after(pull(notCleared, target, "typed words")).stage).toBe("accepted_awaiting_bed");
  });

  it("goes ahead with a listed reason, kept on the pull itself", () => {
    const pulled = after(pull(notCleared, target, NOT_CLEARED_PULL_REASONS[0]));
    expect(pulled.stage).toBe("pulled");
    expect(pulled.stageChanges.at(-1)).toMatchObject({ to: "pulled", reason: NOT_CLEARED_PULL_REASONS[0] });
  });

  it("does not ask when clearance is not recorded", () => {
    expect(notClearedPullRefusal({ ...target, medicalClearance: undefined }, [], undefined)).toBeNull();
  });
});

describe("the dialog", () => {
  it("waits for a reason, then hands it on", () => {
    const onPull = vi.fn();
    render(<NotClearedPullDialog name="SYNTHETIC, Test" onCancel={() => {}} onPull={onPull} />);
    fireEvent.click(screen.getByTestId("not-cleared-pull-confirm"));
    expect(onPull).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("not-cleared-pull-reason"));
    fireEvent.click(screen.getByRole("option", { name: NOT_CLEARED_PULL_REASONS[1] }));
    fireEvent.click(screen.getByTestId("not-cleared-pull-confirm"));
    expect(onPull).toHaveBeenCalledWith(NOT_CLEARED_PULL_REASONS[1]);
  });
});
