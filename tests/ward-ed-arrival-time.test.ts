// Item 2, step B1 (D-296; Josh's answers of 30 Nov 2026): the ED arrival time typed on "Ask for a
// bed" starts the ED clock (`openedAt`); `requestedAt` keeps when the request was made. The ED desk
// or a coordinator corrects it with RECORD_ED_ARRIVAL_TIME until the request closes, and every
// earlier time is kept. Synthetic data only.
import { describe, expect, it } from "vitest";

import {
  edArrivalElapsedMinutes,
  edHomeSummaries,
  edHomeTotals,
} from "@/components/ward-management/ed/ed-home-derivations";
import { edClearanceMedian, edClearanceTime } from "@/components/ward-management/ed/ed-clearance-time";
import { edAccessRisk } from "@/components/ward-management/forecast/ed-access-risk";
import { referralStillOpen } from "@/components/ward-management/referral-still-open";
import { missedRequestCheck } from "@/components/ward-management/coordinator/missed-requests-check";
import {
  ED_ARRIVAL_AFTER_REQUEST_REFUSAL,
  ED_ARRIVAL_CHANGED_SINCE_REFUSAL,
  ED_ARRIVAL_CLOSED_REFUSAL,
  ED_ARRIVAL_FUTURE_REFUSAL,
  ED_ARRIVAL_NEEDS_ED_REFUSAL,
  ED_ARRIVAL_NOT_ED_REFUSAL,
  ED_ARRIVAL_OTHER_ED_REFUSAL,
  edArrivalHelperText,
  readEdArrival,
  requestMadeAt,
} from "@/components/ward-management/ward-ed-arrival-time";
import {
  referralDraftBlockedReason,
  referralDraftMissingFields,
} from "@/components/ward-management/ed/ed-blocked-reasons";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { shiftInstants } from "@/components/ward-management/ward-reanchor";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  ED_ARRIVAL_NOT_RECORDED,
  edWaitPast,
  edWaitStart,
  inEdWaitText,
  minutesInEd,
} from "@/components/ward-management/ward-shared-figures";

const NOW = NOW_ANCHOR;
const ED_ID = "jhc-ed";
const OTHER_ED = "rph-ed";

const DRAFT = {
  cohort: "Adult",
  security: "Open",
  sex: "Female",
  gender: "Female",
  observation: GENERAL_OBSERVATION,
  highAcuity: false,
  legalStatus: "Voluntary",
  urgency: 2,
  legalFormCode: null,
} as const;

function raise(state: WardFlowState, extra: Record<string, unknown> = {}): WardFlowState {
  return wardFlowReducer(state, {
    type: "RAISE_REFERRAL",
    role: "ed",
    now: NOW,
    edId: ED_ID,
    draft: DRAFT,
    ...extra,
  } as WardFlowEvent);
}

function raised(extra: Record<string, unknown> = {}) {
  const after = raise(seedWardFlowState(), extra);
  expect(after.rejections, "the fixture raise must be accepted").toEqual([]);
  return { state: after, movement: after.movements.at(-1)! };
}

function correct(state: WardFlowState, movementId: string, arrivedAt: number, role: WardFlowRole = "ed", extra = {}) {
  return wardFlowReducer(state, {
    type: "RECORD_ED_ARRIVAL_TIME",
    role,
    now: NOW + 10,
    movementId,
    arrivedAt,
    ...extra,
  } as WardFlowEvent);
}

const lastReason = (state: WardFlowState) => state.rejections.at(-1)?.reason;

