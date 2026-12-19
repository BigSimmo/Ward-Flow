// Item 91 (18 Dec 2026): every confirmation toast for a person's record names the person, on screen
// only (never in phone alert text, D-124, D-311). A step passes `who` and the shared helper writes
// "<Step> for <Name>". This runs the shared step hook and checks what the toast says; each screen's own
// wording is checked by its screen test (the community hub and the weekend review tick, for example).
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { stepToastTitle, undoneToastTitle, useUndoableStep } from "@/components/ward-management/use-undoable-step";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import type { ToastInput } from "@/components/wf/toast-provider";

const WHO = "Doe, Jane";
const step = {
  type: "FLAG_MOVEMENT_URGENT",
  role: "coordinator",
  now: 100,
  movementId: "m1",
} as unknown as WardFlowEvent;
const undo = {
  type: "CLEAR_MOVEMENT_URGENT_FLAG",
  role: "coordinator",
  now: 101,
  movementId: "m1",
} as unknown as WardFlowEvent;

function run(outcome: WardCommandOutcome, who: string | undefined) {
  const pushed: ToastInput[] = [];
  const messages: string[] = [];
  const { result } = renderHook(() =>
    useUndoableStep({
      dispatch: () => outcome,
      rejections: [],
      now: 100,
      routeRole: "coordinator",
      toast: { push: (toast) => (pushed.push(toast), `t${pushed.length}`) },
      onMessage: (message) => messages.push(message),
    }),
  );
  act(() => result.current.run(step, { success: "Referral accepted", undo: () => undo, ...(who ? { who } : {}) }));
  return { pushed, messages };
}

describe("patient-event toasts name the person", () => {
  it("writes the person after the step, once", () => {
    expect(stepToastTitle("Referral accepted", WHO)).toBe(`Referral accepted for ${WHO}`);
    expect(stepToastTitle(`Referral accepted for ${WHO}`, WHO)).toBe(`Referral accepted for ${WHO}`);
    expect(undoneToastTitle("Referral accepted", WHO)).toBe(`Undone: Referral accepted for ${WHO}`);
  });

  it("an accepted step shows a toast that names the person it is for", () => {
    const { pushed } = run({ commandId: "c1", status: "accepted" }, WHO);
    expect(pushed.map((toast) => toast.title)).toEqual([`Referral accepted for ${WHO}`]);
  });

  it("a refused step names the person in the warning", () => {
    const { pushed } = run({ commandId: "c1", status: "refused", message: "Not allowed here." }, WHO);
    expect(pushed).toHaveLength(1);
    expect(pushed[0]!.tone).toBe("warning");
    expect(pushed[0]!.title).toContain(WHO);
  });
});
