/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { WITHDRAWN_NOTICE_PREFIX, withUndoRecord } from "@/components/ward-management/ward-undo";
import type { UndoRecord } from "@/components/ward-management/ward-undo";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * H-22 (clinical safety log, 30 Nov 2026): Undo restores the wrong state. Two controls named in the
 * log: the sender sees the retraction after an Undo of an accepted referral, and the 50-record cap
 * never drops the newest record or lets two records share one subject. Synthetic seed data only.
 */
const accept: WardFlowEvent = {
  type: "ACCEPT_REFERRAL",
  role: "ward",
  now: NOW_ANCHOR,
  referralId: "RF-005",
  destinationKind: "psychiatric_ward",
  unitId: "bty-older-adult",
  actingUnitId: "bty-older-adult",
  bedNumber: 1,
} as WardFlowEvent;

describe("the sender sees the retraction after an Undo (H-22)", () => {
  const seed = seedWardFlowState();
  const accepted = wardFlowReducer(seed, accept);
  const record = (accepted.undoRecords ?? []).find((r) => r.kind === "referral-decision");

  it("setup: the acceptance raised notices and kept an undo record", () => {
    expect(accepted.rejections.length).toBe(seed.rejections.length);
    expect(record, "a referral-decision undo record").toBeDefined();
    expect((record as { noticeIds: string[] }).noticeIds.length).toBeGreaterThan(0);
  });

  const raisedIds = new Set((record as { noticeIds: string[] } | undefined)?.noticeIds ?? []);
  const undoEvent = (at: number): WardFlowEvent =>
    ({
      type: "UNDO_REFERRAL_DECISION",
      role: "ward",
      now: at,
      referralId: "RF-005",
      actingUnitId: "bty-older-adult",
    }) as WardFlowEvent;

  it("a notice the sender has not read is taken away, so nobody acts on a retracted decision", () => {
    const undone = wardFlowReducer(accepted, undoEvent(NOW_ANCHOR + 1));
    expect(undone.rejections.length, "undo accepted").toBe(accepted.rejections.length);
    expect(undone.notices.filter((notice) => raisedIds.has(notice.id))).toEqual([]);
  });

  it("a notice the sender already read stays, marked Withdrawn, so the reader is not left wondering", () => {
    let state: WardFlowState = accepted;
    for (const notice of accepted.notices.filter((candidate) => raisedIds.has(candidate.id))) {
      state = wardFlowReducer(state, {
        type: "MARK_NOTICE_READ",
        role: notice.to.role,
        now: NOW_ANCHOR + 1,
        noticeId: notice.id,
        ...(notice.to.placeId === undefined ? {} : { actingPlaceId: notice.to.placeId }),
      });
    }
    const read = state.notices.filter((notice) => raisedIds.has(notice.id) && notice.readAt !== undefined);
    expect(read.length, "at least one raised notice was marked read").toBeGreaterThan(0);
    const undone = wardFlowReducer(state, undoEvent(NOW_ANCHOR + 2));
    expect(undone.rejections.length).toBe(state.rejections.length);
    const kept = undone.notices.filter((notice) => raisedIds.has(notice.id));
    expect(kept.length).toBe(read.length);
    for (const notice of kept) expect(notice.sentence.startsWith(WITHDRAWN_NOTICE_PREFIX), notice.id).toBe(true);
    // The referral itself is back in the queue.
    expect(undone.referrals.find((referral) => referral.id === "RF-005")).toEqual(
      seed.referrals.find((referral) => referral.id === "RF-005"),
    );
  });
});

describe("the 50-record cap (H-22)", () => {
  const make = (index: number, subject: number): UndoRecord =>
    ({
      kind: "bed-placement",
      admissionId: `AD-${subject}`,
      unitId: "u",
      at: index,
      seq: index,
      role: "ward",
      beforeBed: null,
      afterBed: index,
    }) as UndoRecord;

  it("never exceeds 50, always keeps the newest, and keeps one record per subject (fuzz)", () => {
    let seedValue = 20261205;
    const next = () => {
      seedValue = (seedValue * 1664525 + 1013904223) % 4294967296;
      return seedValue / 4294967296;
    };
    for (let round = 0; round < 40; round++) {
      let records: UndoRecord[] = [];
      const subjects = 1 + Math.floor(next() * 120);
      const steps = 30 + Math.floor(next() * 200);
      for (let step = 0; step < steps; step++) {
        const record = make(step, Math.floor(next() * subjects));
        records = withUndoRecord(records, record);
        expect(records.length).toBeLessThanOrEqual(50);
        expect(records.at(-1), `round ${round} step ${step}`).toBe(record);
        const ids = records.map((r) => (r as { admissionId: string }).admissionId);
        expect(new Set(ids).size, "one record per subject").toBe(ids.length);
      }
    }
  });

  it("the 51st different subject drops only the oldest record", () => {
    let records: UndoRecord[] = [];
    for (let index = 0; index < 51; index++) records = withUndoRecord(records, make(index, index));
    expect(records).toHaveLength(50);
    expect(records[0]).toMatchObject({ admissionId: "AD-1" });
    expect(records.at(-1)).toMatchObject({ admissionId: "AD-50" });
  });
});
