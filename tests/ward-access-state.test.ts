import { describe, expect, it } from "vitest";

import { wardPlaceLookup } from "../src/components/ward-management/ward-access-places";
import { commandScopeRefusal, scopeWardFlowState } from "../src/components/ward-management/ward-access-state";
import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import type { Referral } from "../src/components/ward-management/ward-model";
import { INBOX_CATEGORIES } from "../src/components/ward-management/ward-inbox-reducer";
import { syntheticGovernanceAuditEvents } from "../src/components/ward-management/ward-governance-seed";
import { STATEWIDE_COORDINATOR, type WardAccess } from "../src/components/ward-management/ward-role-access";
import { isValidSharedWardFlowState } from "../src/components/ward-management/ward-shared-state-validation";
import { mixSexOf } from "../src/components/ward-management/ward-eligibility";
import { unitHealthService } from "../src/components/ward-management/ward-service-scope";
import { WARD_SCENARIOS } from "../src/components/ward-management/ward-scenarios";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { scopeWorld, seedWorld, worldNow } from "../backend/ward-flow/engine";
import { bedStates } from "../src/components/ward-management/ward-bed-states";
import {
  declinesByReason,
  blockedDischargesByReason,
} from "../src/components/ward-management/statistics/statistics-derivations";
import {
  COMMUNITY_TEAM_PAGES,
  communityHubLists,
  communityMembershipResolution,
} from "../src/components/ward-management/community/community-derivations";
import { communityFigures } from "../src/components/ward-management/statistics/statistics-community-figures";
import { OVERRIDE_REASONS } from "../src/components/ward-management/ward-change-reasons";
import { reportWeek, weeklyOperationsReport } from "../src/components/ward-management/reports/weekly-report";

const state = seedWardFlowState();
const places = wardPlaceLookup(state.units);
const options = { now: NOW_ANCHOR, places };
/** Checked as the wire carries it: JSON drops the `undefined` fields the seed builds with. */
const validOnTheWire = (value: WardFlowState) => isValidSharedWardFlowState(JSON.parse(JSON.stringify(value)));
const occupied = state.admissions.find((admission) => admission.patientId !== null && admission.leftAt === null)!;
const ownUnit = occupied.unitId;
const otherAdmission = state.admissions.find(
  (admission) =>
    admission.unitId !== ownUnit && admission.patientId !== null && admission.patientId !== occupied.patientId,
)!;
const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [ownUnit] } };

/** One desk of every kind, placed where the given workspace has people. */
function desksFor(world: WardFlowState): Record<string, WardAccess> {
  const where = wardPlaceLookup(world.units);
  const stay = world.admissions.find((admission) => admission.leftAt === null) ?? world.admissions[0];
  const unit = stay?.unitId ?? world.units[0].id;
  const serviceOf = unitHealthService(world.units.find((candidate) => candidate.id === unit)!)!;
  const catchment = world.patients.find((patient) => patient.catchmentCommunityTeam)?.catchmentCommunityTeam;
  return {
    ward: { role: "ward", scope: { kind: "ward", unitIds: [unit] } },
    ed: { role: "ed", scope: { kind: "ed", edId: world.movements[0]?.originEdId ?? "none" } },
    community: { role: "community", scope: { kind: "team", teamName: catchment ?? "None" } },
    officer: { role: "officer", scope: { kind: "jobs" } },
    bedManager: { role: "bed_manager", scope: { kind: "site", siteCode: where.unitSiteCode(unit)! } },
    serviceCoordinator: { role: "coordinator", scope: { kind: "service", service: serviceOf } },
    executive: { role: "executive", scope: { kind: "statewide" } },
    serviceExecutive: { role: "executive", scope: { kind: "service", service: serviceOf } },
    admin: { role: "admin", scope: { kind: "statewide" } },
  };
}

/** Every people record id in a state, so a scoped copy can be searched for any that should be gone. */
function peopleIds(from: WardFlowState): Set<string> {
  return new Set([
    ...from.patients.map((patient) => patient.id),
    ...from.movements.map((movement) => movement.id),
    ...from.admissions.map((admission) => admission.id),
    ...from.referrals.map((referral) => referral.id),
  ]);
}

