import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { describe, expect, it } from "vitest";
import { listedHoldUps } from "@/components/ward-management/discharges/discharge-hold-ups";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { ROLE_SCREENS } from "@/components/ward-management/ward-role-access";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import {
  selectDischargeRecord,
  selectDischargeRecords,
  readOpenedDischargeRecord,
  type WardRecordActor,
} from "@/components/ward-management/ward-discharge-records";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const coordinator = { role: "coordinator" } as const;
function fixture() {
  const state = seedWardFlowState();
  const admission = state.admissions.find((row) => row.patientId !== null && row.state === "occupied");
  if (!admission) throw new Error("Linked occupied admission fixture required");
  admission.expectedDischargeAt = NOW_ANCHOR + 30;
  return { state, admission, actor: { role: "ward", actingUnitId: admission.unitId } as const };
}

describe("guarded discharge projection", () => {
  it("allows coordinator network and ward own scope, without exposing other episodes", () => {
    const { state, admission, actor } = fixture();
    const network = selectDischargeRecords(state, coordinator);
    const ward = selectDischargeRecords(state, actor);
    expect(network.status).toBe("allowed");
    expect(ward.status).toBe("allowed");
    if (ward.status !== "allowed") throw new Error("Own ward denied");
    expect(ward.value.length).toBeGreaterThan(0);
    expect(ward.value.every((row) => row.unitId === admission.unitId)).toBe(true);
    const record = selectDischargeRecord(state, actor, admission.id);
    if (record.status !== "allowed") throw new Error("Own record denied");
    expect(record.value.id).toBe(`discharge-${admission.id}`);
    expect(record.value.revision).toBe(0);
    expect(record.value.generation).toBe(0);
    expect(record.value.identity.kind).toBe("linked");
    if (record.value.identity.kind === "linked")
      expect(Object.keys(record.value.identity.patient).sort()).toEqual(["familyName", "givenName", "id", "umrn"]);
    expect(record.value).not.toHaveProperty("referralId");
  });

  it.each([
    { role: "ed" },
    { role: "officer" },
    { role: "community" },
    { role: "demo" },
    { role: "unknown" },
    { role: "ward" },
    { role: "ward", actingUnitId: "absent" },
    { role: "coordinator", actingUnitId: "extra" },
    null,
  ])("denies malformed or excluded actor %j with no metadata", (actor) => {
    const { state, admission } = fixture();
    expect(selectDischargeRecords(state, actor as WardRecordActor)).toEqual({ status: "denied" });
    expect(selectDischargeRecord(state, actor as WardRecordActor, admission.id)).toEqual({ status: "denied" });
  });

  it("denies cross-ward filters and details and unknown coordinator filters", () => {
    const { state, admission, actor } = fixture();
    const other = state.units.find((unit) => unit.id !== admission.unitId)!;
    expect(selectDischargeRecords(state, actor, other.id)).toEqual({ status: "denied" });
    expect(selectDischargeRecord(state, { role: "ward", actingUnitId: other.id }, admission.id)).toEqual({
      status: "denied",
    });
    expect(selectDischargeRecords(state, coordinator, "absent")).toEqual({ status: "denied" });
  });

  it("keeps null anonymous and broken or duplicate links unresolved; never substitutes a similar person", () => {
    const { state, admission } = fixture();
    const identity = () => {
      const result = selectDischargeRecord(state, coordinator, admission.id);
      if (result.status !== "allowed") throw new Error("Projection denied");
      return result.value.identity;
    };
    const patient = state.patients.find((person) => person.id === admission.patientId)!;
    state.patients.push({ ...patient, id: "PT-SIMILAR" });
    expect(identity()).toMatchObject({ kind: "linked", patient: { id: patient.id } });
    state.patients.push({ ...patient });
    expect(identity()).toEqual({ kind: "unresolved-link" });
    admission.patientId = "PT-NOT-PRESENT";
    expect(identity()).toEqual({ kind: "unresolved-link" });
    admission.patientId = null;
    expect(identity()).toEqual({ kind: "legacy-anonymous" });
  });

  it.each(["admission", "unit"])("omits ambiguous %s subjects without a hidden count", (duplicate) => {
    const { state, admission } = fixture();
    if (duplicate === "admission") state.admissions.push({ ...admission });
    else state.units.push({ ...state.units.find((unit) => unit.id === admission.unitId)! });
    expect(selectDischargeRecord(state, coordinator, admission.id)).toEqual({ status: "denied" });
    const list = selectDischargeRecords(state, coordinator);
    if (list.status !== "allowed") throw new Error("Network denied");
    expect(list.value.some((row) => row.admissionId === admission.id)).toBe(false);
    expect(Object.keys(list).sort()).toEqual(["status", "value"]);
  });

  it("preserves confirmed-undated records and excludes admissions without discharge facts", () => {
    const { state, admission } = fixture();
    admission.expectedDischargeAt = null;
    admission.dischargeConfirmedAt = NOW_ANCHOR;
    const list = selectDischargeRecords(state, coordinator);
    if (list.status !== "allowed") throw new Error("Network denied");
    expect(list.value.find((row) => row.admissionId === admission.id)?.expectedDischargeAt).toBeNull();
    admission.dischargeConfirmedAt = null;
    // N-07: a recorded hold-up is a discharge fact, so an undated held-up stay stays in the list.
    admission.blockReason = "Awaiting pharmacy";
    const held = selectDischargeRecords(state, coordinator);
    if (held.status !== "allowed") throw new Error("Network denied");
    expect(held.value.some((row) => row.admissionId === admission.id)).toBe(true);
    admission.blockReason = null;
    const empty = selectDischargeRecords(state, coordinator);
    if (empty.status !== "allowed") throw new Error("Network denied");
    expect(empty.value.some((row) => row.admissionId === admission.id)).toBe(false);
  });
});

