import { describe, expect, it } from "vitest";

import { breakGlassRefusal, commandRefusal, scopeWorld, scopedActNowAlerts } from "../backend/ward-flow/engine";
import type { SharedWorld } from "../backend/ward-flow/engine";
import { wardClinicalRows } from "../src/components/ward-management/bed-meeting/tv-clinical-derivations";
import { wardTvSheet } from "../src/components/ward-management/bed-meeting/tv-derivations";
import { scopeWardFlowState } from "../src/components/ward-management/ward-access-state";
import { wardPlaceLookup } from "../src/components/ward-management/ward-access-places";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "../src/components/ward-management/ward-clock";
import { EVENT_ROLE } from "../src/components/ward-management/ward-flow-event-roles";
import {
  STAGE_TRANSITION_BLOCKERS,
  seedWardFlowState,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { createPatientResolver } from "../src/components/ward-management/ward-patient-resolver";
import type { WardAccess } from "../src/components/ward-management/ward-role-access";
import { WARD_SCENARIOS } from "../src/components/ward-management/ward-scenarios";
import { isValidSharedWardFlowState } from "../src/components/ward-management/ward-shared-state-validation";
import { projectWardTvState } from "../src/components/ward-management/ward-tv-projection";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

const tv = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "tv", unitId } });
const desk = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
const scope = (state: WardFlowState, access: WardAccess, now = NOW_ANCHOR) =>
  scopeWardFlowState(state, access, { now, places: wardPlaceLookup(state.units) }).state;
/** As the wire carries it: JSON drops the `undefined` fields the seed builds with. */
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Everything the six ward boards draw, worked out as `bed-meeting-tv.tsx` works it out. */
function boards(state: WardFlowState, unitId: string, now: number) {
  const unit = state.units.find((candidate) => candidate.id === unitId)!;
  const patientOf = createPatientResolver({
    patients: state.patients,
    referrals: state.referrals,
    movements: state.movements,
    plannedAdmissions: state.plannedAdmissions,
  });
  const nameOf = (subject: Parameters<typeof patientOf>[0]) => patientOf(subject).formalName;
  const sheet = wardTvSheet({
    ...state,
    unit,
    now,
    nameOf,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    namedHolds: [...state.movements, ...state.referrals],
    nameOfStay: (id) => nameOf(state.admissions.find((stay) => stay.id === id)!),
    nameOfReferral: nameOf,
  });
  // The ward itself is a record with its own allowlist: its views read its name and these figures.
  const { unit: shown, ...rest } = sheet;
  return {
    name: shown.name,
    sheet: rest,
    rows: wardClinicalRows({
      ...state,
      unit,
      now,
      nameOf,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      dayZero: new Date(Date.UTC(2026, 11, 1)),
    }),
  };
}

/** Every key path in a value, arrays folded. */
function paths(value: unknown, at = "", out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) paths(item, `${at}[]`, out);
  else if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value)) {
      out.add(`${at}.${key}`);
      paths(item, `${at}.${key}`, out);
    }
  return out;
}

const PLANT = "ZZPLANTED";
/** Structural words whose change would break the record rather than hide in it. */
const SHAPE_KEYS =
  /(^|\.)(id|.*Id|.*Ids|kind|state|stage|level|outcome|code|scenario|siteCode|cohort|source|sexDesignation|security|sex|answer|confirmedBy)$/;
/** The only text the wall shows from a record. Everything else typed is planted with a marker. */
const SHOWN_TEXT =
  /^(units\[\]\.name|patients\[\]\.(givenName|familyName|legalStatus)|movements\[\]\.(legalStatus|collectionRiskFlags\[\]|originCommunity\.teamName|legalForm\.\w+|gender|edOutcome)|admissions\[\]\.(plannedLegalStatus|blockReason|homeRegion|gender|bedKind)|bedReleases\[\]\.(blocker|waitingOn)|referrals\[\]\.(ageBand|originSiteCode|intake\.riskFlags\[\]|destinations\[\]\.destination\.sex)|plannedAdmissions\[\]\.(initials|legalStatus|ageBand)|units\[\]\.(seatHistoryStays|releasedPullSpans)\[\]\.bedKind)/;

