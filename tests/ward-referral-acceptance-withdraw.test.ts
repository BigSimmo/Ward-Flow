import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { referralState, referralWithdrawn } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** D-334 and D-335 (Josh, 2 Dec 2026): an accepted ward-to-ward transfer with no bed journey. */
const NOW = NOW_ANCHOR + 2;
const ORIGIN = "bty-adult-secure";

function send(state: WardFlowState, event: Record<string, unknown>): WardFlowState {
  return wardFlowReducer(state, { now: NOW, ...event } as WardFlowEvent);
}
function refused(before: WardFlowState, after: WardFlowState): boolean {
  return after.rejections.length > before.rejections.length;
}

/** A synthetic ward-sent referral accepted by the first adult ward that will take it. */
function acceptedTransfer() {
  const seed = seedWardFlowState();
  // D-439: the sample holds involuntary stays, whose discharge waits on an order being revoked. These
  // cases record a plain departure, so the source is a voluntary patient.
  const voluntary = new Set(seed.patients.filter((p) => p.legalStatus !== "Involuntary inpatient").map((p) => p.id));
  const source = seed.admissions.find(
    (stay) => stay.unitId === ORIGIN && stay.state === "occupied" && stay.patientId && voluntary.has(stay.patientId),
  );
  expect(source).toBeDefined();
  for (const unit of seed.units.filter((candidate) => candidate.id !== ORIGIN && candidate.cohort === "Adult")) {
    const received = send(seed, {
      type: "RECEIVE_REFERRAL",
      role: "coordinator",
      ageBand: "Adult",
      source: "psychiatric_ward",
      originUnitId: ORIGIN,
      originSiteCode: "BTY",
      urgency: 2,
      patientId: source!.patientId,
      destinations: [
        {
          kind: "psychiatric_ward",
          unitId: unit.id,
          sex: "Female",
          gender: "Female",
          secureBedNeeded: false,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: false,
        },
      ],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Bentley" },
      transportNeeded: true,
      history: "Synthetic.",
    });
    if (refused(seed, received)) continue;
    const referral = received.referrals.at(-1)!;
    const state = send(received, {
      type: "ACCEPT_REFERRAL",
      role: "coordinator",
      referralId: referral.id,
      destinationKind: "psychiatric_ward",
      unitId: unit.id,
    });
    if (refused(received, state)) continue;
    if (state.movements.some((movement) => movement.referralId === referral.id)) continue;
    return { state, referralId: referral.id, unitId: unit.id, source: source! };
  }
  throw new Error("no synthetic adult ward accepted the transfer");
}

describe("D-334: the coordinator withdraws an accepted transfer with no bed journey", () => {
  it("puts the answer back to waiting and tells the accepting ward", () => {
    const { state, referralId, unitId } = acceptedTransfer();
    const next = send(state, {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE",
      role: "coordinator",
      referralId,
      reason: "the_patient_situation_changed",
    });
    expect(refused(state, next), next.rejections.at(-1)?.reason).toBe(false);
    const referral = next.referrals.find((item) => item.id === referralId)!;
    expect(referralState(referral)).toBe("queued");
    expect(referral.destinations[0]!.acceptedUnitId).toBeUndefined();
    expect(
      next.notices.some((notice) => notice.kind === "acceptance_withdrawn_ward" && notice.to.placeId === unitId),
    ).toBe(true);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...next, rejections: [] })))).toBe(true);
  });

  it("releases a bed held for it in the same act", () => {
    const { state, referralId, unitId } = acceptedTransfer();
    const unit = state.units.find((item) => item.id === unitId)!;
    let held = state;
    for (let bed = 1; bed <= unit.beds; bed += 1) {
      held = send(state, { type: "HOLD_REFERRAL_BED", role: "coordinator", referralId, unitId, bedNumber: bed });
      if (!refused(state, held)) break;
    }
    const arm = held.referrals.find((item) => item.id === referralId)!.destinations[0]!;
    expect(arm.heldBedNumber).toBeDefined();
    const next = send(held, {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE",
      role: "coordinator",
      referralId,
      reason: "the_decision_changed",
    });
    expect(refused(held, next)).toBe(false);
    expect(next.referrals.find((item) => item.id === referralId)!.destinations[0]!.heldBedNumber).toBeUndefined();
  });

  it("refuses a ward desk, an off-list reason and a referral nobody accepted", () => {
    const { state, referralId, unitId } = acceptedTransfer();
    const ward = send(state, {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE",
      role: "ward",
      actingUnitId: unitId,
      referralId,
      reason: "the_decision_changed",
    });
    expect(refused(state, ward)).toBe(true);
    const offList = send(state, {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE",
      role: "coordinator",
      referralId,
      reason: "bored",
    });
    expect(refused(state, offList)).toBe(true);
    const once = send(state, {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE",
      role: "coordinator",
      referralId,
      reason: "the_decision_changed",
    });
    const twice = send(once, {
      type: "WITHDRAW_REFERRAL_ACCEPTANCE",
      role: "coordinator",
      referralId,
      reason: "the_decision_changed",
    });
    expect(refused(once, twice)).toBe(true);
  });
});

