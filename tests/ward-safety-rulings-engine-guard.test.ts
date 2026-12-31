import { describe, expect, it } from "vitest";

import { HOW_TOS } from "@/components/ward-management/help/ward-help-howto";
import { patientHistoryLines } from "@/components/ward-management/patients/patient-history-lines";
import type { TriageState } from "@/components/ward-management/triage/triage-risk-state";
import { blankTriage, requirements } from "@/components/ward-management/triage/triage-risk-state";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { activeTaskItems } from "@/components/ward-management/ward-act-now-items";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { EXAMPLE_PERSON } from "./helpers/triage-example";

/*
 * RR-30 and R2-46-14 (22 and 23 Dec 2026 audits): safety and access rulings that could be undone
 * with every other test still passing. Each test here failed when its rule was removed on purpose.
 * The screen half is in ward-safety-rulings-screens-guard.dom.test.tsx. Synthetic data only.
 */

const NOW = NOW_ANCHOR;
const UNIT = "scgh-adult-open";
const ED = "jhc-ed";

/** One synthetic person sent from an ED, accepted and with a bed pulled, through the real events. */
function pulledJourney() {
  let state = seedWardFlowState();
  const send = (event: Record<string, unknown>) => {
    state = wardFlowReducer(state, { now: NOW, ...event } as WardFlowEvent);
  };
  send({
    type: "ADD_PATIENT",
    role: "coordinator",
    umrn: "SYN-GUARD-001",
    givenName: "Synthetic",
    familyName: "Guard",
    dateOfBirth: "1980-01-01",
  });
  const patientId = state.patients.at(-1)!.id;
  send({
    type: "RAISE_REFERRAL",
    role: "ed",
    edId: ED,
    patientId,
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
  const movementId = state.movements.at(-1)!.id;
  send({ type: "REFER_TO_UNITS", role: "coordinator", movementId, unitIds: [UNIT] });
  send({ type: "ACCEPT_IN_PRINCIPLE", role: "ward", movementId, unitId: UNIT, actingUnitId: UNIT });
  send({ type: "PULL_PATIENT", role: "ward", movementId, unitId: UNIT, actingUnitId: UNIT });
  expect(state.rejections).toEqual([]);
  return {
    send,
    movementId,
    patientId,
    state: () => state,
    movement: () => state.movements.find((candidate) => candidate.id === movementId)!,
  };
}

describe("D-211: a recorded 'not cleared' stops every step after booking", () => {
  const steps = [
    { type: "HANDOVER_READY", role: "ed" },
    { type: "TRANSPORT_ACCEPTED", role: "officer" },
    { type: "TRANSPORT_EN_ROUTE", role: "officer" },
    { type: "PATIENT_COLLECTED", role: "officer", identityChecked: true },
  ];

  it.each(steps.map((step, index) => [step.type, index] as const))(
    "%s is refused while not cleared, and goes ahead once cleared again",
    (type, index) => {
      const { send, movementId, movement, state } = pulledJourney();
      const clearance = (cleared: boolean) =>
        send({ type: "RECORD_MOVEMENT_MEDICAL_CLEARANCE", role: "ed", movementId, cleared, actingPlaceId: ED });
      send({
        type: "BOOK_TRANSPORT",
        role: "ed",
        movementId,
        provider: "Ambulance service",
        escortRequired: false,
        cadNumber: "SYN-CAD-1",
        transportLegalStatus: "voluntary",
        estimatedAt: NOW + 60,
      });
      for (const step of steps.slice(0, index)) send({ ...step, movementId });
      clearance(false);
      expect(state().rejections, "the earlier steps must go through").toEqual([]);

      const before = movement();
      send({ ...steps[index], movementId });
      expect(state().rejections.at(-1)?.attempted).toBe(type);
      expect(state().rejections.at(-1)?.reason).toMatch(/onward transfer is paused/u);
      expect(movement()).toEqual(before);

      clearance(true);
      const refused = state().rejections.length;
      const cleared = movement();
      send({ ...steps[index], movementId });
      expect(state().rejections).toHaveLength(refused);
      expect({ stage: movement().stage, transport: movement().transport }).not.toEqual({
        stage: cleared.stage,
        transport: cleared.transport,
      });
    },
  );
});

describe("D-222 item 1 and D-243 item 1: who sees which History line", () => {
  const journey = pulledJourney();
  // One refused save on the same journey.
  journey.send({
    type: "DECLINE",
    role: "ward",
    movementId: journey.movementId,
    unitId: UNIT,
    actingUnitId: UNIT,
    reason: "capability_mismatch",
  });
  const state = journey.state();
  const about = (events: typeof state.auditEvents) =>
    events.filter((event) => event.subject.kind === "movement" && event.subject.movementId === journey.movementId);
  const otherWard = state.units.find((unit) => unit.id !== UNIT && unit.siteCode !== "SCGH")!;
  const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });

  it("the whole record holds accepted lines and the refusal (not vacuous)", () => {
    expect(about(state.auditEvents).some((event) => event.outcome === "accepted")).toBe(true);
    expect(about(state.auditEvents).some((event) => event.outcome !== "accepted")).toBe(true);
    expect(state.rejections).toHaveLength(1);
  });

  it.each([
    ["the accepting ward", ward(UNIT), true],
    ["the sending ED", { role: "ed", scope: { kind: "ed", edId: ED } } as WardAccess, true],
    ["another ward", ward(otherWard.id), false],
  ] as const)("%s gets lines only for a journey it can see, and never a refused save", (_name, access, sees) => {
    const sent = scopeWardFlowState(state, access, { now: NOW, places: wardPlaceLookup(state.units) }).state;
    expect(sent.movements.some((movement) => movement.id === journey.movementId)).toBe(sees);
    expect(about(sent.auditEvents).length > 0).toBe(sees);
    expect(sent.auditEvents.filter((event) => event.outcome !== "accepted")).toEqual([]);
    expect(sent.rejections).toEqual([]);
  });

  it("the patient page's History lists the refusal for the coordinator only", () => {
    const input = {
      events: state.auditEvents,
      movementIds: [journey.movementId],
      referralIds: [],
      admissionIds: [],
      now: NOW,
    };
    const refused = (coordinator: boolean) =>
      patientHistoryLines({ ...input, coordinator }).filter((line) => /\(refused\)/u.test(line.text));
    expect(refused(true)).toHaveLength(1);
    expect(refused(false)).toEqual([]);
    expect(patientHistoryLines({ ...input, coordinator: false }).length).toBeGreaterThan(0);
  });

  it("a line about the person's own record stays off the patient link", () => {
    const person = state.auditEvents.filter((event) => event.subject.kind === "patient");
    expect(person.length).toBeGreaterThan(0);
    expect(
      patientHistoryLines({
        events: person,
        movementIds: [journey.movementId, journey.patientId],
        referralIds: [journey.patientId],
        admissionIds: [journey.patientId],
        coordinator: true,
        now: NOW,
      }),
    ).toEqual([]);
  });
});

