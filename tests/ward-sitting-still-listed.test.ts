import { describe, expect, it } from "vitest";

import {
  ABSCONDED_IN_TRANSIT,
  BACK_AT_SENDING_ED,
  DIVERSION_REASONS,
  FOUND_PLACES,
  TRANSPORT_WHEREABOUTS,
} from "@/components/ward-management/ward-change-reasons";
import { DEFAULT_DUE_SOON_THRESHOLDS, dueSoonThresholdsOf } from "@/components/ward-management/ward-clock";
import { legalFormPopulation } from "@/components/ward-management/legal-forms/legal-forms-derivations";
import { nextStep } from "@/components/ward-management/legal-forms/legal-forms-next-step";
import { edJourneySummaries } from "@/components/ward-management/ed/ed-home-derivations";
import { buildCensus } from "@/components/ward-management/search/patient-census";
import {
  isEdInTransit,
  minutesInEdToDeparture,
  openJourneySplit,
} from "@/components/ward-management/ward-shared-figures";
import { isWaitingInEd, recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { collectedOnTheWayAt } from "@/components/ward-management/ward-stage-copy";
import { wardTvSheet } from "@/components/ward-management/bed-meeting/tv-derivations";
import {
  edStanding,
  inHospitalJourneys,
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

describe("a person diverted back to the sending ED is in that ED, not on the road (faults 5 and 6)", () => {
  const diverted = wardFlowReducer(world, {
    type: "RECORD_DIVERSION",
    role: "officer",
    now: NOW_ANCHOR,
    movementId: collected.id,
    place: BACK_AT_SENDING_ED,
    reason: DIVERSION_REASONS[0],
  });
  const later = NOW_ANCHOR + 30;
  const census = (state: typeof seed) =>
    buildCensus({
      ...state,
      now: later,
      dayZero: new Date("2026-10-15T00:00:00Z"),
      thresholds: dueSoonThresholdsOf(state.configuration),
    });
  const edRow = (state: typeof seed) =>
    edJourneySummaries(state.movements, later).find((row) => row.ed.id === collected.originEdId)!;

  it("counts them as waiting there while the bed is still pulled", () => {
    const back = one(diverted);
    expect(diverted.rejections).toEqual(world.rejections);
    expect(back.closure).toBeUndefined();
    expect(isWaitingInEd(back)).toBe(true);
    expect(isEdInTransit(back)).toBe(false);
    expect(openJourneySplit(diverted.movements).waiting).toBe(openJourneySplit(world.movements).waiting + 1);
    expect(edRow(diverted).stillInEd).toBe(edRow(world).stillInEd + 1);
    expect(edRow(diverted).inTransit).toBe(edRow(world).inTransit - 1);
    expect(minutesInEdToDeparture(back, later)).toBe(later - back.openedAt);
    expect(edStanding(back)).toBe("back_in_ed");
    const row = census(diverted).rows.find((each) => each.key === collected.id)!;
    expect(row.where).toMatch(/ ED$/u);
    expect(row).toMatchObject({ group: "found", next: "Diverted, pulled bed to be released" });
  });

  it("counts their ED time to when they finally left, not to the trip that failed, and the TV says where they are", () => {
    const back = one(diverted);
    expect(recordedEdDeparture({ ...back, leftDepartmentAt: later })).toBe(later);
    expect(collectedOnTheWayAt(back)).toBeUndefined();
    const tv = wardTvSheet({
      ...diverted,
      now: later,
      nameOf: () => "Patient",
      namedHolds: [],
      unit: diverted.units.find((unit) => unit.id === back.acceptedUnitId)!,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    });
    expect(JSON.stringify(tv)).toContain("Back in ED after transport");
  });

  it("keeps them on Waiting and in Find at the ED once the bed is released, until the ED closes them", () => {
    const released = wardFlowReducer(diverted, {
      type: "RELEASE_DIVERTED_BED",
      role: "coordinator",
      now: NOW_ANCHOR + 1,
      movementId: collected.id,
    });
    expect(released.rejections).toEqual(diverted.rejections);
    expect(one(released).closure).toBeDefined();
    expect(rowsOf(released).find((row) => row.id === collected.id)?.kind).toBe("back");
    const rows = census(released).rows.filter((each) => each.key === collected.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.where).toMatch(/ ED$/u);
    expect(rows[0]).toMatchObject({ to: "No bed request", next: "ED to decide" });
    // Their legal form stays on Legal forms too, with no step this ended record would refuse.
    const onAForm: Movement = { ...one(released), legalForm: { code: "1A" } as Movement["legalForm"] };
    expect(legalFormPopulation([onAForm])).toEqual([onAForm]);
    expect(nextStep(onAForm, later)).toMatchObject({ action: "none", title: "Back in ED, bed request ended" });
    const newer = { ...onAForm, id: "WF-newer", closure: undefined } as Movement;
    expect(inHospitalJourneys([onAForm, newer], () => "UM1")).toEqual([newer]);
    const closed = wardFlowReducer(released, {
      type: "RECORD_LEFT_DEPARTMENT",
      role: "ed",
      now: NOW_ANCHOR + 2,
      movementId: collected.id,
    });
    expect(rowsOf(closed).some((row) => row.id === collected.id)).toBe(false);
    expect(census(closed).rows.some((each) => each.key === collected.id)).toBe(false);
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
