// Item 28 (D-305; Josh's answers of 30 Nov 2026): when no ward matches, an ED or community referrer
// sends the ward request to the bed coordinator to place. One flag on the broad ward arm, no new
// event. A ward closed to admissions counts as no match (question 2). Synthetic data only.
import { describe, expect, it } from "vitest";

import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import type { ReferralDestination, Unit } from "@/components/ward-management/ward-model";
import {
  COORDINATOR_TO_PLACE,
  COORDINATOR_TO_PLACE_SENDER_REFUSAL,
  COORDINATOR_TO_PLACE_WARD_ANSWER_REFUSAL,
  COORDINATOR_TO_PLACE_WARD_MATCHES_REFUSAL,
  referralDestinationLabel,
  wardsMatchingNeed,
} from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR, allEmergencyDepartments } from "@/components/ward-management/ward-sites";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const NOW = NOW_ANCHOR;

const COORDINATOR_ARM: ReferralDestination = {
  kind: "psychiatric_ward",
  coordinatorToPlace: true,
  sex: "Female",
  secureBedNeeded: false,
  involuntaryBedNeeded: false,
  highAcuityNursingNeeded: false,
};

const matchesNeed = (unit: Unit) => wardsMatchingNeed([unit], { cohort: "Adult", secure: false }).length > 0;

/** The seed with every open adult ward closed to admissions, so no ward matches the need. */
function noWardMatches(): WardFlowState {
  const seed = seedWardFlowState();
  const units = seed.units.map((unit) => (matchesNeed(unit) ? { ...unit, isClosed: true } : unit));
  const state = { ...seed, units };
  expect(wardsMatchingNeed(state.units, { cohort: "Adult", secure: false })).toEqual([]);
  return state;
}

function edSite(state: WardFlowState): string {
  const site = state.units.map((unit) => unit.siteCode).find((code) => ["SCGH", "RPH", "FSH"].includes(code));
  return site ?? "SCGH";
}

function send(
  state: WardFlowState,
  role: WardFlowRole,
  destinations: ReferralDestination[] = [COORDINATOR_ARM],
  extra: Partial<Extract<WardFlowEvent, { type: "RECEIVE_REFERRAL" }>> = {},
): WardFlowState {
  return wardFlowReducer(state, {
    type: "RECEIVE_REFERRAL",
    role,
    now: NOW,
    ageBand: "Adult",
    destinations,
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: role === "ed" ? "ed_medical" : role === "ward" ? "psychiatric_ward" : "community",
    urgency: 2,
    originSiteCode: edSite(state),
    transportNeeded: false,
    ...FIXTURE_HISTORY,
    ...extra,
  } as WardFlowEvent);
}

const lastReason = (state: WardFlowState) => state.rejections.at(-1)?.reason;

