import { describe, expect, it } from "vitest";

/*
 * BedChart mock-up batch A1 (30 Nov 2026): the decide drawer's first sentence by referral type (U34)
 * and the phone +'s spoken name from the same gated list as its sheet (C4). Synthetic data only.
 */

import { referralAskSentence } from "@/components/ward-management/coordinator/home-referral-decision";
import { phoneCreateLabel } from "@/components/ward-management/shell/ward-phone-create-options";
import type { Referral } from "@/components/ward-management/ward-model";

const asked = (...kinds: string[]) =>
  ({ destinations: kinds.map((kind) => ({ destination: { kind } })) }) as unknown as Pick<Referral, "destinations">;

describe("U34: the decide drawer says what was asked", () => {
  it("calls a ward referral a request for a bed", () => {
    expect(referralAskSentence(asked("psychiatric_ward"))).toBe("A request for a bed.");
  });

  it("never calls an ED review a request for a bed", () => {
    expect(referralAskSentence(asked("emergency_department"))).toBe(
      "A request for a psychiatric review in the ED, not a bed.",
    );
  });

  it("names a community team ask", () => {
    expect(referralAskSentence(asked("community_team"))).toBe("A request for a community team, not a bed.");
  });
});

describe("C4: the phone + names only what its sheet holds", () => {
  it("lists every start for a desk that may make them all", () => {
    expect(phoneCreateLabel({ canRefer: true, canTriage: true, ids: ["delays", "wards", "add-patient"] })).toBe(
      "Create: new referral, triage, delay, bed or patient",
    );
  });

  it("never offers a referral or triage to a bed manager's desk", () => {
    expect(phoneCreateLabel({ canRefer: false, canTriage: false, ids: ["delays", "wards"] })).toBe(
      "Create: delay or bed",
    );
  });

  it("reads one start alone", () => {
    expect(phoneCreateLabel({ canRefer: false, canTriage: false, ids: ["wards"] })).toBe("Create: bed");
  });
});

describe("U29: the office reads State bed desk on screen, the saved value unchanged", () => {
  it("shows the stored escalation contact as State bed desk", async () => {
    const { escalationContactLabel, ESCALATION_CONTACTS } =
      await import("@/components/ward-management/ward-change-reasons");
    expect(ESCALATION_CONTACTS).toContain("State bed coordination desk");
    expect(escalationContactLabel("State bed coordination desk")).toBe("State bed desk");
    expect(escalationContactLabel("Duty psychiatrist")).toBe("Duty psychiatrist");
  });
});
