import { describe, expect, it } from "vitest";

import { sentAnswer, sentPlaceLine, sentToLine } from "@/components/ward-management/community/community-sent-referrals";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWorkspace } from "@/components/ward-management/ward-access-scope";
import { seedWardFlowState, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement, Notice, Referral } from "@/components/ward-management/ward-model";
import { type CommunitySenderCopy, communitySentView } from "@/components/ward-management/ward-referral-visibility";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { WARD_WITHHELD_ID } from "@/components/ward-management/ward-withheld";
import { NOW_ANCHOR as NOW } from "@/components/ward-management/ward-sites";

/*
 * Question 26 (Josh, 26 Dec 2026; D-657): a community team reads what came of its referral as
 * accepted, declined or admitted, with dates only. No ward name and no decline reason is shown, and
 * none is in what a community sign-in is sent. Synthetic data only.
 */
const TEAM = "Midland Community Team";
const access: WardAccess = { role: "community", scope: { kind: "team", teamName: TEAM } };
const seed = seedWardFlowState();
const [wardA, wardB] = seed.units;
const patientId = seed.patients[0]!.id;

const wardLine = (unitId: string) => ({
  destination: { kind: "psychiatric_ward" as const, unitId, sex: "female" as const, secureBedNeeded: false },
  state: "queued" as const,
});

function referral(over: Partial<Referral>): Referral {
  const base = seed.referrals[0]!;
  return {
    ...base,
    id: "RF-SENT",
    source: "community",
    sendingTeamName: TEAM,
    originUnitId: undefined,
    patientId,
    raisedAt: NOW - 600,
    contactLog: undefined,
    genderPlacements: undefined,
    reassessmentHistory: undefined,
    ...over,
  } as Referral;
}

const declined = referral({
  destinations: [
    {
      ...wardLine(wardA!.id),
      state: "declined",
      declineReason: "no_suitable_bed",
      decidedAt: NOW - 60,
      decidedBy: "ward",
      reassessmentNote: "Typed by the ward",
    },
  ] as unknown as Referral["destinations"],
  genderPlacements: [{ at: NOW - 60, unitIds: [wardA!.id] }] as unknown as Referral["genderPlacements"],
});

function sentTo(state: WardFlowState) {
  const view = scopeWorkspace(state, access, { now: NOW, places: wardPlaceLookup(state.units) });
  const copy: CommunitySenderCopy = view.referrals.find((item) => item.id === "RF-SENT")!;
  const journeys = view.movements.filter((item) => item.referralId === "RF-SENT");
  return { view, copy, journeys, wire: JSON.stringify([copy, journeys]) };
}

