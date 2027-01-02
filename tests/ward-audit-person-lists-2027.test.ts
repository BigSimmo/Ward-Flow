// General audit, 2 January 2027, faults 21 to 23: what a team page and a patient page say about a
// discharge, a withdrawn referral and a referral this desk sent. Synthetic data only.
import { describe, expect, it } from "vitest";

import { teamSinceItems } from "@/components/ward-management/community/community-screen-helpers";
import { senderReferralsFor } from "@/components/ward-management/patients/patient-open-work";
import { referralWaitingForTriage } from "@/components/ward-management/patients/patient-status-card";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";
import type { SenderReferralPartialView } from "@/components/ward-management/ward-partial-view-contract";

const base = seedWardFlowState().referrals.find((referral) => referral.patientId !== undefined)!;
const arm = { ...base.destinations[0]!, state: "queued" as const, withdrawnAt: undefined };
const queued: Referral = {
  ...structuredClone(base),
  id: "RF-A-1",
  patientId: "PT-A",
  raisedAt: 10,
  triagedAt: undefined,
  destinations: [arm],
};

describe("21: a discharge to the community is a change for the team", () => {
  it("counts this shift's discharges, and not earlier ones", () => {
    const items = teamSinceItems([], [], 100, 200, 0, [{ leftAt: 150 }, { leftAt: 50 }, { leftAt: null }]);
    expect(items.find((item) => item.id === "discharged")).toMatchObject({ value: 1, word: "discharged to you" });
  });
});

describe("22: a withdrawn referral waits for no triage", () => {
  it("drops the words once every arm is withdrawn", () => {
    expect(referralWaitingForTriage("PT-A", [queued], [])).toBe(true);
    const withdrawn = { ...queued, destinations: [{ ...arm, withdrawnAt: 12 }] };
    expect(referralWaitingForTriage("PT-A", [withdrawn], [])).toBe(false);
  });
});

describe("23: the sending desk's patient page reads the outcome it is told", () => {
  const copy: Referral = { ...queued, destinations: [] };
  const summary = (overrides: Partial<SenderReferralPartialView>): SenderReferralPartialView => ({
    id: copy.id,
    kind: "sender",
    state: "queued",
    withdrawn: false,
    decidedAt: null,
    visibleUntil: null,
    canWithdraw: false,
    informationNeeds: [],
    ...overrides,
  });

  it("reads an open one as awaiting an answer and a settled one as its outcome", () => {
    const open = senderReferralsFor("PT-A", [copy], () => summary({}));
    expect(open.open).toMatchObject({ referralId: copy.id, sent: true });
    expect(open.told.has(copy.id)).toBe(true);
    const declined = senderReferralsFor("PT-A", [copy], () => summary({ state: "declined", decidedAt: 20 }));
    expect(declined).toMatchObject({ open: undefined, outcome: "declined" });
    expect(senderReferralsFor("PT-A", [copy], () => summary({ withdrawn: true })).outcome).toBe("withdrawn");
  });

  it("leaves a referral this desk reads in full to the record", () => {
    const mine = senderReferralsFor("PT-A", [queued], () => undefined);
    expect(mine).toMatchObject({ open: undefined, outcome: undefined });
    expect(mine.told.size).toBe(0);
  });
});
