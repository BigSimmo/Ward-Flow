import { describe, expect, it } from "vitest";

import { buildCensus } from "@/components/ward-management/search/patient-census";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import {
  coordinatorReferralQueue,
  edArrivedFor,
  edExpectsFor,
  edStillHoldsPerson,
  referralNeedsDecision,
  referralState,
} from "@/components/ward-management/ward-referrals";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { DEFAULT_REPLY_RULES, isReferralOverdue } from "@/components/ward-management/referrals/referral-due";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/**
 * R2-15-07 (Q26, Josh, 26 Dec 2026): the ED review request closes when that ED records the arrival
 * or asks for a bed. The request leaves the waiting lists; the person never does. Synthetic data only.
 */
const NOW = NOW_ANCHOR;
const ED_ID = "jhc-ed";
const WARD_ID = "scgh-adult-open";
const DAYS_4 = 4 * 24 * 60;

type Event = Parameters<typeof wardFlowReducer>[1];
function ok(state: WardFlowState, event: Event): WardFlowState {
  const next = wardFlowReducer(state, event);
  expect(next.rejections.slice(state.rejections.length).map((row) => row.reason)).toEqual([]);
  return next;
}

function referred(withWard = false) {
  const state = ok(seedWardFlowState(), {
    type: "RECEIVE_REFERRAL",
    role: "community",
    now: NOW,
    ageBand: "Adult",
    destinations: [
      { kind: "emergency_department", edId: ED_ID, purpose: "psychiatric_review" },
      ...(withWard
        ? [
            {
              kind: "psychiatric_ward" as const,
              unitId: WARD_ID,
              sex: "Female" as const,
              gender: "Female" as const,
              secureBedNeeded: false,
              involuntaryBedNeeded: false,
              highAcuityNursingNeeded: false,
            },
          ]
        : []),
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    urgency: 2,
    originSiteCode: "SCGH",
    sendingTeamName: "Midland Community Team",
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  });
  return { state, id: state.referrals.at(-1)!.id };
}
const find = (state: WardFlowState, id: string) => state.referrals.find((row) => row.id === id)!;
const edArm = (state: WardFlowState, id: string) =>
  find(state, id).destinations.find((line) => line.destination.kind === "emergency_department")!;
const arrive = (state: WardFlowState, referralId: string, now = NOW + 5) =>
  ok(state, { type: "RECORD_ARRIVED_IN_DEPARTMENT", role: "ed", now, referralId });
const raise = (state: WardFlowState, referralId: string, now = NOW + 10) =>
  ok(state, {
    type: "RAISE_REFERRAL",
    role: "ed",
    now,
    edId: ED_ID,
    referralId,
    draft: {
      cohort: "Adult",
      security: "Open",
      sex: "Female",
      gender: "Female",
      observation: GENERAL_OBSERVATION,
      highAcuity: false,
      legalStatus: "Voluntary",
      urgency: 2,
      legalFormCode: null,
    },
  });
const inEdList = (state: WardFlowState, id: string) =>
  edArrivedFor(state.referrals, ED_ID, "psychiatric_review", state.movements).some((row) => row.referral.id === id);
const inExpects = (state: WardFlowState, id: string) =>
  edExpectsFor(state.referrals, ED_ID, "psychiatric_review", state.movements).some((row) => row.referral.id === id);
const inCensus = (state: WardFlowState, id: string, now: number) =>
  buildCensus({ ...state, now, thresholds: DEFAULT_DUE_SOON_THRESHOLDS, dayZero: new Date(2026, 11, 26) }).rows.some(
    (row) =>
      row.key === id || state.movements.some((movement) => movement.referralId === id && movement.id === row.key),
  );

describe("R2-15-07: the ED review request closes with the ED's own act", () => {
  it("closes on arrival, in the form an acceptance elsewhere closes it, and leaves the waiting lists", () => {
    const { state, id } = referred();
    expect(referralNeedsDecision(find(state, id), NOW + DAYS_4)).toBe(true);
    const after = arrive(state, id);
    expect(edArm(after, id)).toMatchObject({ state: "cancelled", decidedAt: NOW + 5, closedByEd: "arrived" });
    expect(edArm(after, id).decidedBy).toBeUndefined();
    expect(referralNeedsDecision(find(after, id), NOW + DAYS_4)).toBe(false);
    expect(coordinatorReferralQueue(after.referrals).some((row) => row.id === id)).toBe(false);
    expect(isReferralOverdue(find(state, id), NOW + DAYS_4, DEFAULT_REPLY_RULES)).toBe(true);
  });

  it("closes when the ED asks for a bed before the arrival is recorded", () => {
    const { state, id } = referred();
    const after = raise(state, id);
    expect(edArm(after, id)).toMatchObject({ state: "cancelled", closedByEd: "bed_request" });
    // Not in the building yet: they stay an expect, and the arrival can still be recorded.
    expect(inExpects(after, id)).toBe(true);
    const here = arrive(after, id, NOW + 20);
    expect(find(here, id).inDepartmentAt).toBe(NOW + 20);
    expect(inExpects(here, id)).toBe(false);
  });

  it("closes only that ED's request: a ward asked at the same time still has its own", () => {
    const { state, id } = referred(true);
    const after = arrive(state, id);
    const ward = find(after, id).destinations.find((line) => line.destination.kind === "psychiatric_ward")!;
    expect(ward).toEqual(find(state, id).destinations.find((line) => line.destination.kind === "psychiatric_ward"));
    expect(coordinatorReferralQueue(after.referrals).some((row) => row.id === id)).toBe(true);
  });

  it("does not read as declined everywhere when the ward said no and the ED took the person in", () => {
    const { state, id } = referred(true);
    const declined = ok(arrive(state, id), {
      type: "DECLINE_REFERRAL",
      role: "coordinator",
      now: NOW + 6,
      referralId: id,
      destinationKind: "psychiatric_ward",
      unitId: WARD_ID,
      reason: "no_suitable_bed",
    } as Event);
    expect(referralState(find(declined, id))).toBe("queued");
    expect(inEdList(declined, id)).toBe(true);
  });

  it("reopens exactly when the arrival is undone", () => {
    const { state, id } = referred();
    const undone = ok(arrive(state, id), { type: "UNDO_ED_STEP", role: "ed", now: NOW + 6, referralId: id } as Event);
    expect(find(undone, id)).toEqual(find(state, id));
    expect(inExpects(undone, id)).toBe(true);
  });

  it("never drops the person from the ED's list and the census, at any step", () => {
    const { state, id } = referred();
    const here = arrive(state, id);
    expect([inEdList(here, id), inCensus(here, id, NOW + 6)]).toEqual([true, true]);

    // A bed request: the journey stands for them, so the referral row steps aside.
    const asked = raise(here, id);
    const movementId = asked.movements.at(-1)!.id;
    expect([inEdList(asked, id), inCensus(asked, id, NOW + 11)]).toEqual([false, true]);

    // The request is taken back: the person is still in the ED, so they come back.
    const sent = ok(asked, {
      type: "REFER_TO_UNITS",
      role: "coordinator",
      now: NOW + 11,
      movementId,
      unitIds: [WARD_ID],
    });
    const back = ok(sent, {
      type: "WITHDRAW_REFERRAL",
      role: "ed",
      actingPlaceId: ED_ID,
      now: NOW + 12,
      movementId,
    } as Event);
    expect([inEdList(back, id), inCensus(back, id, NOW + 13)]).toEqual([true, true]);
  });

  it("keeps an arrived person on the ED desk's own copy however long they wait", () => {
    const { state, id } = referred();
    const here = arrive(state, id);
    const scoped = (world: WardFlowState) =>
      scopeWardFlowState(world, { role: "ed", scope: { kind: "ed", edId: ED_ID } } as never, {
        now: NOW + 10 * DAYS_4,
        places: wardPlaceLookup(world.units),
      }).scoped;
    expect(scoped(here).referrals.some((row) => row.id === id)).toBe(true);
  });

  it("does not hold a person whose ED outcome or departure is recorded", () => {
    const { state, id } = referred();
    const asked = raise(arrive(state, id), id);
    const movement = asked.movements.at(-1)!;
    const closed = { ...movement, closure: { at: NOW + 20, outcome: "did_not_proceed" as const, reason: "x" } };
    expect(edStillHoldsPerson(find(asked, id), [closed])).toBe(true);
    expect(edStillHoldsPerson(find(asked, id), [{ ...closed, edOutcome: "for_discharge" }])).toBe(false);
    expect(edStillHoldsPerson(find(asked, id), [{ ...closed, leftDepartmentAt: NOW + 20 }])).toBe(false);
  });
});
