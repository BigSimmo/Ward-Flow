import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import { referralState } from "../src/components/ward-management/ward-referrals";

/** L15-1: each decline guard gets a second, independent case, so no single test edit removes it. */
describe("DECLINE_REFERRAL guards", () => {
  const decline = (state: ReturnType<typeof seedWardFlowState>, referralId: string, unitId?: string) =>
    wardFlowReducer(state, {
      type: "DECLINE_REFERRAL",
      destinationKind: "psychiatric_ward",
      role: "coordinator",
      now: 700,
      referralId,
      ...(unitId ? { unitId } : {}),
      reason: "no_suitable_bed",
    } as never);

  it("refuses a second decline of a referral this same ward desk already declined", () => {
    const first = decline(seedWardFlowState("standard", {}), "RF-001");
    expect(first.rejections.length).toBe(0);
    expect(referralState(first.referrals.find((r) => r.id === "RF-001")!)).toBe("declined");
    const second = decline(first, "RF-001");
    expect(second.rejections.at(-1)?.reason).toMatch(/has already answered this referral \(declined\)/);
    expect(second.referrals.find((r) => r.id === "RF-001")).toEqual(first.referrals.find((r) => r.id === "RF-001"));
  });

  it("refuses a decline once another ward has accepted, and leaves the acceptance alone", () => {
    const before = seedWardFlowState("standard", {});
    const accepted = before.referrals.find(
      (r) =>
        referralState(r) === "accepted" &&
        r.destinations.length === 1 &&
        r.destinations[0].destination.kind === "psychiatric_ward",
    );
    expect(accepted).toBeDefined();
    const after = decline(before, accepted!.id, (accepted!.destinations[0].destination as { unitId?: string }).unitId);
    expect(after.rejections.at(-1)?.reason).toMatch(/already been accepted elsewhere/);
    expect(referralState(after.referrals.find((r) => r.id === accepted!.id)!)).toBe("accepted");
  });
});
