// D-701 (R2-26-1): a planned admission may say its day, time or stay is not known yet. The gap is
// kept as a gap: never late by a guess, never in a forecast it cannot be placed in, always counted
// among the bookings left out.
import { describe, expect, it } from "vitest";

import { bedsForecast, horizonsNotTimedNote } from "@/components/ward-management/capacity/beds-forecast";
import { expectedOccupancy } from "@/components/ward-management/capacity/expected-occupancy";
import { plannedAdmissionAgenda, plannedAdmissionDays } from "@/components/ward-management/capacity/planned-admissions";
import { forecastByKind } from "@/components/ward-management/forecast/forecast-by-kind";
import {
  plannedAdmissionIsOverdue,
  plannedArrivalText,
  type PlannedAdmission,
} from "@/components/ward-management/ward-admissions";
import { dayOf, MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { commandFieldSchemas } from "../backend/ward-flow/command-field-schemas";

const NOW = NOW_ANCHOR;
const UNIT = "fre-adult-open";
const TODAY = dayOf(NOW) * MINUTES_PER_DAY;
type Booking = Extract<WardFlowEvent, { type: "BOOK_PLANNED_ADMISSION" }>;

function booking(overrides: Partial<Booking>): Booking {
  return {
    type: "BOOK_PLANNED_ADMISSION",
    role: "coordinator",
    now: NOW,
    initials: "AB",
    sex: "Female",
    reason: "respite",
    unitId: UNIT,
    expectedArrivalAt: null,
    expectedStayDays: null,
    legalStatus: "Voluntary",
    ageBand: "Adult",
    ...overrides,
  };
}
const book = (state: WardFlowState, overrides: Partial<Booking> = {}) => wardFlowReducer(state, booking(overrides));
const newest = (state: WardFlowState): PlannedAdmission => state.plannedAdmissions.at(-1)!;
const forecast = (state: WardFlowState) =>
  bedsForecast(state.units, state.bedReleases, state.admissions, state.movements, NOW, state.plannedAdmissions);

describe("a booking whose day, time or stay is not known yet", () => {
  it("is kept as a gap, survives storage and passes the shared command check", () => {
    const state = book(seedWardFlowState());
    expect(state.rejections).toEqual([]);
    expect(newest(state)).toMatchObject({ expectedArrivalAt: null, expectedStayDays: null });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
    expect(commandFieldSchemas.BOOK_PLANNED_ADMISSION.safeParse(booking({})).success).toBe(true);
    expect(
      commandFieldSchemas.BOOK_PLANNED_ADMISSION.safeParse(booking({ expectedArrivalAt: undefined })).success,
    ).toBe(false);
  });

  it("keeps only the day when the time is not known, whatever clock time was sent", () => {
    const state = book(seedWardFlowState(), { expectedArrivalAt: TODAY + 9 * 60, arrivalTimeNotKnown: true });
    expect(newest(state)).toMatchObject({ expectedArrivalAt: TODAY, arrivalTimeNotKnown: true });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
    expect(plannedArrivalText(newest(state), NOW)).toBe("today, time not known yet");
  });

  it("refuses a day already past, and a time marked not known with no day", () => {
    expect(
      book(seedWardFlowState(), { expectedArrivalAt: TODAY - 1, arrivalTimeNotKnown: true }).rejections.at(-1)?.reason,
    ).toMatch(/must not be in the past/u);
    expect(book(seedWardFlowState(), { arrivalTimeNotKnown: true }).rejections.at(-1)?.reason).toMatch(/needs a day/u);
  });

  it("is late only once its whole day has passed, and never with no day", () => {
    const dayOnly = newest(book(seedWardFlowState(), { expectedArrivalAt: TODAY, arrivalTimeNotKnown: true }));
    expect(plannedAdmissionIsOverdue(dayOnly, TODAY + MINUTES_PER_DAY - 1)).toBe(false);
    expect(plannedAdmissionIsOverdue(dayOnly, TODAY + MINUTES_PER_DAY)).toBe(true);
    const noDay = newest(book(seedWardFlowState()));
    expect(plannedAdmissionIsOverdue(noDay, NOW + 30 * MINUTES_PER_DAY)).toBe(false);
  });

  it("takes no bed in any forecast, and every forecast says it is left out", () => {
    const seed = seedWardFlowState();
    const state = book(seed);
    const [before, after] = [forecast(seed), forecast(state)];
    after.horizons.forEach((horizon, index) => {
      expect(horizon).toEqual({ ...before.horizons[index]!, notTimed: [newest(state).id] });
    });
    expect(horizonsNotTimedNote(after.horizons)).toBe(
      "1 booked admission is left out: its arrival day or time is not known yet.",
    );
    const kinds = forecastByKind(
      state.units,
      state.bedReleases,
      state.admissions,
      state.movements,
      NOW,
      1,
      state.plannedAdmissions,
    );
    expect(kinds.notTimed).toBe(1);
    const occupancy = expectedOccupancy(state.units, state.bedReleases, state.admissions, NOW, state.plannedAdmissions);
    expect(occupancy.total.notTimed).toBe(1);
    expect(occupancy.rows.find((row) => row.unitId === UNIT)?.notTimed).toBe(1);
  });

  it("counts a day with no time only in the windows that hold the whole day", () => {
    const state = book(seedWardFlowState(), {
      expectedArrivalAt: TODAY + MINUTES_PER_DAY,
      arrivalTimeNotKnown: true,
    });
    const { id } = newest(state);
    const [day, twoDays] = forecast(state).horizons;
    const [seedDay, seedTwoDays] = forecast(seedWardFlowState()).horizons;
    expect(day!.notTimed).toEqual([id]);
    expect(day!.plannedAdmissions).toBe(seedDay!.plannedAdmissions);
    expect(twoDays!.notTimed).toEqual([]);
    expect(twoDays!.plannedAdmissions).toBe(seedTwoDays!.plannedAdmissions + 1);
  });

  it("is listed last with no day, and sits on its own day once one is known", () => {
    const state = book(seedWardFlowState());
    expect(plannedAdmissionAgenda(state.plannedAdmissions).at(-1)?.id).toBe(newest(state).id);
    const total = (planned: readonly PlannedAdmission[]) =>
      plannedAdmissionDays(planned, state.units, NOW).reduce((sum, day) => sum + day.total, 0);
    expect(total(state.plannedAdmissions)).toBe(total(state.plannedAdmissions.slice(0, -1)));
  });

  it("drops the not-known mark when a change records the time", () => {
    const state = book(seedWardFlowState(), { expectedArrivalAt: TODAY, arrivalTimeNotKnown: true });
    const at = NOW + 60;
    const changed = wardFlowReducer(state, {
      type: "CHANGE_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: newest(state).id,
      reason: "respite",
      unitId: UNIT,
      expectedArrivalAt: at,
      expectedStayDays: 5,
      legalStatus: "Voluntary",
    });
    expect(newest(changed)).toMatchObject({ expectedArrivalAt: at, expectedStayDays: 5 });
    expect(newest(changed)).not.toHaveProperty("arrivalTimeNotKnown");
  });
});
