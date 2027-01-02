// Triage and risk (Josh's approved mock-up, built into the app 7 Nov 2026): signing records one
// event on the person, RECORD_TRIAGE_SIGNED, with closed-list codes and RAMP factor keys only. The
// typed assessment, mental state, formulation and plan never reach the event, the workspace or the
// saved copy. Synthetic data only.
import { describe, expect, it } from "vitest";

import { triagesFor, type TriageSignedEvent } from "@/components/ward-management/triage/triage-record";
import { triageSignedFields } from "@/components/ward-management/triage/triage-risk-state";
import { hasFullPatientAccess } from "@/components/ward-management/ward-access-scope";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-events";
import {
  WARD_FLOW_TEXT_SAFE_EVENT_TYPES,
  WARD_FLOW_TYPED_TEXT_EVENT_TYPES,
} from "@/components/ward-management/ward-flow-persistence-classification";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { dispatchPermission } from "@/components/ward-management/ward-role-permissions";
import { ROLE_SCREENS, screenDecision, screenForPath } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { exampleTriage } from "./helpers/triage-example";

// A16-14 (D-175 item 1): worked examples on. Only the worked example WF-RD03 sends PT-001 to a ward,
// so without them no ward desk is sent this person and the shared-mode case has nothing to check.
const seed = seedWardFlowState("standard", { workedExamples: true });
const PATIENT_ID = seed.patients[0]!.id;

function sign(state: WardFlowState, overrides: Partial<TriageSignedEvent> = {}, now = NOW_ANCHOR) {
  return wardFlowReducer(state, {
    type: "RECORD_TRIAGE_SIGNED",
    role: "ward",
    now,
    patientId: PATIENT_ID,
    urgency: "C",
    outcome: "Accepted",
    legal: "cto",
    review: "72h",
    riskFlags: ["violence.now.intent", "violence.bg.prev"],
    problems: ["suicidal", "aod"],
    actions: ["bed-request", "police"],
    venue: "ed",
    referralType: "self",
    ...overrides,
  });
}

describe("RECORD_TRIAGE_SIGNED — who may sign", () => {
  it("is the referral desks' list, never the bed manager, officer, executive or access admin", () => {
    expect(EVENT_ROLE.RECORD_TRIAGE_SIGNED).toEqual(["ed", "community", "ward", "coordinator"]);
    expect(EVENT_ROLE.RECORD_TRIAGE_SIGNED).toEqual(EVENT_ROLE.RAISE_REFERRAL);
    for (const role of ["bed_manager", "officer"] as const)
      expect(dispatchPermission(role, "RECORD_TRIAGE_SIGNED").allowed).toBe(false);
  });

  it("is refused for a role off the list and records nothing", () => {
    const refused = wardFlowReducer(seed, {
      type: "RECORD_TRIAGE_SIGNED",
      role: "bed_manager",
      now: NOW_ANCHOR,
      patientId: PATIENT_ID,
      urgency: "C",
      outcome: "Accepted",
      legal: "cto",
      review: "72h",
      riskFlags: [],
      problems: [],
      actions: [],
      venue: null,
      referralType: null,
    });
    expect(refused.triages ?? []).toEqual([]);
    expect(refused.rejections.length).toBe(seed.rejections.length + 1);
  });

  it("opens Start a triage and a person's form for the same desks that open the referral intake", () => {
    for (const role of ["ward", "ed", "community"] as const) {
      expect(ROLE_SCREENS[role]["triage-new"]).toBe(ROLE_SCREENS[role]["referral-new"]);
      expect(ROLE_SCREENS[role].triage).toBe("own");
    }
    for (const role of ["bed_manager", "officer", "executive", "admin"] as const) {
      expect(ROLE_SCREENS[role]["triage-new"]).toBeUndefined();
      expect(ROLE_SCREENS[role].triage).toBeUndefined();
    }
    expect(screenForPath("/bedchart/triage/new")).toEqual({ screen: "triage-new" });
    expect(screenForPath("/bedchart/people/PT-001/triage")).toEqual({ screen: "triage", patientId: "PT-001" });
    // The form route keeps the person, so the access gate checks the person as on the record.
    const places = wardPlaceLookup(seed.units);
    const officer = { role: "officer", scope: { kind: "jobs" } } as const;
    expect(screenDecision(officer, screenForPath("/bedchart/triage/new"), places).open).toBe(false);
  });
});

