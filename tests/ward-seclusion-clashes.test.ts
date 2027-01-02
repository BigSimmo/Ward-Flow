// General audit 2 Jan 2027, faults 14 and 52: seclusion cannot start while the person is out on leave,
// and two periods of one practice cannot overlap. A late true record and an old save still work.
import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import type { RestrictivePracticeEpisode } from "@/components/ward-management/restrictive-practice/ward-restrictive-practice";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR + 5;
const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (candidate) =>
    candidate.state === "occupied" &&
    candidate.awayAtEmergencyDepartmentSince === null &&
    (candidate.arrivedAt ?? 0) < NOW - 300 &&
    !seed.leaveBeds.some((leave) => leave.admissionId === candidate.id),
)!;
const act = (state: WardFlowState, event: Record<string, unknown>, now = NOW) =>
  wardFlowReducer(state, { role: "ward", now, unitId: stay.unitId, actingUnitId: stay.unitId, ...event } as never);
const reasons = (before: WardFlowState, after: WardFlowState) =>
  after.rejections.slice(before.rejections.length).map((rejection) => rejection.reason);
const episodes = (state: WardFlowState) =>
  state.units.find((unit) => unit.id === stay.unitId)!.restrictivePractice?.episodes ?? [];
const start = (startedAt: number, practice = "seclusion") => ({
  type: "RECORD_RESTRICTIVE_PRACTICE_START",
  admissionId: stay.id,
  practice,
  startedAt,
});
const end = (state: WardFlowState, endedAt: number) => ({
  type: "RECORD_RESTRICTIVE_PRACTICE_END",
  episodeId: episodes(state).at(-1)!.id,
  endedAt,
});
const correct = (episode: RestrictivePracticeEpisode, startedAt: number, endedAt = episode.endedAt) => ({
  type: "CORRECT_RESTRICTIVE_PRACTICE",
  episodeId: episode.id,
  expectedStartedAt: episode.startedAt,
  expectedEndedAt: episode.endedAt ?? null,
  practice: episode.practice,
  startedAt,
  ...(endedAt === undefined ? {} : { endedAt }),
  reason: "Typing mistake",
});
const stores = (state: WardFlowState) => isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)));

describe("seclusion for someone who is out", () => {
  const away = act(
    seed,
    { type: "RECORD_LEAVE_BED", admissionId: stay.id, expectedReturn: NOW + 200, kind: "off_ward" },
    NOW - 60,
  );
  const absent = act(seed, { type: "RECORD_ABSENT_WITHOUT_LEAVE", admissionId: stay.id }, NOW - 60);

  it("refuses a start during an open leave or absence", () => {
    expect(reasons(away, act(away, start(NOW - 10)))).toEqual([
      "Seclusion cannot start while this patient is on leave. Record their return first.",
    ]);
    expect(reasons(away, act(away, start(NOW - 60)))).toHaveLength(1);
    expect(reasons(absent, act(absent, start(NOW - 10, "bodily_restraint_physical")))).toEqual([
      "Restraint cannot start while this patient is absent. Record their return first.",
    ]);
  });

  it("keeps a late true start from before they left, and its end can be undone", () => {
    const late = act(away, start(NOW - 90));
    expect(reasons(away, late)).toEqual([]);
    const ended = act(late, end(late, NOW - 70));
    expect(reasons(late, ended)).toEqual([]);
    expect(stores(ended)).toBe(true);
    const undone = act(
      ended,
      { type: "UNDO_BED_STEP", stayStep: "seclusion-end", episodeId: episodes(ended).at(-1)!.id },
      NOW + 1,
    );
    expect(reasons(ended, undone)).toEqual([]);
    expect(episodes(undone).at(-1)!.endedAt).toBeUndefined();
    // Corrected into the leave, it is the same untrue record.
    expect(reasons(late, act(late, correct(episodes(late).at(-1)!, NOW - 30)))).toEqual([
      "Seclusion cannot start while this patient is on leave. Record their return first.",
    ]);
  });
});

describe("two periods of one practice", () => {
  const first = act(seed, start(NOW - 60));
  const ended = act(first, end(first, NOW - 25));

  it("refuses a start inside a finished period and names it", () => {
    const [reason] = reasons(ended, act(ended, start(NOW - 40)));
    expect(reason).toMatch(
      /^Seclusion is already recorded for this patient from .+ to .+\. Type a time outside that period, or correct that entry\.$/u,
    );
    expect(reasons(ended, act(ended, start(NOW - 25)))).toEqual([]);
    expect(reasons(ended, act(ended, start(NOW - 40, "bodily_restraint_physical")))).toEqual([]);
  });

  it("records an earlier period missed at the time, but not running into the later one", () => {
    const missed = act(ended, start(NOW - 120));
    expect(reasons(ended, missed)).toEqual([]);
    expect(reasons(missed, act(missed, end(missed, NOW - 50)))[0]).toContain("is already recorded");
    expect(reasons(missed, act(missed, end(missed, NOW - 60)))).toEqual([]);
  });

  it("refuses a correction into another period", () => {
    const second = act(ended, start(NOW - 20));
    const [one, two] = episodes(second);
    expect(reasons(second, act(second, correct(two!, NOW - 30)))[0]).toContain("is already recorded");
    expect(reasons(second, act(second, correct(one!, NOW - 60, NOW - 10)))[0]).toContain("is already recorded");
    expect(reasons(second, act(second, correct(one!, NOW - 60, NOW - 21)))).toEqual([]);
  });

  it("still loads, ends and corrects an overlap saved before this rule", () => {
    const old: WardFlowState = {
      ...ended,
      units: ended.units.map((unit) =>
        unit.id === stay.unitId
          ? {
              ...unit,
              restrictivePractice: {
                ...unit.restrictivePractice!,
                episodes: [
                  ...unit.restrictivePractice!.episodes,
                  {
                    ...episodes(ended)[0]!,
                    id: "RP-old",
                    startedAt: NOW - 40,
                    endedAt: undefined,
                    endRecordedAt: undefined,
                  },
                ],
              },
            }
          : unit,
      ),
    };
    expect(stores(old)).toBe(true);
    const closed = act(old, end(old, NOW - 5));
    expect(reasons(old, closed)).toEqual([]);
    expect(reasons(closed, act(closed, correct(episodes(closed).at(-1)!, NOW - 25)))).toEqual([]);
  });
});
