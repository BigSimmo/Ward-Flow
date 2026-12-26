import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { openRaisedFromEd } from "@/components/ward-management/referrals/referral-ed-raised";
import { edWaitFigures } from "@/components/ward-management/statistics/statistics-ed-waits";
import { sortRows, type HandoverRow } from "@/components/ward-management/handover/handover-model";
import { sortCensusRows, type CensusRow } from "@/components/ward-management/search/patient-census";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { byLongestWait } from "@/components/ward-management/movements/movements-derivations";
import { queueOrder } from "@/components/ward-management/ward-priority";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** D-684: people who arrived in the same minute keep one order, by record, on every list. */
const NOW = NOW_ANCHOR;
const template = seedWardFlowState().movements.find((movement) => !movement.closure && movement.originEdId)!;
const tied = (["WF-9100", "WF-012", "WF-999", "WF-002"] as const).map((id) => ({
  ...template,
  id,
  openedAt: NOW - 300,
  requestedAt: undefined,
  referredAt: undefined,
  edArrivalNotRecorded: undefined,
}));
const RECORD_ORDER = ["WF-002", "WF-012", "WF-999", "WF-9100"];
const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

describe("the one tie rule for lists sorted by wait or arrival (D-684)", () => {
  it("is the order the records are stored in", () => {
    const { movements } = seedWardFlowState();
    expect(ids([...movements].sort(byRecordOrder))).toEqual(ids(movements));
  });

  it("gives the same order on the Home queue, Movements, ED, Handover, Patients and Statistics lists", () => {
    const edId = template.originEdId!;
    const handover = tied.map((movement) => ({ ...movement, movement, tier: 2 }) as unknown as HandoverRow);
    const census = tied.map((movement) => ({ key: movement.id, name: "Z, A", waitMinutes: 300, tier: 2 }) as CensusRow);
    expect(ids(queueOrder(tied, NOW))).toEqual(RECORD_ORDER);
    expect(ids(byLongestWait(tied, NOW, DEFAULT_DUE_SOON_THRESHOLDS))).toEqual(RECORD_ORDER);
    expect(ids(openRaisedFromEd(tied, edId))).toEqual(RECORD_ORDER);
    for (const sort of ["wait", "tier", "due"] as const) expect(ids(sortRows(handover, sort))).toEqual(RECORD_ORDER);
    expect(sortCensusRows(census, "wait", () => false).map((row) => row.key)).toEqual(RECORD_ORDER);
    expect(edWaitFigures(tied, edId, NOW).waitingMovements.map((entry) => entry.movement.id)).toEqual(RECORD_ORDER);
  });

  it("does not depend on what a desk's own list leaves out", () => {
    const fewer = tied.filter((movement) => movement.id !== "WF-012");
    expect(ids(queueOrder(fewer, NOW))).toEqual(RECORD_ORDER.filter((id) => id !== "WF-012"));
  });

  it("leaves no list sorted by wait or arrival without it", () => {
    const root = join(process.cwd(), "src/components");
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((file) => /\.tsx?$/u.test(file));
    const bare = files.flatMap((file) =>
      [
        ...readFileSync(join(root, file), "utf8").matchAll(
          /\(\(?(?:a|left|x), (?:b|right|y)\)? =>\s+(?:(?:a|b|left|right|x|y)(?:\.movement|\.referral)?\.(?:openedAt|waited|waitMinutes|waitedMinutes)) - [\w.]+(?=[),\s])(?!\s*\|\|)/gu,
        ),
      ].map((match) => `${file}: ${match[0]}`),
    );
    // Not lists of people: one person's own requests, and the practice run's own first request.
    expect(bare.map((line) => line.split(":")[0]!.split(/[\\/]/u).pop()).sort()).toEqual([
      "accepted-ward-referral.ts",
      "missed-requests-check.ts",
      "referral-record-prefill.ts",
      "referral-record-prefill.ts",
      "ward-practice-steps.ts",
    ]);
  });
});
