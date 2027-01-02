// General audit 2 Jan 2027, fault 16: the examiner recorded is the examiner named, and an examination
// cannot be later than its own outcome. Synthetic seed only.
import { describe, expect, it } from "vitest";

import { examinedByWords, examinedRefusal } from "@/components/ward-management/ward-examination-record";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const LATER = "The time of the examination cannot be later than its outcome. Check both times.";
const seed = seedWardFlowState();
const open = seed.movements.find((movement) => !movement.closure && !movement.examination && movement.originEdId)!;
const act = (state: WardFlowState, event: Record<string, unknown>) =>
  wardFlowReducer(state, { role: "ed", now: NOW, movementId: open.id, ...event } as never);
const reasons = (before: WardFlowState, after: WardFlowState) =>
  after.rejections.slice(before.rejections.length).map((rejection) => rejection.reason);
const record = (examinedAt: number | undefined, happenedAt?: number) => ({
  type: "RECORD_EXAMINATION",
  outcome: "further_examination_ordered",
  examined: { by: "medical_practitioner", ...(examinedAt === undefined ? {} : { at: examinedAt }) },
  ...(happenedAt === undefined ? {} : { happenedAt }),
});

describe("who examined", () => {
  it("names the recorded examiner and never psychiatry for anyone else", () => {
    expect(examinedByWords({ by: "psychiatrist" })).toBe("Examined by a psychiatrist");
    expect(examinedByWords({ by: "medical_practitioner" })).toBe("Examined by a medical practitioner");
    expect(examinedByWords({ by: "amhp" })).toBe("Examined by an authorised mental health practitioner");
    expect(examinedByWords({ at: NOW })).toBe("Examination recorded");
    expect(examinedByWords(undefined)).toBe("Examination recorded");
  });
});

describe("the examination comes before its outcome", () => {
  it("refuses a later examination when recorded, and keeps an earlier or same one", () => {
    expect(reasons(seed, act(seed, record(NOW - 10, NOW - 100)))).toEqual([LATER]);
    expect(reasons(seed, act(seed, record(NOW - 100, NOW - 100)))).toEqual([]);
    expect(reasons(seed, act(seed, record(NOW - 10)))).toEqual([]);
    expect(reasons(seed, act(seed, record(undefined, NOW - 100)))).toEqual([]);
    expect(examinedRefusal({ at: NOW + 1 }, NOW)).toContain("later than now");
  });

  it("refuses it in a correction, and still loads one saved before this rule", () => {
    const saved = act(seed, record(NOW - 100, NOW - 90));
    const old: WardFlowState = {
      ...saved,
      movements: saved.movements.map((movement) =>
        movement.id === open.id
          ? { ...movement, examination: { ...movement.examination!, examined: { at: NOW - 10 } } }
          : movement,
      ),
    };
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(old)))).toBe(true);
    const correct = (examinedAt: number) => ({
      type: "CORRECT_EXAMINATION",
      expectedAt: NOW - 90,
      expectedOutcome: "further_examination_ordered",
      outcome: "further_examination_ordered",
      at: NOW - 90,
      examined: { by: "psychiatrist", at: examinedAt },
      reason: "Typing mistake",
      actingEdId: open.originEdId,
    });
    expect(reasons(old, act(old, correct(NOW - 20)))).toEqual([LATER]);
    expect(reasons(old, act(old, correct(NOW - 95)))).toEqual([]);
  });
});
