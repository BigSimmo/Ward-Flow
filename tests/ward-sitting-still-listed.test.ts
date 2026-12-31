import { describe, expect, it } from "vitest";

import {
  ABSCONDED_IN_TRANSIT,
  BACK_AT_SENDING_ED,
  FOUND_PLACES,
  TRANSPORT_WHEREABOUTS,
} from "@/components/ward-management/ward-change-reasons";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  edStanding,
  isLostOnTheWay,
  stillInEdAfterClosure,
  stillListedRows,
} from "@/components/ward-management/ward-still-listed";

/** Clinical sitting 26 Dec 2026, Q13: "Yes, they stay until closed." Synthetic seed data only. */
const seed = seedWardFlowState();
const onTheRoad = seed.movements.find(
  (movement) => !movement.closure && movement.stage === "moving" && movement.originEdId && movement.transport,
)!;
const collected: Movement = {
  ...onTheRoad,
  transport: { ...onTheRoad.transport!, collectedAt: NOW_ANCHOR - 20, arrivedAt: undefined, stoppedAt: undefined },
};
const world = { ...seed, movements: seed.movements.map((each) => (each.id === collected.id ? collected : each)) };
const stop = (whereabouts: string) =>
  wardFlowReducer(world, {
    type: "STOP_TRANSPORT",
    role: "coordinator",
    now: NOW_ANCHOR,
    movementId: collected.id,
    reason: ABSCONDED_IN_TRANSIT,
    whereabouts: whereabouts as (typeof TRANSPORT_WHEREABOUTS)[number],
  });
const one = (state: typeof seed) => state.movements.find((each) => each.id === collected.id)!;
const rowsOf = (state: typeof seed) =>
  stillListedRows(
    state.referrals,
    state.movements,
    NOW_ANCHOR,
    (subject) => resolveSubjectPatient(subject, state).umrn,
  );

describe("nobody still in the building vanishes, and nobody who left is counted as waiting", () => {
  it("lists a person on the road as left, never as waiting", () => {
    expect(isWaitingInEd(collected)).toBe(false);
    expect(edStanding(collected)).toBe("left");
  });

  it("keeps a person whose examination made no treatment order until someone closes the row", () => {
    const base = seed.movements.find(
      (movement) => !movement.closure && isWaitingInEd(movement) && movement.originEdId,
    )!;
    const ended: Movement = {
      ...base,
      transport: undefined,
      edOutcome: undefined,
      leftDepartmentAt: undefined,
      examination: { ...base.examination!, outcome: "revoked", at: NOW_ANCHOR - 5 } as Movement["examination"],
      closure: { at: NOW_ANCHOR - 5, by: "ed", reason: "did_not_proceed" } as unknown as Movement["closure"],
    };
    expect(edStanding(ended)).toBe("no_order");
    expect(stillInEdAfterClosure(ended)).toBe(true);
    const closed = wardFlowReducer(
      { ...seed, movements: seed.movements.map((each) => (each.id === ended.id ? ended : each)) },
      { type: "RECORD_LEFT_DEPARTMENT", role: "ed", now: NOW_ANCHOR, movementId: ended.id },
    );
    expect(closed.rejections).toEqual(seed.rejections);
    expect(edStanding(closed.movements.find((each) => each.id === ended.id)!)).toBeUndefined();
  });

  it("brings a person back to the board when transport ended at the sending ED", () => {
    const back = one(stop(BACK_AT_SENDING_ED));
    expect(edStanding(back)).toBe("back_in_ed");
    expect(isLostOnTheWay(back)).toBe(false);
  });
});

describe("a person lost on the way stays listed until they are recorded as found", () => {
  const lost = stop(TRANSPORT_WHEREABOUTS.find((place) => place !== BACK_AT_SENDING_ED)!);
  const found = (state: typeof seed, place: string) =>
    wardFlowReducer(state, {
      type: "RECORD_FOUND_AFTER_TRANSPORT",
      role: "officer",
      now: NOW_ANCHOR,
      movementId: collected.id,
      place: place as (typeof FOUND_PLACES)[number],
    });

  it("lists them, and a record of where they are takes them off", () => {
    expect(isLostOnTheWay(one(lost))).toBe(true);
    expect(rowsOf(lost).some((row) => row.id === collected.id)).toBe(true);
    const after = found(
      lost,
      FOUND_PLACES.find((place) => place !== BACK_AT_SENDING_ED)!,
    );
    expect(after.rejections).toEqual(lost.rejections);
    expect(rowsOf(after).some((row) => row.id === collected.id)).toBe(false);
    expect(one(after).closure).toEqual(one(lost).closure);
  });

  it("puts a person found back at the sending ED on that ED's board", () => {
    expect(edStanding(one(found(lost, BACK_AT_SENDING_ED)))).toBe("back_in_ed");
  });

  it("refuses a place that is not on the list, and anybody who is not lost", () => {
    expect(found(lost, "somewhere typed").rejections.length).toBeGreaterThan(lost.rejections.length);
    expect(found(world, FOUND_PLACES[0]).rejections.length).toBeGreaterThan(world.rejections.length);
  });
});

describe("a referral every ward declined stays until its sender closes it", () => {
  const base = seed.referrals.find((referral) =>
    referral.destinations.some(({ destination }) => destination.kind === "psychiatric_ward"),
  )!;
  const arm = base.destinations.find(({ destination }) => destination.kind === "psychiatric_ward")!;
  const declined = {
    ...base,
    withdrawal: undefined,
    closedAfterDeclines: undefined,
    destinations: [{ ...arm, state: "declined" as const, withdrawnAt: undefined, decidedAt: NOW_ANCHOR - 30 }],
  };
  const state = { ...seed, movements: [], referrals: [declined] };

  it("is on the card, whoever sent it, and off it once closed", () => {
    expect(rowsOf(state).map((row) => row.id)).toEqual([declined.id]);
    expect(
      rowsOf({ ...state, referrals: [{ ...declined, closedAfterDeclines: { at: NOW_ANCHOR, by: "ED" } }] }),
    ).toEqual([]);
  });

  it("comes back if a ward asked later declines too", () => {
    const again = {
      ...declined,
      closedAfterDeclines: { at: NOW_ANCHOR - 20, by: "ED" },
      destinations: [{ ...declined.destinations[0]!, decidedAt: NOW_ANCHOR - 10 }],
    };
    expect(rowsOf({ ...state, referrals: [again] })).toHaveLength(1);
  });
});
