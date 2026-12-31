import { describe, expect, it } from "vitest";

import {
  edWaitEnd,
  headlineFigures,
  reportWeek,
  UNKNOWN_DECLINE_REASON_LABEL,
  weeklyOperationsReport,
  type WeeklyReportInput,
} from "@/components/ward-management/reports/weekly-report";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY, perthMidnight } from "@/components/ward-management/ward-clock";
import { OUT_OF_AREA_BANDS, travelBand } from "@/components/ward-management/ward-distance";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { HOME_REGIONS, type Movement } from "@/components/ward-management/ward-model";
import { occupiedBeds } from "@/components/ward-management/statistics/statistics-occupancy";

// A16-04: the app shows only travel bands someone has checked (none yet). This file tests a
// mechanism that needs bands, so importing this swaps in the tests' own invented table.
import "./helpers/ward-test-travel-bands";

const DAY = MINUTES_PER_DAY;
// Wednesday 7 October 2026: day 0. The last full week is Mon 28 Sep (day -9) to Sun 4 Oct (day -3).
// Perth midnight, not the test machine's local midnight (audit TC2-08: a Sydney zone failed).
const WEDNESDAY = perthMidnight(2026, 9, 7);
const NOW = 10 * 60;

describe("reportWeek", () => {
  it("defaults to the last full Monday-to-Sunday week", () => {
    expect(reportWeek(0, NOW, WEDNESDAY)).toEqual({ offset: 0, start: -9 * DAY, end: -2 * DAY, countedEnd: -2 * DAY });
  });

  it("counts this week only up to now, and steps back whole weeks", () => {
    expect(reportWeek(-1, NOW, WEDNESDAY)).toEqual({ offset: -1, start: -2 * DAY, end: 5 * DAY, countedEnd: NOW });
    expect(reportWeek(2, NOW, WEDNESDAY).start).toBe(-23 * DAY);
  });

  it("treats a Monday as the first day of this week", () => {
    const monday = perthMidnight(2026, 9, 5);
    expect(reportWeek(-1, NOW, monday).start).toBe(0);
    expect(reportWeek(0, NOW, monday).start).toBe(-7 * DAY);
  });
});

function fixture() {
  const state = seedWardFlowState();
  const unit = state.units[0]!;
  const base = state.movements[0]!;
  const admissionBase = state.admissions[0]!;
  const movement = (id: string, patch: Partial<Movement>): Movement => ({
    ...base,
    id: id as Movement["id"],
    stageChanges: [],
    declines: [],
    overrides: [],
    closure: undefined,
    leftDepartmentAt: undefined,
    stage: "placement_requested",
    ...patch,
  });
  const admission = (id: string, patch: Partial<Admission>): Admission => ({
    ...admissionBase,
    id,
    unitId: unit.id,
    state: "occupied",
    leftAt: null,
    expectedDischargeAt: null,
    dischargeDateSetAt: null,
    homeRegion: "Perth Metropolitan",
    ...patch,
  });
  const farRegion = HOME_REGIONS.find((region) => {
    const band = travelBand(region, unit.siteCode);
    return band !== undefined && OUT_OF_AREA_BANDS.includes(band);
  });
  const nearRegion = HOME_REGIONS.find((region) => {
    const band = travelBand(region, unit.siteCode);
    return band !== undefined && !OUT_OF_AREA_BANDS.includes(band);
  });
  return { state, unit, movement, admission, farRegion, nearRegion };
}

function inputOf(f: ReturnType<typeof fixture>, patch: Partial<WeeklyReportInput>): WeeklyReportInput {
  return {
    movements: [],
    referrals: [],
    admissions: [],
    patients: f.state.patients,
    units: [f.unit],
    bedReleases: [],
    leaveBeds: [],
    edAccessTargetMinutes: DAY,
    now: NOW,
    ...patch,
  };
}

