import { afterEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";

import { demoNetwork } from "@/components/ward-management/ward-demo-network";
import { decisionTargetReading } from "@/components/ward-management/ward-decision-targets";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { Movement } from "@/components/ward-management/ward-model";
import { isOfficerJob } from "@/components/ward-management/officer/officer-jobs";
import { OFFICER_LEG_STEPS, officerLeg } from "@/components/ward-management/officer/officer-screen-helpers";
import { transportDelay } from "@/components/ward-management/transport-delay";
import { useWardUnitQueues } from "@/components/ward-management/ward/use-ward-unit-queues";
import { activateScenarioNetwork } from "@/components/ward-management/ward-scenarios";
import { NOW_ANCHOR, STANDARD_WARD_SITES } from "@/components/ward-management/ward-sites";

/**
 * R2-22-07 (Josh, 26 Dec 2026): the two surge days give the ward desks unanswered requests and the
 * transport officer late jobs. Both are read here through the screens' own model functions, and
 * every generated journey is replayed through the reducer's own events.
 */
const SURGE_DAYS = ["emhs-surge", "winter-surge"] as const;

function load(scenario: "standard" | "emhs-demo" | (typeof SURGE_DAYS)[number]): WardFlowState {
  activateScenarioNetwork(scenario);
  return seedWardFlowState(scenario);
}

/** The requests each ward's own desk lists to answer (`use-ward-unit-queues.ts`). */
function requestsByWard(state: WardFlowState): Map<string, Movement[]> {
  return new Map(
    state.units.map((unit) => {
      const { result } = renderHook(() =>
        useWardUnitQueues({
          unit,
          bedReleases: state.bedReleases,
          leaveBeds: state.leaveBeds,
          movements: state.movements,
        }),
      );
      return [unit.id, result.current.incoming];
    }),
  );
}

function requestCount(state: WardFlowState): number {
  return [...requestsByWard(state).values()].reduce((sum, list) => sum + list.length, 0);
}

function jobsOf(state: WardFlowState): Movement[] {
  return state.movements.filter(isOfficerJob);
}

function without<T extends object, K extends keyof T>(record: T, keys: readonly K[]): T {
  const copy = { ...record };
  for (const key of keys) delete copy[key];
  return copy;
}

/**
 * The state just before this person was asked of any ward, or, where the bed was already pulled by
 * the generator, just before their transport was booked. Any bed held for them is given back.
 */
function rewind(state: WardFlowState, movement: Movement): WardFlowState {
  const fromStart = movement.stageChanges[0]?.from === "placement_requested";
  const withoutJob = without(movement, ["transport"]);
  const held = state.admissions.find((admission) => admission.id === movement.admissionId);
  if (!fromStart) {
    return replace(state, { ...withoutJob, stage: "pulled", stageChanges: [] });
  }
  const open = without(withoutJob, [
    "acceptedUnitId",
    "acceptedAt",
    "referredAt",
    "referralDecisionOpenedAt",
    "admissionId",
    "pullExpiresAt",
  ]);
  const reopened = replace(state, { ...open, stage: "placement_requested", referredUnitIds: [], stageChanges: [] });
  if (!held) return reopened;
  return {
    ...reopened,
    admissions: reopened.admissions.filter((admission) => admission.id !== held.id),
    units: reopened.units.map((unit) =>
      unit.id === held.unitId
        ? {
            ...unit,
            allocatable: { ...unit.allocatable, value: unit.allocatable.value + 1 },
            allocatableLocked: unit.allocatableLocked + (held.bedKind === "locked" ? 1 : 0),
          }
        : unit,
    ),
  };
}

function replace(state: WardFlowState, movement: Movement): WardFlowState {
  return { ...state, movements: state.movements.map((entry) => (entry.id === movement.id ? movement : entry)) };
}

/** The events a person at each desk would have sent for this journey, oldest first. */
function eventsFor(movement: Movement): WardFlowEvent[] {
  const movementId = movement.id;
  const unitId = movement.acceptedUnitId;
  const job = movement.transport;
  const events: WardFlowEvent[] = [];
  for (const entry of movement.stageChanges) {
    if (entry.to === "destination_review") {
      const unitIds = unitId ? [unitId] : movement.referredUnitIds;
      events.push({ type: "REFER_TO_UNITS", role: "coordinator", now: entry.at, movementId, unitIds });
    }
    if (entry.to === "accepted_awaiting_bed")
      events.push({
        type: "ACCEPT_IN_PRINCIPLE",
        role: "ward",
        now: entry.at,
        movementId,
        unitId: unitId!,
        actingUnitId: unitId,
      });
    if (entry.to === "pulled")
      events.push({
        type: "PULL_PATIENT",
        role: "ward",
        now: entry.at,
        movementId,
        unitId: unitId!,
        actingUnitId: unitId,
      });
    if (entry.to === "handover_ready") events.push({ type: "HANDOVER_READY", role: "ed", now: entry.at, movementId });
    if (entry.to === "moving")
      events.push({ type: "PATIENT_COLLECTED", role: "officer", now: entry.at, movementId, identityChecked: true });
  }
  if (job) {
    events.push({
      type: "BOOK_TRANSPORT",
      role: "ed",
      now: job.bookedAt!,
      movementId,
      provider: job.provider,
      escortRequired: job.escortRequired,
      ...(job.escortType ? { escortType: job.escortType } : {}),
      cadNumber: job.cadNumber ?? "",
      transportLegalStatus: job.transportLegalStatus!,
      estimatedAt: job.estimatedAt,
      actingPlaceId: movement.originEdId,
    });
    if (job.acceptedAt !== undefined)
      events.push({ type: "TRANSPORT_ACCEPTED", role: "officer", now: job.acceptedAt, movementId });
    if (job.enRouteAt !== undefined)
      events.push({ type: "TRANSPORT_EN_ROUTE", role: "officer", now: job.enRouteAt, movementId });
    if (job.arrivedAt !== undefined)
      events.push({ type: "PATIENT_ARRIVED", role: "officer", now: job.arrivedAt, movementId });
  }
  return events.sort((a, b) => a.now - b.now);
}

afterEach(() => activateScenarioNetwork("standard"));

describe.each(SURGE_DAYS)("%s: work for the ward desks and the transport officer", (scenario) => {
  it("gives several wards requests to answer, of mixed ages, some past the ward answer target", () => {
    const state = load(scenario);
    const lists = [...requestsByWard(state).values()].filter((list) => list.length > 0);
    expect(lists.length).toBeGreaterThanOrEqual(8);
    const people = [...new Set(lists.flat())];
    const readings = people.map((movement) => decisionTargetReading(movement, NOW_ANCHOR, state.configuration)!);
    expect(readings.every((reading) => reading.step === "referral_decision")).toBe(true);
    expect(readings.filter((reading) => reading.overdue).length).toBeGreaterThanOrEqual(3);
    expect(readings.filter((reading) => !reading.overdue).length).toBeGreaterThanOrEqual(3);
    expect(new Set(readings.map((reading) => reading.startedAt)).size).toBeGreaterThanOrEqual(6);
    expect(people.every((movement) => movement.referredAt! > movement.openedAt)).toBe(true);
  });

  it("gives the officer a job at every step, with late ones both ways", () => {
    const jobs = jobsOf(load(scenario));
    expect(new Set(jobs.map((movement) => officerLeg(movement.transport!)))).toEqual(new Set(OFFICER_LEG_STEPS));
    const delays = jobs.map((movement) => transportDelay(movement, NOW_ANCHOR));
    expect(delays.filter((delay) => delay === "past_eta").length).toBeGreaterThanOrEqual(2);
    expect(delays.filter((delay) => delay === "not_accepted").length).toBeGreaterThanOrEqual(2);
    expect(delays).toContain(null);
  });

  it("has at least the ordinary day's transport jobs and more requests", () => {
    const [ordinary, surge] = [load("standard"), load(scenario)];
    expect(jobsOf(surge).length).toBeGreaterThanOrEqual(jobsOf(ordinary).length);
    expect(requestCount(surge)).toBeGreaterThan(requestCount(ordinary));
  });

  it("ties every bed, journey and person together, with no bed or person held twice", () => {
    const state = load(scenario);
    const live = state.admissions.filter((stay) => stay.state === "occupied" || stay.state === "pulled");
    const pulled = live.filter((stay) => stay.state === "pulled");
    const holding = state.movements.filter((movement) => !movement.closure && movement.admissionId);
    expect(holding.map((movement) => movement.admissionId).sort()).toEqual(pulled.map((stay) => stay.id).sort());
    for (const movement of holding) {
      const stay = pulled.find((entry) => entry.id === movement.admissionId)!;
      expect(stay.movementId, movement.id).toBe(movement.id);
      expect(stay.patientId, movement.id).toBe(movement.patientId);
      expect(stay.unitId, movement.id).toBe(movement.acceptedUnitId);
      if (movement.security === "Secure") expect(stay.bedKind, movement.id).toBe("locked");
    }
    for (const movement of state.movements.filter((entry) => entry.transport)) {
      expect(movement.admissionId, movement.id).toBeTruthy();
      const ward = state.units.find((unit) => unit.id === movement.acceptedUnitId)!;
      const edSite = STANDARD_WARD_SITES.find((site) => site.emergencyDepartment?.id === movement.originEdId)!;
      expect(ward.siteCode, movement.id).not.toBe(edSite.code);
    }
    const unique = (values: unknown[]) => expect(new Set(values).size).toBe(values.length);
    unique(state.admissions.map((stay) => stay.id));
    unique(state.movements.map((movement) => movement.id));
    unique(live.map((stay) => stay.patientId));
    unique(state.movements.map((movement) => movement.patientId));
    unique(state.movements.flatMap((movement) => movement.transport?.id ?? []));
    unique(live.flatMap((stay) => (stay.bedNumber === undefined ? [] : [`${stay.unitId} ${stay.bedNumber}`])));
  });

  it("is what the real events would have recorded, with nothing refused", () => {
    const state = load(scenario);
    const made = state.movements.filter((movement) => movement.stageChanges.length > 0 || movement.transport?.bookedAt);
    expect(made.length).toBeGreaterThan(20);
    for (const movement of made) {
      const start = rewind(state, movement);
      const end = eventsFor(movement).reduce(wardFlowReducer, start);
      expect(
        end.rejections.slice(start.rejections.length).map((entry) => entry.reason),
        movement.id,
      ).toEqual([]);
      const replayed = end.movements.find((entry) => entry.id === movement.id)!;
      for (const key of [
        "stage",
        "blocker",
        "referredUnitIds",
        "acceptedUnitId",
        "acceptedAt",
        "referredAt",
        "pullExpiresAt",
      ] as const)
        expect(replayed[key], `${movement.id} ${key}`).toEqual(movement[key]);
      const steps = (entry: Movement) => entry.stageChanges.map(({ at, from, to, by }) => ({ at, from, to, by }));
      expect(steps(replayed), movement.id).toEqual(steps(movement));
      if (movement.transport) {
        // The sample job number is the seed's own (`TR-DN-`); every other booking fact is compared.
        expect({ ...replayed.transport, id: movement.transport.id }, movement.id).toEqual(movement.transport);
      }
      const bedKind = (world: WardFlowState, admissionId: string | undefined) =>
        world.admissions.find((stay) => stay.id === admissionId)?.bedKind;
      expect(bedKind(end, replayed.admissionId), movement.id).toBe(bedKind(state, movement.admissionId));
    }
  });
});

describe("the other days", () => {
  it("makes winter surge the heavier day for both desks", () => {
    const [surge, winter] = [load("emhs-surge"), load("winter-surge")];
    expect(jobsOf(winter).length).toBeGreaterThan(jobsOf(surge).length);
    expect(requestCount(winter)).toBeGreaterThan(requestCount(surge));
  });

  it("leaves the ordinary, EMHS demo, quiet and ED crisis days as they were", () => {
    const ordinary = load("standard");
    // Clinical sitting 26 Dec 2026, Q29n: WF-312 now has one ward asked, so one more request.
    expect([requestCount(ordinary), jobsOf(ordinary).length]).toEqual([9, 13]);
    for (const variant of ["demo", "quiet", "ed-crisis"] as const) {
      const { movements } = demoNetwork(variant);
      expect(movements.filter((movement) => movement.referredUnitIds.length > 0)).toEqual([]);
      expect(movements.filter(isOfficerJob)).toHaveLength(1);
    }
  });
});