describe("item 28: send to the bed coordinator when no ward matches", () => {
  it("ED sends with no matching ward: one queued arm, flagged, naming no ward", () => {
    const after = send(noWardMatches(), "ed");
    expect(after.rejections).toEqual([]);
    const referral = after.referrals.at(-1)!;
    expect(referral.destinations).toHaveLength(1);
    const arm = referral.destinations[0]!;
    expect(arm.state).toBe("queued");
    expect(arm.destination).toMatchObject({ kind: "psychiatric_ward", coordinatorToPlace: true });
    expect(arm.destination.kind === "psychiatric_ward" && arm.destination.unitId).toBeFalsy();
    expect(referralDestinationLabel(arm.destination)).toBe(COORDINATOR_TO_PLACE);
  });

  it("community sends the same, and is accepted", () => {
    expect(send(noWardMatches(), "community").rejections).toEqual([]);
  });

  it("refuses the coordinator role as sender, in its exact words", () => {
    const after = send(noWardMatches(), "coordinator");
    expect(lastReason(after)).toBe(COORDINATOR_TO_PLACE_SENDER_REFUSAL);
  });

  it("refuses while a ward still matches, so the route never skips choosing a ward", () => {
    const after = send(seedWardFlowState(), "community");
    expect(lastReason(after)).toBe(COORDINATOR_TO_PLACE_WARD_MATCHES_REFUSAL);
  });

  it("a ward closed to admissions does not match (question 2)", () => {
    const seed = seedWardFlowState();
    const open = seed.units.find(matchesNeed)!;
    expect(wardsMatchingNeed([{ ...open, isClosed: true }], { cohort: "Adult", secure: false })).toEqual([]);
  });

  it("refuses the flag with a ward named, a non-true flag, and the flag beside a named ward arm", () => {
    const state = noWardMatches();
    const unitId = state.units[0]!.id;
    expect(lastReason(send(state, "community", [{ ...COORDINATOR_ARM, unitId }]))).toBe(
      "RECEIVE_REFERRAL coordinatorToPlace cannot name a ward",
    );
    expect(lastReason(send(state, "community", [{ ...COORDINATOR_ARM, coordinatorToPlace: "yes" } as never]))).toBe(
      "RECEIVE_REFERRAL coordinatorToPlace must be true when present",
    );
    const mixed = send(state, "community", [
      COORDINATOR_ARM,
      { ...COORDINATOR_ARM, coordinatorToPlace: undefined, unitId },
    ]);
    expect(mixed.rejections.length).toBeGreaterThan(0);
  });

  it("refuses a ward's accept and decline on the coordinator's arm, in its exact words", () => {
    const sent = send(noWardMatches(), "community");
    const referralId = sent.referrals.at(-1)!.id;
    const unitId = sent.units[0]!.id;
    const accept = wardFlowReducer(sent, {
      type: "ACCEPT_REFERRAL",
      role: "ward",
      now: NOW + 5,
      referralId,
      destinationKind: "psychiatric_ward",
      unitId,
      actingUnitId: unitId,
    } as WardFlowEvent);
    expect(lastReason(accept)).toBe(COORDINATOR_TO_PLACE_WARD_ANSWER_REFUSAL);
    const decline = wardFlowReducer(sent, {
      type: "DECLINE_REFERRAL",
      role: "ward",
      now: NOW + 5,
      referralId,
      destinationKind: "psychiatric_ward",
      unitId,
      actingUnitId: unitId,
      reason: "no_suitable_bed",
    } as WardFlowEvent);
    expect(lastReason(decline)).toBe(COORDINATOR_TO_PLACE_WARD_ANSWER_REFUSAL);
  });

  it("the coordinator declines it, and the sending ED's own copy shows declined", () => {
    const sent = send(noWardMatches(), "ed");
    const referralId = sent.referrals.at(-1)!.id;
    const declined = wardFlowReducer(sent, {
      type: "DECLINE_REFERRAL",
      role: "coordinator",
      now: NOW + 5,
      referralId,
      destinationKind: "psychiatric_ward",
      reason: "no_suitable_bed",
    } as WardFlowEvent);
    expect(declined.rejections).toEqual([]);
    const siteCode = declined.referrals.find((referral) => referral.id === referralId)!.originSiteCode;
    const department = allEmergencyDepartments().find((ed) => ed.siteCode === siteCode)!;
    const copy = scopeWardFlowState(
      declined,
      { role: "ed", scope: { kind: "ed", edId: department.id } },
      { now: NOW + 6, places: wardPlaceLookup(declined.units) },
    ).state.referrals.find((referral) => referral.id === referralId);
    expect(copy?.destinations[0]?.state).toBe("declined");
  });

  it("no ward desk sees it; the statewide coordinator does", () => {
    const sent = send(noWardMatches(), "ed");
    const referralId = sent.referrals.at(-1)!.id;
    const options = { now: NOW + 1, places: wardPlaceLookup(sent.units) };
    for (const unit of sent.units.slice(0, 6)) {
      const ward = scopeWardFlowState(sent, { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } }, options);
      expect(
        ward.state.referrals.some((referral) => referral.id === referralId),
        `${unit.id} must not see a referral the coordinator places`,
      ).toBe(false);
    }
    const statewide = scopeWardFlowState(sent, { role: "coordinator", scope: { kind: "statewide" } }, options);
    expect(statewide.state.referrals.some((referral) => referral.id === referralId)).toBe(true);
  });

  it("a stored flag reloads, and junk under the name is refused", () => {
    const sent = send(noWardMatches(), "community");
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(sent)))).toBe(true);
    const junk = JSON.parse(JSON.stringify(sent)) as WardFlowState;
    (junk.referrals.at(-1)!.destinations[0]!.destination as { coordinatorToPlace?: unknown }).coordinatorToPlace =
      "yes";
    expect(isValidStoredWardFlowState(junk)).toBe(false);
  });
});
