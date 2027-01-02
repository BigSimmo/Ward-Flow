// Clinical sitting 26 Dec 2026, Q8, Q22, Q23 and Q27g: seclusion in use shows and stops leave starting
// now, never a record that the person has already left; a leave may have no known return time.
import { describe, expect, it } from "vitest";

import { leaveShiftTiles } from "@/components/ward-management/board/ward-board-leave-tiles";
import { restrictivePracticeInUse } from "@/components/ward-management/seclusion-in-use";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { leaveTimeWords } from "@/components/ward-management/ward-model-leave";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR + 5;
const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (candidate) =>
    candidate.state === "occupied" &&
    candidate.awayAtEmergencyDepartmentSince === null &&
    !seed.leaveBeds.some((leave) => leave.admissionId === candidate.id),
)!;
const act = (state: WardFlowState, event: Record<string, unknown>, now = NOW) =>
  wardFlowReducer(state, { role: "ward", now, actingUnitId: stay.unitId, ...event } as never);
const refused = (before: WardFlowState, after: WardFlowState) =>
  after.rejections.slice(before.rejections.length).map((rejection) => rejection.reason);
/** As the browser keeps it: written to JSON and read back. */
const stores = (state: WardFlowState) => isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)));
const leaveOf = (state: WardFlowState) => state.leaveBeds.find((leave) => leave.admissionId === stay.id);

const LEAVE = {
  type: "RECORD_LEAVE_BED",
  unitId: stay.unitId,
  admissionId: stay.id,
  expectedReturn: NOW + 120,
  kind: "off_ward",
};
const secluded = act(seed, {
  type: "RECORD_RESTRICTIVE_PRACTICE_START",
  unitId: stay.unitId,
  admissionId: stay.id,
  practice: "seclusion",
  startedAt: NOW - 20,
});
const unitOf = (state: WardFlowState) => state.units.find((unit) => unit.id === stay.unitId)!;

/** D-569: nobody is secluded on the ward while they are at an emergency department. */
describe("seclusion for someone away at an emergency department", () => {
  const left = NOW - 60;
  const away: WardFlowState = {
    ...seed,
    admissions: seed.admissions.map((entry) =>
      entry.id === stay.id ? { ...entry, awayAtEmergencyDepartmentSince: left } : entry,
    ),
  };
  const start = (startedAt: number) =>
    act(away, {
      type: "RECORD_RESTRICTIVE_PRACTICE_START",
      unitId: stay.unitId,
      admissionId: stay.id,
      practice: "seclusion",
      startedAt,
    });

  it("is refused from when they left, and says why", () => {
    expect(refused(away, start(left)).join()).toContain(
      "Seclusion cannot start while this patient is away at an emergency department. Record their return first.",
    );
  });

  it("still takes a late record of one that started before they left", () => {
    const after = start(left - 10);
    expect(refused(away, after)).toEqual([]);
    expect(stores(after)).toBe(true);
  });
});

describe("seclusion in use", () => {
  it("is read with its typed start for that stay only", () => {
    expect(restrictivePracticeInUse(unitOf(secluded).restrictivePractice, stay.id)).toMatchObject({
      title: "Seclusion in use",
      startedAt: NOW - 20,
    });
    expect(restrictivePracticeInUse(unitOf(secluded).restrictivePractice, "ADM-OTHER")).toBeUndefined();
  });

  it("refuses leave starting now and says why", () => {
    const after = act(secluded, LEAVE);
    expect(leaveOf(after)).toBeUndefined();
    expect(refused(secluded, after).join()).toContain("Leave cannot start while seclusion is in use");
  });

  it("still records that the person has already left, with a listed reason", () => {
    const after = act(secluded, { ...LEAVE, alreadyLeftReason: "Already left before this was recorded" });
    expect(refused(secluded, after)).toEqual([]);
    expect(leaveOf(after)?.alreadyLeftReason).toBe("Already left before this was recorded");
    expect(stores(after)).toBe(true);

    const typed = act(secluded, { ...LEAVE, alreadyLeftReason: "went out" });
    expect(leaveOf(typed)).toBeUndefined();
  });

  it("lets leave start once it has ended", () => {
    const episode = unitOf(secluded).restrictivePractice!.episodes.find((entry) => entry.admissionId === stay.id)!;
    const ended = act(secluded, {
      type: "RECORD_RESTRICTIVE_PRACTICE_END",
      unitId: stay.unitId,
      episodeId: episode.id,
      endedAt: NOW - 1,
    });
    expect(restrictivePracticeInUse(unitOf(ended).restrictivePractice, stay.id)).toBeUndefined();
    expect(leaveOf(act(ended, LEAVE))).toBeDefined();

    // Q8: an end recorded in error comes back, for five minutes only, and not once they have gone.
    const undo = { type: "UNDO_BED_STEP", stayStep: "seclusion-end", episodeId: episode.id };
    const back = act(ended, undo, NOW + 2);
    expect(restrictivePracticeInUse(unitOf(back).restrictivePractice, stay.id)?.startedAt).toBe(NOW - 20);
    expect(unitOf(back).restrictivePractice).toEqual(unitOf(secluded).restrictivePractice);
    expect(refused(ended, act(ended, undo, NOW + 20))).toHaveLength(1);
    const away = act(ended, LEAVE);
    expect(refused(away, act(away, undo, NOW + 2))).toHaveLength(1);
  });
});

describe("a leave with no known return time", () => {
  const away = act(seed, { ...LEAVE, returnTimeNotKnown: true });

  it("keeps a typed check by time, stores and says Check by", () => {
    expect(leaveOf(away)).toMatchObject({ returnTimeNotKnown: true, expectedReturn: NOW + 120 });
    expect(stores(away)).toBe(true);
    expect(leaveTimeWords(leaveOf(away)!, "3:42 pm")).toBe("check by 3:42 pm");
  });

  it("is listed on Decisions before it is late, and as not back after", () => {
    const deps = { subjectOf: () => "Someone", onOrder: () => true };
    const words = (now: number) => {
      const tiles = leaveShiftTiles(
        unitOf(away),
        away.leaveBeds.filter((leave) => leave.admissionId === stay.id),
        now,
        deps,
      );
      return { first: tiles.first.map((tile) => tile.label), last: tiles.last.map((tile) => tile.label) };
    };
    expect(words(NOW)).toEqual({ first: [], last: ["On leave"] });
    expect(words(NOW + 200)).toEqual({ first: ["Not back from leave"], last: [] });
  });
});

describe("the psychiatrist's authority", () => {
  it("is added once to a leave that started without it", () => {
    const away = act(seed, LEAVE);
    const id = leaveOf(away)!.id;
    const added = act(away, { type: "RECORD_LEAVE_AUTHORITY", leaveBedId: id }, NOW + 3);
    expect(leaveOf(added)).toMatchObject({ psychiatristAuthorised: true });
    expect(stores(added)).toBe(true);
    const again = act(added, { type: "RECORD_LEAVE_AUTHORITY", leaveBedId: id }, NOW + 4);
    expect(refused(added, again)).toHaveLength(1);
  });
});
