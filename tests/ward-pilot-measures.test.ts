import { describe, expect, it } from "vitest";

import { per100, pilotMeasures, summariseDurations } from "@/components/ward-management/reports/pilot-measures";
import type { ReportWeek } from "@/components/ward-management/reports/weekly-report";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";

const DAY = 24 * 60;
const WEEK: ReportWeek = { offset: 0, start: 0, end: 7 * DAY, countedEnd: 7 * DAY };
const NOW = 8 * DAY;
const HOLD = 240;

function fixture() {
  const state = seedWardFlowState();
  const base = state.movements[0]!;
  const movement = (id: string, patch: Partial<Movement>): Movement => ({
    ...base,
    id: id as Movement["id"],
    patientId: undefined,
    referralId: undefined,
    stage: "placement_requested",
    stageChanges: [],
    declines: [],
    overrides: [],
    unwinds: [],
    referredUnitIds: [],
    waitlistedUnitIds: undefined,
    acceptedUnitId: undefined,
    heldBedNumber: undefined,
    referredAt: undefined,
    acceptedAt: undefined,
    pullExpiresAt: undefined,
    leftDepartmentAt: undefined,
    arrivalDetails: undefined,
    transport: undefined,
    closure: undefined,
    ...patch,
  });
  const run = (movements: Movement[], rollups: Record<string, { confirmedAt: number }> = {}) =>
    pilotMeasures(
      {
        movements,
        referrals: [],
        patients: state.patients,
        now: NOW,
        pullHoldMinutes: HOLD,
        units: ["U1", "U2", "U3"].map((id) => ({ id })),
        morningRollupConfirmations: rollups,
        morningRollupDeadlineMinutes: 570,
      },
      WEEK,
    );
  return { state, movement, run };
}

/** A journey that went the whole way: raised, asked, accepted, held, left, arrived. */
function fullJourney(f: ReturnType<typeof fixture>, id: string, start: number, heldAfter: number): Movement {
  return f.movement(id, {
    openedAt: start,
    referredAt: start + 30,
    acceptedAt: start + 90,
    stage: "arrived",
    stageChanges: [
      { at: start + heldAfter, to: "pulled", by: "ward" },
      { at: start + heldAfter + 60, to: "moving", by: "officer" },
      { at: start + heldAfter + 120, to: "arrived", by: "ward" },
    ],
  });
}

describe("summariseDurations", () => {
  it("publishes no typical time below the sample floor, but keeps the sample", () => {
    expect(summariseDurations([10, 20, 30], 7)).toEqual({
      median: undefined,
      p90: undefined,
      sampleSize: 3,
      population: 7,
    });
  });

  it("gives the median and the nearest-rank 90th percentile at the floor and above", () => {
    expect(summariseDurations([50, 10, 40, 20, 30], 5)).toEqual({ median: 30, p90: 50, sampleSize: 5, population: 5 });
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(summariseDurations(ten, 10)).toMatchObject({ median: 6, p90: 9 });
  });
});