describe("item 2: the ED arrival time on RAISE_REFERRAL", () => {
  it("starts the ED clock at the typed arrival and keeps when the request was made", () => {
    const { movement } = raised({ edArrivedAt: NOW - 180 });
    expect(movement.openedAt).toBe(NOW - 180);
    expect(movement.requestedAt).toBe(NOW);
    expect(movement.edArrivalHistory).toEqual([{ at: NOW, by: "ed", arrivedAt: NOW - 180 }]);
    // The request was made now; only the clock started earlier.
    expect(movement.stageChanges[0]?.at).toBe(NOW);
  });

  it("with no typed arrival opens at the raise and says the ED arrival time is not recorded (2c)", () => {
    const { state, movement } = raised();
    expect(movement.openedAt).toBe(NOW);
    expect(movement.requestedAt).toBe(NOW);
    expect(movement.edArrivalHistory).toBeUndefined();
    expect(movement.edArrivalNotRecorded).toBe(true);
    // Never counted past a wait limit, and no in-ED figure, however long it stays open.
    expect(edWaitStart(movement)).toBeUndefined();
    expect(minutesInEd(movement, NOW + 2000)).toBeUndefined();
    expect(edWaitPast(movement, NOW + 2000, 24 * 60)).toBe(false);
    expect(inEdWaitText(movement, NOW + 2000, String)).toBe(ED_ARRIVAL_NOT_RECORDED);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
  });

  it("a typed arrival is never flagged", () => {
    const { movement } = raised({ edArrivedAt: NOW - 30 });
    expect(movement).not.toHaveProperty("edArrivalNotRecorded");
  });

  it("refuses a future, an unreadable, and an ED-less arrival, in their exact words", () => {
    expect(lastReason(raise(seedWardFlowState(), { edArrivedAt: NOW + 1 }))).toBe(ED_ARRIVAL_FUTURE_REFUSAL);
    expect(lastReason(raise(seedWardFlowState(), { edArrivedAt: Number.NaN }))).toBe(
      "RAISE_REFERRAL edArrivedAt must be a valid time",
    );
    const noEd = raise(seedWardFlowState(), { edId: undefined, edArrivedAt: NOW - 5 });
    // An ED-less raise needs an accepted community referral first, which is refused before this.
    expect(noEd.rejections.length).toBeGreaterThan(0);
    expect(ED_ARRIVAL_NEEDS_ED_REFUSAL).toBe(
      "An ED arrival time is recorded only on a request raised at an emergency department. Remove it to send this request.",
    );
  });

  it("M2: a request raised now with an arrival five hours ago is not a missed request yet", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 300 });
    const missed = missedRequestCheck({ ...state, now: NOW + 30 });
    expect(missed.some((item) => item.movementIds.includes(movement.id))).toBe(false);
    expect(requestMadeAt(movement)).toBe(NOW);
  });

  it("reanchors requestedAt and the history with the day, and the store keeps all three", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    const moved = shiftInstants(movement, 1440);
    expect(moved.requestedAt).toBe(NOW + 1440);
    expect(moved.edArrivalHistory?.[0]?.arrivedAt).toBe(NOW - 60 + 1440);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
    const junk = JSON.parse(JSON.stringify(state)) as WardFlowState;
    (junk.movements.at(-1) as unknown as { requestedAt: unknown }).requestedAt = "08:00";
    expect(isValidStoredWardFlowState(junk)).toBe(false);
  });
});

