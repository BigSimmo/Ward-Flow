/**
 * REG-13 (26 Dec 2026): the coordinator's Referrals top counts wards that are late answering, apart from
 * Decision overdue, and names a Tier 1 person among them. Synthetic data only.
 */
import { describe, expect, it } from "vitest";

import { tier1OverdueWords, wardAnswersOverdue } from "@/components/ward-management/referrals/ward-answers-overdue";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
const NOW = NOW_ANCHOR;
const [WARD_A, WARD_B] = seed.units.map((unit) => unit.id);
const asked = (id: string, minutes: number, urgency: Movement["urgency"], wards = [WARD_A!]): Movement => ({
  ...seed.movements.find((movement) => movement.id === "WF-002")!,
  id: id as Movement["id"],
  stage: "destination_review",
  urgency,
  referralId: undefined,
  referredAt: NOW - minutes,
  referralDecisionOpenedAt: undefined,
  referredUnitIds: wards,
  declines: [],
  acceptedUnitId: undefined,
  closure: undefined,
});
const count = (movements: Movement[]) => wardAnswersOverdue(movements, [], NOW, seed.configuration, seed.units);

describe("ward answers overdue", () => {
  it("counts each person once, only past the answer target", () => {
    const late = seed.configuration.referralDecisionTargetMinutes + 5;
    expect(count([asked("WF-901", late, 2, [WARD_A!, WARD_B!]), asked("WF-902", 5, 1)])).toEqual({
      count: 1,
      tier1: [],
    });
  });

  it("names the longest waiting Tier 1 person and says how many more there are", () => {
    const late = seed.configuration.referralDecisionTargetMinutes;
    const { tier1 } = count([
      asked("WF-901", late + 5, 1),
      asked("WF-902", late + 60, 1),
      asked("WF-903", late + 90, 2),
    ]);
    expect(tier1.map((subject) => subject.id)).toEqual(["WF-902", "WF-901"]);
    expect(tier1OverdueWords(tier1, (subject) => subject.id)).toBe("Tier 1: WF-902 and 1 more");
    expect(tier1OverdueWords([], String)).toBeUndefined();
  });
});