describe("pilotMeasures", () => {
  it("times request to bed held for beds first held in the week", () => {
    const f = fixture();
    const journeys = [100, 200, 300, 400, 500].map((heldAfter, index) =>
      fullJourney(f, `MV-${index}`, DAY + index * 600, heldAfter),
    );
    const measures = f.run(journeys);
    expect(measures.requestToBedHeld).toMatchObject({ median: 300, p90: 500, sampleSize: 5, population: 5 });
    expect(measures.steps.find((step) => step.id === "ask")?.summary).toMatchObject({ median: 30, sampleSize: 5 });
    expect(measures.steps.find((step) => step.id === "travel")?.summary).toMatchObject({ median: 60 });
    expect(measures.completeness).toEqual({ arrivals: 5, complete: 5 });
  });

  it("A35: measure 1 times request to arrival for arrivals in the week", () => {
    const f = fixture();
    const journeys = [100, 200, 300, 400, 500].map((heldAfter, index) =>
      fullJourney(f, `MV-${index}`, DAY + index * 600, heldAfter),
    );
    // Each arrives 120 minutes after its bed was pulled.
    expect(f.run(journeys).requestToArrival).toMatchObject({ median: 420, p90: 620, sampleSize: 5, population: 5 });
  });

  it("A35: measure 3 counts today's bed figures confirmed by the roll-up time", () => {
    const f = fixture();
    // Read from the morning roll-up confirmation, which a later capacity refresh does not move.
    const measures = f.run([], {
      U1: { confirmedAt: NOW + 500 },
      U2: { confirmedAt: NOW + 600 },
      U3: { confirmedAt: NOW - 100 },
      "U-other": { confirmedAt: NOW + 500 },
    });
    expect(measures.bedFigures).toEqual({ wards: 3, confirmedToday: 2, onTime: 1, deadlineMinutes: 570 });
  });

  it("leaves out a hold made before the week, and says a thin sample is thin", () => {
    const f = fixture();
    const measures = f.run([fullJourney(f, "MV-early", -DAY, 60), fullJourney(f, "MV-in", DAY, 60)]);
    expect(measures.requestToBedHeld).toEqual({ median: undefined, p90: undefined, sampleSize: 1, population: 1 });
  });

  it("counts a request with no ward asked inside the window, but not one whose window is still open", () => {
    const f = fixture();
    const window = CLINICAL_VALUES.missedRequestWindow.value;
    const measures = f.run([
      f.movement("MV-asked", { openedAt: DAY, referredAt: DAY + window - 1 }),
      f.movement("MV-late", { openedAt: DAY, referredAt: DAY + window + 1 }),
      f.movement("MV-never", { openedAt: DAY }),
      f.movement("MV-too-soon", { openedAt: WEEK.countedEnd - 10 }),
    ]);
    expect(measures.requests).toMatchObject({ raised: 4, noWardAsked: 2, windowMinutes: window });
  });

  it("counts a second open request for the same recorded person, and not a later one after the first closed", () => {
    const f = fixture();
    const personId = f.state.patients[0]!.id;
    const measures = f.run([
      f.movement("MV-first", { openedAt: DAY, patientId: personId }),
      f.movement("MV-second", { openedAt: DAY + 60, patientId: personId }),
      f.movement("MV-other", { openedAt: DAY + 60, patientId: f.state.patients[1]!.id }),
    ]);
    expect(measures.requests.duplicates).toBe(1);

    // Raised in the same minute: only the second (by id) is the duplicate, not both.
    const sameMinute = f.run([
      f.movement("MV-a", { openedAt: DAY, patientId: personId }),
      f.movement("MV-b", { openedAt: DAY, patientId: personId }),
    ]);
    expect(sameMinute.requests.duplicates).toBe(1);

    const closed = f.run([
      f.movement("MV-first", {
        openedAt: DAY,
        patientId: personId,
        closure: { at: DAY + 30, outcome: "did_not_proceed", reason: "no_longer_required" } as Movement["closure"],
      }),
      f.movement("MV-second", { openedAt: DAY + 60, patientId: personId }),
    ]);
    expect(closed.requests.duplicates).toBe(0);
  });

  it("counts each hold on its own, the ones that ran out before the person left, and holds given back", () => {
    const f = fixture();
    const held = (id: string, leftAfter: number | undefined) =>
      f.movement(id, {
        openedAt: DAY,
        stageChanges: [
          { at: DAY + 100, to: "pulled", by: "ward" },
          ...(leftAfter === undefined ? [] : [{ at: DAY + 100 + leftAfter, to: "moving" as const, by: "officer" }]),
        ],
      });
    // Held, given back inside the hold, then held again and left late: two holds, one ran out.
    const heldTwice = f.movement("MV-twice", {
      openedAt: DAY,
      stageChanges: [
        { at: DAY + 100, to: "pulled", by: "ward" },
        { at: DAY + 160, to: "accepted_awaiting_bed", by: "coordinator" },
        { at: DAY + 400, to: "pulled", by: "ward" },
        { at: DAY + 400 + HOLD + 1, to: "moving", by: "officer" },
      ],
      unwinds: [{ at: DAY + 160, kind: "pull_released", by: "coordinator", reason: "patient_no_longer_coming" }],
    });
    // Arrival sorted inside the hold stops the countdown, even though the person left later.
    const sorted = f.movement("MV-sorted", {
      openedAt: DAY,
      stageChanges: [
        { at: DAY + 100, to: "pulled", by: "ward" },
        { at: DAY + 100 + HOLD + 60, to: "moving", by: "officer" },
      ],
      arrivalDetails: { mode: "ambulance", estimatedArrivalAt: DAY + 300, recordedAt: DAY + 150, recordedBy: "ward" },
    } as Partial<Movement>);
    const measures = f.run([
      held("MV-ok", 60),
      held("MV-late", HOLD + 60),
      held("MV-waiting", undefined),
      heldTwice,
      sorted,
    ]);
    expect(measures.holds).toEqual({ held: 6, ranOut: 3, givenBack: 1 });
  });

  it("REG-299: an extended pull runs out at its own limit, and trouble still going is counted now", () => {
    const f = fixture();
    const extended = f.movement("MV-extended", {
      openedAt: DAY,
      stageChanges: [
        { at: DAY + 100, to: "pulled", by: "ward" },
        { at: DAY + 100 + HOLD + 30, to: "moving", by: "officer" },
      ],
      pullExtensions: [{ at: DAY + 150, by: "ward", minutes: 60 }],
    });
    expect(f.run([extended]).holds).toEqual({ held: 1, ranOut: 0, givenBack: 0 });
    // Pulled before this week and still held past its limit: nought for the week, one now.
    const expired = f.movement("MV-expired", {
      openedAt: -DAY,
      stage: "pulled",
      stageChanges: [{ at: -100, to: "pulled", by: "ward" }],
      pullExpiresAt: -100 + HOLD,
    });
    const measures = f.run([expired]);
    expect(measures.holds.ranOut).toBe(0);
    expect(measures.now.pullsExpired).toBe(1);
  });

  it("counts a release only against holds made in the week, and a hold run out only by the week's end", () => {
    const f = fixture();
    // Held last week and given back this week: neither a hold of this week nor one of its returns.
    const lastWeek = f.movement("MV-last-week", {
      openedAt: -DAY,
      stageChanges: [{ at: -100, to: "pulled", by: "ward" }],
      unwinds: [{ at: DAY, kind: "pull_released", by: "coordinator", reason: "patient_no_longer_coming" }],
    });
    // Held just before the week ends; it runs out and stops in the next week.
    const lateInWeek = f.movement("MV-late-in-week", {
      openedAt: 7 * DAY - 200,
      stageChanges: [
        { at: 7 * DAY - 10, to: "pulled", by: "ward" },
        { at: 7 * DAY + HOLD + 60, to: "moving", by: "officer" },
      ],
    });
    const measures = f.run([lastWeek, lateInWeek]);
    expect(measures.holds).toEqual({ held: 1, ranOut: 0, givenBack: 0 });
  });

  it("measures transport lateness against the estimate and counts cancellations", () => {
    const f = fixture();
    const grace = CLINICAL_VALUES.lateArrivalGrace.value;
    const job = (patch: Partial<NonNullable<Movement["transport"]>>) =>
      ({ id: "TJ", provider: "St John Ambulance", escortRequired: false, ...patch }) as NonNullable<
        Movement["transport"]
      >;
    const measures = f.run([
      f.movement("MV-on-time", {
        openedAt: DAY,
        transport: job({ estimatedAt: DAY + 60, collectedAt: DAY + 60 + grace }),
      }),
      f.movement("MV-late", {
        openedAt: DAY,
        transport: job({ estimatedAt: DAY + 60, collectedAt: DAY + 61 + grace }),
      }),
      f.movement("MV-cancelled", {
        openedAt: DAY,
        transport: job({ cancelledAt: DAY + 30 }),
        unwinds: [{ at: DAY + 30, kind: "transport_cancelled", by: "ward", reason: "not_needed", transportId: "TJ" }],
      }),
      // Cancelled and replaced: the first job survives only in the audit trail.
      f.movement("MV-replaced", {
        openedAt: DAY,
        transport: { ...job({}), id: "TJ-2" },
        unwinds: [{ at: DAY + 40, kind: "transport_cancelled", by: "ward", reason: "not_needed", transportId: "TJ-1" }],
      }),
    ]);
    expect(measures.transport).toMatchObject({ collections: 2, lateCollections: 1, cancelled: 2 });
  });

  it("counts legal-form-travelling exceptions recorded in the week (A12)", () => {
    const f = fixture();
    const job = (exceptions: NonNullable<Movement["transport"]>["exceptions"]) =>
      ({ id: "TJ", provider: "Ambulance (St John)", escortRequired: false, exceptions }) as NonNullable<
        Movement["transport"]
      >;
    const record = (
      at: number,
      gaps: ("legal_status_differs" | "transport_order_missing" | "fit_to_travel_missing")[],
    ) => ({
      at,
      by: "ward" as const,
      step: "collected" as const,
      gaps,
      reason: "paper_sighted" as const,
    });
    const measures = f.run([
      f.movement("MV-legal", { openedAt: DAY, transport: job([record(DAY + 5, ["legal_status_differs"])]) }),
      f.movement("MV-order", {
        openedAt: DAY,
        transport: job([record(DAY + 6, ["transport_order_missing", "fit_to_travel_missing"])]),
      }),
      // Fit to travel alone is not a legal-form exception.
      f.movement("MV-fit", { openedAt: DAY, transport: job([record(DAY + 7, ["fit_to_travel_missing"])]) }),
      // Recorded outside the week.
      f.movement("MV-old", { openedAt: DAY, transport: job([record(-DAY, ["legal_status_differs"])]) }),
    ]);
    expect(measures.transport.legalFormExceptions).toBe(2);
  });

  it("gives a rate per 100 only with something to divide by", () => {
    expect(per100(1, 3)).toBe(33);
    expect(per100(0, 0)).toBeUndefined();
  });
});