describe("the saved workspace scoped to a desk", () => {
  it("sends executives valid count records without narrative through the actual shared response projection", () => {
    const at = new Date("2026-10-18T10:00:00Z");
    const world = seedWorld(at);
    const marker = "PRIVATE-CODE-702";
    const movement = world.state.movements[0];
    movement.owner = marker;
    movement.blocker = marker;
    movement.reassessmentNote = marker;
    movement.reassessmentHistory = [{ at: NOW_ANCHOR, by: "ed", note: marker }];
    movement.statusChanges.push({
      at: NOW_ANCHOR,
      from: movement.legalStatus,
      to: movement.legalStatus,
      by: marker,
      reason: "recorded_by_treating_team",
    });
    movement.urgencyChanges.push({
      at: NOW_ANCHOR,
      from: movement.urgency,
      to: movement.urgency,
      by: marker,
      reason: "reassessed",
    });
    movement.stageChanges.push({ at: NOW_ANCHOR, to: movement.stage, by: marker, reason: marker });
    movement.unwinds.push({ at: NOW_ANCHOR, kind: "stage_corrected", by: marker, reason: marker });
    movement.overrides.push({
      at: NOW_ANCHOR,
      by: marker,
      reason: OVERRIDE_REASONS[0],
      unitIds: [world.state.units[0].id],
    });
    movement.uploadedForms = [
      { id: "FORM-PROJECTION", formName: marker, fileName: marker, uploadedAt: NOW_ANCHOR, uploadedBy: "ed" },
    ];
    movement.legalMismatch = {
      at: NOW_ANCHOR,
      unitId: world.state.units[0].id,
      kind: "voluntary_on_locked_ward",
      overridden: true,
      overrideReason: marker,
    };
    movement.escalation = { at: NOW_ANCHOR, triedUnitIds: [world.state.units[0].id], contact: marker };
    movement.arrivalDetails = {
      mode: "ambulance",
      modeOfArrival: marker,
      trackingNumber: marker,
      estimatedArrivalAt: NOW_ANCHOR,
      recordedAt: NOW_ANCHOR,
      recordedBy: "ed",
    };
    for (const change of movement.statusChanges) change.by = marker;
    for (const change of movement.urgencyChanges) change.by = marker;
    for (const change of movement.stageChanges) {
      change.by = marker;
      change.reason = marker;
    }
    for (const unwind of movement.unwinds) {
      unwind.by = marker;
      unwind.reason = marker;
    }
    for (const override of movement.overrides) {
      override.by = marker;
      override.secondSignOff = { role: "ward", name: marker };
    }
    const closed = world.state.movements.find((row) => row.closure)!;
    expect(closed).toBeDefined();
    closed.closure!.reason = marker;
    const transported = world.state.movements.find((row) => row.transport)!;
    expect(transported).toBeDefined();
    Object.assign(transported.transport!, {
      cadNumber: marker,
      formRequired: marker,
      stopReason: marker,
      stoppedWhereabouts: marker,
      diversion: { at: NOW_ANCHOR, by: "officer", place: marker, reason: marker },
    });
    const admission = world.state.admissions[0];
    admission.dischargeCriteria = {
      setAt: NOW_ANCHOR,
      items: [{ criterion: marker, patientSpecific: true, metAt: null }],
    };
    admission.followUp = { state: "arranged", recordedAt: NOW_ANCHOR, recordedBy: marker };
    const referral: Referral = {
      ...world.state.referrals[0],
      reassessmentNote: marker,
      reassessmentNoteLater: marker,
      reassessmentHistoryLater: [{ at: NOW_ANCHOR, by: "ed", note: marker }],
    };
    world.state.referrals[0] = referral;
    referral.history = marker;
    referral.corrections = [{ at: NOW_ANCHOR, by: "ed", note: marker }];
    referral.sendingTeamName = marker;
    referral.suburb = { kind: "named", name: marker };
    referral.localBedSought = { at: NOW_ANCHOR, by: marker };
    for (const line of referral.destinations) {
      line.decidedBy = marker;
      line.withdrawalRecordedBy = marker;
      line.reassessmentNote = marker;
      line.reassessmentHistory = [{ at: NOW_ANCHOR, by: "ed", note: marker }];
    }
    for (const release of world.state.bedReleases) {
      release.blockedBy = marker;
      release.confirmedBy = marker;
    }
    for (const leave of world.state.leaveBeds) leave.confirmedBy = marker;
    for (const alert of world.state.broadcastAlerts) {
      alert.title = marker;
      alert.message = marker;
      alert.dispatchedByName = marker;
    }
    expect(validOnTheWire(world.state)).toBe(true);
    const response = scopeWorld(world, { role: "executive", scope: { kind: "statewide" } }, at);
    expect(validOnTheWire(response.state)).toBe(true);
    expect(JSON.stringify(response).includes(marker)).toBe(false);
    expect(response.state.movements).toHaveLength(world.state.movements.length);
    expect(response.state.admissions).toHaveLength(world.state.admissions.length);
    expect(response.state.referrals).toHaveLength(world.state.referrals.length);
    expect(declinesByReason(response.state.movements)).toEqual(declinesByReason(world.state.movements));
    expect(blockedDischargesByReason(response.state.admissions)).toEqual(
      blockedDischargesByReason(world.state.admissions),
    );
    const now = worldNow(world, at);
    const week = reportWeek(-1, now, new Date(world.dayZero));
    const weeklyCounts = (state: WardFlowState) => {
      const report = weeklyOperationsReport(
        { ...state, now, edAccessTargetMinutes: state.configuration.edAccessTargetMinutes },
        week,
      );
      return {
        ...report,
        edWaits: {
          ...report.edWaits,
          rows: report.edWaits.rows.map((row) => ({
            id: row.movement.id,
            waitedMinutes: row.waitedMinutes,
            stillWaiting: row.stillWaiting,
          })),
        },
      };
    };
    expect(weeklyCounts(response.state)).toEqual(weeklyCounts(world.state));
    for (const unit of world.state.units) {
      expect(
        bedStates(unit, response.state.admissions, response.state.bedReleases, response.state.leaveBeds, []),
      ).toEqual(bedStates(unit, world.state.admissions, world.state.bedReleases, world.state.leaveBeds, []));
    }
    expect(scopeWorld(world, STATEWIDE_COORDINATOR, at)).toBe(world);
    expect(world.state.movements[0].blocker).toBe(marker);
  });

  it("keeps service executive counts inside its service while removing patient specific criteria", () => {
    const at = new Date("2026-10-18T10:00:00Z");
    const world = seedWorld(at);
    const service = unitHealthService(world.state.units[0])!;
    const own = new Set(world.state.units.filter((unit) => unitHealthService(unit) === service).map((unit) => unit.id));
    for (const admission of world.state.admissions)
      admission.dischargeCriteria = {
        setAt: NOW_ANCHOR,
        items: [{ criterion: "PRIVATE-CODE-703", patientSpecific: true, metAt: null }],
      };
    const response = scopeWorld(world, { role: "executive", scope: { kind: "service", service } }, at);
    expect(response.state.admissions.length).toBeGreaterThan(0);
    expect(response.state.admissions.length).toBeLessThan(world.state.admissions.length);
    expect(response.state.admissions.every((admission) => own.has(admission.unitId))).toBe(true);
    expect(validOnTheWire(response.state)).toBe(true);
    expect(JSON.stringify(response).includes("PRIVATE-CODE-703")).toBe(false);
  });

  it("preserves nonempty community team aggregates using only registered destination names", () => {
    const at = new Date("2026-10-18T10:00:00Z");
    const world = seedWorld(at);
    const team = COMMUNITY_TEAM_PAGES[0];
    const admission = world.state.admissions.find((row) => row.state === "occupied")!;
    const referral: Referral = {
      ...world.state.referrals[0],
      id: "projection-team-referral",
      patientId: admission.patientId ?? undefined,
      destinations: [
        { destination: { kind: "community_team", teamName: team.name }, state: "queued" },
        { destination: { kind: "community_team", teamName: "PRIVATE-CODE-TEAM" }, state: "queued" },
      ],
    };
    world.state.referrals.push(referral);
    admission.referralId = referral.id;
    const before = communityHubLists(world.state.admissions, team, world.state.referrals);
    expect(before.currentlyAdmitted.length).toBeGreaterThan(0);
    expect(validOnTheWire(world.state)).toBe(true);
    const projected = scopeWorld(world, { role: "executive", scope: { kind: "statewide" } }, at).state;
    const after = communityHubLists(projected.admissions, team, projected.referrals);
    const ids = (lists: ReturnType<typeof communityHubLists>) =>
      Object.fromEntries(Object.entries(lists).map(([key, rows]) => [key, rows.map((row) => row.id)]));
    expect(ids(after)).toEqual(ids(before));
    expect(
      communityFigures(after, communityMembershipResolution(projected.admissions, team, projected.referrals)),
    ).toEqual(
      communityFigures(before, communityMembershipResolution(world.state.admissions, team, world.state.referrals)),
    );
    expect(validOnTheWire(projected)).toBe(true);
    expect(JSON.stringify(projected).includes("PRIVATE-CODE-TEAM")).toBe(false);
  });

  it("sends the statewide coordinator the state itself", () => {
    expect(scopeWardFlowState(state, STATEWIDE_COORDINATOR, options).state).toBe(state);
  });

  for (const scenario of WARD_SCENARIOS) {
    it(`gives every desk in the ${scenario} scenario a workspace the screens accept, naming nobody outside its care`, () => {
      const world =
        scenario === "standard"
          ? state
          : wardFlowReducer(state, { type: "SET_SCENARIO", role: "demo", now: NOW_ANCHOR, scenario });
      const scopeOptions = { now: NOW_ANCHOR, places: wardPlaceLookup(world.units) };
      for (const [name, access] of Object.entries(desksFor(world))) {
        // As the browser receives it: through JSON.
        const scoped = JSON.parse(
          JSON.stringify(scopeWardFlowState(world, access, scopeOptions).state),
        ) as WardFlowState;
        expect(isValidSharedWardFlowState(scoped), name).toBe(true);
        const kept = peopleIds(scoped);
        const gone = [...peopleIds(world)].filter((id) => !kept.has(id));
        const text = JSON.stringify(scoped);
        const leaks = gone.filter(
          (id) =>
            text.includes(JSON.stringify(id)) ||
            Object.values(INBOX_CATEGORIES).some(({ idPrefix }) => text.includes(JSON.stringify(idPrefix + id))),
        );
        expect(leaks, name).toEqual([]);
        expect(scoped.rejections, name).toEqual([]);
        expect(scoped.undoRecords ?? [], name).toEqual([]);
      }
    });
  }

  it("keeps a ward's own record-access receipts so an opened discharge record still reads", () => {
    const receipts = state.auditEvents.filter((event) => event.category === "record-access");
    const { state: scoped } = scopeWardFlowState(state, ward, options);
    expect(scoped.auditEvents.every((event) => event.category === "record-access")).toBe(true);
    expect(scoped.auditEvents.length).toBeLessThanOrEqual(receipts.length);
  });
});

