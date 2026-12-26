import { describe, expect, it } from "vitest";

import { edWardsAskedLine } from "@/components/ward-management/ed/ed-referral-status";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { awaitingWardAnswer, refusalDeclines, waitlistStands } from "@/components/ward-management/ward-waitlist";
import {
  DECLINE_REASON_WAITLIST_HINT,
  declineToastText,
} from "@/components/ward-management/ward/ward-decline-toast-text";

/**
 * R2-7-14 (Q23): a ward may record "No suitable bed" when three wards already have the person on
 * their wait list. The answer is saved with no wait list place. Synthetic data only.
 */
const ID = "WF-001";
const LISTED = ["rph-adult-secure", "scgh-adult-open", "arm-adult-open"];
const FOURTH = "bty-adult-secure";
const movementIn = (state: WardFlowState) => state.movements.find((movement) => movement.id === ID)!;

function send(state: WardFlowState, event: Record<string, unknown>) {
  return wardFlowReducer(state, { movementId: ID, ...event } as never);
}
const noBed = (state: WardFlowState, unitId: string, now: number) =>
  send(state, { type: "DECLINE", role: "ward", now, unitId, actingUnitId: unitId, reason: "no_bed" });

/** The person on three wait lists, with a fourth ward asked and still to answer. */
function threeListedFourthAsked() {
  const seeded = seedWardFlowState();
  // Placed directly: three wards' lists are full and the fourth has been asked.
  const base = LISTED.reduce((state, unitId, index) => {
    const referred = send(state, {
      type: "REFER_TO_UNITS",
      role: "coordinator",
      now: NOW_ANCHOR + index * 2,
      unitIds: [unitId],
    });
    return noBed(referred, unitId, NOW_ANCHOR + index * 2 + 1);
  }, seeded);
  expect(movementIn(base).waitlistedUnitIds).toEqual(LISTED);
  return {
    ...base,
    movements: base.movements.map((movement) =>
      movement.id === ID ? { ...movement, referredUnitIds: [...movement.referredUnitIds, FOURTH] } : movement,
    ),
  };
}

describe("No suitable bed when three wards already have the person waiting", () => {
  const before = threeListedFourthAsked();
  const after = noBed(before, FOURTH, NOW_ANCHOR + 10);
  const movement = movementIn(after);

  it("saves the answer without a wait list place, and not as a decline", () => {
    expect(after.rejections).toEqual(before.rejections);
    expect(movement.waitlistedUnitIds).toEqual(LISTED);
    expect(movement.referralAnswerHistory?.at(-1)).toMatchObject({ unitId: FOURTH, answer: "no_bed" });
    expect(waitlistStands(movement, FOURTH)).toBe(false);
    expect(refusalDeclines(movement)).toEqual([]);
    // The request stays open, but is no longer waiting for this ward's answer.
    expect(movement.referredUnitIds).toContain(FOURTH);
    expect(awaitingWardAnswer(movement, FOURTH)).toBe(false);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...after, rejections: [] })))).toBe(true);
  });

  it("tells the referrer, and the audit keeps which answer it was", () => {
    const notice = after.notices.at(-1)!;
    expect(notice.to).toMatchObject({ role: "ed" });
    expect(notice.sentence).toMatch(/ has no bed yet for .*\. The request stays open\.$/u);
    expect(
      edWardsAskedLine(movement, {
        now: NOW_ANCHOR + 10,
        unitName: (unitId) => after.units.find((unit) => unit.id === unitId)?.name,
      }),
    ).toContain("no bed yet");
    expect(after.auditEvents.at(-1)?.details).toMatchObject({ answer: "no_bed", unitId: FOURTH });
  });

  it("counts a repeat answer once, and says nothing about other wards", () => {
    const repeat = noBed(after, FOURTH, NOW_ANCHOR + 11);
    expect(repeat.rejections).toHaveLength(after.rejections.length + 1);
    expect(repeat.rejections.at(-1)!.reason).not.toMatch(/\d+ wards|other ward/u);
    expect(movementIn(repeat).declines).toEqual(movement.declines);
    // One set of words with or without a place, so the ward cannot tell the lists are full.
    for (const words of [declineToastText("no_suitable_bed", "Testname, Alex"), DECLINE_REASON_WAITLIST_HINT])
      expect(words).not.toMatch(/\d|other|full/u);
  });

  it("Undo takes the answer back", () => {
    const undone = send(after, {
      type: "UNDO_WARD_DECLINE",
      role: "ward",
      now: NOW_ANCHOR + 11,
      unitId: FOURTH,
      actingUnitId: FOURTH,
    });
    expect(undone.rejections).toEqual(after.rejections);
    expect(movementIn(undone)).toEqual(movementIn(before));
  });
});
