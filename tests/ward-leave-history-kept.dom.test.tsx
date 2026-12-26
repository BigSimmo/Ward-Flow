// P-522, P-296, R2-15-03 and the leave part of R2-37-4 (26 Dec 2026): one "On leave" figure that leaves
// out people absent without leave, and a leave that stays readable once it has ended. Synthetic seed only.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { networkWardRows } from "@/components/ward-management/capacity/capacity-derivations";
import { notYetCounted } from "@/components/ward-management/forecast/forecast-levers";
import { leaveTrackerRows } from "@/components/ward-management/leave/leave-tracker";
import { PatientHistoryTab } from "@/components/ward-management/patients/patient-history-tab";
import type { PatientNowRecord } from "@/components/ward-management/patients/patient-now-records";
import { recentStayEvents } from "@/components/ward-management/patients/patient-now-ward-recent";
import { downtimePack } from "@/components/ward-management/reports/downtime-pack";
import { patientChronology } from "@/components/ward-management/reports/patient-chronology";
import { bedMapCells } from "@/components/ward-management/statistics/statistics-bed-map";
import { journeyStages } from "@/components/ward-management/statistics/statistics-journey-view";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { capacityBreakdown } from "@/components/ward-management/ward-bed-availability";
import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { shiftInstants } from "@/components/ward-management/ward-reanchor";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const DAY_ZERO = perthMidnight(2026, 9, 7);
const seed = seedWardFlowState();
const stay = seed.admissions.find(
  (admission) =>
    admission.state === "occupied" &&
    admission.patientId !== null &&
    admission.movementId === null &&
    admission.awayAtEmergencyDepartmentSince === null &&
    !seed.leaveBeds.some((bed) => bed.admissionId === admission.id),
)!;
const unit = seed.units.find((candidate) => candidate.id === stay.unitId)!;
const ward = { role: "ward" as const, actingUnitId: unit.id };

function step(state: WardFlowState, event: WardFlowEvent): WardFlowState {
  const next = wardFlowReducer(state, event);
  expect(next.rejections, `${event.type} is accepted`).toHaveLength(state.rejections.length);
  return next;
}
/** What a save and a reload leave behind: the same check the stored copy has to pass. */
function reload(state: WardFlowState): WardFlowState {
  const saved = JSON.parse(JSON.stringify(state)) as WardFlowState;
  expect(isValidStoredWardFlowState(saved)).toBe(true);
  return saved;
}
const stayOf = (state: WardFlowState) => state.admissions.find((admission) => admission.id === stay.id)!;
const bedOf = (state: WardFlowState) => state.leaveBeds.find((bed) => bed.admissionId === stay.id);

const startLeave = (state = seed) =>
  step(state, {
    ...ward,
    type: "RECORD_LEAVE_BED",
    now: NOW,
    unitId: unit.id,
    admissionId: stay.id,
    expectedReturn: NOW + 60,
  } as WardFlowEvent);
const changeReturn = (state: WardFlowState, now: number, expectedReturn: number) =>
  step(state, { ...ward, type: "CHANGE_LEAVE_RETURN_TIME", now, leaveBedId: bedOf(state)!.id, expectedReturn });
const markAbsent = (state: WardFlowState, now: number) =>
  step(state, { ...ward, type: "RECORD_ABSENT_WITHOUT_LEAVE", now, admissionId: stay.id });
const search = (state: WardFlowState, now: number) =>
  step(state, { ...ward, type: "RECORD_ABSENCE_STEP", now, admissionId: stay.id, step: "searched" });
const comeBack = (state: WardFlowState, now: number) =>
  step(state, { ...ward, type: "END_LEAVE_BED", now, leaveBedId: bedOf(state)!.id });

/** Leave, two changed return times, an absence, one step, then the return. */
function wholeLeave(state = seed) {
  const absent = markAbsent(
    changeReturn(changeReturn(startLeave(state), NOW + 10, NOW + 90), NOW + 20, NOW + 120),
    NOW + 130,
  );
  const open = search(absent, NOW + 135);
  return { open, leaveId: bedOf(open)!.id, returned: comeBack(open, NOW + 140) };
}

afterEach(cleanup);