describe("RECORD_TRIAGE_SIGNED — what is recorded", () => {
  it("keeps the person, the time, the desk and the codes, and nothing else", () => {
    const state = sign(seed, { note: "typed assessment text" } as Partial<TriageSignedEvent>);
    expect(state.triages).toEqual([
      {
        patientId: PATIENT_ID,
        at: NOW_ANCHOR,
        by: "ward",
        urgency: "C",
        outcome: "Accepted",
        legal: "cto",
        review: "72h",
        riskFlags: ["violence.now.intent", "violence.bg.prev"],
        problems: ["suicidal", "aod"],
        actions: ["bed-request", "police"],
        venue: "ed",
        referralType: "self",
      },
    ]);
    expect(JSON.stringify(state)).not.toContain("typed assessment text");
  });

  it.each<[string, Partial<TriageSignedEvent>]>([
    ["an unknown person", { patientId: "PT-NOT-REAL" }],
    ["an urgency off A to G", { urgency: "H" as never }],
    ["an outcome off the list", { outcome: "Admit now" as never }],
    ["a legal code off the list", { legal: "Form 5A 28/01/2027" as never }],
    ["a review off the list", { review: "tomorrow" as never }],
    ["a factor off the RAMP list", { riskFlags: ["general.now.notreal"] }],
    ["typed text as a factor", { riskFlags: ["Says he will hurt staff"] }],
    ["a problem off the list", { problems: ["suicidal", "not-a-problem"] as never }],
    ["typed text as a problem", { problems: ["Hearing voices telling him to leave"] as never }],
    ["problems that are not a list", { problems: "suicidal" as never }],
    ["too many problems", { problems: Array.from({ length: 61 }, () => "suicidal") }],
    ["an action off the list", { actions: ["not-an-action"] as never }],
    ["typed text as an action", { actions: ["Rang his sister at 3 pm"] as never }],
    ["a venue off the list", { venue: "Kings Park bench" as never }],
    ["a referral type off the list", { referralType: "Neighbour called" as never }],
    ["a missing problems list", { problems: undefined as never }],
  ])("refuses %s and records nothing", (_label, overrides) => {
    const refused = sign(seed, overrides);
    expect(refused.triages ?? []).toEqual([]);
    expect(refused.rejections.length).toBe(seed.rejections.length + 1);
  });

  it("is text safe for the saved copy, and the saved copy with a triage still validates", () => {
    expect(WARD_FLOW_TEXT_SAFE_EVENT_TYPES.has("RECORD_TRIAGE_SIGNED")).toBe(true);
    expect(WARD_FLOW_TYPED_TEXT_EVENT_TYPES.has("RECORD_TRIAGE_SIGNED")).toBe(false);
    const signed = JSON.parse(JSON.stringify(sign(seed)));
    expect(isValidStoredWardFlowState(signed)).toBe(true);
    const withText = { ...signed, triages: [{ ...signed.triages[0], plan: "typed plan" }] };
    expect(isValidStoredWardFlowState(withText)).toBe(false);
    const orphan = { ...signed, triages: [{ ...signed.triages[0], patientId: "PT-NOT-REAL" }] };
    expect(isValidStoredWardFlowState(orphan)).toBe(false);
  });

  it("keeps problems and actions in the order chosen, once each, and venue and referral type may be none", () => {
    const state = sign(seed, {
      problems: ["aod", "suicidal", "aod"],
      actions: ["police", "bed-request", "police"],
      venue: null,
      referralType: null,
    });
    const [record] = state.triages!;
    expect(record!.problems).toEqual(["aod", "suicidal"]);
    expect(record!.actions).toEqual(["police", "bed-request"]);
    expect(record!.venue).toBeNull();
    expect(record!.referralType).toBeNull();
  });

  it("restores an older saved copy whose triage has no problems, actions, venue or referral type", () => {
    const signed = JSON.parse(JSON.stringify(sign(seed)));
    const { problems, actions, venue, referralType, ...older } = signed.triages[0];
    expect([problems, actions, venue, referralType]).toEqual([
      ["suicidal", "aod"],
      ["bed-request", "police"],
      "ed",
      "self",
    ]);
    expect(isValidStoredWardFlowState({ ...signed, triages: [older] })).toBe(true);
    for (const bad of [
      { problems: ["Typed problem"] },
      { actions: ["not-an-action"] },
      { venue: "Typed place" },
      { referralType: "Typed referrer" },
    ])
      expect(isValidStoredWardFlowState({ ...signed, triages: [{ ...older, ...bad }] })).toBe(false);
  });

  it("lists a person's triages newest first", () => {
    const twice = sign(sign(seed), { urgency: "A" }, NOW_ANCHOR + 5);
    expect(triagesFor(twice.triages, PATIENT_ID).map((record) => record.urgency)).toEqual(["A", "C"]);
    expect(triagesFor(twice.triages, "PT-SOMEONE-ELSE")).toEqual([]);
  });
});

