import { describe, expect, it } from "vitest";

import { actNowAlerts, seedWorld } from "../backend/ward-flow/engine";
import { communityTeamById, communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { NOW_ANCHOR, allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

/** Q39 (D-678) and Q40 (D-679): who hears it when somebody else changes the plan. Synthetic data only. */
const now = NOW_ANCHOR;
const UNIT = "scgh-adult-open";
const SITE = "RPH";
const TEAM = communityTeamById("midland")!.name;
const ED_ID = allEmergencyDepartments().find((ed) => ed.siteCode === SITE)!.id;
const ED = { role: "ed", placeId: ED_ID };
const TEAM_DESK = { role: "community", placeId: communityTeamSlug(TEAM) };
const WARD = { role: "ward", placeId: UNIT };

function apply(state: WardFlowState, event: WardFlowEvent) {
  const next = wardFlowReducer(state, event);
  expect(next.rejections.at(-1) === state.rejections.at(-1), next.rejections.at(-1)?.reason).toBe(true);
  return next;
}
const added = (before: WardFlowState, after: WardFlowState) =>
  after.notices.slice(before.notices.length).map(({ kind, to }) => ({ kind, to }));

/** A referral one ward accepted, not yet a journey. */
function accepted(source: "community" | "ed_medical") {
  let state = apply(seedWardFlowState(), {
    type: "RECEIVE_REFERRAL",
    role: source === "community" ? "community" : "ed",
    now,
    ageBand: "Adult",
    source,
    ...(source === "community" ? { sendingTeamName: TEAM } : {}),
    originSiteCode: SITE,
    destinations: [
      {
        kind: "psychiatric_ward",
        unitId: UNIT,
        sex: "Female",
        gender: "Female",
        secureBedNeeded: false,
        involuntaryBedNeeded: false,
        highAcuityNursingNeeded: false,
      },
    ],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "unknown", reason: "not_known" },
    urgency: 2,
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  });
  const referralId = state.referrals.at(-1)!.id;
  state = apply(state, {
    type: "ACCEPT_REFERRAL",
    role: "ward",
    now,
    referralId,
    destinationKind: "psychiatric_ward",
    unitId: UNIT,
    actingUnitId: UNIT,
  });
  return { state, referralId };
}

/** The same, with its journey started and, when asked, its bed pulled. */
function journey(source: "community" | "ed_medical", pull: boolean) {
  const start = accepted(source);
  let state = apply(start.state, {
    type: "RAISE_REFERRAL",
    role: "ward",
    now: now + 1,
    referralId: start.referralId,
    acceptedUnitId: UNIT,
    actingUnitId: UNIT,
    ...(source === "ed_medical" ? { edId: ED_ID } : {}),
    draft: {
      cohort: "Adult",
      sex: "Female",
      gender: "Female",
      security: "Open",
      observation: GENERAL_OBSERVATION,
      highAcuity: false,
      legalStatus: "Voluntary",
      urgency: 2,
      legalFormCode: null,
    },
  } as WardFlowEvent);
  const movementId = state.movements.at(-1)!.id;
  if (pull)
    state = apply(state, {
      type: "PULL_PATIENT",
      role: "ward",
      now: now + 2,
      movementId,
      unitId: UNIT,
      actingUnitId: UNIT,
    });
  return { state, movementId, referralId: start.referralId };
}

describe("reopening the search takes back the ward's yes (Q39, D-678)", () => {
  for (const pulled of [false, true])
    it(`puts the referral back to waiting and tells the ward, ${pulled ? "with" : "without"} a bed pulled`, () => {
      const { state, movementId, referralId } = journey("ed_medical", pulled);
      const after = apply(state, {
        type: "RELEASE_AND_REOPEN_SEARCH",
        role: "coordinator",
        now: now + 3,
        movementId,
        actingUnitId: UNIT,
        reason: "patient_no_longer_coming",
      });
      const [arm] = after.referrals.find((row) => row.id === referralId)!.destinations;
      expect(arm).toMatchObject({ state: "queued", referredAt: now + 3 });
      expect(arm).not.toHaveProperty("acceptedUnitId");
      expect(arm).not.toHaveProperty("decidedAt");
      expect(arm).not.toHaveProperty("heldBedNumber");
      // The ward desk is not sent the journey any more, so its list is read without it.
      expect(
        acceptedReferralsAwaitingPull(after.referrals, after.units, []).some((row) => row.referral.id === referralId),
      ).toBe(false);
      expect(added(state, after)).toEqual([
        { kind: pulled ? "bed_pull_released" : "acceptance_withdrawn_referrer", to: ED },
        { kind: "acceptance_withdrawn_ward", to: WARD },
      ]);
      const unwinds = after.movements.find((row) => row.id === movementId)!.unwinds;
      expect(unwinds.map((row) => [row.kind, row.unitId])).toEqual([
        ...(pulled ? [["pull_released", UNIT]] : []),
        ["acceptance_withdrawn", UNIT],
      ]);
      expect(isValidSharedWardFlowState(JSON.parse(JSON.stringify(after)))).toBe(true);
    });

  it("does not tell the ward about its own reopening, but still takes its yes back", () => {
    const { state, movementId, referralId } = journey("ed_medical", true);
    const after = apply(state, {
      type: "RELEASE_AND_REOPEN_SEARCH",
      role: "ward",
      now: now + 3,
      movementId,
      actingUnitId: UNIT,
      reason: "patient_no_longer_coming",
    });
    expect(after.referrals.find((row) => row.id === referralId)!.destinations[0].state).toBe("queued");
    expect(added(state, after)).toEqual([{ kind: "bed_pull_released", to: ED }]);
  });
});

describe("the sending desk hears a change someone else made, in Alerts only (Q40, D-679)", () => {
  for (const [source, desk] of [
    ["ed_medical", ED],
    ["community", TEAM_DESK],
  ] as const) {
    it(`a coordinator's withdrawal tells the ${source} sender once`, () => {
      const { state, movementId } = journey(source, true);
      const after = apply(state, { type: "WITHDRAW_REFERRAL", role: "coordinator", now: now + 3, movementId });
      expect(added(state, after)).toEqual([
        { kind: "referral_revoked_ward", to: WARD },
        { kind: "referral_withdrawn_referrer", to: desk },
      ]);
    });

    for (const pulled of [false, true])
      it(`taking back the ward's yes on a journey tells the ${source} sender once (bed pulled: ${pulled})`, () => {
        const { state, movementId } = journey(source, pulled);
        const after = apply(state, {
          type: "WITHDRAW_ACCEPTANCE",
          role: "coordinator",
          now: now + 3,
          movementId,
          reason: "recorded_in_error",
        });
        expect(added(state, after)).toEqual([
          { kind: "acceptance_withdrawn_ward", to: WARD },
          { kind: pulled ? "bed_pull_released" : "acceptance_withdrawn_referrer", to: desk },
        ]);
      });

    it(`taking back the ward's yes on a referral tells the ${source} sender once`, () => {
      const { state, referralId } = accepted(source);
      const after = apply(state, {
        type: "WITHDRAW_REFERRAL_ACCEPTANCE",
        role: "coordinator",
        now: now + 3,
        referralId,
        reason: "recorded_in_error",
      });
      expect(added(state, after)).toEqual([
        { kind: "acceptance_withdrawn_ward", to: WARD },
        { kind: "acceptance_withdrawn_referrer", to: desk },
      ]);
    });
  }

  it("says nothing to the ED that withdrew its own referral", () => {
    const { state, movementId } = journey("ed_medical", true);
    const after = apply(state, {
      type: "WITHDRAW_REFERRAL",
      role: "ed",
      actingPlaceId: ED_ID,
      now: now + 3,
      movementId,
    });
    expect(added(state, after)).toEqual([{ kind: "referral_revoked_ward", to: WARD }]);
  });

  /** A collected journey: only the transport fields STOP_TRANSPORT reads are stood in. */
  function collected(source: "community" | "ed_medical") {
    const { state, movementId } = journey(source, true);
    const transport = {
      ...state.movements.find((row) => row.transport)!.transport!,
      acceptedAt: now,
      collectedAt: now + 2,
      arrivedAt: undefined,
      cancelledAt: undefined,
      diversion: undefined,
    };
    return {
      movementId,
      state: {
        ...state,
        movements: state.movements.map((row) =>
          row.id === movementId ? { ...row, stage: "moving" as const, transport } : row,
        ),
      },
    };
  }
  const stop = (role: "coordinator" | "ed", movementId: string): WardFlowEvent => ({
    type: "STOP_TRANSPORT",
    role,
    now: now + 4,
    movementId,
    reason: "The receiving ward can no longer take the patient",
    whereabouts: "With the transport crew",
  });

  it("a stopped transport tells the sender, unless the sender stopped it", () => {
    for (const [source, desk] of [
      ["ed_medical", ED],
      ["community", TEAM_DESK],
    ] as const) {
      const { state, movementId } = collected(source);
      const after = apply(state, stop("coordinator", movementId));
      expect(added(state, after).filter((row) => row.kind === "transport_stopped_referrer")).toEqual([
        { kind: "transport_stopped_referrer", to: desk },
      ]);
    }
    const own = collected("ed_medical");
    const after = apply(own.state, stop("ed", own.movementId));
    expect(added(own.state, after).some((row) => row.to.role === "ed")).toBe(false);
  });

  it("names the desk that stopped the transport (PJ-05)", () => {
    const { state, movementId } = collected("community");
    const text = (role: "coordinator" | "ed", from = state) =>
      apply(from, stop(role, movementId)).notices.find((row) => row.kind === "transport_stopped_referrer")?.sentence;
    expect(text("coordinator")).toMatch(/^The coordinator stopped the transport/u);
    expect(text("ed")).toMatch(/^The emergency department stopped the transport/u);
    const named = {
      ...state,
      movements: state.movements.map((row) => (row.id === movementId ? { ...row, originEdId: ED_ID } : row)),
    };
    expect(text("ed", named)).toMatch(/Emergency Department stopped the transport/u);
  });

  it("tells the ward when another desk releases the bed it held, and not when it did so itself", () => {
    const { state, movementId } = collected("ed_medical");
    const stopped = apply(state, stop("coordinator", movementId));
    const release = { type: "RELEASE_HELD_BED", now: now + 5, movementId } as const;
    expect(added(stopped, apply(stopped, { ...release, role: "coordinator" }))).toEqual([
      { kind: "held_bed_released_ward", to: WARD },
    ]);
    expect(added(stopped, apply(stopped, { ...release, role: "ward", actingUnitId: UNIT }))).toEqual([]);
  });

  it("tells the ward when the coordinator releases a bed held on a referral", () => {
    const { state, referralId } = accepted("ed_medical");
    const held = {
      ...state,
      referrals: state.referrals.map((row) =>
        row.id === referralId
          ? { ...row, destinations: row.destinations.map((arm) => ({ ...arm, heldBedNumber: 1 })) }
          : row,
      ),
    } as WardFlowState;
    const release = { type: "RELEASE_REFERRAL_BED", now: now + 1, referralId, unitId: UNIT } as const;
    expect(added(held, apply(held, { ...release, role: "coordinator" }))).toEqual([
      { kind: "held_bed_released_ward", to: WARD },
    ]);
    expect(added(held, apply(held, { ...release, role: "ward", actingUnitId: UNIT }))).toEqual([]);
  });

  it("never adds a phone alert: the push reads the same rows with or without the notice", () => {
    const at = new Date("2026-12-04T02:00:00Z");
    const world = seedWorld(at);
    const { state, movementId } = journey("ed_medical", true);
    const after = apply(state, { type: "WITHDRAW_REFERRAL", role: "coordinator", now: now + 3, movementId });
    const pushed = (value: WardFlowState) =>
      actNowAlerts({ ...world, state: { ...world.state, ...value } } as typeof world, at);
    expect(pushed(after)).toEqual(pushed({ ...after, notices: state.notices }));
  });
});
