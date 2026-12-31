// A synthetic world with one person on a sending ward, and a runner that proves each step's undo.
import { expect } from "vitest";

import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";
import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

export const NOW = NOW_ANCHOR + 5;
export const SENDER = "scgh-adult-open";
export type TestEvent = WardFlowEvent extends infer Event
  ? Event extends WardFlowEvent
    ? Omit<Event, "now">
    : never
  : never;

/** The state after a save and a reload through the storage check. */
export function reloaded(state: WardFlowState): WardFlowState {
  const copy = JSON.parse(JSON.stringify(state)) as WardFlowState;
  expect(isValidSharedWardFlowState(copy)).toBe(true);
  return copy;
}

/** The records a step may change: beds, stays, journeys and referrals. */
export function records(state: WardFlowState) {
  const { units, admissions, movements, referrals, repatriations } = state;
  return JSON.parse(
    JSON.stringify({ units, admissions, movements, referrals, repatriations }),
    // A bed count's revision only ever goes up, undo included.
    (key, value) => (key === "revision" ? undefined : value),
  );
}

export class World {
  state: WardFlowState = seedWardFlowState();
  now = NOW;

  /** Sends an event that must be accepted, then saves and reloads. */
  send(event: TestEvent): void {
    this.now += 1;
    const next = wardFlowReducer(this.state, { now: this.now, ...event } as WardFlowEvent);
    expect(
      next.rejections.slice(this.state.rejections.length).map((row) => row.reason),
      event.type,
    ).toEqual([]);
    this.state = { ...reloaded(next), rejections: [] };
  }

  /** Sends an event that must be refused and change no record; returns the refusal. */
  refused(event: TestEvent): string {
    const next = wardFlowReducer(this.state, { now: this.now + 1, ...event } as WardFlowEvent);
    expect(next.rejections.length, event.type).toBe(this.state.rejections.length + 1);
    expect(records(next)).toEqual(records(this.state));
    return next.rejections.at(-1)!.reason;
  }

  /** Sends a step, undoes it and finds every record as it was, then sends it again. */
  step(event: TestEvent, undo: (world: World) => TestEvent): void {
    const before = records(this.state);
    this.send(event);
    this.send(undo(this));
    expect(records(this.state), `undo of ${event.type}`).toEqual(before);
    this.send(event);
  }

  movement(id: string) {
    return this.state.movements.find((row) => row.id === id)!;
  }

  stay(id: string) {
    return this.state.admissions.find((row) => row.id === id)!;
  }

  /** The people a ward holds beds for: occupied and pulled stays. */
  held(unitId: string) {
    const rows = this.state.admissions.filter((row) => row.unitId === unitId);
    return {
      occupied: rows.filter((row) => row.state === "occupied").length,
      pulled: rows.filter((row) => row.state === "pulled").length,
    };
  }

  notices(kind?: string) {
    return this.state.notices.filter((notice) => kind === undefined || notice.kind === kind);
  }

  /** One synthetic person, on the sending ward. Returns their ids. */
  admitted(): { patientId: string; admissionId: string } {
    this.send({
      type: "ADD_PATIENT",
      role: "coordinator",
      umrn: "SYN-WARD-JOURNEY-1",
      givenName: "Synthetic",
      familyName: "Journey",
      dateOfBirth: "1980-01-01",
    });
    const patientId = this.state.patients.at(-1)!.id;
    this.send({
      type: "RAISE_REFERRAL",
      role: "ed",
      edId: "jhc-ed",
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
    const movementId = this.state.movements.at(-1)!.id;
    this.send({ type: "REFER_TO_UNITS", role: "coordinator", movementId, unitIds: [SENDER] });
    this.send({ type: "ACCEPT_IN_PRINCIPLE", role: "ward", movementId, unitId: SENDER, actingUnitId: SENDER });
    this.send({ type: "PULL_PATIENT", role: "ward", movementId, unitId: SENDER, actingUnitId: SENDER });
    this.send({ type: "RECORD_TRANSPORT_NEED", role: "coordinator", movementId, needed: false });
    this.send({ type: "PATIENT_ARRIVED", role: "ward", movementId, actingUnitId: SENDER });
    return { patientId, admissionId: this.movement(movementId).admissionId! };
  }
}