describe("P-522: one On leave figure, without people absent without leave", () => {
  const away = markAbsent(seed, NOW);
  const figures = (state: WardFlowState) => {
    const holds = networkNamedHolds(state.movements, state.referrals);
    const { units, admissions, bedReleases, leaveBeds, movements, referrals } = state;
    const journey = journeyStages({ units, admissions, bedReleases, leaveBeds, movements, referrals, now: NOW });
    const breakdown = journey.find((stage) => stage.id === "ward")!.breakdown;
    const pack = downtimePack({ ...state, bedUnits: units, now: NOW, identify: () => "Synthetic person" });
    const sum = (count: (of: (typeof units)[number]) => number) => units.reduce((total, of) => total + count(of), 0);
    return {
      absent: breakdown.find((row) => row.label === "Absent without leave")!.value,
      onLeave: {
        shared: sum((of) => bedStates(of, admissions, bedReleases, leaveBeds, holds).onLeave),
        breakdown: sum((of) => capacityBreakdown(of, bedReleases, leaveBeds, NOW).onLeave),
        capacity: networkWardRows(units, NOW, bedReleases, admissions, leaveBeds, holds).reduce(
          (total, row) => total + row.onLeave,
          0,
        ),
        bedMap: sum((of) => bedMapCells(of, admissions, bedReleases, leaveBeds, NOW, holds).counts.leave),
        statistics: breakdown.find((row) => row.label === "On leave")!.value,
        outagePack: pack.totals.onLeave,
        leavePage: leaveTrackerRows(state, NOW, () => true).filter((row) => row.status !== "absent").length,
      },
    };
  };

  it("reads the same on every screen, with and without somebody absent", () => {
    for (const state of [seed, away]) {
      const { onLeave } = figures(state);
      expect(onLeave.shared).toBeGreaterThan(0);
      expect(new Set(Object.values(onLeave)), JSON.stringify(onLeave)).toEqual(new Set([onLeave.shared]));
    }
    expect(figures(away).onLeave).toEqual(figures(seed).onLeave);
    expect(figures(away).absent).toBe(Number(figures(seed).absent) + 1);
  });

  it("keeps the absent person's bed occupied and the boxes adding up, never ready", () => {
    const holds = networkNamedHolds(seed.movements, seed.referrals);
    const of = (state: WardFlowState) => bedStates(unit, state.admissions, state.bedReleases, state.leaveBeds, holds);
    expect(of(away)).toEqual(of(seed));
    const boxes = of(away);
    expect(boxes.ready + boxes.beingMadeReady + boxes.pulled + boxes.closed + boxes.occupied).toBe(unit.beds);
    const map = bedMapCells(unit, away.admissions, away.bedReleases, away.leaveBeds, NOW, holds);
    expect(map.cells.find((cell) => cell.admissionId === stay.id)?.kind).toBe("occupied");
    expect(map.unplacedRecords).toBe(
      bedMapCells(unit, seed.admissions, seed.bedReleases, seed.leaveBeds, NOW, holds).unplacedRecords,
    );
  });

  it("leaves the absence out of the forecast's beds held for people on leave", () => {
    const held = (state: WardFlowState) => notYetCounted(state.units, state.leaveBeds, [], state.admissions).leaveBeds;
    expect(held(away)).toBe(held(seed));
  });
});

