import { describe, expect, it } from "vitest";
import { BedSingle } from "lucide-react";

import { nextStepLine } from "@/components/ward-management/patients/patient-next-line";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { InboxItem } from "@/components/ward-management/ward-derivations";

const base = seedWardFlowState().movements[0]!;
const asked = {
  ...base,
  closure: undefined,
  escalation: undefined,
  acceptedUnitId: undefined,
  stage: "destination_review",
  referredUnitIds: ["a", "b", "c"],
  waitlistedUnitIds: [],
  referralAnswerHistory: [],
  declines: [],
  withdrawnReferrals: [],
} as unknown as Movement;
const listed = {
  ...asked,
  waitlistedUnitIds: ["a", "b", "c"],
  referralAnswerHistory: ["a", "b", "c"].map((unitId) => ({ unitId, at: 1, answer: "waitlisted" })),
} as unknown as Movement;
const sender = (fields: Partial<SenderMovementPartialView>): SenderMovementPartialView => ({
  id: base.id,
  kind: "sender",
  visibleUntil: null,
  destinationStatus: "awaiting_answer",
  nextStep: "wait",
  progress: "awaiting_answer",
  ...fields,
});

describe("item 51: the person's one next-step line follows the Movements rule (D-675)", () => {
  it("names the ward while a ward owes an answer", () => {
    expect(nextStepLine([], asked, NOW_ANCHOR, undefined, "Bed agreed")).toBe(
      "Next step: Ward answer · Waiting on: Receiving ward",
    );
  });
  it("says how many wards wait-listed them, and to ask more (D-677)", () => {
    expect(nextStepLine([], listed, NOW_ANCHOR, undefined, "Bed agreed")).toBe(
      "Next step: Ask more wards · Wait-listed by 3 wards · Waiting on: Coordinator",
    );
  });
  it("reads the sender's summary when the wards asked are left out of its copy", () => {
    const masked = { ...asked, referredUnitIds: [] } as Movement;
    expect(nextStepLine([], masked, NOW_ANCHOR, sender({}), "Bed agreed")).toContain("Waiting on: Receiving ward");
    expect(nextStepLine([], masked, NOW_ANCHOR, sender({ nextStep: "refer" }), "Bed agreed")).toBe(
      "Next step: Ask more wards · Waiting on: Coordinator",
    );
  });
  it("names no one when this desk's copy cannot say", () => {
    const masked = { ...asked, referredUnitIds: [] } as Movement;
    expect(nextStepLine([], masked, NOW_ANCHOR, null, "Bed agreed")).toBe(
      "Next step: Bed agreed · Waiting on: not recorded",
    );
    expect(nextStepLine([], masked, NOW_ANCHOR, null, undefined)).toBeNull();
  });
  it("adds the red row that has waited longest, never one that repeats the step (REG-60)", () => {
    const row = (id: string, tone: "danger" | "warning", since: number, title: string, movementId: string = base.id) =>
      ({ id, kind: "fact", tone, icon: BedSingle, title, detail: "", owner: "Ward", movementId, since }) as InboxItem;
    const items = [
      row("a", "warning", 1, "Book transport"),
      row("b", "danger", 20, "Transport booking overdue"),
      row("c", "danger", 5, "Referral waiting for an answer"),
      row("d", "danger", 1, "Other person", "someone-else"),
      row(`${INBOX_CATEGORIES.bed_agreed_pull.idPrefix}x`, "danger", 0, "Bed agreed, not pulled"),
    ];
    expect(nextStepLine(items, asked, NOW_ANCHOR, undefined, undefined)).toBe(
      "Next step: Ward answer · Waiting on: Receiving ward · Referral waiting for an answer",
    );
  });
});
