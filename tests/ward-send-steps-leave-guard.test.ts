// Engine audit item 7 (1 Dec 2026): the browser's "Leave site?" guard is on only while the second
// step of a two-step save is pending. Synthetic data only.
// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { sendStepsInOrder } from "../src/components/ward-management/coordinator/send-steps-in-order";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import type { WardCommandOutcome } from "../src/components/ward-management/ward-shared-client";

const step = (movementId: string) =>
  ({ type: "CLEAR_MOVEMENT_URGENT_FLAG", role: "coordinator", now: 1, movementId }) as WardFlowEvent;
const accepted: WardCommandOutcome = { commandId: "c", status: "accepted" };

/** Whether leaving now would be stopped. */
function leaveIsGuarded(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("the leave guard on a two-step save", () => {
  it("is off before the first step is recorded, on while the second is pending, off once it settles", async () => {
    const gates: ((outcome: WardCommandOutcome) => void)[] = [];
    const dispatch = () => new Promise<WardCommandOutcome>((resolve) => gates.push(resolve));
    let finished = false;
    sendStepsInOrder(dispatch, [step("a"), step("b")], () => (finished = true));

    expect(leaveIsGuarded()).toBe(false);
    gates[0]!(accepted);
    await Promise.resolve();
    await Promise.resolve();
    expect(gates).toHaveLength(2);
    expect(leaveIsGuarded()).toBe(true);
    gates[1]!(accepted);
    await Promise.resolve();
    await Promise.resolve();
    expect(finished).toBe(true);
    expect(leaveIsGuarded()).toBe(false);
  });

  it("is removed when the second step fails", async () => {
    const gates: ((outcome: WardCommandOutcome) => void)[] = [];
    const dispatch = () => new Promise<WardCommandOutcome>((resolve) => gates.push(resolve));
    let failedIndex: number | undefined;
    sendStepsInOrder(dispatch, [step("a"), step("b")], (failed) => (failedIndex = failed?.index));
    gates[0]!(accepted);
    await Promise.resolve();
    await Promise.resolve();
    expect(leaveIsGuarded()).toBe(true);
    gates[1]!({ commandId: "c", status: "failed", message: "Synthetic." });
    await Promise.resolve();
    await Promise.resolve();
    expect(failedIndex).toBe(1);
    expect(leaveIsGuarded()).toBe(false);
  });

  it("never turns on for a one-step save", async () => {
    let guardedDuring: boolean | undefined;
    sendStepsInOrder(
      () => {
        guardedDuring = leaveIsGuarded();
        return accepted;
      },
      [step("a")],
      () => undefined,
    );
    expect(guardedDuring).toBe(false);
    expect(leaveIsGuarded()).toBe(false);
  });
});