/** PJ-11 (D-764): who gets the long-stay and ready-delay reasons, desk by desk. */
describe("the hold-up reasons on a discharge record", () => {
  function held() {
    const { state, admission, actor } = fixture();
    admission.dischargeBarrier = "NDIS";
    admission.clinicallyReadySince = NOW_ANCHOR - 1440;
    admission.delayedDischargeReason = "RACF / Aged Care";
    admission.delayedDischargeOwner = "social_work" as typeof admission.delayedDischargeOwner;
    admission.delayedDischargeChaseBy = NOW_ANCHOR + 1440;
    return { state, admission, actor };
  }

  it.each(["coordinator", "ward", "bed_manager"] as const)("gives the %s desk both, no owner or chase-by", (role) => {
    const { state, admission, actor } = held();
    const read = selectDischargeRecord(state, role === "ward" ? actor : { role }, admission.id);
    if (read.status !== "allowed") throw new Error("Projection denied");
    expect(read.value).toMatchObject({ dischargeBarrier: "NDIS", delayedDischargeReason: "RACF / Aged Care" });
    expect(read.value).not.toHaveProperty("delayedDischargeOwner");
    expect(read.value).not.toHaveProperty("delayedDischargeChaseBy");
  });

  it("gives a community team neither, on a record it may read", () => {
    const { state } = held();
    const read = COMMUNITY_TEAM_PAGES.map((team) =>
      selectDischargeRecords(state, { role: "community", actingTeamId: team.id }),
    ).flatMap((result) => (result.status === "allowed" ? [...result.value] : []));
    expect(read.length).toBeGreaterThan(0);
    for (const record of read) {
      expect(record).not.toHaveProperty("dischargeBarrier");
      expect(record).not.toHaveProperty("delayedDischargeReason");
    }
  });

  it.each(["ed", "officer", "demo"] as const)("gives the %s desk no record at all", (role) => {
    const { state, admission } = held();
    expect(selectDischargeRecord(state, { role }, admission.id)).toEqual({ status: "denied" });
  });

  it("opens Discharges to exactly the desks that get them, and what each desk is sent agrees", () => {
    const { state, admission } = held();
    const unit = state.units.find((row) => row.id === admission.unitId)!;
    const scopes = {
      ward: { kind: "ward", unitIds: [unit.id] },
      bed_manager: { kind: "site", siteCode: unit.siteCode },
      ed: { kind: "ed", edId: "SYN-ED" },
      officer: { kind: "jobs" },
      executive: { kind: "statewide" },
    } as const;
    const sent = (access: WardAccess) =>
      scopeWardFlowState(state, access, { now: NOW_ANCHOR, places: wardPlaceLookup(state.units) }).state.admissions;
    for (const role of ["ward", "bed_manager"] as const) {
      expect(ROLE_SCREENS[role].discharges).toBeDefined();
      const stay = sent({ role, scope: scopes[role] } as WardAccess).find((row) => row.id === admission.id);
      expect(stay).toMatchObject({ dischargeBarrier: "NDIS", delayedDischargeReason: "RACF / Aged Care" });
    }
    expect(ROLE_SCREENS.coordinator.discharges).toBeDefined();
    for (const role of ["ed", "officer"] as const) {
      expect(ROLE_SCREENS[role].discharges).toBeUndefined();
      for (const stay of sent({ role, scope: scopes[role] } as WardAccess))
        expect(stay.dischargeBarrier ?? stay.delayedDischargeReason ?? null).toBeNull();
    }
    expect(ROLE_SCREENS.community.discharges).toBeUndefined();
    let teamStays = 0;
    for (const team of COMMUNITY_TEAM_PAGES)
      for (const stay of sent({ role: "community", scope: { kind: "team", teamName: team.name } })) {
        teamStays += 1;
        expect(stay.dischargeBarrier ?? stay.delayedDischargeReason ?? null).toBeNull();
      }
    expect(teamStays).toBeGreaterThan(0);
    // The executive's nameless counts copy already carried both before D-764; it opens no Discharges.
    expect(ROLE_SCREENS.executive.discharges).toBeUndefined();
    expect(ROLE_SCREENS.admin.discharges).toBeUndefined();
  });

  it("drops a delay reason whose ready record is incomplete", () => {
    const { state, admission } = held();
    admission.clinicallyReadySince = null;
    const read = selectDischargeRecord(state, coordinator, admission.id);
    expect(read.status === "allowed" && read.value.delayedDischargeReason).toBeNull();
  });
});