describe("a coordinator's own bookings", () => {
  it("keep the person they name, even when nothing else links that person to its service", () => {
    const service = unitHealthService(state.units.find((unit) => unit.id === ownUnit)!)!;
    const coordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service } };
    const before = scopeWardFlowState(state, coordinator, options).state;
    const outsider = state.patients.find((patient) => !before.patients.some((shown) => shown.id === patient.id))!;
    expect(outsider).toBeDefined();
    const booking = { ...state.plannedAdmissions[0], id: "PA-SCOPE-TEST", unitId: ownUnit, patientId: outsider.id };
    const world = { ...state, plannedAdmissions: [...state.plannedAdmissions, booking] };
    const scoped = scopeWardFlowState(world, coordinator, options).state;
    expect(scoped.plannedAdmissions.map((kept) => kept.id)).toContain("PA-SCOPE-TEST");
    expect(scoped.patients.map((patient) => patient.id)).toContain(outsider.id);
    // Josh, 27 Oct 2026: the ward the person is booked into is sent the booking and the person.
    const wardDesk = scopeWardFlowState(world, ward, options).state;
    expect(wardDesk.plannedAdmissions.map((kept) => kept.id)).toContain("PA-SCOPE-TEST");
    expect(wardDesk.patients.map((patient) => patient.id)).toContain(outsider.id);
  });
});

describe("planned bookings for every desk that reads the bed forecast (Josh, 27 Oct 2026)", () => {
  const booking = { ...state.plannedAdmissions[0], id: "PA-EVERY-DESK", unitId: ownUnit, state: "booked" as const };
  const world = { ...state, plannedAdmissions: [...state.plannedAdmissions, booking] };
  const site = places.unitSiteCode(ownUnit)!;

  it("sends a bed manager the bookings for its own site", () => {
    const bedManager: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode: site } };
    const scoped = scopeWardFlowState(world, bedManager, options).state;
    expect(scoped.plannedAdmissions.map((kept) => kept.id)).toContain("PA-EVERY-DESK");
    expect(scoped.plannedAdmissions.every((kept) => places.unitSiteCode(kept.unitId) === site)).toBe(true);
    expect(validOnTheWire(scoped)).toBe(true);
  });

  it("sends the executive every booking as counts, naming nobody", () => {
    const named = {
      ...booking,
      id: "PA-NAMED",
      patientId: state.patients[0].id,
      initials: null,
      gender: "Male" as const,
    };
    const scoped = scopeWardFlowState(
      { ...world, plannedAdmissions: [...world.plannedAdmissions, named] },
      { role: "executive", scope: { kind: "statewide" } },
      options,
    ).state;
    const sent = scoped.plannedAdmissions.find((kept) => kept.id === "PA-NAMED")!;
    expect(sent).toMatchObject({ unitId: ownUnit, legalStatus: booking.legalStatus, ageBand: booking.ageBand });
    expect(sent.patientId).toBeNull();
    expect(sent.initials).not.toMatch(/^[A-Z]{1,3}$/u);
    expect(sent).not.toHaveProperty("gender");
    expect(sent.bookedBy).toBe("");
    expect(validOnTheWire(scoped)).toBe(true);
  });

  it("sends the executive only open bookings, so an arrival never names its stay's person", () => {
    const arrived = { ...booking, id: "PA-ARRIVED", state: "arrived" as const, admissionId: occupied.id };
    const cancelled = {
      ...booking,
      id: "PA-CANCELLED",
      state: "cancelled" as const,
      cancelReason: "no_longer_needed" as const,
    };
    const scoped = scopeWardFlowState(
      { ...world, plannedAdmissions: [...world.plannedAdmissions, arrived, cancelled] },
      { role: "executive", scope: { kind: "statewide" } },
      options,
    ).state;
    expect(scoped.plannedAdmissions.every((kept) => kept.state === "booked")).toBe(true);
    expect(validOnTheWire(scoped)).toBe(true);
  });

  it("sends no bookings to a desk that neither books nor reads Capacity", () => {
    const ed: WardAccess = { role: "ed", scope: { kind: "ed", edId: state.movements[0]!.originEdId ?? "none" } };
    expect(scopeWardFlowState(world, ed, options).state.plannedAdmissions).toEqual([]);
  });
});