describe("what a community sign-in is sent about its own referral (Q26)", () => {
  it("keeps the decline and its date, with no ward, reason or note", () => {
    const { copy, wire } = sentTo({ ...seed, referrals: [declined], movements: [] });
    expect(copy.destinations[0]).toMatchObject({ state: "declined", decidedAt: NOW - 60 });
    expect(copy.sentOutcome).toEqual({ kind: "declined", at: NOW - 60 });
    for (const secret of [wardA!.id, wardA!.name, "no_suitable_bed", "Typed by the ward"])
      expect(wire).not.toContain(secret);
  });

  it("follows an accepted journey without naming its wards or another ward's reason", () => {
    const base = seed.movements.find((movement) => !movement.closure)!;
    const journey = {
      ...base,
      id: "WF-SENT",
      patientId,
      referralId: "RF-SENT",
      sourceAdmissionId: undefined,
      transport: undefined,
      closure: undefined,
      stage: "accepted_in_principle",
      referredUnitIds: [wardA!.id, wardB!.id],
      acceptedUnitId: wardB!.id,
      acceptedAt: NOW - 30,
      owner: wardB!.name,
      declines: [{ unitId: wardA!.id, at: NOW - 60, reason: "acuity" }],
      stageChanges: [],
      unwinds: [],
    } as unknown as Movement;
    const { view, copy, journeys, wire } = sentTo({
      ...seed,
      referrals: [referral({ destinations: [wardLine(wardA!.id)] as unknown as Referral["destinations"] })],
      movements: [journey],
    });
    expect(journeys).toHaveLength(1);
    expect(copy.sentOutcome).toEqual({ kind: "accepted", at: NOW - 30 });
    for (const secret of [wardA!.id, wardB!.id, wardA!.name, wardB!.name, '"acuity"'])
      expect(wire).not.toContain(secret);
    // The screen scopes the server's copy a second time; the answer must survive it.
    const again = scopeWorkspace(view, access, { now: NOW, places: wardPlaceLookup(seed.units) });
    const [row] = communitySentView(again.referrals, again.movements).sent;
    expect(row!.outcome).toEqual({ kind: "accepted", at: NOW - 30 });
  });

  // The tracker's check, 26 Dec 2026: the stay, the booking and the alerts still named the ward.
  it("names no ward and no reason on the stay, the booking or the alerts of a referral it only sent", () => {
    const base = seed.movements.find((movement) => !movement.closure)!;
    const stay = seed.admissions.find((admission) => admission.state === "occupied")!;
    const [transported] = seed.movements.filter((movement) => movement.transport !== undefined);
    const journey = {
      ...base,
      id: "WF-SENT",
      patientId,
      referralId: "RF-SENT",
      sourceAdmissionId: undefined,
      admissionId: "AD-SENT",
      closure: undefined,
      stage: "pulled",
      referredUnitIds: [wardA!.id],
      acceptedUnitId: wardA!.id,
      acceptedAt: NOW - 30,
      heldBedNumber: 3,
      turnaroundPriority: { unitId: wardA!.id, flaggedAt: NOW - 20, source: "cld" },
      transport: {
        ...transported!.transport!,
        bookedBy: { role: "ward", unitId: wardA!.id },
        cancelledDestinationUnitId: wardA!.id,
      },
      declines: [],
      stageChanges: [],
      unwinds: [],
    } as unknown as Movement;
    const alert = (id: string, kind: Notice["kind"], about: Notice["about"], sentence: string): Notice => ({
      ...seed.notices[0]!,
      id,
      kind,
      raisedAt: NOW - 10,
      to: { role: "community", placeId: communityTeamSlug(TEAM) },
      about,
      sentence,
    });
    const about: Notice["about"] = { movementId: "WF-SENT", unitId: wardA!.id };
    const state: WardFlowState = {
      ...seed,
      referrals: [referral({ destinations: [wardLine(wardA!.id)] as unknown as Referral["destinations"] })],
      movements: [journey],
      admissions: [{ ...stay, id: "AD-SENT", patientId, unitId: wardA!.id, movementId: "WF-SENT", referralId: null }],
      notices: [
        alert(
          "N1",
          "bed_pull_released",
          about,
          `${wardA!.name} released the bed it had pulled for WF-SENT (bed no longer available).`,
        ),
        alert(
          "N2",
          "acceptance_withdrawn_referrer",
          about,
          "Acceptance withdrawn and search reopened for WF-SENT (clinical change).",
        ),
        alert("N3", "referral_declined", { referralId: "RF-SENT" }, `${wardA!.name} declined RF-SENT (acuity).`),
      ],
    };
    const first = sentTo(state).view;
    // The screen scopes the server's copy again, so both copies are read.
    const second = scopeWorkspace(first, access, { now: NOW, places: wardPlaceLookup(seed.units) });
    expect(first.admissions).toHaveLength(1);
    expect(first.admissions[0]!.unitId).toBe(WARD_WITHHELD_ID);
    expect(first.admissions[0]!.arrivedAt).toBe(stay.arrivedAt);
    for (const view of [first, second]) {
      expect(view.movements[0]!.transport!.bookedBy).toEqual({ role: "ward" });
      expect(view.notices.map((notice) => notice.sentence)).toEqual([
        "The bed for this referral was released. It is waiting for a bed again.",
        "The acceptance of this referral was withdrawn. It is waiting for an answer again.",
        "This referral was declined.",
      ]);
      const wire = JSON.stringify([view.admissions, view.movements, view.referrals, view.notices]);
      for (const secret of [wardA!.id, wardA!.name, "no longer available", "clinical change", "acuity)"])
        expect(wire).not.toContain(secret);
    }
  });

  it("leaves the stay and alerts of a referral asked of the team whole", () => {
    const asked = referral({
      destinations: [
        { destination: { kind: "community_team", teamName: TEAM }, state: "queued" },
      ] as unknown as Referral["destinations"],
    });
    const stay = seed.admissions.find((admission) => admission.state === "occupied")!;
    const notice: Notice = {
      ...seed.notices[0]!,
      kind: "bed_pull_released",
      to: { role: "community", placeId: communityTeamSlug(TEAM) },
      about: { referralId: "RF-SENT", unitId: wardA!.id },
      sentence: `${wardA!.name} released the bed (other).`,
    };
    const { view } = sentTo({
      ...seed,
      referrals: [asked],
      movements: [],
      admissions: [{ ...stay, patientId, referralId: "RF-SENT" }],
      notices: [notice],
    });
    expect(view.admissions[0]!.unitId).toBe(stay.unitId);
    expect(view.notices).toEqual([notice]);
  });

  it("shows places without a ward name, even from the whole record", () => {
    const [row] = communitySentView([declined]).sent;
    expect(sentToLine(row!)).toBe("Asked 1 ward");
    expect(sentPlaceLine(row!.addressings[0]!)).toBe("A ward: Declined.");
    expect(sentAnswer(row!).text).toBe("Declined.");
  });

  it("leaves the coordinator's copy whole", () => {
    const state = { ...seed, referrals: [declined], movements: [] };
    const view = scopeWorkspace(
      state,
      { role: "coordinator", scope: { kind: "statewide" } },
      { now: NOW, places: wardPlaceLookup(state.units) },
    );
    expect(view.referrals[0]).toEqual(declined);
  });
});
