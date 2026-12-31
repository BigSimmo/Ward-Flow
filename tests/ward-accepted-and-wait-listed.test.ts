// 26 Dec 2026 fixes: R2-7-05 (Handover never chases a ward that has answered with its wait list),
// REG-29 (accepted people lead "Place or move") and FE-65 (a ready bed may already be promised).
import { describe, expect, it } from "vitest";

import { acceptedWithNoBedNamed } from "@/components/ward-management/capacity/capacity-accepted-not-pulled";
import { destinationText, nextStep, toHandoverRow } from "@/components/ward-management/handover/handover-model";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { boardWaitingReferrals } from "@/components/ward-management/ward/ward-screen-board-waiting";

const state = seedWardFlowState();
const [first, second, third] = state.units;
const base = state.movements.find((each) => each.stage === "placement_requested") ?? state.movements[0]!;

function asked(waitlisted: string[]): Movement {
  return {
    ...structuredClone(base),
    acceptedUnitId: undefined,
    referredUnitIds: [first!.id, second!.id, third!.id],
    withdrawnReferrals: [],
    declines: [],
    waitlistedUnitIds: waitlisted,
    referralAnswerHistory: waitlisted.map((unitId) => ({ unitId, at: NOW_ANCHOR - 30, answer: "waitlisted" })),
  } as unknown as Movement;
}
const row = (movement: Movement) => toHandoverRow(movement, state.units, state.patients, state.referrals);

describe("R2-7-05: a ward's wait list is an answer", () => {
  it("counts only the wards that have not answered", () => {
    const some = row(asked([first!.id]));
    expect(some.asked.filter((ward) => !ward.waitlisted).map((ward) => ward.unitId)).toEqual([second!.id, third!.id]);
    expect(some.asked.filter((ward) => ward.waitlisted).map((ward) => ward.unitId)).toEqual([first!.id]);
    expect(destinationText(some)).toBe(`2 wards reviewing, on the wait list at ${first!.name}`);
  });

  it("asks nobody to chase when every ward has answered", () => {
    const all = row(asked([first!.id, second!.id, third!.id]));
    expect(all.asked.filter((ward) => !ward.waitlisted)).toEqual([]);
    expect(destinationText(all)).toBe("On 3 wait lists");
    expect(JSON.stringify(nextStep(all, NOW_ANCHOR, NOW_ANCHOR + 120, () => 0))).not.toMatch(/chase/i);
  });
});

describe("REG-29: Place or move", () => {
  it("puts people already accepted first and marks them", () => {
    const incoming = { ...asked([]), id: "WF-INCOMING" } as unknown as Movement;
    const accepted = {
      ...asked([]),
      id: "WF-ACCEPTED",
      stage: "accepted_awaiting_bed",
      acceptedUnitId: first!.id,
    } as unknown as Movement;
    const rows = boardWaitingReferrals({
      inboxEntries: [],
      movements: [incoming, accepted],
      admissions: [],
      incoming: [incoming],
      accepted: [accepted],
      unitId: first!.id,
      units: state.units,
      now: NOW_ANCHOR,
      resolvePatientIdentity: () => ({ formalName: "Synthetic, Person", umrn: "Not recorded" }) as never,
    });
    expect(rows.map((each) => [each.id, each.accepted === true])).toEqual([
      ["WF-ACCEPTED", true],
      ["WF-INCOMING", false],
    ]);
  });
});

describe("N-09: the Bed board chip names its clock", () => {
  it("says since the request only when no referral time is recorded", () => {
    const rows = (referredAt: number | undefined) =>
      boardWaitingReferrals({
        inboxEntries: [],
        movements: [],
        admissions: [],
        incoming: [{ ...asked([]), referredAt }],
        unitId: first!.id,
        units: state.units,
        now: NOW_ANCHOR,
        resolvePatientIdentity: () => ({ formalName: "Synthetic, Person", umrn: "Not recorded" }) as never,
      });
    expect(rows(NOW_ANCHOR - 60)[0]?.waitClock).toBeUndefined();
    expect(rows(undefined)[0]?.waitClock).toBe("since the request");
  });
});

describe("FE-65: accepted with no bed named", () => {
  it("counts them for the wards in view only, and drops one once a bed is named", () => {
    const waiting = acceptedNotPulled(acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements));
    const all = acceptedWithNoBedNamed(state.units, state.movements, state.referrals);
    expect(all).toBeGreaterThanOrEqual(waiting.length);
    expect(acceptedWithNoBedNamed([], state.movements, state.referrals)).toBe(0);
    const { referral, unitId } = waiting[0]!;
    const named = state.referrals.map((each) =>
      each.id !== referral.id
        ? each
        : {
            ...each,
            destinations: each.destinations.map((arm) =>
              arm.acceptedUnitId === unitId ? { ...arm, heldBedNumber: 1 } : arm,
            ),
          },
    );
    expect(acceptedWithNoBedNamed(state.units, state.movements, named)).toBe(all - 1);
  });
});
