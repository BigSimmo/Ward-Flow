/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { readyBedsWords, wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { REFUSAL_NOT_RECORDABLE, refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { overridesToReview, todaysReview } from "@/components/ward-management/review/todays-review-derivations";
import type { AuditEvent } from "@/components/ward-management/ward-audit";
import { saveProblem } from "@/components/ward-management/ward-save-failure";
import {
  applyStepUndo,
  PHONE_ALERT_NOT_RECALLED,
  undoRaisedNotices,
  WITHDRAWN_NOTICE_PREFIX,
  withdrawnNotice,
} from "@/components/ward-management/ward-undo";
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

describe("undone overrides in Today's review (R21)", () => {
  const override = {
    id: "A-1",
    sequence: 1,
    generation: 0,
    at: NOW_ANCHOR - 5,
    actor: { role: "coordinator" },
    subject: { kind: "referral", referralId: "R-1", patientId: null },
    outcome: "accepted",
    reasonCode: "accepted",
    origin: "captured-this-session",
    category: "override",
    action: "ACCEPT_IN_PRINCIPLE",
    details: { reason: null, overrideFactRecorded: true, targets: [] },
  } as unknown as AuditEvent;
  const undo = {
    ...override,
    id: "A-2",
    sequence: 2,
    at: NOW_ANCHOR - 1,
    category: "undo",
    action: "UNDO_ACCEPT_IN_PRINCIPLE",
    details: { undoneAction: "ACCEPT_IN_PRINCIPLE", decidedAt: NOW_ANCHOR - 5 },
  } as unknown as AuditEvent;
  const run = (auditEvents: AuditEvent[]) =>
    todaysReview({
      declines: [],
      auditEvents,
      auditReviews: [],
      rejections: [],
      problems: [],
      generation: 0,
      now: NOW_ANCHOR,
    });
  it("leaves an override to review when nothing took it back", () => {
    const review = run([override]);
    expect(overridesToReview(review.todos)).toBe(1);
  });
  it("drops an undone override from the to-review list and marks its line undone", () => {
    const review = run([override, undo]);
    expect(overridesToReview(review.todos)).toBe(0);
    expect(review.todos.some((todo) => todo.kind === "override")).toBe(false);
    const line = review.events.find((event) => event.kind === "override");
    expect(line).toMatchObject({ kind: "override", undone: true });
  });
});

describe("Undo of a step that raised notices (R7, R10)", () => {
  const record = (rows: unknown[]) =>
    [
      {
        kind: "step",
        undoType: "UNDO_ACCEPT_IN_PRINCIPLE",
        action: "ACCEPT_IN_PRINCIPLE",
        subjectId: "R-1",
        at: 1,
        role: "coordinator",
        unitId: null,
        changes: [{ slice: "notices", mode: "append", start: 0, rows }],
      },
    ] as never;
  it("says an alert already sent cannot be recalled only when notices were raised", () => {
    expect(undoRaisedNotices(record([{ id: "N" }]), "UNDO_ACCEPT_IN_PRINCIPLE", "R-1")).toBe(true);
    expect(undoRaisedNotices(record([]), "UNDO_ACCEPT_IN_PRINCIPLE", "R-1")).toBe(false);
    expect(undoRaisedNotices(undefined, "UNDO_ACCEPT_IN_PRINCIPLE", "R-1")).toBe(false);
    expect(PHONE_ALERT_NOT_RECALLED).toMatch(/cannot be recalled/);
  });
  it("says a save that never left the browser was not saved", () => {
    expect(saveProblem("recoveryNotRecorded")).toMatch(/was not saved/);
  });
});
