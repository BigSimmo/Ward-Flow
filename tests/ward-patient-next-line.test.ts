import { describe, expect, it } from "vitest";
import { BedSingle } from "lucide-react";

import { askedWardNames, nextStepLine } from "@/components/ward-management/patients/patient-next-line";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { InboxItem } from "@/components/ward-management/ward-derivations";

const row = (movementId: string, tone: "danger" | "warning", since: number, title: string, owner: string) =>
  ({
    id: `${movementId}-${title}`,
    kind: "fact",
    tone,
    icon: BedSingle,
    title,
    detail: "",
    owner,
    movementId,
    since,
  }) as InboxItem;

const PULL = { label: "Pull the bed", owner: "Receiving ward" };

describe("item 51 and REG-60: the person's one next-step line", () => {
  it("names the shared next step, then the red row that has waited longest for this person", () => {
    const items = [
      row("m1", "warning", 1, "Book transport", "Transport"),
      row("m1", "danger", 20, "Transport booking overdue", "Bed coordinator"),
      row("m1", "danger", 5, "Referral waiting for an answer", "Ward"),
      row("m2", "danger", 1, "Other person", "Ward"),
    ];
    expect(nextStepLine(items, "m1", PULL, "Collection")).toBe(
      "Next step: Pull the bed · Waiting on: Receiving ward · Referral waiting for an answer",
    );
  });
  it("leaves out a red row that only repeats the step", () => {
    const agreed = {
      ...row("m1", "danger", 1, "Bed agreed, not pulled", "Ward"),
      id: `${INBOX_CATEGORIES.bed_agreed_pull.idPrefix}m1`,
    };
    expect(nextStepLine([agreed], "m1", PULL, undefined)).toBe("Next step: Pull the bed · Waiting on: Receiving ward");
  });
  it("falls back to the journey's step and names no one when there is no shared step", () => {
    expect(nextStepLine([], "m1", null, "Collection")).toBe("Next step: Collection · Waiting on: not recorded");
    expect(nextStepLine([], "m1", null, undefined)).toBeNull();
  });

  it("RR-11: says No bed yet while one is sought, and names the wards still to answer", () => {
    const answer = { label: "Ward answer", owner: "Receiving ward" };
    expect(nextStepLine([], "m1", answer, "Bed agreed", ["Ward A", "Ward B"])).toBe(
      "No bed yet · Next step: Ward answer · Waiting on: Ward A, Ward B",
    );
    expect(nextStepLine([], "m1", answer, "Bed agreed", [])).toBe(
      "No bed yet · Next step: Ward answer · Waiting on: Receiving ward",
    );
    expect(nextStepLine([], "m1", null, "Bed agreed", [])).toBe("No bed yet · Waiting on: not recorded");
  });

  it("RR-11: names no ward to a restricted sender or a desk outside the bed search", () => {
    const { movements, units } = seedWardFlowState();
    const [first, second] = units;
    const movement = { ...movements[0]!, referredUnitIds: [first!.id, second!.id], waitlistedUnitIds: [] };
    const names = [first!.name, second!.name];
    expect(askedWardNames(movement, units, { role: "coordinator", restricted: false })).toEqual(names);
    expect(askedWardNames(movement, units, { role: "ed", restricted: false })).toEqual(names);
    expect(askedWardNames(movement, units, { role: "ward", restricted: true })).toEqual([]);
    expect(askedWardNames(movement, units, { role: "community", restricted: false })).toEqual([]);
  });
});
