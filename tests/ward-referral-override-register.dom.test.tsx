import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OverrideRegister } from "@/components/ward-management/override-register";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { allReferralOverrides, referralOverridesAtUnit } from "@/components/ward-management/ward-referral-overrides";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** R2-15-06: an override used to accept a referral stays in the register, undone or not. */
const NOW = NOW_ANCHOR;
const REASON = "Clinical urgency outweighs the mismatch" as const;
const WARD = "scgh-adult-open";

function overridden() {
  const seed = seedWardFlowState();
  const id = "RF-001";
  const accepted = wardFlowReducer(
    {
      ...seed,
      units: seed.units.map((unit) => (unit.id === WARD ? { ...unit, isClosed: false, closure: undefined } : unit)),
    },
    {
      type: "ACCEPT_REFERRAL",
      destinationKind: "psychiatric_ward",
      role: "coordinator",
      now: NOW,
      referralId: id,
      unitId: WARD,
      overrideReason: REASON,
    },
  );
  expect(accepted.rejections).toEqual([]);
  return { id, accepted };
}

describe("overrides used to accept a referral", () => {
  it("keeps the check, and marks the entry undone instead of losing it", () => {
    const { id, accepted } = overridden();
    const [entry, ...rest] = allReferralOverrides(accepted.referrals).filter((row) => row.referralId === id);
    expect(rest).toEqual([]);
    expect(entry!.override).toMatchObject({ at: NOW, reason: REASON, unitIds: [WARD], gate: expect.any(String) });

    const undone = wardFlowReducer(accepted, {
      type: "UNDO_REFERRAL_DECISION",
      role: "coordinator",
      now: NOW + 1,
      referralId: id,
    });
    expect(undone.rejections).toEqual([]);
    const after = allReferralOverrides(undone.referrals).filter((row) => row.referralId === id);
    expect(after).toHaveLength(1);
    expect(after[0]!.override.undoneAt).toBe(NOW + 1);
    expect(isValidSharedWardFlowState(JSON.parse(JSON.stringify(undone)))).toBe(true);

    render(<OverrideRegister entries={after} units={undone.units} now={NOW + 5} />);
    expect(screen.getByTestId(`ward-override-status-pill-${id}`)).toHaveTextContent("Undone");
    expect(screen.getByTestId(`ward-override-gate-${id}`)).toHaveTextContent("Check overridden:");
    expect(screen.getByTestId(`ward-override-reason-${id}`)).toHaveTextContent(REASON);
  });

  it("never tells another ward", () => {
    const { id, accepted } = overridden();
    const other = accepted.units.find((unit) => unit.id !== WARD)!;
    expect(referralOverridesAtUnit(accepted.referrals, other.id)).toEqual([]);
    const { state } = scopeWardFlowState(
      accepted,
      { role: "ward", scope: { kind: "ward", unitIds: [other.id] } },
      { now: NOW, places: wardPlaceLookup(accepted.units) },
    );
    expect(state.referrals.find((row) => row.id === id)?.acceptOverrides ?? []).toEqual([]);
  });
});
