/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { readyBedsWords, wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { REFUSAL_NOT_RECORDABLE, refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { applyStepUndo, WITHDRAWN_NOTICE_PREFIX, withdrawnNotice } from "@/components/ward-management/ward-undo";
import { NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

/** 1 Dec reliability audit lows and G6 (partial load shows unknown, never 0 beds). Synthetic seed only. */
describe("refusal wording for developer phrases (R25)", () => {
  it("never shows 'finite', 'instant' or 'byte size' to a desk", () => {
    for (const reason of [
      "Departure needs a finite time and a listed destination",
      "RECORD_SUPPORT_NOTIFICATION now must be a finite instant",
      "The attachment needs a non-empty file with a valid byte size.",
    ])
      expect(refusalReasonText(reason)).toBe(REFUSAL_NOT_RECORDABLE);
  });
  it("leaves a plain reason as written", () => {
    expect(refusalReasonText("This person already has a bed")).toBe("This person already has a bed");
  });
});

describe("Undo of a notice that was already read (R3)", () => {
  const notice = { id: "N-1", sentence: "RPH accepted the referral", readAt: 100 };
  it("keeps a read notice, marked withdrawn, and drops an unread one", () => {
    expect(withdrawnNotice(notice)?.sentence).toBe(`${WITHDRAWN_NOTICE_PREFIX}RPH accepted the referral`);
    expect(withdrawnNotice({ id: "N-2", sentence: "Unread" })).toBeUndefined();
    expect(withdrawnNotice(withdrawnNotice(notice)!)?.sentence).toBe(
      `${WITHDRAWN_NOTICE_PREFIX}RPH accepted the referral`,
    );
  });
  it("applies to the notices a step raised, in both write modes", () => {
    const append = applyStepUndo(
      { notices: [{ id: "N-0", sentence: "Older", readAt: 1 }, notice, { id: "N-2", sentence: "Unread" }] },
      {
        changes: [{ slice: "notices", mode: "append", start: 1, rows: [notice, { id: "N-2", sentence: "Unread" }] }],
      } as never,
    );
    expect(append.notices.map((row) => row.sentence)).toEqual([
      "Older",
      `${WITHDRAWN_NOTICE_PREFIX}RPH accepted the referral`,
    ]);
    const keyed = applyStepUndo({ notices: [notice] }, {
      changes: [{ slice: "notices", mode: "row", id: "N-1", before: null, after: notice, index: 0 }],
    } as never);
    expect(keyed.notices[0]?.sentence.startsWith(WITHDRAWN_NOTICE_PREFIX)).toBe(true);
  });
});

describe("beds ready with no wards loaded (G6)", () => {
  const state = seedWardFlowState();
  const base = {
    movements: state.movements,
    referrals: state.referrals,
    bedReleases: state.bedReleases,
    leaveBeds: state.leaveBeds,
    admissions: state.admissions,
    now: NOW_ANCHOR,
    sites: wardSites,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  };
  it("is unknown, not zero, when no ward has loaded", () => {
    const counts = wardNavCounts({ ...base, units: [] });
    expect(counts.capacity?.unknown).toBe(true);
    expect(readyBedsWords(counts.capacity, 0)).toMatchObject({ figure: "Unknown", noun: "bed count", known: false });
  });
  it("is a plain number once wards have loaded", () => {
    const counts = wardNavCounts({ ...base, units: state.units });
    expect(counts.capacity?.unknown).toBeUndefined();
    expect(readyBedsWords(counts.capacity, 0).known).toBe(true);
  });
  it("says one bed in the singular", () => {
    expect(readyBedsWords({ value: 1 }, 0)).toMatchObject({ figure: "1", noun: "bed ready now" });
  });
});