describe("the form's signed fields carry no typed text", () => {
  it("are the codes and the factors marked present, never a typed box", () => {
    const state = {
      ...exampleTriage(),
      urgency: "C" as const,
      outcome: "Accepted",
      review: "72h",
      f: { ...exampleTriage().f, "general.now.intox": "u" as const, "suicide.now.idea": "n" as const },
    };
    const fields = triageSignedFields(state)!;
    expect(Object.keys(fields).sort()).toEqual([
      "actions",
      "legal",
      "outcome",
      "patientId",
      "problems",
      "referralType",
      "review",
      "riskFlags",
      "urgency",
      "venue",
    ]);
    expect(fields.riskFlags.sort()).toEqual(
      ["general.now.agit", "other.now.leave", "other.now.nonadn", "violence.now.intent"].sort(),
    );
    const sent = JSON.stringify(fields);
    for (const typed of Object.values(state.text).filter((value) => value.trim().length > 3))
      expect(sent).not.toContain(typed.trim().slice(0, 20));
  });

  it("send problems, actions, venue and referral type as known codes only, in the order chosen", () => {
    const state = {
      ...exampleTriage(),
      urgency: "C" as const,
      outcome: "Accepted",
      review: "72h",
      where: "ed",
      referralType: "self",
      problems: ["aod", "Typed problem", "suicidal", "aod"],
      actions: ["police", "not-an-action", "bed-request"],
    };
    const fields = triageSignedFields(state)!;
    expect(fields.problems).toEqual(["aod", "suicidal"]);
    expect(fields.actions).toEqual(["police", "bed-request"]);
    expect(fields.venue).toBe("ed");
    expect(fields.referralType).toBe("self");
    expect(triageSignedFields({ ...state, where: "Typed place", referralType: "Typed" })).toMatchObject({
      venue: null,
      referralType: null,
    });
    // The reducer accepts exactly what the form sends (on a person this workspace has).
    const signed = sign(seed, { ...fields, patientId: PATIENT_ID });
    expect(signed.triages).toHaveLength(1);
  });

  it("are not ready until urgency, outcome, legal status and review are chosen", () => {
    expect(triageSignedFields(exampleTriage())).toBeNull();
  });
});

describe("shared mode: a triage goes only with a person the desk is sent", () => {
  it("sends the statewide coordinator the record and an officer none", () => {
    const state = sign(seed);
    const places = wardPlaceLookup(state.units);
    const statewide = { role: "coordinator", scope: { kind: "statewide" } } as const;
    const officer = { role: "officer", scope: { kind: "jobs" } } as const;
    expect(scopeWardFlowState(state, statewide, { now: NOW_ANCHOR, places }).state.triages).toHaveLength(1);
    expect(scopeWardFlowState(state, officer, { now: NOW_ANCHOR, places }).state.triages ?? []).toEqual([]);
    expect("triages" in scopeWardFlowState(seed, statewide, { now: NOW_ANCHOR, places }).state).toBe(false);
  });

  it("sends none to an officer collecting the person, nor to a community team limited to dates", () => {
    const places = wardPlaceLookup(seed.units);
    const scopes = [
      { role: "officer", scope: { kind: "jobs" } },
      { role: "community", scope: { kind: "team", teamName: "Midland Community Team" } },
    ] as const;
    for (const access of scopes) {
      const options = { now: NOW_ANCHOR, places };
      const { scoped } = scopeWardFlowState(seed, access, options);
      const person = scoped.patients.find(
        (patient) => access.role === "officer" || !hasFullPatientAccess(scoped, patient.id),
      )!;
      const state = sign(seed, { patientId: person.id });
      expect(state.triages).toHaveLength(1);
      const sent = scopeWardFlowState(state, access, options).state;
      expect(sent.patients.some((patient) => patient.id === person.id)).toBe(true);
      expect(sent.triages).toEqual([]);
    }
  });

  it("sends a ward desk the triage only when that ward is sent the person", () => {
    const state = sign(seed);
    const places = wardPlaceLookup(state.units);
    const results = state.units.map(
      (unit) =>
        scopeWardFlowState(
          state,
          { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } },
          { now: NOW_ANCHOR, places },
        ).state,
    );
    const sent = results.filter((scoped) => scoped.patients.some((patient) => patient.id === PATIENT_ID));
    const notSent = results.filter((scoped) => !scoped.patients.some((patient) => patient.id === PATIENT_ID));
    expect(sent.length).toBeGreaterThan(0);
    expect(notSent.length).toBeGreaterThan(0);
    for (const scoped of sent) expect(scoped.triages).toHaveLength(1);
    for (const scoped of notSent) expect(scoped.triages ?? []).toEqual([]);
  });
});