describe("weeklyOperationsReport", () => {
  const week = reportWeek(0, NOW, WEDNESDAY);

  it("excludes ward transfers and stops the ED wait at recorded collection", () => {
    const f = fixture();
    const collected = f.movement("WF-collected", {
      openedAt: week.start - 60,
      transport: {
        id: "TR-test",
        provider: "Patient transport service",
        escortRequired: false,
        collectedAt: week.start + 60,
      },
    });
    expect(edWaitEnd(collected, NOW)).toBe(week.start + 60);
    const report = weeklyOperationsReport(
      inputOf(f, {
        movements: [
          collected,
          f.movement("WF-ward", {
            openedAt: week.start - 60,
            sourceAdmissionId: "AD-source",
          }),
        ],
      }),
      week,
    );
    expect(report.edWaits.count).toBe(0);
  });

  it("counts ED waits that passed the target inside the week, and only those", () => {
    const f = fixture();
    const crossedInWeek = f.movement("WF-A", { openedAt: week.start - 6 * 60, leftDepartmentAt: week.start + DAY });
    const stillWaiting = f.movement("WF-B", { openedAt: week.end - 2 * DAY });
    const leftBeforeTarget = f.movement("WF-C", {
      openedAt: week.start + DAY,
      leftDepartmentAt: week.start + DAY + 60,
    });
    const crossesAfterWeek = f.movement("WF-D", { openedAt: week.end - 60 });
    const report = weeklyOperationsReport(
      inputOf(f, { movements: [crossedInWeek, stillWaiting, leftBeforeTarget, crossesAfterWeek] }),
      week,
    );
    expect(report.edWaits.rows.map((row) => row.movement.id)).toEqual(["WF-B", "WF-A"]);
    expect(report.edWaits.count).toBe(2);
    // WF-B is still waiting: counted to the end of the week, not to now.
    expect(report.edWaits.longestMinutes).toBe(2 * DAY);
    expect(report.edWaits.rows[0]?.stillWaiting).toBe(true);
  });

  it("ends an ED wait at the first move or arrival when no departure time was recorded", () => {
    const f = fixture();
    const moved = f.movement("WF-E", {
      openedAt: 0,
      stageChanges: [{ at: 300, from: "pulled", to: "moving", by: "coordinator" }],
    });
    expect(edWaitEnd(moved, NOW)).toBe(300);
    expect(edWaitEnd(f.movement("WF-F", { openedAt: 0 }), NOW)).toBe(NOW);
    // Already moving with no stage-change row: not still waiting, and no end time is invented
    // (the acceptance time is not when they left the department).
    expect(
      edWaitEnd(f.movement("WF-F2", { openedAt: 0, acceptedAt: 90, stage: "moving", stageChanges: [] }), NOW),
    ).toBeNull();
  });

  it("leaves out a wait for someone already moving with no departure recorded, not 'still waiting'", () => {
    const f = fixture();
    const gone = f.movement("WF-G", { openedAt: week.start - 2 * DAY, stage: "moving" });
    expect(edWaitEnd(gone, NOW)).toBeNull();
    const report = weeklyOperationsReport(inputOf(f, { movements: [gone] }), reportWeek(-1, NOW, WEDNESDAY));
    expect(report.edWaits.rows).toEqual([]);
    expect(report.edWaits.count).toBe(0);
  });

  it("adds out-of-area and delayed discharge bed days from stays overlapping the week", () => {
    const f = fixture();
    expect(f.farRegion).toBeDefined();
    const far = f.admission("AD-FAR", { homeRegion: f.farRegion!, arrivedAt: week.start - 10 * DAY });
    const near = f.admission("AD-NEAR", {
      homeRegion: f.nearRegion ?? "Perth Metropolitan",
      arrivedAt: week.start + 2 * DAY,
      expectedDischargeAt: week.start + 4 * DAY,
      leftAt: week.start + 5 * DAY + DAY / 2,
      state: "departed",
    });
    const report = weeklyOperationsReport(inputOf(f, { admissions: [far, near] }), week);
    expect(report.outOfArea).toMatchObject({ bedDays: 7, people: 1, notRecorded: f.nearRegion ? 0 : 1 });
    // R2-39-03: a stay with no reason saved keeps its days under Not recorded.
    expect(report.outOfArea.byReason.filter((row) => row.stays > 0)).toEqual([
      { reason: "Not recorded", bedDays: 7, stays: 1 },
    ]);
    expect(report.delayedDischarge).toEqual({ bedDays: 1.5, people: 1, recordedFrom: null, unmeasuredStays: 0 });
    expect(report.occupancy.occupiedBedDays).toBe(7 + 3.5);
    expect(report.occupancy.averagePercent).toBe(Math.round(((7 + 3.5) / (f.unit.beds * 7)) * 100));
    expect(report.occupancy.now).toEqual(occupiedBeds([f.unit], [far, near], [], []));
  });

  it("says out of area is not recorded, never 0, when nobody's travel time is recorded (R2-40-04)", () => {
    const f = fixture();
    const unknown = f.admission("AD-UNKNOWN", { homeRegion: null, arrivedAt: week.start - DAY });
    const far = f.admission("AD-FAR", { homeRegion: f.farRegion!, arrivedAt: week.start - 10 * DAY });
    const none = weeklyOperationsReport(inputOf(f, { admissions: [unknown] }), week);
    expect(none.outOfArea).toMatchObject({ bedDays: null, people: 0, notRecorded: 1 });
    expect(headlineFigures(none, week).outOfAreaDays).toBe("not recorded");
    const some = weeklyOperationsReport(inputOf(f, { admissions: [unknown, far] }), week);
    expect(some.outOfArea).toMatchObject({ bedDays: 7, people: 1, notRecorded: 1 });
    expect(weeklyOperationsReport(inputOf(f, { admissions: [] }), week).outOfArea.bedDays).toBe(0);
  });

  it("counts a transferred person once in out-of-area and delayed-discharge people totals", () => {
    const f = fixture();
    expect(f.farRegion).toBeDefined();
    const person = f.state.patients[0]!.id;
    const first = f.admission("AD-T1", {
      patientId: person,
      homeRegion: f.farRegion!,
      arrivedAt: week.start,
      leftAt: week.start + 2 * DAY,
      state: "departed",
      expectedDischargeAt: week.start - DAY,
    });
    const second = f.admission("AD-T2", {
      patientId: person,
      homeRegion: f.farRegion!,
      arrivedAt: week.start + 2 * DAY,
      leftAt: null,
      state: "occupied",
      expectedDischargeAt: week.start - DAY,
    });
    const report = weeklyOperationsReport(inputOf(f, { admissions: [first, second] }), week);
    expect(report.outOfArea.people).toBe(1);
    expect(report.delayedDischarge.people).toBe(1);
    expect(report.outOfArea.bedDays).toBe(7);
  });

  it("counts people, not stays: one person with two out-of-area stays is one person", () => {
    const f = fixture();
    const first = f.admission("AD-ONE", {
      homeRegion: f.farRegion!,
      arrivedAt: week.start,
      leftAt: week.start + DAY,
      state: "departed",
    });
    const second = f.admission("AD-TWO", { homeRegion: f.farRegion!, arrivedAt: week.start + 3 * DAY });
    expect(weeklyOperationsReport(inputOf(f, { admissions: [first, second] }), week).outOfArea.people).toBe(1);
    // Without the people list nothing can be joined, so each stay stands alone.
    expect(
      weeklyOperationsReport(inputOf(f, { admissions: [first, second], patients: [] }), week).outOfArea.people,
    ).toBe(2);
  });

  it("measures a delay only from when the current expected date was set", () => {
    const f = fixture();
    const stay = f.admission("AD-LATE", {
      arrivedAt: week.start - 5 * DAY,
      expectedDischargeAt: week.start - DAY,
      dischargeDateSetAt: week.start + 5 * DAY,
    });
    // Set on day five of the week, against a date already past: only the last two days count, and
    // the report says the week is only counted from then (audit stats-11), rather than a bare figure.
    expect(weeklyOperationsReport(inputOf(f, { admissions: [stay] }), week).delayedDischarge).toEqual({
      bedDays: 2,
      people: 1,
      recordedFrom: week.start + 5 * DAY,
      unmeasuredStays: 0,
    });
    // Set after the week ended: that week is not measured against it at all, and says so rather
    // than reading as a real nought.
    const later = { ...stay, dischargeDateSetAt: week.end + DAY };
    expect(weeklyOperationsReport(inputOf(f, { admissions: [later] }), week).delayedDischarge).toEqual({
      bedDays: 0,
      people: 0,
      recordedFrom: week.end + DAY,
      unmeasuredStays: 1,
    });
    // Set before the week began: the week is fully measured.
    const earlier = { ...stay, dischargeDateSetAt: week.start - DAY };
    expect(weeklyOperationsReport(inputOf(f, { admissions: [earlier] }), week).delayedDischarge.recordedFrom).toBe(
      null,
    );
    // A date set after the week on another stay does not hide the stays that were measured, and a
    // future expected date set later does not count at all.
    const notYetDue = {
      ...stay,
      id: "AD-FUTURE",
      expectedDischargeAt: week.end + 3 * DAY,
      dischargeDateSetAt: week.end + DAY,
    };
    expect(
      weeklyOperationsReport(inputOf(f, { admissions: [earlier, later, notYetDue] }), week).delayedDischarge
        .recordedFrom,
    ).toBe(null);
    // ...but the stay left out is counted, so the screen can say the figure is incomplete.
    expect(
      weeklyOperationsReport(inputOf(f, { admissions: [earlier, later, notYetDue] }), week).delayedDischarge
        .unmeasuredStays,
    ).toBe(1);
  });

  it("counts an over-target wait only in the week its target crossing falls in", () => {
    const f = fixture();
    // Crossed the target the week before and is still waiting: counted then, not again now.
    const crossedEarlier = f.movement("WF-EARLY", { openedAt: week.start - 3 * DAY });
    // Crosses the target inside the week.
    const crossedNow = f.movement("WF-NOW", { openedAt: week.start });
    const report = weeklyOperationsReport(inputOf(f, { movements: [crossedEarlier, crossedNow] }), week);
    expect(report.edWaits.rows.map((row) => row.movement.id)).toEqual(["WF-NOW"]);
    expect(report.edWaits.count).toBe(1);
    const earlier = weeklyOperationsReport(
      inputOf(f, { movements: [crossedEarlier, crossedNow] }),
      reportWeek(1, NOW, WEDNESDAY),
    );
    expect(earlier.edWaits.rows.map((row) => row.movement.id)).toEqual(["WF-EARLY"]);
  });

  it("counts declines and overrides by reason inside the week only", () => {
    const f = fixture();
    const reason = "Clinical urgency outweighs the mismatch" as const;
    const movement = f.movement("WF-G", {
      openedAt: week.start,
      declines: [
        { unitId: f.unit.id, at: week.start + 60, reason: "no_suitable_bed" },
        { unitId: f.unit.id, at: week.start + 120, reason: "no_suitable_bed" },
        { unitId: f.unit.id, at: week.end + 60, reason: "sex_designation_unavailable" },
      ],
      overrides: [
        { at: week.start + 30, by: "coordinator", reason, unitIds: [f.unit.id] },
        { at: week.start - 30, by: "coordinator", reason, unitIds: [f.unit.id] },
      ],
    });
    const report = weeklyOperationsReport(inputOf(f, { movements: [movement] }), week);
    expect(report.declines.placement).toBe(2);
    expect(report.declines.byReason).toEqual([{ reason: "No suitable bed", count: 2 }]);
    expect(report.overrides).toEqual({ placement: 1, referral: 0, byReason: [{ reason, count: 1 }] });
  });

  it("counts a placement decline with an unknown reason as other/unknown instead of throwing", () => {
    const f = fixture();
    const movement = f.movement("WF-U", {
      openedAt: week.start,
      declines: [
        { unitId: f.unit.id, at: week.start + 60, reason: "no_suitable_bed" },
        { unitId: f.unit.id, at: week.start + 90, reason: "retired_reason" as Movement["declines"][number]["reason"] },
      ],
    });
    const report = weeklyOperationsReport(inputOf(f, { movements: [movement] }), week);
    expect(report.declines.placement).toBe(2);
    expect(report.declines.byReason).toEqual(
      expect.arrayContaining([
        { reason: "No suitable bed", count: 1 },
        { reason: UNKNOWN_DECLINE_REASON_LABEL, count: 1 },
      ]),
    );
    expect(report.declines.byReason).toHaveLength(2);
  });

  it("runs over the whole seeded world without throwing, with no negative figure", () => {
    const state = seedWardFlowState();
    const report = weeklyOperationsReport(
      {
        movements: state.movements,
        referrals: state.referrals,
        admissions: state.admissions,
        patients: state.patients,
        units: state.units,
        bedReleases: state.bedReleases,
        leaveBeds: state.leaveBeds,
        edAccessTargetMinutes: state.configuration.edAccessTargetMinutes,
        now: NOW,
      },
      reportWeek(-1, NOW, WEDNESDAY),
    );
    for (const value of [
      report.edWaits.count,
      report.outOfArea.bedDays,
      report.delayedDischarge.bedDays,
      report.declines.placement,
      report.occupancy.occupiedBedDays,
    ]) {
      expect(value).toBeGreaterThanOrEqual(0);
    }
    expect(report.occupancy.averagePercent).not.toBeNull();
  });
});

