import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { BED_PULL_UNDONE_REASON, isUndonePullJourney } from "@/components/ward-management/ward-undone-pull";
import { acceptedReferralAwaitingMovement } from "@/components/ward-management/ward-derivations";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { meaningfulBlocker } from "@/components/ward-management/movements/movements-screen-helpers";
import { wardRecentAnswers } from "@/components/ward-management/ward/ward-recent-answers";
import { useWardUnitQueues } from "@/components/ward-management/ward/use-ward-unit-queues";

/** FLOW-3 / FLOW-4: a pull that was undone is not a second acceptance or a resolution. Synthetic data only. */
const undone = (movement: Movement, id: Movement["id"], referralId: string): Movement => ({
  ...movement,
  id,
  referralId,
  closure: { at: movement.openedAt, outcome: "did_not_proceed", reason: BED_PULL_UNDONE_REASON },
});

describe("undone pull journeys", () => {
  const state = seedWardFlowState();
  const base = state.movements.find((movement) => movement.acceptedUnitId !== undefined)!;
  const unit = state.units.find((candidate) => candidate.id === base.acceptedUnitId)!;

  it("recognises only a did-not-proceed closure with the undo reason", () => {
    expect(isUndonePullJourney(undone(base, "WF-u1", "RF-1"))).toBe(true);
    expect(isUndonePullJourney(base)).toBe(false);
    expect(isUndonePullJourney({ closure: { at: 1, outcome: "did_not_proceed", reason: "Patient declined" } })).toBe(
      false,
    );
  });

  it("lists one acceptance for a referral pulled, undone and pulled again", () => {
    const first = undone(base, "WF-undone-1", "RF-SYN-1");
    const second = undone(base, "WF-undone-2", "RF-SYN-1");
    const live: Movement = { ...base, id: "WF-live", referralId: "RF-SYN-1", closure: undefined };
    const answersFor = (movements: Movement[]) =>
      renderHook(() =>
        useWardUnitQueues({ unit, bedReleases: [], leaveBeds: [], movements }),
      ).result.current.recentAnswers.filter((answer) => answer.movementId.startsWith("WF-"));
    expect(answersFor([first, second, live]).map((answer) => answer.movementId)).toEqual(["WF-live"]);
    // Undone and not pulled again: the acceptance still shows once.
    expect(answersFor([first, second]).map((answer) => answer.movementId)).toEqual(["WF-undone-2"]);
  });

  it("lists one acceptance in the Referrals tab's Answers to ED bed requests too (FLOW-3)", () => {
    const first = undone(base, "WF-undone-1", "RF-SYN-1");
    const second = undone(base, "WF-undone-2", "RF-SYN-1");
    const live: Movement = { ...base, id: "WF-live", referralId: "RF-SYN-1", closure: undefined };
    const ids = (movements: Movement[]) =>
      wardRecentAnswers(movements, unit.id)
        .filter((answer) => answer.movementId.startsWith("WF-"))
        .map((answer) => answer.movementId);
    expect(ids([first, second, live])).toEqual(["WF-live"]);
    expect(ids([first, second])).toEqual(["WF-undone-2"]);
    // A different referral's acceptance is never folded into this one.
    const other: Movement = { ...live, id: "WF-other", referralId: "RF-SYN-2" };
    expect(ids([first, other, live]).sort()).toEqual(["WF-live", "WF-other"]);
  });

  it("does not count an undone pull as the referral's journey (N-12)", () => {
    const seeded = state.referrals.find((candidate) => candidate.id === "RF-011")!;
    const accepted: Referral = {
      ...seeded,
      id: "RF-SYN-1",
      destinations: seeded.destinations.map((addressing) => ({ ...addressing, state: "accepted" as const })),
    };
    const live: Movement = { ...base, id: "WF-live", referralId: "RF-SYN-1", closure: undefined };
    const before = acceptedReferralAwaitingMovement(accepted, [], []);
    expect(acceptedReferralAwaitingMovement(accepted, [undone(base, "WF-undone-1", "RF-SYN-1")], [])).toBe(before);
    expect(acceptedReferralAwaitingMovement(accepted, [live], [])).toBe(false);
    expect(before).toBe(true);
  });

  it("stops showing the creation-time pull hold-up once the bed is pulled (FLOW-5)", () => {
    const waiting = { ...base, stage: "accepted_awaiting_bed", blocker: "Awaiting bed pull" } as Movement;
    expect(meaningfulBlocker(waiting)).toBe("Awaiting bed pull");
    expect(meaningfulBlocker({ ...waiting, stage: "pulled" } as Movement)).toBeNull();
  });
});
