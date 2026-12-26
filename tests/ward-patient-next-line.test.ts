import { describe, expect, it } from "vitest";
import { BedSingle } from "lucide-react";

import { askedWardNames, nextStepLine } from "@/components/ward-management/patients/patient-next-line";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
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

describe("item 51: the person's one next-step line", () => {
  it("takes the red row that has waited longest for this person", () => {
    const items = [
      row("m1", "warning", 1, "Book transport", "Transport"),
      row("m1", "danger", 20, "Pull the bed", "Bed coordinator"),
      row("m1", "danger", 5, "Answer the request", "Ward"),
      row("m2", "danger", 1, "Other person", "Ward"),
    ];
    expect(nextStepLine(items, "m1", "Collection")).toBe("Next step: Answer the request · Waiting on: Ward");
  });
  it("falls back to the journey's step and names no one when no row exists", () => {
    expect(nextStepLine([], "m1", "Collection")).toBe("Next step: Collection · Waiting on: no one named");
    expect(nextStepLine([], "m1", undefined)).toBeNull();
  });

  it("RR-11: says No bed yet while one is sought, and names the wards still to answer", () => {
    expect(nextStepLine([], "m1", "Bed agreed", ["Ward A", "Ward B"])).toBe("No bed yet · Waiting on: Ward A, Ward B");
    expect(nextStepLine([], "m1", "Bed agreed", [])).toBe("No bed yet · Waiting on: no one named");
    expect(nextStepLine([row("m1", "danger", 5, "Answer the request", "Ward")], "m1", "Bed agreed", [])).toBe(
      "No bed yet · Next step: Answer the request · Waiting on: Ward",
    );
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