describe("D-335: discharge from the sending ward closes its open transfer", () => {
  it("closes the accepted transfer with the reason and stops a later bed pull", () => {
    const { state, referralId, unitId, source } = acceptedTransfer();
    const left = send(state, {
      type: "RECORD_LEAVING",
      role: "ward",
      actingUnitId: source.unitId,
      admissionId: source.id,
      leavingDestination: "discharged-to-the-community",
    });
    expect(refused(state, left), left.rejections.at(-1)?.reason).toBe(false);
    const referral = left.referrals.find((item) => item.id === referralId)!;
    expect(referralWithdrawn(referral)).toBe(true);
    expect(referralState(referral)).not.toBe("accepted");
    const notice = left.notices.find((item) => item.kind === "referral_revoked_ward" && item.to.placeId === unitId);
    expect(notice?.sentence).toContain("patient left the sending ward");
    const pull = send(left, { type: "HOLD_REFERRAL_BED", role: "coordinator", referralId, unitId, bedNumber: 1 });
    expect(refused(left, pull)).toBe(true);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...left, rejections: [] })))).toBe(true);
  });

  it("closes it on the patient-linked discharge too, and leaves a community follow-up alone", () => {
    const { state: accepted, referralId, unitId, source } = acceptedTransfer();
    // A community follow-up asked on the same referral: the service the patient needs after leaving.
    const state: WardFlowState = {
      ...accepted,
      referrals: accepted.referrals.map((item) =>
        item.id === referralId
          ? {
              ...item,
              destinations: [
                ...item.destinations,
                { destination: { kind: "community_team", teamName: "Inner City Clinic" }, state: "queued" },
              ] as typeof item.destinations,
            }
          : item,
      ),
    };
    const left = send(state, {
      type: "RECORD_PATIENT_DISCHARGE",
      role: "ward",
      actingUnitId: source.unitId,
      admissionId: source.id,
      patientId: source.patientId,
      expectedGeneration: state.worldGeneration,
      expectedRevision: state.dischargeRevisions[source.id] ?? 0,
      leavingDestination: "discharged-to-the-community",
    });
    expect(left.admissions.find((stay) => stay.id === source.id)?.state).toBe("departed");
    const referral = left.referrals.find((item) => item.id === referralId)!;
    const ward = referral.destinations.find((arm) => arm.destination.kind === "psychiatric_ward")!;
    const community = referral.destinations.find((arm) => arm.destination.kind === "community_team")!;
    expect(ward.withdrawnAt).toBe(NOW);
    expect(ward.state).toBe("queued");
    expect(community.withdrawnAt).toBeUndefined();
    expect(community.state).toBe("queued");
    expect(left.notices.some((item) => item.kind === "referral_revoked_ward" && item.to.placeId === unitId)).toBe(true);
  });
});