describe("referral pressure and last week (D-331)", () => {
  const week = reportWeek(0, NOW, WEDNESDAY);

  it("counts wait-listed referrals in the week, people on wait lists now, and acceptance to bed", () => {
    const f = fixture();
    const waited = f.movement("WF-W1", {
      referralAnswerHistory: [
        { unitId: f.unit.id, at: week.start + 30, answer: "waitlisted" },
        { unitId: "other", at: week.start + 60, answer: "waitlisted" },
      ],
      waitlistedUnitIds: [f.unit.id],
    });
    const earlier = f.movement("WF-W2", {
      referralAnswerHistory: [{ unitId: f.unit.id, at: week.start - 30, answer: "waitlisted" }],
    });
    // A wait list answer that a withdrawal later ended is history, not a place on a wait list now.
    const withdrawn = f.movement("WF-W3", {
      referralAnswerHistory: [{ unitId: f.unit.id, at: week.start + 40, answer: "waitlisted" }],
      waitlistedUnitIds: [f.unit.id],
      withdrawnReferrals: [{ unitId: f.unit.id, at: week.start + 90, reason: "another_unit_accepted" }],
    });
    const accepted = (id: string, at: number) => f.movement(id, { acceptedAt: at, acceptedUnitId: f.unit.id });
    const a1 = accepted("WF-A1", week.start + 100);
    const a2 = accepted("WF-A2", week.start + 200);
    const a3 = accepted("WF-A3", week.start + 300); // never reached a bed
    const report = weeklyOperationsReport(
      inputOf(f, {
        movements: [waited, earlier, withdrawn, a1, a2, a3],
        admissions: [
          f.admission("ADM-1", { movementId: a1.id, arrivedAt: week.start + 160 }),
          f.admission("ADM-2", { movementId: a2.id, arrivedAt: week.start + 500 }),
        ],
      }),
      week,
    );
    expect(report.referralPressure.waitedForBed).toBe(2);
    expect(report.referralPressure.onWaitListsNow).toBe(1);
    expect(report.referralPressure.acceptedToBed).toEqual({ medianMinutes: 180, arrived: 2 });
    const none = weeklyOperationsReport(inputOf(f, {}), week);
    expect(none.referralPressure).toEqual({
      waitedForBed: 0,
      onWaitListsNow: 0,
      acceptedToBed: { medianMinutes: null, arrived: 0 },
    });
  });

  it("derives last week with the same rules, the delayed figure unknown when its dates came later", () => {
    const f = fixture();
    const before = reportWeek(1, NOW, WEDNESDAY);
    expect(before.end).toBe(week.start);
    const report = weeklyOperationsReport(inputOf(f, {}), before);
    expect(headlineFigures(report, before)).toEqual({
      edWaits: 0,
      outOfAreaDays: 0,
      delayedDays: 0,
      occupancy: "0%",
      declined: 0,
    });
    expect(
      headlineFigures({ ...report, delayedDischarge: { ...report.delayedDischarge, recordedFrom: before.end } }, before)
        .delayedDays,
    ).toBe("—");
  });
});
