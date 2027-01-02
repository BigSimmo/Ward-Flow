import { describe, expect, it } from "vitest";
import { hasFullPatientAccess, scopeWorkspace } from "@/components/ward-management/ward-access-scope";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { commandScopeRefusal, scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import type { Admission, PlannedAdmission } from "@/components/ward-management/ward-admissions";
import { seedWardFlowState, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Notice, Referral } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { OUTSIDE_PLACE } from "@/components/ward-management/ward-permit-place-rules";
import { STATEWIDE_COORDINATOR, type WardAccess } from "@/components/ward-management/ward-role-access";
import { edById, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("hasFullPatientAccess ([H7] datesOnlyAdmission-only guard)", () => {
  const base = seedWardFlowState();
  const places = wardPlaceLookup(base.units);
  const teamName = "Midland Community Team";
  const communityDesk: WardAccess = { role: "community", scope: { kind: "team", teamName } };
  const targetUnit = base.units[0]!;

  function makePatient(id: Patient["id"], overrides: Partial<Patient> = {}): Patient {
    return {
      ...base.patients[0]!,
      id,
      umrn: `SYN-${id}`,
      catchmentCommunityTeam: teamName,
      registrationScope: undefined,
      ...overrides,
    };
  }

  function makeAdmission(id: string, patientId: Patient["id"], overrides: Partial<Admission> = {}): Admission {
    return {
      ...base.admissions[0]!,
      id,
      unitId: targetUnit.id,
      patientId,
      referralId: null,
      movementId: null,
      state: "occupied",
      leftAt: null,
      ...overrides,
    };
  }

  function makeReferral(id: string, patientId: Patient["id"], overrides: Partial<Referral> = {}): Referral {
    return {
      ...base.referrals[0]!,
      id,
      patientId,
      raisedAt: NOW_ANCHOR - 30,
      ...overrides,
    };
  }

  it("allows patients for statewide coordinators and rejects unknown patient ids", () => {
    const scoped = scopeWorkspace(base, STATEWIDE_COORDINATOR, { now: NOW_ANCHOR, places });
    expect(hasFullPatientAccess(scoped, base.patients[0]!.id)).toBe(true);
    expect(hasFullPatientAccess(scoped, "PT-DOES-NOT-EXIST")).toBe(false);
  });

  it("denies full access when a community desk sees a catchment client solely via datesOnlyAdmission", () => {
    const patient = makePatient("PT-H7-DATES-ONLY");
    const admission = makeAdmission("ADM-H7-DATES-ONLY", patient.id);
    const state: WardFlowState = {
      ...base,
      patients: [...base.patients, patient],
      admissions: [...base.admissions, admission],
    };

    const scoped = scopeWorkspace(state, communityDesk, { now: NOW_ANCHOR, places });
    expect(scoped.patients.some((p) => p.id === patient.id)).toBe(true);
    expect(scoped.datesOnlyAdmissionIds.has(admission.id)).toBe(true);
    expect(hasFullPatientAccess(scoped, patient.id)).toBe(false);
  });

  // Fault 2: the team was shown "Not recorded", then its save replaced the ward's hearing date.
  it.each([
    "RECORD_CARE_PLAN",
    "RECORD_TRIBUNAL_HEARING",
    "RECORD_TRIBUNAL_OUTCOME",
    "SET_CULTURAL_SUPPORT_REQUEST",
    "RECORD_TRIAGE_SIGNED",
    // D-569: the order itself is not sent to this desk.
    "END_COMMUNITY_TREATMENT_ORDER",
  ])("refuses %s from a desk that sees the person as ward and dates only", (type) => {
    const inpatient = makePatient("PT-H7-WRITE-DATES-ONLY");
    const ownClient = makePatient("PT-H7-WRITE-OWN", { registrationScope: { kind: "team", placeId: teamName } });
    const state: WardFlowState = {
      ...base,
      patients: [...base.patients, inpatient, ownClient],
      admissions: [...base.admissions, makeAdmission("ADM-H7-WRITE", inpatient.id)],
    };
    const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [targetUnit.id] } };
    const refusal = (access: WardAccess, patientId: string) =>
      commandScopeRefusal(
        state,
        access,
        { type, role: access.role, now: NOW_ANCHOR, patientId },
        { now: NOW_ANCHOR, places },
      );
    expect(refusal(communityDesk, inpatient.id)).toBe(OUTSIDE_PLACE);
    expect(refusal(communityDesk, ownClient.id)).toBeNull();
    expect(refusal(ward, inpatient.id)).toBeNull();
    expect(refusal(STATEWIDE_COORDINATOR, inpatient.id)).toBeNull();
  });

  it("grants full access when an active break-glass grant covers a datesOnlyAdmission patient, and denies when expired", () => {
    const patient = makePatient("PT-H7-GLASS");
    const admission = makeAdmission("ADM-H7-GLASS", patient.id);
    const state: WardFlowState = {
      ...base,
      patients: [...base.patients, patient],
      admissions: [...base.admissions, admission],
    };

    const active = scopeWorkspace(state, communityDesk, {
      now: NOW_ANCHOR,
      places,
      grants: [{ patientId: patient.id, until: NOW_ANCHOR + 60 }],
    });
    expect(active.datesOnlyAdmissionIds.has(admission.id)).toBe(false);
    expect(hasFullPatientAccess(active, patient.id)).toBe(true);

    const expired = scopeWorkspace(state, communityDesk, {
      now: NOW_ANCHOR,
      places,
      grants: [{ patientId: patient.id, until: NOW_ANCHOR }],
    });
    expect(expired.datesOnlyAdmissionIds.has(admission.id)).toBe(true);
    expect(hasFullPatientAccess(expired, patient.id)).toBe(false);
  });

  it("keeps a one-minute grant limited to its target and withdraws detail at the exact expiry", () => {
    const granted = makePatient("PT-H7-GRANTED-ONLY");
    const other = makePatient("PT-H7-OTHER-STAY");
    const state: WardFlowState = {
      ...base,
      patients: [...base.patients, granted, other],
      admissions: [...base.admissions, makeAdmission("ADM-GRANTED", granted.id), makeAdmission("ADM-OTHER", other.id)],
    };
    const until = NOW_ANCHOR + 1;
    const at = (now: number) =>
      scopeWorkspace(state, communityDesk, { now, places, grants: [{ patientId: granted.id, until }] });
    expect(hasFullPatientAccess(at(until - 1), granted.id)).toBe(true);
    expect(hasFullPatientAccess(at(until - 1), other.id)).toBe(false);
    expect(hasFullPatientAccess(at(until), granted.id)).toBe(false);
    expect(at(until).datesOnlyAdmissionIds.has("ADM-GRANTED")).toBe(true);
  });

  it("grants full access when a catchment client concurrently holds a full admission, outbound referral, or inbound referral", () => {
    const patientFullStay = makePatient("PT-H7-CONCURRENT-STAY");
    const inboundReferral = makeReferral("REF-H7-INBOUND", patientFullStay.id, {
      source: "ed_medical",
      destinations: [
        {
          destination: { kind: "community_team", teamName },
          state: "queued",
          referredAt: NOW_ANCHOR - 20,
        },
      ],
    });
    const datesOnlyStay = makeAdmission("ADM-H7-CATCHMENT-STAY", patientFullStay.id);
    const fullStay = makeAdmission("ADM-H7-FULL-STAY", patientFullStay.id, { referralId: inboundReferral.id });

    const patientOutbound = makePatient("PT-H7-OUTBOUND");
    const outboundReferral = makeReferral("REF-H7-OUTBOUND", patientOutbound.id, {
      source: "community",
      sendingTeamName: teamName,
      destinations: [
        {
          destination: {
            kind: "psychiatric_ward",
            unitId: targetUnit.id,
            sex: "Female",
            secureBedNeeded: false,
            involuntaryBedNeeded: false,
            highAcuityNursingNeeded: false,
          },
          state: "queued",
          referredAt: NOW_ANCHOR - 15,
        },
      ],
    });
    const outboundStay = makeAdmission("ADM-H7-OUTBOUND-STAY", patientOutbound.id, {
      referralId: outboundReferral.id,
    });

    const state: WardFlowState = {
      ...base,
      patients: [...base.patients, patientFullStay, patientOutbound],
      admissions: [...base.admissions, datesOnlyStay, fullStay, outboundStay],
      referrals: [...base.referrals, inboundReferral, outboundReferral],
    };

    const scoped = scopeWorkspace(state, communityDesk, { now: NOW_ANCHOR, places });
    expect(scoped.datesOnlyAdmissionIds.has(datesOnlyStay.id)).toBe(true);
    expect(scoped.datesOnlyAdmissionIds.has(fullStay.id)).toBe(false);
    expect(hasFullPatientAccess(scoped, patientFullStay.id)).toBe(true);

    expect(scoped.datesOnlyAdmissionIds.has(outboundStay.id)).toBe(true);
    expect(hasFullPatientAccess(scoped, patientOutbound.id)).toBe(true);
  });

  it("grants full access for unlinked team-registered patients and booked patients on a ward desk", () => {
    const unlinked = makePatient("PT-H7-UNLINKED", {
      registrationScope: { kind: "team", placeId: teamName },
    });
    const bookedPatient = makePatient("PT-H7-BOOKED", { catchmentCommunityTeam: undefined });
    const otherUnit = base.units.find((unit) => unit.id !== targetUnit.id)!;
    const oldOtherStay = makeAdmission("ADM-H7-OLD-OTHER", bookedPatient.id, {
      unitId: otherUnit.id,
      state: "departed",
      leftAt: NOW_ANCHOR - 30 * 24 * 60,
    });
    const booking: PlannedAdmission = {
      id: "PA-H7-BOOKED",
      patientId: bookedPatient.id,
      initials: "HB",
      reason: "planned_transfer",
      unitId: targetUnit.id,
      expectedArrivalAt: NOW_ANCHOR + 120,
      expectedStayDays: 5,
      legalStatus: "Voluntary",
      ageBand: "Adult",
      sex: "Female",
      state: "booked",
      bookedAt: NOW_ANCHOR - 10,
      bookedBy: "ward",
      changedAt: null,
      changeCount: 0,
      cancelledAt: null,
      cancelReason: null,
      convertedAt: null,
      admissionId: null,
    };

    const state: WardFlowState = {
      ...base,
      patients: [...base.patients, unlinked, bookedPatient],
      admissions: [...base.admissions, oldOtherStay],
      plannedAdmissions: [...base.plannedAdmissions, booking],
    };

    const communityScoped = scopeWorkspace(state, communityDesk, { now: NOW_ANCHOR, places });
    expect(hasFullPatientAccess(communityScoped, unlinked.id)).toBe(true);

    const wardDesk: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [targetUnit.id] } };
    const { state: wardState, scoped: wardScoped } = scopeWardFlowState(state, wardDesk, { now: NOW_ANCHOR, places });
    expect(wardState.patients.some((p) => p.id === bookedPatient.id)).toBe(true);
    expect(hasFullPatientAccess({ ...wardScoped, patients: wardState.patients }, bookedPatient.id)).toBe(true);
  });
});