describe("item 2: RECORD_ED_ARRIVAL_TIME corrects the time and keeps the earlier ones", () => {
  it("moves the ED clock start, appends history, and moves nothing else", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    const after = correct(state, movement.id, NOW - 120);
    expect(after.rejections).toEqual([]);
    const fixed = after.movements.find((candidate) => candidate.id === movement.id)!;
    expect(fixed.openedAt).toBe(NOW - 120);
    expect(fixed.requestedAt).toBe(NOW);
    expect(fixed.stageChanges).toEqual(movement.stageChanges);
    expect(fixed.edArrivalHistory?.map((entry) => entry.arrivedAt)).toEqual([NOW - 60, NOW - 120]);
  });

  it("the same time again is no change", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    const after = correct(state, movement.id, NOW - 60);
    expect(after.rejections).toEqual([]);
    expect(after.movements.find((candidate) => candidate.id === movement.id)?.edArrivalHistory).toHaveLength(1);
  });

  it("refuses each case in its exact words", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    expect(lastReason(correct(state, "WF-none", NOW - 5))).toBe("no movement found for id WF-none");
    expect(lastReason(correct(state, movement.id, NOW + 11))).toBe(ED_ARRIVAL_FUTURE_REFUSAL);
    expect(lastReason(correct(state, movement.id, NOW + 5))).toBe(ED_ARRIVAL_AFTER_REQUEST_REFUSAL);
    expect(lastReason(correct(state, movement.id, NOW - 5, "ed", { actingPlaceId: OTHER_ED }))).toBe(
      ED_ARRIVAL_OTHER_ED_REFUSAL,
    );
    const closed = {
      ...state,
      movements: state.movements.map((candidate) =>
        candidate.id === movement.id
          ? ({ ...candidate, closure: { reason: "test", outcome: "did_not_proceed", at: NOW } } as typeof candidate)
          : candidate,
      ),
    };
    expect(lastReason(correct(closed, movement.id, NOW - 5))).toBe(ED_ARRIVAL_CLOSED_REFUSAL);
    const notEd = {
      ...state,
      movements: state.movements.map((candidate) =>
        candidate.id === movement.id ? { ...candidate, originEdId: undefined } : candidate,
      ),
    };
    expect(lastReason(correct(notEd, movement.id, NOW - 5))).toBe(ED_ARRIVAL_NOT_ED_REFUSAL);
  });

  it("the first correction of an older request keeps the time it replaces", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    const older = {
      ...state,
      movements: state.movements.map((candidate) =>
        candidate.id === movement.id ? { ...candidate, edArrivalHistory: undefined } : candidate,
      ),
    };
    const after = correct(older, movement.id, NOW - 45);
    const fixed = after.movements.find((candidate) => candidate.id === movement.id)!;
    expect(fixed.edArrivalHistory).toEqual([{ arrivedAt: NOW - 60 }, { at: NOW + 10, by: "ed", arrivedAt: NOW - 45 }]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(after)))).toBe(true);
  });

  it("adding a time to a not-recorded row clears the flag and keeps no raise time as an arrival", () => {
    const { state, movement } = raised();
    const after = correct(state, movement.id, NOW - 45);
    const fixed = after.movements.find((candidate) => candidate.id === movement.id)!;
    expect(fixed).not.toHaveProperty("edArrivalNotRecorded");
    expect(fixed.openedAt).toBe(NOW - 45);
    expect(fixed.edArrivalHistory).toEqual([{ at: NOW + 10, by: "ed", arrivedAt: NOW - 45 }]);
    // The raise time itself is a real answer when typed: it clears the flag too.
    const atRaise = correct(state, movement.id, NOW).movements.find((candidate) => candidate.id === movement.id)!;
    expect(atRaise).not.toHaveProperty("edArrivalNotRecorded");
  });

  it("the Undo of an added time puts the row back to not recorded, and only while unchanged", () => {
    const { state, movement } = raised();
    const added = correct(state, movement.id, NOW - 45);
    const undo = { restoreNotRecorded: true, expectedArrivedAt: NOW - 45 };
    const undone = correct(added, movement.id, NOW, "ed", undo);
    const back = undone.movements.find((candidate) => candidate.id === movement.id)!;
    expect(undone.rejections).toEqual([]);
    expect(back.edArrivalNotRecorded).toBe(true);
    expect(back.openedAt).toBe(NOW);
    expect(lastReason(correct(undone, movement.id, NOW, "ed", undo))).toBe(ED_ARRIVAL_CHANGED_SINCE_REFUSAL);
    const changedAgain = correct(added, movement.id, NOW - 50);
    expect(lastReason(correct(changedAgain, movement.id, NOW, "ed", undo))).toBe(ED_ARRIVAL_CHANGED_SINCE_REFUSAL);
  });

  it("an Undo is refused once the time has been corrected again", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    const first = correct(state, movement.id, NOW - 90);
    const second = correct(first, movement.id, NOW - 120);
    const staleUndo = correct(second, movement.id, NOW - 60, "ed", { expectedArrivedAt: NOW - 90 });
    expect(lastReason(staleUndo)).toBe(ED_ARRIVAL_CHANGED_SINCE_REFUSAL);
    expect(staleUndo.movements.find((candidate) => candidate.id === movement.id)?.openedAt).toBe(NOW - 120);
    const freshUndo = correct(second, movement.id, NOW - 90, "ed", { expectedArrivedAt: NOW - 120 });
    expect(freshUndo.rejections.length).toBe(second.rejections.length);
    expect(freshUndo.movements.find((candidate) => candidate.id === movement.id)?.openedAt).toBe(NOW - 90);
  });

  it("a coordinator may correct it; a ward may not", () => {
    const { state, movement } = raised({ edArrivedAt: NOW - 60 });
    expect(correct(state, movement.id, NOW - 90, "coordinator").rejections).toEqual([]);
    expect(correct(state, movement.id, NOW - 90, "ward").rejections.length).toBeGreaterThan(0);
  });
});

describe("item 2: the form's day logic and required field", () => {
  const dayZero = new Date("2026-11-30T00:00:00+08:00");
  const now = 14 * 60 + 5;

  it("a time at or before the clock is today, after it is yesterday", () => {
    const today = readEdArrival("10:55", "", now, dayZero);
    expect(today).toEqual({ kind: "ok", arrivedAt: 10 * 60 + 55 });
    expect(edArrivalHelperText(10 * 60 + 55, now, dayZero)).toBe("Today · in ED 3 h 10 min");
    const yesterday = readEdArrival("14:20", "", now, dayZero);
    expect(yesterday).toEqual({ kind: "ok", arrivedAt: 14 * 60 + 20 - 1440 });
    expect(edArrivalHelperText(14 * 60 + 20 - 1440, now, dayZero)).toBe("Yesterday · in ED 23 h 45 min");
  });

  it("Earlier day reads the date, and a future date is refused", () => {
    expect(readEdArrival("09:00", "2026-11-28", now, dayZero)).toEqual({ kind: "ok", arrivedAt: -2 * 1440 + 540 });
    expect(readEdArrival("15:00", "2026-11-30", now, dayZero)).toEqual({ kind: "future" });
    expect(readEdArrival("", "", now, dayZero)).toEqual({ kind: "missing" });
    expect(readEdArrival("143", "", now, dayZero)).toEqual({ kind: "unreadable" });
  });

  it("an empty box blocks Ask for a bed and is named second, after the patient", () => {
    const answers = {
      patientFound: false,
      unidentified: true,
      cohort: undefined,
      security: undefined,
      sex: undefined,
      gender: undefined,
      legalStatus: undefined,
      urgency: undefined,
      observation: undefined,
      highAcuity: undefined,
      legalFormDueAtDate: "",
      legalFormDueAtTime: "",
      edArrival: "missing" as const,
    };
    expect(referralDraftBlockedReason(answers)).toBe("Type the ED arrival time before raising this referral.");
    // A future time is said once, under the field; the line by the buttons says what to do.
    expect(referralDraftBlockedReason({ ...answers, edArrival: "future" })).toBe(
      "Change the ED arrival time before raising this referral.",
    );
    expect(referralDraftMissingFields(answers)[0]).toBe("edArrivalTime");
    // Other callers that do not ask it are unchanged.
    expect(referralDraftMissingFields({ ...answers, edArrival: undefined })).not.toContain("edArrivalTime");
  });
});

