import { describe, expect, it } from "vitest";

import { oldestPullFirst } from "@/components/ward-management/ward/use-ward-unit-queues";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement } from "@/components/ward-management/ward-model";

// R2-10-10: "Pulled, not arrived" reads oldest pull first. Synthetic rows.
const row = (id: string, stage: string, admissionId?: string, pulled?: number) =>
  ({
    id,
    stage,
    admissionId,
    stageChanges: pulled === undefined ? [] : [{ to: "pulled", at: pulled }],
  }) as unknown as Movement;

describe("oldestPullFirst", () => {
  it("orders by the bed's pull time, else the recorded stage change, unknown and unpulled last", () => {
    const rows = [
      row("new", "pulled", undefined, 300),
      row("waiting", "accepted_awaiting_bed"),
      row("unknown", "pulled"),
      row("old", "moving", "AD-1"),
      row("mid", "handover_ready", undefined, 200),
    ];
    const admissions = [{ id: "AD-1", pulledAt: 100 }] as unknown as Admission[];
    expect(oldestPullFirst(rows, admissions).map((movement) => movement.id)).toEqual([
      "old",
      "mid",
      "new",
      "waiting",
      "unknown",
    ]);
  });
});