/** The ward desk's copy with a marker in every other text field, and extra fields on every record. */
function planted(state: WardFlowState): WardFlowState {
  const walk = (value: unknown, at: string): unknown => {
    if (typeof value === "string")
      return SHAPE_KEYS.test(at) || SHOWN_TEXT.test(at) ? value : `${PLANT} ${at} ${value}`;
    if (Array.isArray(value)) return value.map((item) => walk(item, `${at}[]`));
    if (value && typeof value === "object")
      return {
        ...Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item, at ? `${at}.${key}` : key)])),
        ...(at.includes("[]")
          ? { futureField: `${PLANT} future`, phone: `${PLANT} 0400 000 000`, notes: `${PLANT} note` }
          : {}),
      };
    return value;
  };
  return walk(wire(state), "") as WardFlowState;
}

/** The whole allowlist, by path. A new entry here is a decision to put something on the wall. */
const ALLOWED: Record<string, readonly string[]> = {
  patients: ["id", "givenName", "familyName", "legalStatus", "umrn", "dateOfBirth"],
};

describe("a ward TV's copy of the workspace (D-772)", () => {
  for (const scenario of WARD_SCENARIOS) {
    it(`draws the same six boards as the ward desk on every ward: ${scenario}`, () => {
      const world = seedWardFlowState(scenario);
      for (const unit of world.units)
        for (const now of [NOW_ANCHOR, NOW_ANCHOR + 240, NOW_ANCHOR + 1500]) {
          const ward = scope(world, desk(unit.id), now);
          const wall = wire(scope(world, tv(unit.id), now));
          expect(isValidSharedWardFlowState(structuredClone(wall)), `${unit.id} is readable by the browser`).toBe(true);
          expect(boards(wall, unit.id, now)).toEqual(boards(wire(ward), unit.id, now));
        }
    });
  }

  it("draws the same boards for the cases the sample day does not hold", () => {
    const world = seedWardFlowState();
    let checked = 0;
    for (const unit of world.units) {
      const ward = structuredClone(scope(world, desk(unit.id)));
      const stays = ward.admissions.filter((stay) => stay.unitId === unit.id && stay.state === "occupied");
      const journeys = ward.movements.filter((movement) => movement.closure === undefined);
      if (stays.length < 6 || journeys.length === 0) continue;
      checked += 1;
      const leave = { id: "WL-1", unitId: unit.id, confirmedAt: 1, confirmedBy: "x" };
      ward.leaveBeds = [
        {
          ...leave,
          admissionId: stays[0]!.id,
          expectedReturn: 1,
          absentWithoutLeave: { since: NOW_ANCHOR - 90, steps: [] },
        },
        { ...leave, id: "WL-2", admissionId: stays[1]!.id, expectedReturn: NOW_ANCHOR - 5, kind: "medical_trip" },
        { ...leave, id: "WL-3", admissionId: stays[2]!.id, expectedReturn: NOW_ANCHOR + 30 },
      ];
      stays[3]!.awayAtEmergencyDepartmentSince = NOW_ANCHOR - 200;
      stays[4]!.blockReason = "Awaiting clean";
      stays[4]!.observation = { level: "intermittent", intervalMinutes: 15, reviewAt: 9 };
      // A stay booked by initials, with no person record: the booking holds the only name.
      stays[5]!.patientId = null;
      stays[5]!.referralId = null;
      stays[5]!.movementId = null;
      ward.movements = ward.movements.filter((movement) => movement.admissionId !== stays[5]!.id);
      ward.plannedAdmissions = [
        {
          ...({} as WardFlowState["plannedAdmissions"][number]),
          id: "PA-1",
          unitId: unit.id,
          state: "arrived",
          admissionId: stays[5]!.id,
          patientId: null,
          initials: "QZ",
          legalStatus: "Voluntary",
        },
      ];
      const forms = [
        { code: "1A", dueAt: NOW_ANCHOR + 20 },
        { code: "3A", dueAt: NOW_ANCHOR - 20, endedBy: "revoked" as const },
        {
          code: "6A",
          dueAt: NOW_ANCHOR + 100,
          continuedBy: { code: "6C", startedAt: 1, recordedAt: 2, by: "ward" as const },
        },
      ];
      const job = { id: "T", provider: "Ambulance", escortRequired: true } as unknown as NonNullable<
        (typeof journeys)[number]["transport"]
      >;
      for (const [variant, change] of [
        { stage: "moving", transport: { ...job, collectedAt: NOW_ANCHOR - 9, estimatedAt: NOW_ANCHOR + 9 } },
        { stage: "moving", transport: { ...job, collectedAt: 1, arrivedAt: 2 } },
        { stage: "moving", transport: { ...job, collectedAt: 1, diversion: { at: 2 } } },
        {
          stage: "pulled",
          blocker: STAGE_TRANSITION_BLOCKERS.transportStoppedAwaitingRelease,
          transport: { ...job, stoppedAt: 4 },
        },
        {
          stage: "accepted",
          transport: { ...job, cancelledAt: 4 },
          originEdId: undefined,
          originCommunity: { teamName: "Team", siteCode: "RPH" },
        },
        // A transfer between wards: the wall names the sending ward, as the ward desk does.
        { stage: "accepted", originEdId: undefined, originUnitId: world.units[0]!.id },
        {
          stage: "placement_requested",
          acceptedUnitId: undefined,
          admissionId: undefined,
          referredUnitIds: [unit.id, "other"],
        },
        {
          stage: "placement_requested",
          acceptedUnitId: undefined,
          admissionId: undefined,
          referredUnitIds: [unit.id],
          waitlistedUnitIds: [unit.id],
          referralAnswerHistory: [{ unitId: unit.id, at: 3, answer: "waitlisted" }],
        },
      ].entries()) {
        const copy = structuredClone(ward);
        for (const [index, movement] of copy.movements.entries())
          if (movement.closure === undefined)
            Object.assign(movement, change, { legalForm: forms[(index + variant) % forms.length] });
        for (const now of [NOW_ANCHOR, NOW_ANCHOR + 400])
          expect(boards(projectWardTvState(copy, unit.id), unit.id, now), `${unit.id} ${variant}`).toEqual(
            boards(copy, unit.id, now),
          );
      }
    }
    expect(checked).toBeGreaterThan(3);
  });

  it("draws a promised bed whose referral came with a full form, in a copy the browser accepts", () => {
    const world = seedWardFlowState();
    const arm = (referral: WardFlowState["referrals"][number]) =>
      referral.destinations.find((entry) => entry.destination.kind === "psychiatric_ward" && entry.state === "queued");
    const referral = world.referrals.find((row) => row.id === "RF-OPEN-01")!;
    const asked = arm(referral)!;
    const unitId = asked.destination.kind === "psychiatric_ward" ? asked.destination.unitId! : "";
    Object.assign(asked, { state: "accepted", acceptedUnitId: unitId, heldBedNumber: 1 });
    referral.intake = {
      catchment: { teamName: "ZZTEAM", confirmed: true },
      reasonForReferral: "ZZREASON",
      legalStatus: "ZZLEGAL",
      riskFlags: ["absconding"],
      medicalClearance: { cleared: false },
      triageAndRampCompleted: false,
      charts: [],
      chartsNotNeeded: true,
      additionalDocuments: false,
      referrer: {
        name: "ZZNAME",
        role: "ZZROLE",
        location: "ZZPLACE",
        phone: "0400 000 000",
        email: "zz@example.test",
      },
    };
    const wall = wire(scope(world, tv(unitId)));
    expect(wall.referrals.find((row) => row.id === referral.id)?.intake?.riskFlags).toEqual(["absconding"]);
    expect(JSON.stringify(wall)).not.toMatch(/ZZ|0400|example/);
    expect(isValidSharedWardFlowState(structuredClone(wall))).toBe(true);
    expect(boards(wall, unitId, NOW_ANCHOR)).toEqual(boards(wire(scope(world, desk(unitId))), unitId, NOW_ANCHOR));
  });

  it("carries only its own ward, and nobody from another", () => {
    const world = seedWardFlowState();
    for (const unit of world.units) {
      const wall = scope(world, tv(unit.id));
      expect(wall.units.map((row) => row.id)).toEqual([unit.id]);
      for (const rows of [wall.admissions, wall.bedReleases, wall.leaveBeds, wall.plannedAdmissions])
        expect(rows.every((row) => row.unitId === unit.id)).toBe(true);
      const text = JSON.stringify(wall);
      for (const other of world.units.filter((row) => row.id !== unit.id)) {
        expect(text).not.toContain(`"${other.id}"`);
        expect(text).not.toContain(`"${other.name}"`);
      }
      const shown = new Set(wall.patients.map((patient) => patient.id));
      const own = new Set(
        [
          ...world.admissions.filter((stay) => stay.unitId === unit.id && stay.state !== "departed"),
          ...world.movements.filter(
            (movement) => movement.acceptedUnitId === unit.id || movement.referredUnitIds.includes(unit.id),
          ),
          ...world.referrals.filter((referral) =>
            referral.destinations.some(
              (arm) =>
                arm.acceptedUnitId === unit.id ||
                (arm.destination.kind === "psychiatric_ward" && arm.destination.unitId === unit.id),
            ),
          ),
        ].map((row) => row.patientId),
      );
      for (const id of shown) expect(own.has(id), `${id} on ${unit.id}`).toBe(true);
    }
  });

  it("keeps out everything planted in any field the boards do not draw", () => {
    for (const scenario of WARD_SCENARIOS) {
      const world = seedWardFlowState(scenario);
      for (const unit of world.units) {
        const wall = scopeOfPlanted(world, unit.id);
        const text = JSON.stringify(wall);
        expect(text.includes(PLANT), text.slice(Math.max(0, text.indexOf(PLANT) - 120), text.indexOf(PLANT) + 80)).toBe(
          false,
        );
      }
    }
  });

  it("holds no record number, birth date, history, inbox, notice or audit line", () => {
    const world = seedWardFlowState();
    for (const unit of world.units) {
      const wall = scope(world, tv(unit.id));
      const text = JSON.stringify(wall);
      for (const patient of world.patients) {
        expect(text).not.toContain(patient.umrn);
        expect(text).not.toContain(patient.dateOfBirth);
        if (patient.address) expect(text).not.toContain(patient.address);
        if (patient.generalPractitioner) expect(text).not.toContain(patient.generalPractitioner);
      }
      for (const patient of wall.patients)
        expect(ALLOWED.patients).toEqual(expect.arrayContaining(Object.keys(patient)));
      for (const list of [
        wall.auditEvents,
        wall.auditReviews,
        wall.notices,
        wall.broadcastAlerts,
        wall.handoverSignOffs,
        wall.clinicalContacts,
        wall.repatriations,
        wall.refreshRequests,
      ])
        expect(list).toEqual([]);
    }
  });

  it("is exactly this list of fields", () => {
    const seen = new Set<string>();
    for (const scenario of WARD_SCENARIOS) {
      const world = seedWardFlowState(scenario);
      for (const unit of world.units) paths(wire(scope(world, tv(unit.id))), "", seen);
    }
    expect([...seen].sort()).toMatchInlineSnapshot(`
      [
        ".admissionSequence",
        ".admissions",
        ".admissions[].arrivedAt",
        ".admissions[].awayAtEmergencyDepartmentSince",
        ".admissions[].bedKind",
        ".admissions[].bedNumber",
        ".admissions[].blockReason",
        ".admissions[].dischargeConfirmedAt",
        ".admissions[].dischargeConfirmedBy",
        ".admissions[].dischargeDateMoves",
        ".admissions[].dischargeDateSetAt",
        ".admissions[].dischargeDateSetBy",
        ".admissions[].expectedDischargeAt",
        ".admissions[].followUp",
        ".admissions[].highAcuity",
        ".admissions[].homeRegion",
        ".admissions[].id",
        ".admissions[].leavingDestination",
        ".admissions[].leftAt",
        ".admissions[].movementId",
        ".admissions[].observation",
        ".admissions[].observation.intervalMinutes",
        ".admissions[].observation.level",
        ".admissions[].observation.reviewAt",
        ".admissions[].patientId",
        ".admissions[].pulledAt",
        ".admissions[].referralId",
        ".admissions[].sex",
        ".admissions[].state",
        ".admissions[].tentativeDiagnosis",
        ".admissions[].unitId",
        ".auditCaptureStartedAt",
        ".auditEvents",
        ".auditReviewSequence",
        ".auditReviews",
        ".auditSequence",
        ".bedReleases",
        ".bedReleases[].admissionId",
        ".bedReleases[].blockedBy",
        ".bedReleases[].blocker",
        ".bedReleases[].confirmedAt",
        ".bedReleases[].confirmedBy",
        ".bedReleases[].expectedAt",
        ".bedReleases[].id",
        ".bedReleases[].preparationNote",
        ".bedReleases[].preparing",
        ".bedReleases[].state",
        ".bedReleases[].unitId",
        ".bedReleases[].waitingOn",
        ".broadcastAlerts",
        ".broadcastSequence",
        ".clinicalContacts",
        ".clockOffsetMinutes",
        ".configuration",
        ".configuration.dueSoonMinutes",
        ".configuration.dueSoonUrgentMinutes",
        ".configuration.edAccessTargetMinutes",
        ".configuration.forecastEdLeadMinutes",
        ".configuration.forecastShortBeds",
        ".configuration.forecastWorseBeds",
        ".configuration.morningRollupDeadlineMinutes",
        ".configuration.parallelReferralCap",
        ".configuration.pullHoldMinutes",
        ".configuration.referralDecisionTargetMinutes",
        ".configuration.transferAcceptanceTargetMinutes",
        ".configuration.transportBookedTargetMinutes",
        ".dischargeRevisions",
        ".frontDoorReferralSequence",
        ".handoverSignOffs",
        ".inboxAcknowledgements",
        ".inboxCompletions",
        ".inboxOwnership",
        ".inboxSnoozes",
        ".leaveBedSequence",
        ".leaveBeds",
        ".leaveBeds[].admissionId",
        ".leaveBeds[].confirmedAt",
        ".leaveBeds[].confirmedBy",
        ".leaveBeds[].expectedReturn",
        ".leaveBeds[].id",
        ".leaveBeds[].unitId",
        ".morningRollupConfirmations",
        ".movements",
        ".movements[].acceptedUnitId",
        ".movements[].admissionId",
        ".movements[].blocker",
        ".movements[].cohort",
        ".movements[].declines",
        ".movements[].examination",
        ".movements[].examination.at",
        ".movements[].examination.outcome",
        ".movements[].flaggedUrgent",
        ".movements[].highAcuity",
        ".movements[].id",
        ".movements[].legalForm",
        ".movements[].legalForm.code",
        ".movements[].legalForm.dueAt",
        ".movements[].legalStatus",
        ".movements[].observation",
        ".movements[].observation.intervalMinutes",
        ".movements[].observation.level",
        ".movements[].observation.reviewAt",
        ".movements[].openedAt",
        ".movements[].originEdId",
        ".movements[].overrides",
        ".movements[].owner",
        ".movements[].patientId",
        ".movements[].pullExpiresAt",
        ".movements[].referralAnswerHistory",
        ".movements[].referralAnswerHistory[].answer",
        ".movements[].referralAnswerHistory[].at",
        ".movements[].referralAnswerHistory[].unitId",
        ".movements[].referredUnitIds",
        ".movements[].security",
        ".movements[].sex",
        ".movements[].stage",
        ".movements[].stageChanges",
        ".movements[].statusChanges",
        ".movements[].transport",
        ".movements[].transport.arrivedAt",
        ".movements[].transport.collectedAt",
        ".movements[].transport.escortRequired",
        ".movements[].transport.estimatedAt",
        ".movements[].transport.id",
        ".movements[].transport.provider",
        ".movements[].unwinds",
        ".movements[].urgency",
        ".movements[].urgencyChanges",
        ".movements[].waitlistedUnitIds",
        ".movements[].withdrawnReferrals",
        ".notices",
        ".patientSequence",
        ".patients",
        ".patients[].dateOfBirth",
        ".patients[].familyName",
        ".patients[].givenName",
        ".patients[].id",
        ".patients[].legalStatus",
        ".patients[].umrn",
        ".plannedAdmissionSequence",
        ".plannedAdmissions",
        ".referralSequence",
        ".referrals",
        ".referrals[].ageBand",
        ".referrals[].destinations",
        ".referrals[].destinations[].destination",
        ".referrals[].destinations[].destination.highAcuityNursingNeeded",
        ".referrals[].destinations[].destination.involuntaryBedNeeded",
        ".referrals[].destinations[].destination.kind",
        ".referrals[].destinations[].destination.secureBedNeeded",
        ".referrals[].destinations[].destination.sex",
        ".referrals[].destinations[].destination.unitId",
        ".referrals[].destinations[].referredAt",
        ".referrals[].destinations[].state",
        ".referrals[].history",
        ".referrals[].id",
        ".referrals[].originSiteCode",
        ".referrals[].patientId",
        ".referrals[].raisedAt",
        ".referrals[].source",
        ".referrals[].suburb",
        ".referrals[].suburb.kind",
        ".referrals[].suburb.reason",
        ".referrals[].transportNeeded",
        ".referrals[].urgency",
        ".refreshRequests",
        ".rejections",
        ".repatriations",
        ".scenario",
        ".units",
        ".units[].allocatable",
        ".units[].allocatable.confirmedAt",
        ".units[].allocatable.source",
        ".units[].allocatable.staleAfterMinutes",
        ".units[].allocatable.value",
        ".units[].allocatableLocked",
        ".units[].authorised",
        ".units[].beds",
        ".units[].blocked",
        ".units[].closedBeds",
        ".units[].closedBeds[].at",
        ".units[].closedBeds[].bedNumber",
        ".units[].closedBeds[].by",
        ".units[].cohort",
        ".units[].empty",
        ".units[].empty.confirmedAt",
        ".units[].empty.source",
        ".units[].empty.staleAfterMinutes",
        ".units[].empty.value",
        ".units[].forensic",
        ".units[].held",
        ".units[].highAcuityCapacity",
        ".units[].id",
        ".units[].isClosed",
        ".units[].lockedBeds",
        ".units[].name",
        ".units[].seatHistoryStays",
        ".units[].seatHistoryStays[].arrivedAt",
        ".units[].seatHistoryStays[].id",
        ".units[].seatHistoryStays[].leftAt",
        ".units[].seatHistoryStays[].pulledAt",
        ".units[].seatHistoryStays[].state",
        ".units[].sexDesignation",
        ".units[].sexMix",
        ".units[].sexMix.Female",
        ".units[].sexMix.Male",
        ".units[].siteCode",
        ".units[].speciallingCapacity",
        ".workedExamples",
        ".worldGeneration",
      ]
    `);
  });
});