describe("a community team's catchment clients", () => {
  it("are sent as dates only, with no leave, bed release or discharge history", () => {
    const client = state.admissions.find((admission) => {
      const patient = state.patients.find((candidate) => candidate.id === admission.patientId);
      return admission.leftAt === null && patient?.catchmentCommunityTeam;
    })!;
    expect(client).toBeDefined();
    const teamName = state.patients.find((patient) => patient.id === client.patientId)!.catchmentCommunityTeam!;
    const team: WardAccess = { role: "community", scope: { kind: "team", teamName } };
    const leave = { ...(state.leaveBeds[0] ?? { id: "LB-SCOPE-TEST" }), id: "LB-SCOPE-TEST", unitId: client.unitId };
    const release = { ...state.bedReleases[0], id: "BR-SCOPE-TEST", unitId: client.unitId, admissionId: client.id };
    const world = {
      ...state,
      leaveBeds: [...state.leaveBeds, { ...leave, admissionId: client.id }] as WardFlowState["leaveBeds"],
      bedReleases: [...state.bedReleases, release],
      dischargeRevisions: { ...state.dischargeRevisions, [client.id]: state.dischargeRevisions[client.id] ?? [] },
    };
    const scoped = scopeWardFlowState(world, team, options).state;
    expect(scoped.admissions.map((admission) => admission.id)).toContain(client.id);
    // REG-174: no ward, and the copy still passes the browser's own check of what it was sent.
    expect(scoped.admissions.find((admission) => admission.id === client.id)!.unitId).toBe("ward-withheld");
    expect(scoped.leaveBeds.map((bed) => bed.id)).not.toContain("LB-SCOPE-TEST");
    expect(scoped.bedReleases.map((bed) => bed.id)).not.toContain("BR-SCOPE-TEST");
    expect(Object.keys(scoped.dischargeRevisions)).not.toContain(client.id);
  });
});

describe("clinical contacts", () => {
  it("reach only the contacted team's own desk", () => {
    const community = desksFor(state).community;
    const teamName = community.scope.kind === "team" ? community.scope.teamName : "";
    const withContacts: WardFlowState = {
      ...state,
      clinicalContacts: [
        { teamId: places.teamSlug(teamName), at: NOW_ANCHOR, by: "ed" },
        { teamId: "another-team", at: NOW_ANCHOR, by: "ed" },
      ],
    };
    const contacts = (access: WardAccess) =>
      scopeWardFlowState(withContacts, access, options).state.clinicalContacts.map((contact) => contact.teamId);
    expect(contacts(community)).toEqual([places.teamSlug(teamName)]);
    expect(contacts(ward)).toEqual([]);
    expect(contacts(STATEWIDE_COORDINATOR)).toHaveLength(2);
  });
});

