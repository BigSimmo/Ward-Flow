// R2-39-03 (Josh, 26 Dec 2026): why someone is out of area, one of four reasons, and the weekly split by it.
// Tests only: the app shows no unchecked travel time, so no stay is out of area without these bands.
import "./helpers/ward-test-travel-bands";
import { describe, expect, it } from "vitest";

import { stayIsOutOfArea } from "@/components/ward-management/out-of-area/out-of-area-reason";
import { reportWeek, weeklyOperationsReport } from "@/components/ward-management/reports/weekly-report";
import { OUT_OF_AREA_REASONS } from "@/components/ward-management/ward-clinical-reasons";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
const away = seed.admissions.filter((stay) => stay.state === "occupied" && stayIsOutOfArea(stay, seed.units));
const near = seed.admissions.find((stay) => stay.state === "occupied" && !stayIsOutOfArea(stay, seed.units))!;

function record(state: WardFlowState, admissionId: string, reason: string, role: WardFlowRole = "coordinator") {
  return wardFlowReducer(state, {
    type: "RECORD_OUT_OF_AREA_REASON",
    role,
    now: NOW_ANCHOR,
    admissionId,
    reason: reason as (typeof OUT_OF_AREA_REASONS)[number],
  });
}
const reasonOn = (state: WardFlowState, id: string) => state.admissions.find((stay) => stay.id === id)?.outOfAreaReason;

describe("R2-39-03: why someone is out of area", () => {
  it("offers Josh's four reasons to the coordinator alone", () => {
    expect(OUT_OF_AREA_REASONS).toEqual([
      "No local bed",
      "Needed a specialist unit",
      "Person or family chose it",
      "Not recorded",
    ]);
    expect(EVENT_ROLE.RECORD_OUT_OF_AREA_REASON).toEqual(["coordinator"]);
  });

  it("records the reason, time and desk, lets it be changed, and saves and loads", () => {
    const id = away[0]!.id;
    const once = record(seed, id, "No local bed");
    expect(reasonOn(once, id)).toEqual({ reason: "No local bed", at: NOW_ANCHOR, by: "coordinator" });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(once)))).toBe(true);
    const typed = structuredClone(once);
    (reasonOn(typed, id) as { reason: string }).reason = "typed words";
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(typed)))).toBe(false);
    expect(reasonOn(record(once, id, "Person or family chose it"), id)?.reason).toBe("Person or family chose it");
  });

  it("refuses an unlisted reason, a repeat, a local stay and any other desk", () => {
    const id = away[0]!.id;
    expect(reasonOn(record(seed, id, "Typed by hand"), id)).toBeUndefined();
    expect(reasonOn(record(seed, id, "Not recorded"), id)).toBeUndefined();
    expect(reasonOn(record(seed, id, "No local bed", "ward"), id)).toBeUndefined();
    expect(reasonOn(record(seed, near.id, "No local bed"), near.id)).toBeUndefined();
  });

  it("splits the week's out of area days by reason, unanswered stays under Not recorded", () => {
    const report = (state: WardFlowState) =>
      weeklyOperationsReport(
        { ...state, now: NOW_ANCHOR, edAccessTargetMinutes: 1440 },
        reportWeek(-1, NOW_ANCHOR, new Date("2026-10-24T00:00:00.000Z")),
      ).outOfArea;
    const before = report(seed);
    expect(before.bedDays).toBeGreaterThan(0);
    expect(before.byReason.map((row) => row.reason)).toEqual([...OUT_OF_AREA_REASONS]);
    expect(before.byReason.filter((row) => row.stays > 0).map((row) => row.reason)).toEqual(["Not recorded"]);
    const after = report(record(seed, away[0]!.id, "No local bed"));
    expect(after.bedDays).toBe(before.bedDays);
    expect(after.byReason[0]).toMatchObject({ reason: "No local bed", stays: 1 });
    expect(after.byReason[3]!.stays).toBe(before.byReason[3]!.stays - 1);
  });
});