describe("P-296: a leave that has ended stays readable on its stay", () => {
  const history = (state: WardFlowState) => {
    render(
      <PatientHistoryTab
        record={{ id: stay.patientId, presentations: [] } as unknown as PatientNowRecord}
        patientId={stay.patientId!}
        dayZero={DAY_ZERO}
        unitName={() => unit.name}
        stays={[stayOf(state)]}
        open
        onBackToNow={() => undefined}
      />,
    );
  };

  it("shows the leave, both changed return times, the absence, its step and the return after a reload", () => {
    const after = reload(wholeLeave().returned);
    expect(bedOf(after)).toBeUndefined();
    history(after);
    for (const text of [
      "Left on leave",
      "Absent without leave, recorded",
      "Ward and grounds searched",
      "Back on the ward",
    ])
      expect(screen.getAllByText(text), text).toHaveLength(1);
    const changes = screen.getAllByText(/^Return time changed from/).map((node) => node.textContent);
    expect(changes).toHaveLength(2);
    // Newest first: the second change replaced the time the first one set.
    expect(changes[0]).toMatch(/from 12:12 pm.* to 12:42 pm.* · /);
    expect(changes[1]).toMatch(/from 11:42 am.* to 12:12 pm.* · /);
  });

  it("shows the same in the last 24 hours, newest first", () => {
    const after = reload(wholeLeave().returned);
    const events = recentStayEvents({ admission: stayOf(after), now: NOW + 150, dayZero: DAY_ZERO, limit: 20 });
    expect(new Set(events.map((event) => event.key)).size).toBe(events.length);
    expect(events.filter((event) => event.at >= NOW && event.at <= NOW + 140).map((event) => event.text)).toEqual([
      "Back on the ward",
      "Ward and grounds searched, recorded",
      "Marked absent",
      expect.stringMatching(/^Return time changed from .*12:12 pm to .*12:42 pm$/),
      expect.stringMatching(/^Return time changed from .*11:42 am to .*12:12 pm$/),
      "Left on leave",
    ]);
  });

  it("holds nothing beyond the leave as recorded, and moves with the demo clock", () => {
    const { returned, leaveId } = wholeLeave();
    const [ended, ...others] = stayOf(returned).endedLeaves!;
    expect(others).toEqual([]);
    expect(ended).toMatchObject({ id: leaveId, confirmedAt: NOW, expectedReturn: NOW + 120, endedAt: NOW + 140 });
    expect(ended).not.toHaveProperty("admissionId");
    const moved = stayOf(shiftInstants(returned, 60)).endedLeaves![0]!;
    expect(moved).toMatchObject({ confirmedAt: NOW + 60, endedAt: NOW + 200 });
    expect(moved.absentWithoutLeave!.since).toBe(NOW + 190);
  });

  it("loads a save from before the field, and refuses typed text or a repeated leave in it", () => {
    const { open, returned } = wholeLeave();
    expect(stayOf(reload(open))).not.toHaveProperty("endedLeaves");
    const tampered = (change: (rows: Record<string, unknown>[]) => void) => {
      const saved = JSON.parse(JSON.stringify(returned)) as WardFlowState;
      change(stayOf(saved).endedLeaves as unknown as Record<string, unknown>[]);
      return isValidStoredWardFlowState(saved);
    };
    expect(tampered(() => undefined)).toBe(true);
    expect(tampered((rows) => (rows[0]!.note = "typed"))).toBe(false);
    expect(tampered((rows) => rows.push({ ...rows[0] }))).toBe(false);
  });

  it("goes only to desks that hold the stay's ward, and never to an executive", () => {
    const { returned } = wholeLeave();
    const places = wardPlaceLookup(returned.units);
    const sent = (access: WardAccess, grants?: Parameters<typeof scopeWardFlowState>[2]["grants"]) =>
      scopeWardFlowState(returned, access, { now: NOW + 150, places, grants }).state.admissions.find(
        (admission) => admission.id === stay.id,
      );
    const elsewhere = returned.units.find((candidate) => candidate.siteCode !== unit.siteCode)!;
    expect(sent({ role: "ward", scope: { kind: "ward", unitIds: [unit.id] } })?.endedLeaves).toHaveLength(1);
    expect(sent({ role: "bed_manager", scope: { kind: "site", siteCode: unit.siteCode } })?.endedLeaves).toHaveLength(
      1,
    );
    expect(sent({ role: "ward", scope: { kind: "ward", unitIds: [elsewhere.id] } })).toBeUndefined();
    const executive = sent({ role: "executive", scope: { kind: "statewide" } });
    expect(executive).toBeDefined();
    expect(executive).not.toHaveProperty("endedLeaves");
    const glass = sent({ role: "ward", scope: { kind: "ward", unitIds: [elsewhere.id] } }, [
      { patientId: stay.patientId!, until: NOW + 500 },
    ] as never);
    expect(glass).toBeDefined();
    expect(glass).not.toHaveProperty("endedLeaves");
  });
});