describe("a command from a desk", () => {
  it("may name its own patient and stay", () => {
    expect(
      commandScopeRefusal(
        state,
        ward,
        { type: "FLAG_BED_RELEASE", role: "ward", admissionId: occupied.id, actingUnitId: ownUnit },
        options,
      ),
    ).toBeNull();
  });

  it("is refused when it names another ward's stay or a nested movement subject", () => {
    const visible = new Set(scopeWardFlowState(state, ward, options).state.movements.map((movement) => movement.id));
    const hiddenMovement = state.movements.find((movement) => !visible.has(movement.id))!;
    expect(hiddenMovement).toBeDefined();
    expect(
      commandScopeRefusal(
        state,
        ward,
        { type: "FLAG_BED_RELEASE", role: "ward", admissionId: otherAdmission.id },
        options,
      ),
    ).toMatch(/outside your role's place/);
    expect(
      commandScopeRefusal(
        state,
        ward,
        {
          type: "COMPLETE_BED_MEETING_ACTION",
          role: "ward",
          subject: {
            kind: "movement",
            id: hiddenMovement.id,
          },
          now: NOW_ANCHOR,
          action: "review_step_down",
        },
        options,
      ),
    ).toMatch(/outside/);
    // H-0150: its Undo is scoped the same way, so a desk cannot reopen another place's action.
    expect(
      commandScopeRefusal(
        state,
        ward,
        {
          type: "UNDO_BED_MEETING_ACTION",
          role: "ward",
          subject: { kind: "movement", id: hiddenMovement.id },
          now: NOW_ANCHOR,
          action: "review_step_down",
        },
        options,
      ),
    ).toMatch(/outside/);
  });

  it("is refused when it acts from another ward", () => {
    const other = state.units.find((unit) => unit.id !== ownUnit)!.id;
    expect(commandScopeRefusal(state, ward, { type: "X", role: "ward", actingUnitId: other }, options)).toMatch(
      /outside/,
    );
  });

  it("is refused when it aims at another ward, even with no acting place", () => {
    const other = state.units.find((unit) => unit.id !== ownUnit)!.id;
    const site = places.unitSiteCode(ownUnit)!;
    const bedManager: WardAccess = { role: "bed_manager", scope: { kind: "site", siteCode: site } };
    const elsewhere = state.units.find((unit) => places.unitSiteCode(unit.id) !== site)!.id;
    expect(
      commandScopeRefusal(
        state,
        bedManager,
        { type: "SEND_WARD_BUZZ", role: "bed_manager", unitId: elsewhere },
        options,
      ),
    ).toMatch(/outside/);
    expect(
      commandScopeRefusal(state, bedManager, { type: "SEND_WARD_BUZZ", role: "bed_manager", unitId: ownUnit }, options),
    ).toBeNull();
    expect(
      commandScopeRefusal(state, ward, { type: "CONFIRM_MORNING_ROLLUP", role: "ward", unitId: other }, options),
    ).toMatch(/outside/);
    // A service coordinator refers only to wards in its own service.
    const service = unitHealthService(state.units.find((unit) => unit.id === ownUnit)!)!;
    const serviceCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service } };
    const otherService = state.units.find((unit) => unitHealthService(unit) !== service)!.id;
    const refer = (unitIds: string[]) =>
      commandScopeRefusal(state, serviceCoordinator, { type: "REFER_TO_UNITS", role: "coordinator", unitIds }, options);
    expect(refer([ownUnit, otherService])).toMatch(/outside/);
    expect(refer([ownUnit])).toBeNull();
  });

  it("is refused for a patient seen only through break glass", () => {
    const grants = [{ patientId: otherAdmission.patientId!, until: NOW_ANCHOR + 60 }];
    const withGrant = { ...options, grants };
    expect(scopeWardFlowState(state, ward, withGrant).breakGlassPatientIds.has(otherAdmission.patientId!)).toBe(true);
    expect(
      commandScopeRefusal(state, ward, { type: "X", role: "ward", admissionId: otherAdmission.id }, withGrant),
    ).toMatch(/outside/);
  });

  it("acts only from its own team, ED, sending ward or the coordinator desk", () => {
    const desks = desksFor(state);
    const community = desks.community;
    const teamName = community.scope.kind === "team" ? community.scope.teamName : "";
    const ownTeam = places.teamSlug(teamName);
    const book = (actingPlaceId: string) =>
      commandScopeRefusal(state, community, { type: "BOOK_TRANSPORT", role: "community", actingPlaceId }, options);
    expect(book(ownTeam)).toBeNull();
    expect(book(teamName)).toBeNull();
    expect(book("another-team")).toMatch(/outside/);
    // The coordinator desk withdraws a referral as "coordinator"; a ward desk may not claim it.
    const withdraw = (access: WardAccess, role: string) =>
      commandScopeRefusal(state, access, { type: "WITHDRAW_REFERRAL", role, actingPlaceId: "coordinator" }, options);
    expect(withdraw(desks.serviceCoordinator, "coordinator")).toBeNull();
    expect(withdraw(ward, "ward")).toMatch(/outside/);
    // A referral's origin is the desk's own ED or ward; its destinations may be anywhere.
    const ed = desks.ed;
    const ownEd = ed.scope.kind === "ed" ? ed.scope.edId : "";
    const otherEd = state.movements.find((movement) => movement.originEdId !== ownEd)!.originEdId!;
    const raise = (edId: string) =>
      commandScopeRefusal(state, ed, { type: "RAISE_REFERRAL", role: "ed", edId }, options);
    expect(raise(ownEd)).toBeNull();
    expect(raise(otherEd)).toMatch(/outside/);
    const other = state.units.find((unit) => unit.id !== ownUnit)!.id;
    const receive = (originUnitId: string) =>
      commandScopeRefusal(
        state,
        ward,
        { type: "RECEIVE_REFERRAL", role: "community", originUnitId, destinations: [{ kind: "unit", unitId: other }] },
        options,
      );
    expect(receive(ownUnit)).toBeNull();
    expect(receive(other)).toMatch(/outside/);
  });

  it("lets a referrer tick off what a ward asked for, naming that ward as the referral's destination", () => {
    // A referral this community team sent, so the team sees it in its own right.
    const sent: Referral = { ...state.referrals[0]!, source: "community", sendingTeamName: "Synthetic Team" };
    const world: WardFlowState = { ...state, referrals: [sent, ...state.referrals.slice(1)] };
    const team: WardAccess = { role: "community", scope: { kind: "team", teamName: "Synthetic Team" } };
    expect(scopeWardFlowState(world, team, options).state.referrals.map((referral) => referral.id)).toContain(sent.id);
    const tick = (target: Record<string, string>) =>
      commandScopeRefusal(
        world,
        team,
        {
          type: "MARK_REFERRAL_INFORMATION_MET",
          role: "community",
          referralId: sent.id,
          need: "drug_screen",
          ...target,
        },
        options,
      );
    expect(tick({ wardUnitId: ownUnit })).toBeNull();
    // As `unitId` the ward would read as a place the team acts in, which it is not.
    expect(tick({ unitId: ownUnit })).toMatch(/outside/);
  });

  it("is refused when a service coordinator names an audit entry or review outside its service", () => {
    const service = unitHealthService(state.units.find((unit) => unit.id === ownUnit)!)!;
    const serviceCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service } };
    const stayIn = (inService: boolean) =>
      state.admissions.find(
        (admission) =>
          admission.patientId !== null &&
          (unitHealthService(state.units.find((unit) => unit.id === admission.unitId)!) === service) === inService,
      )!;
    const entry = (id: string, admission: (typeof state.admissions)[number]) =>
      ({
        id,
        sequence: 1,
        generation: state.worldGeneration,
        at: NOW_ANCHOR,
        actor: { role: "ward", actingUnitId: admission.unitId, attribution: "declared-prototype-role" },
        subject: {
          kind: "admission",
          admissionId: admission.id,
          unitId: admission.unitId,
          patientId: admission.patientId,
        },
        outcome: "accepted",
        reasonCode: "none",
        origin: "captured-this-session",
      }) as unknown as WardFlowState["auditEvents"][number];
    const review = (id: string, eventId: string) =>
      ({
        id,
        eventId,
        generation: state.worldGeneration,
        at: NOW_ANCHOR,
        byRole: "coordinator",
        decision: "reviewed",
      }) as const;
    const world: WardFlowState = {
      ...state,
      auditEvents: [entry("audit-in", stayIn(true)), entry("audit-out", stayIn(false))],
      auditReviews: [review("review-in", "audit-in"), review("review-out", "audit-out")],
    };
    const send = (command: Record<string, unknown>) =>
      commandScopeRefusal(world, serviceCoordinator, { role: "coordinator", ...command }, options);
    expect(send({ type: "REVIEW_AUDIT_EVENT", eventId: "audit-in" })).toBeNull();
    expect(send({ type: "REVIEW_AUDIT_EVENT", eventId: "audit-out" })).toMatch(/outside/);
    expect(send({ type: "UNDO_AUDIT_REVIEW", reviewId: "review-in" })).toBeNull();
    expect(send({ type: "UNDO_AUDIT_REVIEW", reviewId: "review-out" })).toMatch(/outside/);
  });

  it("needs the server's opening allowlist before exposing or undoing a scoped break glass review", () => {
    const serviceCoordinator = desksFor(state).serviceCoordinator;
    const eventId = "audit-break-glass-21";
    const foreignEventId = "audit-break-glass-22";
    const reviews = [eventId, foreignEventId].map((id, index) => ({
      id: `audit-review-${index + 1}`,
      eventId: id,
      generation: state.worldGeneration,
      at: NOW_ANCHOR,
      byRole: "coordinator" as const,
      decision: "reviewed" as const,
    }));
    const world = { ...state, auditReviews: reviews };
    expect(scopeWardFlowState(world, serviceCoordinator, options).state.auditReviews).toEqual([]);
    const authorised = { ...options, reviewableBreakGlassEventIds: new Set([eventId]) };
    expect(scopeWardFlowState(world, serviceCoordinator, authorised).state.auditReviews).toEqual([reviews[0]]);
    const undo = (reviewId: string) => ({ type: "UNDO_AUDIT_REVIEW", role: "coordinator", reviewId });
    expect(commandScopeRefusal(world, serviceCoordinator, undo(reviews[0].id), authorised)).toBeNull();
    const foreign = commandScopeRefusal(world, serviceCoordinator, undo(reviews[1].id), authorised);
    expect(foreign).toMatch(/outside/);
    expect(commandScopeRefusal(world, serviceCoordinator, undo("audit-review-absent"), authorised)).toBe(foreign);
    expect(commandScopeRefusal(world, serviceCoordinator, undo(reviews[0].id), options)).toBe(foreign);
    expect(scopeWardFlowState(world, STATEWIDE_COORDINATOR, options).state.auditReviews).toEqual(reviews);
  });

  it("lets a service coordinator see and review just the seeded governance entries its own screens show", () => {
    const withReviews = (world: WardFlowState): WardFlowState => ({
      ...world,
      auditReviews: syntheticGovernanceAuditEvents(world).map((event, index) => ({
        id: `review-seed-${index}`,
        eventId: event.id,
        generation: world.worldGeneration,
        at: NOW_ANCHOR,
        byRole: "coordinator",
        decision: "reviewed",
      })),
    });
    const verdicts = (world: WardFlowState, access: WardAccess) => {
      const sent = scopeWardFlowState(world, access, options).state;
      // The browser derives its seeded entries from the workspace it was sent.
      const shown = new Set(syntheticGovernanceAuditEvents(sent).map((event) => event.id));
      return syntheticGovernanceAuditEvents(world).map((event) => {
        const allowed =
          commandScopeRefusal(
            world,
            access,
            { type: "REVIEW_AUDIT_EVENT", role: "coordinator", eventId: event.id },
            options,
          ) === null;
        expect(sent.auditReviews.some((review) => review.eventId === event.id)).toBe(shown.has(event.id));
        expect(allowed).toBe(shown.has(event.id));
        return { id: event.id, allowed };
      });
    };
    const services = [...new Set(state.units.map((unit) => unitHealthService(unit)!))];
    for (const service of services)
      verdicts(withReviews(state), { role: "coordinator", scope: { kind: "service", service } });
    // A service with no referral of its own shows no referral entry, so it is neither sent its review
    // nor may it review it, though the whole network still has one.
    const service = services[0];
    const access: WardAccess = { role: "coordinator", scope: { kind: "service", service } };
    const own = new Set(scopeWardFlowState(state, access, options).state.referrals.map((referral) => referral.id));
    const world = withReviews({ ...state, referrals: state.referrals.filter((referral) => !own.has(referral.id)) });
    expect(verdicts(world, access).find((verdict) => verdict.id.startsWith("audit-seed-referral-override:"))).toEqual(
      expect.objectContaining({ allowed: false }),
    );
  });

  it("keeps each desk's review of a seeded entry to the record it is about", () => {
    const services = [...new Set(state.units.map((unit) => unitHealthService(unit)!))];
    const desks = services.map((service): WardAccess => ({ role: "coordinator", scope: { kind: "service", service } }));
    const shownBy = desks.map(
      (access) =>
        new Set(syntheticGovernanceAuditEvents(scopeWardFlowState(state, access, options).state).map((e) => e.id)),
    );
    // Each desk reviews every seeded entry its own screens show.
    const world: WardFlowState = {
      ...state,
      auditReviews: shownBy.flatMap((shown, desk) =>
        [...shown].map((eventId) => ({
          id: `review-${desk}-${eventId}`,
          eventId,
          generation: state.worldGeneration,
          at: NOW_ANCHOR,
          byRole: "coordinator" as const,
          decision: "reviewed" as const,
        })),
      ),
    };
    // Two desks show the same kind of entry about different records, so it has two ids.
    const legal = shownBy.map((shown) => [...shown].find((id) => id.startsWith("audit-seed-legal-status:")));
    expect(new Set(legal.filter(Boolean)).size).toBeGreaterThan(1);
    // The whole workspace accepts a review of every entry a desk shows, not only its own first records.
    for (const eventId of shownBy.flatMap((shown) => [...shown])) {
      const reviewed = wardFlowReducer(state, {
        type: "REVIEW_AUDIT_EVENT",
        role: "coordinator",
        now: NOW_ANCHOR,
        eventId,
        expectedGeneration: state.worldGeneration,
        expectedReviewCount: 0,
        decision: "reviewed",
      } as WardFlowEvent);
      expect(reviewed.auditReviews.map((review) => review.eventId)).toEqual([eventId]);
    }
    // A desk may name only the entries its own screens show, never another desk's.
    desks.forEach((access, desk) => {
      for (const eventId of shownBy.flatMap((shown) => [...shown]).filter((id) => !shownBy[desk].has(id)))
        expect(
          commandScopeRefusal(state, access, { type: "REVIEW_AUDIT_EVENT", role: "coordinator", eventId }, options),
        ).toMatch(/outside/);
    });
    // An entry no desk can show is not found: a record never sits further forward in a desk's part.
    const invented = wardFlowReducer(state, {
      type: "REVIEW_AUDIT_EVENT",
      role: "coordinator",
      now: NOW_ANCHOR,
      eventId: `audit-seed-refer-to-units:${state.movements[0].id}`,
      expectedGeneration: state.worldGeneration,
      expectedReviewCount: 0,
      decision: "reviewed",
    } as WardFlowEvent);
    expect(invented.auditReviews).toEqual([]);
    desks.forEach((access, desk) => {
      const sent = scopeWardFlowState(world, access, options).state.auditReviews;
      // A desk is sent a review only when its own screens show that entry, never another desk's
      // review of an entry about a record it cannot see.
      for (const review of sent) expect(shownBy[desk].has(review.eventId)).toBe(true);
      expect(sent.some((review) => review.id.startsWith(`review-${desk}-`))).toBe(true);
    });
  });

  it("is never refused for the statewide coordinator", () => {
    expect(
      commandScopeRefusal(state, STATEWIDE_COORDINATOR, { type: "X", admissionId: otherAdmission.id }, options),
    ).toBeNull();
  });

  it("clamps unit.sexMix when closeReferences drops another ward's arrivalCapacityConflicts", () => {
    const targetUnit = state.units.find(
      (unit) =>
        unit.id !== ownUnit &&
        state.admissions.some((admission) => admission.unitId === unit.id && admission.state === "occupied"),
    )!;
    const targetAdmission = state.admissions.find(
      (admission) => admission.unitId === targetUnit.id && admission.state === "occupied",
    )!;
    const arrivedAt = targetAdmission.arrivedAt ?? NOW_ANCHOR - 10;
    // Outside the generated `WF-9…` namespace, so the fixture does not need the sequence advanced.
    const syntheticMovementId = "WF-0991" as const;
    const baseTemplate = state.movements[0];
    const syntheticConflictMovement = {
      ...baseTemplate,
      id: syntheticMovementId,
      sex: "Female" as const,
      gender: undefined,
      patientId: targetAdmission.patientId ?? undefined,
      referralId: targetAdmission.referralId ?? undefined,
      referralAbsence: targetAdmission.referralId ? undefined : { reason: "not_asked" as const, at: arrivedAt },
      acceptedUnitId: targetUnit.id,
      referredUnitIds: [targetUnit.id],
      stage: "arrived" as const,
      closure: { outcome: "arrived" as const, reason: "Arrived on ward", at: arrivedAt },
      admissionId: targetAdmission.id,
    };
    const overCapacityState: WardFlowState = {
      ...state,
      movements: [...state.movements, syntheticConflictMovement],
      admissions: state.admissions.map((admission) =>
        admission.id === targetAdmission.id
          ? {
              ...admission,
              movementId: syntheticMovementId,
              arrivedAt,
            }
          : admission,
      ),
      units: state.units.map((unit) =>
        unit.id === targetUnit.id
          ? {
              ...unit,
              sexMix: { Female: unit.beds, Male: 1 },
              arrivalCapacityConflicts: [
                {
                  movementId: syntheticMovementId,
                  admissionId: targetAdmission.id,
                  at: arrivedAt,
                },
              ],
            }
          : unit,
      ),
    };
    expect(validOnTheWire(overCapacityState)).toBe(true);
    const { state: scopedState } = scopeWardFlowState(overCapacityState, ward, options);
    const scopedTarget = scopedState.units.find((unit) => unit.id === targetUnit.id)!;
    expect(
      scopedTarget.arrivalCapacityConflicts?.some((conflict) => conflict.movementId === syntheticMovementId),
    ).toBeFalsy();
    expect(scopedTarget.sexMix.Female + scopedTarget.sexMix.Male).toBeLessThanOrEqual(scopedTarget.beds);
    // Only the cut arrival comes out, from its own recorded sex's bucket: never a guessed one.
    const arrivedSex = mixSexOf(syntheticConflictMovement.gender, syntheticConflictMovement.sex)!;
    const otherSex = arrivedSex === "Female" ? "Male" : "Female";
    const before = overCapacityState.units.find((unit) => unit.id === targetUnit.id)!.sexMix;
    expect(scopedTarget.sexMix[arrivedSex]).toBe(before[arrivedSex] - 1);
    expect(scopedTarget.sexMix[otherSex]).toBe(before[otherSex]);
    expect(validOnTheWire(scopedState)).toBe(true);
    // A desk that is sent the arrival keeps the authoritative counts.
    const statewideView = scopeWardFlowState(overCapacityState, STATEWIDE_COORDINATOR, options).state;
    expect(statewideView.units.find((unit) => unit.id === targetUnit.id)!.sexMix).toEqual(before);
  });

  it("validates and accepts supportNotifications in isValidSharedWardFlowState", () => {
    const arrivedMovementId = "WF-0992" as const;
    const arrivedMovement = {
      ...state.movements[0],
      id: arrivedMovementId,
      patientId: occupied.patientId ?? undefined,
      referralId: occupied.referralId ?? undefined,
      referralAbsence: occupied.referralId ? undefined : { reason: "not_asked" as const, at: NOW_ANCHOR - 10 },
      acceptedUnitId: ownUnit,
      referredUnitIds: [ownUnit],
      legalStatus: "Involuntary inpatient" as const,
      stage: "arrived" as const,
      closure: { outcome: "arrived" as const, reason: "Arrived on ward", at: NOW_ANCHOR - 10 },
      admissionId: occupied.id,
    };
    const arrivedSeed: WardFlowState = {
      ...state,
      movements: [...state.movements, arrivedMovement],
      admissions: state.admissions.map((admission) =>
        admission.id === occupied.id ? { ...admission, movementId: arrivedMovementId } : admission,
      ),
    };
    const withNotification = wardFlowReducer(arrivedSeed, {
      type: "RECORD_SUPPORT_NOTIFICATION",
      role: "ward",
      now: NOW_ANCHOR,
      movementId: arrivedMovementId,
      occasion: "admission",
      party: "carer",
      outcome: "told",
      who: "Primary carer",
      contactedAt: NOW_ANCHOR - 5,
    });
    expect(withNotification.supportNotifications?.length).toBeGreaterThan(0);
    expect(validOnTheWire(withNotification)).toBe(true);
    const { state: scopedWithNotification } = scopeWardFlowState(withNotification, ward, options);
    expect(scopedWithNotification.supportNotifications?.length).toBeGreaterThan(0);
    expect(validOnTheWire(scopedWithNotification)).toBe(true);

    const malformed: WardFlowState = {
      ...withNotification,
      supportNotifications: [
        {
          ...withNotification.supportNotifications![0],
          who: "",
        },
      ],
    };
    expect(validOnTheWire(malformed)).toBe(false);
  });
  it("accepts a repatriation agreed after it was first logged", () => {
    const logged = {
      admissionId: occupied.id,
      at: NOW_ANCHOR - 20,
      by: "ward" as const,
      homeHospital: "Synthetic home hospital",
      receivingWardAgreed: true,
      mode: "road" as const,
      provider: "Ambulance service" as const,
      cadNumber: "",
      transportLegalStatus: "voluntary" as const,
      estimatedAt: NOW_ANCHOR + 60,
    };
    const agreed = { ...logged, agreedAt: NOW_ANCHOR - 5, agreedBy: "coordinator" as const };
    expect(validOnTheWire({ ...state, repatriations: [logged] })).toBe(true);
    expect(validOnTheWire({ ...state, repatriations: [agreed] })).toBe(true);
    expect(validOnTheWire({ ...state, repatriations: [{ ...agreed, agreedBy: "nobody" as never }] })).toBe(false);
  });

  it("keeps a receiving ward's arrival notifications from the sending ward", () => {
    const ownService = places.unitService(ownUnit);
    const otherUnit = state.units.find((unit) => places.unitService(unit.id) !== ownService)!;
    const outboundId = "WF-0993" as const;
    const outbound = {
      ...state.movements[0],
      id: outboundId,
      patientId: occupied.patientId ?? undefined,
      sourceAdmissionId: occupied.id,
      acceptedUnitId: otherUnit.id,
      referredUnitIds: [otherUnit.id],
      stage: "arrived" as const,
      closure: { outcome: "arrived" as const, reason: "Arrived on ward", at: NOW_ANCHOR - 10 },
      admissionId: undefined,
    };
    const withOutbound: WardFlowState = {
      ...state,
      movements: [...state.movements, outbound],
      supportNotifications: [
        {
          id: "SN-1",
          occasion: "transfer",
          subjectId: outboundId,
          party: "carer",
          outcome: "told",
          who: "Primary carer",
          contactedAt: NOW_ANCHOR - 5,
          at: NOW_ANCHOR,
          by: "ward",
        },
      ],
    };
    const { state: senderView } = scopeWardFlowState(withOutbound, ward, options);
    // The sending ward still sees its outbound move, but not the receiving ward's notes about it.
    expect(senderView.movements.some((movement) => movement.id === outboundId)).toBe(true);
    expect(senderView.supportNotifications).toEqual([]);
    expect(
      commandScopeRefusal(
        withOutbound,
        ward,
        {
          type: "RECORD_SUPPORT_NOTIFICATION",
          role: "ward",
          now: NOW_ANCHOR,
          occasion: "transfer",
          movementId: outboundId,
          party: "carer",
          outcome: "not_applicable",
          reason: "Synthetic",
        },
        options,
      ),
    ).not.toBeNull();
    const receiver: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [otherUnit.id] } };
    const { state: receiverView } = scopeWardFlowState(withOutbound, receiver, options);
    expect(receiverView.supportNotifications?.map((record) => record.id)).toEqual(["SN-1"]);
    // Nor does the sending service's coordinator see another service's ward notes.
    const sendingCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: ownService! } };
    const { state: coordinatorView } = scopeWardFlowState(withOutbound, sendingCoordinator, options);
    expect(coordinatorView.supportNotifications).toEqual([]);
    const { state: statewideView } = scopeWardFlowState(withOutbound, STATEWIDE_COORDINATOR, options);
    expect(statewideView.supportNotifications?.map((record) => record.id)).toEqual(["SN-1"]);
  });

  it("keeps arrival notifications with no receiving ward for the statewide desk only", () => {
    const ownService = places.unitService(ownUnit)!;
    const movementId = "WF-0994" as const;
    const unplaced = {
      ...state.movements[0],
      id: movementId,
      acceptedUnitId: undefined,
      referredUnitIds: [ownUnit],
      stage: "arrived" as const,
      closure: { outcome: "arrived" as const, reason: "Arrived on ward", at: NOW_ANCHOR - 10 },
      admissionId: undefined,
    };
    const withUnplaced: WardFlowState = {
      ...state,
      movements: [...state.movements, unplaced],
      supportNotifications: [
        {
          id: "SN-2",
          occasion: "admission",
          subjectId: movementId,
          party: "mhas",
          outcome: "not_applicable",
          reason: "Synthetic",
          at: NOW_ANCHOR,
          by: "coordinator",
        },
      ],
    };
    const serviceCoordinator: WardAccess = { role: "coordinator", scope: { kind: "service", service: ownService } };
    const { state: serviceView } = scopeWardFlowState(withUnplaced, serviceCoordinator, options);
    // The service still sees the move it was referred, but not notes with no receiving ward.
    expect(serviceView.movements.some((movement) => movement.id === movementId)).toBe(true);
    expect(serviceView.supportNotifications).toEqual([]);
    expect(
      commandScopeRefusal(
        withUnplaced,
        serviceCoordinator,
        {
          type: "RECORD_SUPPORT_NOTIFICATION",
          role: "coordinator",
          now: NOW_ANCHOR,
          occasion: "admission",
          movementId,
          party: "carer",
          outcome: "not_applicable",
          reason: "Synthetic",
        },
        options,
      ),
    ).not.toBeNull();
    const { state: statewideView } = scopeWardFlowState(withUnplaced, STATEWIDE_COORDINATOR, options);
    expect(statewideView.supportNotifications?.map((record) => record.id)).toEqual(["SN-2"]);
  });
});

// Untested-537 INV-ALERT-029 (14 Nov 2026): a capacity review buzz reaches the ward it was sent to.
describe("capacity review buzz scope", () => {
  it("the ward's own desk keeps its buzz, and no other ward's", () => {
    const otherUnit = state.units.find((unit) => unit.id !== ownUnit)!.id;
    const buzzed: WardFlowState = {
      ...state,
      refreshRequests: [
        { id: "buzz:own", unitId: ownUnit, at: NOW_ANCHOR - 5, byRole: "coordinator" },
        { id: "buzz:other", unitId: otherUnit, at: NOW_ANCHOR - 5, byRole: "coordinator" },
      ],
    };
    const shown = scopeWardFlowState(buzzed, ward, options).state.refreshRequests.map((request) => request.id);
    expect(shown).toEqual(["buzz:own"]);
    const ed: WardAccess = { role: "ed", scope: { kind: "ed", edId: state.movements[0]!.originEdId ?? "none" } };
    expect(scopeWardFlowState(buzzed, ed, options).state.refreshRequests).toEqual([]);
  });
});
