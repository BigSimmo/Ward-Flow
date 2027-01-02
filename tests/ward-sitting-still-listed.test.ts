import { describe, expect, it } from "vitest";

import {
  ABSCONDED_IN_TRANSIT,
  BACK_AT_SENDING_ED,
  DIVERSION_REASONS,
  FOUND_PLACES,
  STOP_TRANSPORT_REASONS,
  TRANSPORT_WHEREABOUTS,
  type StopTransportReason,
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
import { storedStateRestoreProblem } from "@/components/ward-management/ward-flow-storage-validation";
import { patientChronology } from "@/components/ward-management/reports/patient-chronology";
import { isWaitingInEd, recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { LeavingDestination } from "@/components/ward-management/ward-admissions";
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
const stop = (whereabouts: string, reason: StopTransportReason = ABSCONDED_IN_TRANSIT) =>
  wardFlowReducer(world, {
    type: "STOP_TRANSPORT",
    role: "coordinator",
    now: NOW_ANCHOR,
    movementId: collected.id,
    reason,
    whereabouts: whereabouts as (typeof TRANSPORT_WHEREABOUTS)[number],
  });
const one = (state: typeof seed) => state.movements.find((each) => each.id === collected.id)!;
const rowsOf = (state: typeof seed) =>
  stillListedRows(
    state.referrals,
    state.movements,
    state.admissions,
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
    expect(isLostOnTheWay(back, seed.admissions)).toBe(false);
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
    expect(isLostOnTheWay(one(lost), lost.admissions)).toBe(true);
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

describe("anyone whose trip is stopped or diverted stays listed until a person closes them (fault 4)", () => {
  const away = TRANSPORT_WHEREABOUTS.filter((place) => place !== BACK_AT_SENDING_ED);
  const listed = (state: typeof seed) => rowsOf(state).find((row) => row.id === collected.id)?.kind;
  const release = (state: typeof seed, type: "RELEASE_HELD_BED" | "RELEASE_DIVERTED_BED") =>
    wardFlowReducer(state, {
      type,
      role: "coordinator",
      now: NOW_ANCHOR + 1,
      movementId: collected.id,
    });
  const find = (state: typeof seed) =>
    wardFlowReducer(state, {
      type: "RECORD_FOUND_AFTER_TRANSPORT",
      role: "coordinator",
      now: NOW_ANCHOR + 2,
      movementId: collected.id,
      place: "At a general hospital",
    });

  it.each(STOP_TRANSPORT_REASONS.flatMap((reason) => away.map((place) => [reason, place] as const)))(
    "%s, %s",
    (reason, place) => {
      const stopped = stop(place, reason);
      expect(listed(stopped)).toBe("lost");
      const released = release(stopped, "RELEASE_HELD_BED");
      expect(released.rejections).toEqual(stopped.rejections);
      expect(listed(released)).toBe("lost");
      const closed = find(released);
      expect(closed.rejections).toEqual(released.rejections);
      expect(listed(closed)).toBeUndefined();
    },
  );

  it("keeps a diverted person once their bed is released, and the record says who found them", () => {
    const diverted = wardFlowReducer(world, {
      type: "RECORD_DIVERSION",
      role: "officer",
      now: NOW_ANCHOR,
      movementId: collected.id,
      place: "At a general hospital",
      reason: DIVERSION_REASONS[0],
    });
    // Still an open journey with its own alert until the bed is released.
    expect(listed(diverted)).toBeUndefined();
    const released = release(diverted, "RELEASE_DIVERTED_BED");
    expect(listed(released)).toBe("lost");
    const closed = find(released);
    expect(listed(closed)).toBeUndefined();
    expect(one(closed).transport?.found?.place).toBe("At a general hospital");
    expect(storedStateRestoreProblem(JSON.parse(JSON.stringify(closed)))).toBeUndefined();
    const { rows } = patientChronology({
      ...closed,
      personId: resolveSubjectPatient(one(closed), closed).patient!.id,
      eventLog: [],
      dayZero: new Date(2026, 9, 7),
    });
    expect(rows.find((row) => row.action === "Person found after transport")?.after).toBe("At a general hospital");
  });

  it("lists a ward transfer only once the sending ward has recorded that the person left", () => {
    const stay = seed.admissions.find((each) => each.leftAt === null)!;
    const transfer: Movement = { ...one(stop(away[0]!)), sourceAdmissionId: stay.id, originUnitId: stay.unitId };
    const withStay = (leftAt: number | null, leavingDestination: LeavingDestination | null = null) => ({
      ...world,
      movements: world.movements.map((each) => (each.id === transfer.id ? transfer : each)),
      admissions: world.admissions.map((each) =>
        each.id === stay.id ? { ...each, leftAt, leavingDestination } : each,
      ),
    });
    expect(isLostOnTheWay(transfer, withStay(null).admissions)).toBe(false);
    const left = withStay(NOW_ANCHOR - 5);
    expect(isLostOnTheWay(transfer, left.admissions)).toBe(true);
    // Never left on the trip, and discharged two days later: not a stopped trip.
    expect(isLostOnTheWay(transfer, withStay(NOW_ANCHOR + 2880, "discharged-to-the-community").admissions)).toBe(false);
    const closed = find(left);
    expect(closed.rejections).toEqual(left.rejections);
    expect(isLostOnTheWay(one(closed), closed.admissions)).toBe(false);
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