describe("undo of a return", () => {
  const undo = (leaveBedId: string, now: number): WardFlowEvent => ({
    type: "UNDO_BED_STEP",
    role: "ward",
    now,
    leaveBedId,
    actingUnitId: unit.id,
  });
  const setDate = (state: WardFlowState, now: number) =>
    step(state, {
      ...ward,
      type: "UPDATE_EXPECTED_DISCHARGE",
      now,
      admissionId: stay.id,
      expectedDischargeAt: NOW + 5 * 1440,
      reviewed: false,
    } as unknown as WardFlowEvent);

  it("restores the open leave exactly once and takes the ended copy back", () => {
    const { open, leaveId, returned } = wholeLeave();
    const undone = step(reload(returned), undo(leaveId, NOW + 141));
    expect(undone.leaveBeds).toEqual(JSON.parse(JSON.stringify(open.leaveBeds)));
    expect(stayOf(undone)).toEqual(JSON.parse(JSON.stringify(stayOf(open))));
    expect(wardFlowReducer(undone, undo(leaveId, NOW + 142)).rejections).toHaveLength(undone.rejections.length + 1);
    // Returned again, it is filed once.
    expect(stayOf(comeBack(undone, NOW + 145)).endedLeaves!.map((leave) => leave.id)).toEqual([leaveId]);
    reload(undone);
  });

  it("keeps an earlier leave on the stay when a later return is undone", () => {
    const first = comeBack(startLeave(), NOW + 5);
    const second = startLeave(first);
    const secondId = bedOf(second)!.id;
    const undone = step(comeBack(second, NOW + 8), undo(secondId, NOW + 9));
    expect(stayOf(undone).endedLeaves).toEqual(stayOf(first).endedLeaves);
    expect(bedOf(undone)!.id).toBe(secondId);
  });

  it("does not block, and is not blocked by, another change on the same stay", () => {
    const { open, leaveId } = wholeLeave();
    const changed = setDate(comeBack(open, NOW + 140), NOW + 141);
    const undone = step(changed, undo(leaveId, NOW + 142));
    expect(bedOf(undone)!.id).toBe(leaveId);
    expect(stayOf(undone).expectedDischargeAt).toBe(NOW + 5 * 1440);
    expect(stayOf(undone)).not.toHaveProperty("endedLeaves");

    const dated = comeBack(setDate(open, NOW + 139), NOW + 140);
    const dateUndone = step(dated, {
      type: "UNDO_BED_STEP",
      role: "ward",
      now: NOW + 141,
      admissionId: stay.id,
      stayStep: "discharge-date",
      actingUnitId: unit.id,
    } as WardFlowEvent);
    expect(stayOf(dateUndone).expectedDischargeAt).toBe(stay.expectedDischargeAt);
    expect(stayOf(dateUndone).endedLeaves!.map((leave) => leave.id)).toEqual([leaveId]);
  });
});

describe("R2-15-03: the audit lines name the stay", () => {
  it("files the changed time, the return and its undo under the stay, with no typed words", () => {
    const { leaveId, returned } = wholeLeave();
    const undone = step(returned, {
      type: "UNDO_BED_STEP",
      role: "ward",
      now: NOW + 141,
      leaveBedId: leaveId,
      actingUnitId: unit.id,
    });
    for (const action of ["CHANGE_LEAVE_RETURN_TIME", "END_LEAVE_BED", "UNDO_BED_STEP"]) {
      const lines = undone.auditEvents.filter((event) => event.action === action);
      expect(lines.length, action).toBeGreaterThan(0);
      for (const line of lines)
        expect(line.subject).toEqual({
          kind: "admission",
          admissionId: stay.id,
          unitId: unit.id,
          patientId: stay.patientId,
        });
    }
  });

  it("the chronology and the ward's own History lines list the return", () => {
    const { returned } = wholeLeave();
    const chronology = patientChronology({
      ...returned,
      personId: stay.patientId!,
      eventLog: [],
      dayZero: DAY_ZERO,
    });
    const actions = chronology.rows.map((row) => row.action);
    expect(actions.filter((action) => action.startsWith("Leave return time changed"))).toHaveLength(2);
    expect(actions.filter((action) => action.startsWith("Leave of absence bed hold concluded"))).toHaveLength(1);
    const scoped = scopeWardFlowState(
      returned,
      { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } },
      { now: NOW + 150, places: wardPlaceLookup(returned.units) },
    ).state;
    expect(scoped.auditEvents.map((event) => event.action)).toContain("END_LEAVE_BED");
  });
});