describe("the listed hold-up words Discharges prints", () => {
  it("says each kind once, the hold-up first, and folds the two words for one reason", () => {
    expect(
      listedHoldUps({
        blocker: "Awaiting transport",
        dischargeBarrier: "NDIS",
        delayedDischargeReason: "RACF / Aged Care",
      }),
    ).toEqual(["Awaiting transport", "NDIS", "RACF / Aged Care"]);
    expect(
      listedHoldUps({ blocker: "Awaiting accommodation", delayedDischargeReason: "Accommodation / Housing" }),
    ).toEqual(["Awaiting accommodation"]);
    expect(listedHoldUps({ blocker: null, dischargeBarrier: null })).toEqual([]);
  });

  it.each(["blocker", "dischargeBarrier", "delayedDischargeReason"] as const)(
    "never prints an off-list %s, and still says something is held up",
    (field) => {
      expect(listedHoldUps({ [field]: "Typed words about Mrs Example" })).toEqual(["Other hold-up"]);
    },
  );
});

describe("deliberate discharge-open receipts", () => {
  it("requires a matching processed receipt, and exact replay is idempotent", () => {
    const { state, admission, actor } = fixture();
    const handle = { generation: 0, requestId: 7 };
    const event = {
      type: "OPEN_DISCHARGE_RECORD",
      ...actor,
      now: NOW_ANCHOR,
      admissionId: admission.id,
      expectedGeneration: 0,
      requestId: 7,
    } as const;
    expect(readOpenedDischargeRecord(state, actor, admission.id, handle)).toEqual({ status: "denied" });
    const opened = wardFlowReducer(state, event);
    expect(readOpenedDischargeRecord(opened, actor, admission.id, handle).status).toBe("allowed");
    expect(wardFlowReducer(opened, event)).toBe(opened);
    expect(readOpenedDischargeRecord(opened, coordinator, admission.id, handle)).toEqual({ status: "denied" });
    expect(readOpenedDischargeRecord(opened, actor, "other", handle)).toEqual({ status: "denied" });
    const result = readOpenedDischargeRecord(opened, actor, admission.id, handle);
    if (result.status !== "allowed" || result.value.identity.kind !== "linked") throw new Error("Identity missing");
    result.value.identity.patient.givenName = "changed outside reducer";
    expect(state.patients.some((patient) => patient.givenName === "changed outside reducer")).toBe(false);
    opened.admissions.find((row) => row.id === admission.id)!.patientId = null;
    expect(readOpenedDischargeRecord(opened, actor, admission.id, handle)).toEqual({ status: "denied" });
  });

  it("cannot upgrade a denied request, or revalidate a pre-reset handle by reusing its ID", () => {
    const { state, admission, actor } = fixture();
    const event = {
      type: "OPEN_DISCHARGE_RECORD",
      ...actor,
      now: NOW_ANCHOR,
      admissionId: admission.id,
      expectedGeneration: 0,
      requestId: 2,
    } as const;
    const denied = wardFlowReducer(state, { ...event, role: "ed" });
    const retried = wardFlowReducer(denied, event);
    expect(retried.auditEvents.map((row) => row.outcome)).toEqual(["denied", "denied"]);
    const opened = wardFlowReducer(state, event);
    const reset = wardFlowReducer(opened, { type: "RESET_SCENARIO", role: "demo", now: NOW_ANCHOR });
    const reopened = wardFlowReducer(reset, { ...event, expectedGeneration: 1 });
    expect(readOpenedDischargeRecord(reopened, actor, admission.id, { generation: 0, requestId: 2 })).toEqual({
      status: "denied",
    });
    expect(readOpenedDischargeRecord(reopened, actor, admission.id, { generation: 1, requestId: 2 }).status).toBe(
      "allowed",
    );
    const stale = wardFlowReducer(reopened, event);
    expect(stale.auditEvents.at(-1)).toMatchObject({
      outcome: "stale",
      reasonCode: "generation",
      subject: { kind: "unresolved" },
    });
  });
});

describe("a signed-in community team opens its own discharge record (PJ-09)", () => {
  it("records the team from the desk's own scope, not from what the request claims", () => {
    const { state, admission } = fixture();
    const [own, other] = COMMUNITY_TEAM_PAGES;
    const open = (teamName: string) =>
      wardFlowReducer(state, {
        type: "OPEN_DISCHARGE_RECORD",
        role: "community",
        actingTeamId: own!.id,
        now: NOW_ANCHOR,
        admissionId: admission.id,
        expectedGeneration: 0,
        requestId: 9,
        desk: { role: "community", scope: { kind: "team", teamName } },
      } as unknown as WardFlowEvent).auditEvents.at(-1)?.actor;
    expect(open(own!.name)).toMatchObject({ attribution: "desk-session", actingTeamId: own!.id });
    expect(open(other!.name)?.actingTeamId).toBe(other!.id);
  });
});
