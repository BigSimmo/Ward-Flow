import { describe, expect, it } from "vitest";

import { acceptedSentReferralFor } from "@/components/ward-management/patients/patient-open-work";
import { personLine } from "@/components/ward-management/referrals/referral-panel-parts";
import { outcomeDetail } from "@/components/ward-management/referrals/referral-ward-names";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { CommunitySenderCopy } from "@/components/ward-management/ward-referral-visibility";

/**
 * NEW-30/31/32/33/38: what a desk is deliberately not sent reads as not shown, never as not
 * recorded or not there. Synthetic data only.
 */
const state = seedWardFlowState();
const base = state.referrals.find((item) =>
  item.destinations.some((line) => line.destination.kind === "psychiatric_ward"),
)!;
const line = base.destinations.find((item) => item.destination.kind === "psychiatric_ward")!;
const hidden = { ...line, acceptedUnitId: undefined, declineReason: undefined };

describe("a community team's copy of a referral it sent", () => {
  it("says the reason is not shown, once for two wards", () => {
    const declined = { ...hidden, state: "declined" as const, decidedAt: 1 };
    const copy: CommunitySenderCopy = {
      ...base,
      sentOutcome: { kind: "declined", at: 1 },
      destinations: [declined, declined],
    };
    expect(outcomeDetail(copy, state.units).outcome).toMatch(/^2 × .*: Reason not shown to community teams$/u);
  });

  it("says the accepting ward is not shown, and the referral is still open on the patient page", () => {
    const copy: CommunitySenderCopy = {
      ...base,
      patientId: "PT-X",
      sentOutcome: { kind: "accepted", at: 1 },
      destinations: [{ ...hidden, state: "accepted" as const, decidedAt: 1 }],
    };
    expect(outcomeDetail(copy, state.units).outcome).toBe("a ward not shown to community teams");
    expect(acceptedSentReferralFor("PT-X", [copy])).toBe(copy);
    expect(acceptedSentReferralFor("PT-X", [{ ...copy, sentOutcome: { kind: "admitted" } }])).toBeUndefined();
  });

  it("does not call a withheld sex unrecorded", () => {
    const sent = { ...base, destinations: [] };
    expect(personLine(sent, true)).toBe(sent.ageBand);
    expect(personLine(sent)).toBe(`${sent.ageBand}, sex not recorded`);
  });
});