function scopeOfPlanted(world: SharedWorld["state"], unitId: string): WardFlowState {
  return projectWardTvState(planted(scope(world, desk(unitId))), unitId);
}

describe("a ward TV changes nothing (D-772)", () => {
  const state = seedWardFlowState();
  const world: SharedWorld = {
    version: 1,
    state,
    dayZero: "2026-12-01T00:00:00.000Z",
    startedAt: "2026-12-01T00:00:00.000Z",
  };
  const unitId = state.units[0]!.id;
  const at = new Date("2026-12-01T09:00:00.000Z");

  it("is refused every event the workflow knows", () => {
    const types = Object.keys(EVENT_ROLE);
    expect(types.length).toBeGreaterThan(100);
    for (const type of types)
      for (const role of ["ward", "coordinator", "demo", undefined])
        expect(commandRefusal(world, tv(unitId), { type, role, unitId, actingUnitId: unitId }, at), type).toBe(
          "This change is not part of your role.",
        );
  });

  it("opens no record by break glass and hears no phone alert", () => {
    for (const patient of state.patients.slice(0, 20))
      expect(breakGlassRefusal(world, tv(unitId), patient.id, at)).toMatch(/not part of your role/);
    for (const unit of state.units) expect(scopedActNowAlerts(world, tv(unit.id), at)).toEqual([]);
  });

  it("is sent a workspace the browser accepts, whole", () => {
    const sent = wire(scopeWorld(world, tv(unitId), at));
    expect(Object.keys(sent).sort()).toEqual(["dayZero", "startedAt", "state", "version"]);
    expect(isValidSharedWardFlowState(sent.state)).toBe(true);
  });
});