describe("D-210 item 2: a passed typed end time for a person in ED reaches the coordinator's list", () => {
  const seed = seedWardFlowState();
  const waiting = seed.movements.filter((movement) => !movement.closure && isWaitingInEd(movement));

  it("raises one red row per person once the typed time has passed, and none before or with no time", () => {
    expect(waiting.length).toBeGreaterThan(5);
    for (const target of waiting) {
      const rows = (dueAt: number | undefined) => {
        const movements = seed.movements.map((movement): Movement =>
          movement.id === target.id
            ? {
                ...movement,
                legalStatus: "Referred for psychiatric examination",
                legalForm: { code: "1A", kind: "examination", ...(dueAt === undefined ? {} : { dueAt }) },
              }
            : movement,
        );
        return activeTaskItems({ ...seed, movements, inboxSnoozes: {} }, NOW).filter(
          (item) => item.movementId === target.id && item.id.startsWith("legal-"),
        );
      };
      const passed = rows(NOW - 5);
      expect(passed, target.id).toHaveLength(1);
      expect(passed[0]!.tone, target.id).toBe("danger");
      expect(rows(NOW + 600), target.id).toEqual([]);
      expect(rows(undefined), target.id).toEqual([]);
    }
  });
});

describe("D-186 item 15: when the triage asks for a safety plan", () => {
  const planNeeded = (over: Partial<TriageState>) =>
    requirements({ ...blankTriage(EXAMPLE_PERSON), ...over }, NOW).find((check) => check.label === "Safety plan")!
      .blocks;

  it.each([
    ["urgency A", { urgency: "A" }],
    ["urgency B", { urgency: "B" }],
    ["one risk marked current", { f: { "violence.now.intent": "y" } }],
    ["an Other risk entered as current", { xr: [{ k: "now", t: "Synthetic risk" }] }],
  ] as [string, Partial<TriageState>][])("asks for one with %s", (_name, over) => {
    expect(planNeeded(over)).toBe(true);
  });

  it.each([
    ["nothing marked", {}],
    ["urgency C", { urgency: "C" }],
    ["only a past risk", { f: { "violence.bg.prev": "y" } }],
    ["a risk marked not present", { f: { "violence.now.intent": "n" } }],
  ] as [string, Partial<TriageState>][])("does not with %s", (_name, over) => {
    expect(planNeeded(over)).toBe(false);
  });
});

describe("D-398: Help never claims BedChart works out a legal time limit", () => {
  it("says it shows the time as typed", () => {
    const answer = HOW_TOS.find((job) => job.id === "mha-times")!.answer;
    expect(answer).toContain("never works out a legal time limit");
    expect(answer).toContain("It shows the time you typed");
  });
});