describe("workspace projection at receiving and originating desks", () => {
  const base = seedWardFlowState();
  const places = wardPlaceLookup(base.units);
  const own = base.units[0]!;
  const foreign = base.units.find((unit) => unit.siteCode !== own.siteCode)!;
  const bedManager: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode: own.siteCode } };
  const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [own.id] } };
  const options = { now: NOW_ANCHOR, places };

  const queuedLine = (unitId: string): Referral["destinations"][number] => ({
    destination: {
      kind: "psychiatric_ward",
      unitId,
      sex: "Female",
      gender: "Female",
      secureBedNeeded: false,
      involuntaryBedNeeded: false,
      highAcuityNursingNeeded: false,
    },
    state: "queued",
  });

  it("keeps only the receiving ward's placement history and untargeted entries", () => {
    const entry = {
      at: NOW_ANCHOR - 30,
      by: "coordinator",
      reason: "A single room is available on this ward",
      wardChecked: true,
    } as const;
    const ownPlacement = { ...entry, unitIds: [own.id] };
    const untargetedPlacement = { ...entry, unitIds: [] };
    const referral: Referral = {
      ...base.referrals[0]!,
      source: "psychiatric_ward",
      originUnitId: foreign.id,
      destinations: [queuedLine(own.id), queuedLine(foreign.id)],
      genderPlacements: [ownPlacement, untargetedPlacement, { ...entry, unitIds: [foreign.id] }],
    };
    const scoped = scopeWorkspace({ ...base, referrals: [referral] }, ward, options);
    expect(scoped.referrals[0]?.genderPlacements).toEqual([ownPlacement, untargetedPlacement]);
  });

  it("lets a site follow its ED's open referral while withholding every foreign unaccepted line", () => {
    const withDestination = {
      ...base.referrals[0]!,
      originSiteCode: own.siteCode,
      originUnitId: undefined,
      destinations: [queuedLine(foreign.id)],
    };
    const fromEd: Referral = {
      ...withDestination,
      id: "RF-SYNTHETIC-ED-SOURCE",
      source: "ed_medical",
      destinations: [queuedLine(own.id), queuedLine(foreign.id)],
    };
    const fromElsewhere: Referral = {
      ...withDestination,
      id: "RF-SYNTHETIC-WARD-SOURCE",
      source: "psychiatric_ward",
      originUnitId: foreign.id,
    };
    const scoped = scopeWorkspace({ ...base, referrals: [fromEd, fromElsewhere] }, bedManager, options);
    expect(scoped.referrals.map(({ id, destinations }) => ({ id, destinations }))).toEqual([
      { id: fromEd.id, destinations: [queuedLine(own.id)] },
    ]);
  });

  it("keeps same-site notices addressed through either type of registered place", () => {
    const ed = edById(own.siteCode)!;
    const makeNotice = (id: string, placeId: string): Notice => ({
      id,
      raisedAt: NOW_ANCHOR - 20,
      about: { referralId: base.referrals[0]!.id },
      to: { role: "bed_manager", placeId },
      kind: "referral_accepted_referrer",
      sentence: "Synthetic referral accepted.",
    });
    const notices = [
      makeNotice("NOTICE-WARD", own.id),
      makeNotice("NOTICE-ED", ed.id),
      makeNotice("OTHER", foreign.id),
    ];
    expect(scopeWorkspace({ ...base, notices }, bedManager, options).notices.map(({ id }) => id)).toEqual([
      "NOTICE-WARD",
      "NOTICE-ED",
    ]);
  });

  it("withholds foreign acceptance from a referred ward when the source admission and referral were elsewhere", () => {
    const referral: Referral = {
      ...base.referrals[0]!,
      source: "psychiatric_ward",
      originUnitId: foreign.id,
      destinations: [queuedLine(foreign.id)],
    };
    const movement = {
      ...base.movements[0]!,
      referralId: referral.id,
      sourceAdmissionId: "ADM-SYNTHETIC-FOREIGN",
      referredUnitIds: [own.id],
      acceptedUnitId: foreign.id,
      closure: undefined,
    };
    const visible = scopeWorkspace({ ...base, movements: [movement], referrals: [referral] }, ward, options)
      .movements[0];
    expect(visible?.id).toBe(movement.id);
    expect(visible).not.toHaveProperty("acceptedUnitId");
  });
});