describe("item 2c: no ED-arrival measure counts from the raise time (review of #1752)", () => {
  const LATER = NOW + 30 * 60; // 30 hours on: past every ED wait limit if the raise time were used.
  const target = 12 * 60;
  const flaggedOnly = () => {
    const { state, movement } = raised();
    return { state, movement, others: state.movements.filter((m) => m.id !== movement.id) };
  };

  it("the ED home never counts it past the access target or as the longest ED wait", () => {
    const { state, movement, others } = flaggedOnly();
    const withIt = edHomeSummaries(state.movements, LATER, target).find((row) => row.ed.id === ED_ID)!;
    const without = edHomeSummaries(others, LATER, target).find((row) => row.ed.id === ED_ID)!;
    expect(withIt.waiting).toBe(without.waiting + 1);
    expect(withIt.pastAccessTarget).toBe(without.pastAccessTarget);
    expect(withIt.detainedAndPastAccessTarget).toBe(without.detainedAndPastAccessTarget);
    expect(withIt.longestWaitMinutes).toBe(without.longestWaitMinutes);
    expect(edArrivalElapsedMinutes(movement, LATER)).toBeUndefined();
    const totals = edHomeTotals(edHomeSummaries(state.movements, LATER, target), LATER);
    expect(totals.longestWait?.movement.id).not.toBe(movement.id);
  });

  it("the clearance line counts no time from the raise and never shows the six-hour flag", () => {
    const { movement } = flaggedOnly();
    const none = edClearanceTime(edWaitStart(movement), undefined, LATER);
    expect(none).toEqual({ kind: "not_recorded", words: `Not recorded · ${ED_ARRIVAL_NOT_RECORDED}`, flagged: false });
    const cleared = edClearanceTime(edWaitStart(movement), { cleared: true, at: NOW + 60 }, LATER);
    expect(cleared.kind).toBe("cleared_arrival_not_recorded");
    expect(cleared.words).toBe(`Cleared · ${ED_ARRIVAL_NOT_RECORDED}`);
    const still = referralStillOpen({
      personId: undefined,
      referrals: [],
      edMovement: movement,
      formSaysDone: false,
      now: LATER,
    }).find((item) => item.id === "clearance")!;
    expect(still.flagged).toBe(false);
    expect(still.words).toContain(ED_ARRIVAL_NOT_RECORDED);
  });

  it("the clearance median leaves out a journey with no ED arrival recorded", () => {
    const { movement } = flaggedOnly();
    const { edArrivalNotRecorded: _flag, ...recorded } = movement;
    void _flag;
    const timed: (typeof movement)[] = Array.from({ length: 5 }, (_, i) => ({ ...recorded, id: `WF-T${i}` as const }));
    const withClearance = (m: typeof movement): typeof movement => ({
      ...m,
      medicalClearance: { cleared: true, at: NOW + 60 },
    });
    const median = edClearanceMedian([...timed, movement].map(withClearance), [], LATER);
    expect(median.count).toBe(5);
  });

  it("the access-risk forecast never counts it over or at risk", () => {
    const { state, movement, others } = flaggedOnly();
    const risk = (movements: typeof state.movements) =>
      edAccessRisk(movements, state.units, state.bedReleases, state.admissions, LATER, target, state.referrals);
    const withIt = risk(state.movements);
    const without = risk(others);
    expect(withIt.alreadyOver).toBe(without.alreadyOver);
    expect(withIt.atRisk.map((row) => row.movementId)).not.toContain(movement.id);
  });
});
