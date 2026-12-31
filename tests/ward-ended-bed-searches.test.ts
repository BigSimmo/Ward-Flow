import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  ENDED_SEARCH_OTHER,
  endedBedSearches,
  endedSearchReason,
} from "@/components/ward-management/reports/ended-bed-searches";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { DIVERSION_REASONS, STOP_TRANSPORT_REASONS } from "@/components/ward-management/ward-change-reasons";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { BED_PULL_UNDONE_REASON } from "@/components/ward-management/ward-undone-pull";

const base = seedWardFlowState().movements[0]!;
const WEEK = { start: 1000, countedEnd: 2000 };
const closed = (id: string, reason: string, patch: Partial<Movement> = {}, at = 1500): Movement =>
  ({
    ...base,
    id,
    patientId: `P-${id}`,
    referralId: undefined,
    openedAt: 500,
    edOutcome: undefined,
    transport: undefined,
    withdrawnReferrals: [],
    unwinds: [],
    closure: { at, outcome: "did_not_proceed", reason },
    ...patch,
  }) as Movement;
const personOf = (subject: Movement | Admission) => (subject as { patientId?: string }).patientId;
const count = (movements: Movement[], stays: Partial<Admission>[] = []) =>
  endedBedSearches(movements, stays as Admission[], WEEK, personOf);

describe("R2-39-05: bed searches that ended without a bed", () => {
  it("groups the engine's sentences and adds up to the total, whatever the words", () => {
    const result = count([
      closed("1", "The referrer withdrew the referral"),
      closed("2", "The referral was recorded as withdrawn by its referrer"),
      closed("3", "The coordinator revoked the accepted referral"),
      closed("4", "Examination recorded (no order made)"),
      closed("5", "Pulled bed released after the examination (no order made)"),
      closed("6", "Referred to community mental health team: Any", { edOutcome: "for_community_follow_up" }),
      closed("7", "Some words from an older record"),
      closed("8", ""),
    ]);
    expect(result.total).toBe(8);
    expect(result.byReason.reduce((sum, row) => sum + row.count, 0)).toBe(8);
    expect(Object.fromEntries(result.byReason.map((row) => [row.reason, row.count]))).toEqual({
      "Withdrawn by the referrer": 2,
      "Withdrawn by the coordinator": 1,
      "Examination outcome": 2,
      "For community follow-up": 1,
      // The words nobody recognises, and the record with none (or a copy that withholds them).
      [ENDED_SEARCH_OTHER]: 2,
    });
  });

  it("tells a stopped transport from a diversion, even where the two lists share a sentence", () => {
    const shared = "The receiving ward can no longer take the patient";
    expect(STOP_TRANSPORT_REASONS).toContain(shared);
    expect(DIVERSION_REASONS).toContain(shared);
    expect(endedSearchReason(closed("s", shared, { transport: { stoppedAt: 1500 } as never }))).toBe(
      "Transport stopped",
    );
    expect(endedSearchReason(closed("d", shared, { transport: { diversion: { reason: shared } } as never }))).toBe(
      "Diverted on the way",
    );
  });

  it("leaves out undone pulls, also where a scoped copy withholds the sentence", () => {
    const undone = { unwinds: [{ at: 1500, kind: "pull_released", by: "", reason: "" }] } as never;
    expect(count([closed("1", BED_PULL_UNDONE_REASON), closed("2", "", undone)])).toEqual({ total: 0, byReason: [] });
  });

  it("reads a withheld reason from the codes a scoped copy keeps", () => {
    const withdrawn = { withdrawnReferrals: [{ unitId: "w", at: 1500, reason: "coordinator_withdrew" }] } as never;
    expect(endedSearchReason(closed("1", "", withdrawn))).toBe("Withdrawn by the coordinator");
  });

  it("leaves out anyone who did get a bed, and counts only closures inside the week", () => {
    const search = closed("1", "The referrer withdrew the referral", { referralId: "RF-1" });
    expect(count([search]).total).toBe(1);
    // Same referral, even after the week; same person, inside the week.
    expect(count([search], [{ arrivedAt: 2500, referralId: "RF-1" }]).total).toBe(0);
    expect(count([search], [{ arrivedAt: 1800, referralId: null, patientId: "P-1" } as never]).total).toBe(0);
    // An earlier stay, and a later stay on another referral, are not this search's bed.
    expect(count([search], [{ arrivedAt: 100, referralId: "RF-1" }]).total).toBe(1);
    expect(count([search], [{ arrivedAt: 2500, referralId: "RF-2", patientId: "P-1" } as never]).total).toBe(1);
    expect(
      count([
        closed("a", "x", {}, 999),
        closed("b", "x", {}, 1000),
        closed("c", "x", {}, 2000),
        closed("d", "x", { closure: { at: 1500, outcome: "arrived", reason: "x" } }),
      ]).total,
    ).toBe(1);
  });

  it("knows every fixed sentence the engine closes a search with", () => {
    const engine = [
      "ward-flow-referral-send-events.ts",
      "ward-flow-record-events.ts",
      "ward-flow-placement-events.ts",
      "ward-flow-after-examination-events.ts",
      "ward-flow-transport-events.ts",
    ]
      .map((file) => readFileSync(`src/components/ward-management/${file}`, "utf8"))
      .join("\n");
    for (const sentence of [
      "The referrer withdrew the referral",
      "The coordinator withdrew the referral",
      "The referrer revoked the accepted referral",
      "The coordinator revoked the accepted referral",
      "The referral was recorded as withdrawn by its referrer",
      "Pulled bed released",
      "Pulled bed released after the examination",
    ]) {
      expect(engine).toContain(`"${sentence}"`);
      expect(endedSearchReason(closed("1", sentence))).not.toBe(ENDED_SEARCH_OTHER);
    }
    expect(engine).toContain("`Examination recorded (");
  });
});
