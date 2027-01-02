// General audit 2 Jan 2027, faults 17 and 18: an absence is never printed as leave, and a signed triage
// and a seclusion are one line each in Recent changes and History. Synthetic seed only.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { leaveTrackerRows } from "@/components/ward-management/leave/leave-tracker";
import { PatientHistoryTab } from "@/components/ward-management/patients/patient-history-tab";
import type { PatientNowRecord } from "@/components/ward-management/patients/patient-now-records";
import { recentStayEvents } from "@/components/ward-management/patients/patient-now-ward-recent";
import { triageSeclusionLines } from "@/components/ward-management/patients/patient-triage-seclusion-lines";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import { WardFlowContext, type WardFlowContextValue } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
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
const act = (state: WardFlowState, event: Record<string, unknown>, now = NOW) => {
  const next = wardFlowReducer(state, {
    role: "ward",
    now,
    unitId: stay.unitId,
    actingUnitId: stay.unitId,
    admissionId: stay.id,
    ...event,
  } as never);
  expect(next.rejections).toHaveLength(state.rejections.length);
  return next;
};
const stayOf = (state: WardFlowState) => state.admissions.find((admission) => admission.id === stay.id)!;
const bedOf = (state: WardFlowState) => state.leaveBeds.find((bed) => bed.admissionId === stay.id);
const recent = (state: WardFlowState, now = NOW + 30) =>
  recentStayEvents({
    admission: stayOf(state),
    leaveBed: bedOf(state),
    patient: state.patients.find((patient) => patient.id === stay.patientId),
    record: state,
    now,
    dayZero: DAY_ZERO,
    limit: 20,
  }).map((event) => event.text);
const history = (state: WardFlowState) =>
  render(
    <WardFlowContext.Provider value={{ ...state, readAuditEvents: undefined } as unknown as WardFlowContextValue}>
      <PatientHistoryTab
        record={{ id: stay.patientId, presentations: [] } as unknown as PatientNowRecord}
        patientId={stay.patientId!}
        dayZero={DAY_ZERO}
        unitName={() => "Ward"}
        stays={[stayOf(state)]}
        open
        onBackToNow={() => undefined}
      />
    </WardFlowContext.Provider>,
  );

afterEach(cleanup);

describe("fault 17: absent, never on leave", () => {
  const absent = act(seed, { type: "RECORD_ABSENT_WITHOUT_LEAVE" });
  const back = act(absent, { type: "END_LEAVE_BED", leaveBedId: bedOf(absent)!.id }, NOW + 20);

  it("is not said to have left on leave, while absent or once back", () => {
    expect(recent(absent)).toContain("Marked absent");
    expect(recent(absent)).not.toContain("Left on leave");
    expect(recent(back)).toEqual(expect.arrayContaining(["Marked absent", "Back on the ward"]));
    expect(recent(back)).not.toContain("Left on leave");
    history(back);
    expect(screen.getByText("Absent without leave, recorded")).toBeTruthy();
    expect(screen.queryByText("Left on leave")).toBeNull();
  });

  it("shows no leave and no return time on the Leave page", () => {
    const row = leaveTrackerRows(absent, NOW, () => true).find((entry) => entry.id === bedOf(absent)!.id)!;
    expect(row).toMatchObject({ kind: "No leave recorded", noLeave: true, status: "absent" });
  });

  it("keeps the leave of someone who did not come back from it", () => {
    const away = act(seed, { type: "RECORD_LEAVE_BED", expectedReturn: NOW + 10, kind: "off_ward" });
    const late = act(away, { type: "RECORD_ABSENT_WITHOUT_LEAVE" }, NOW + 15);
    expect(recent(late)).toEqual(expect.arrayContaining(["Left on leave", "Marked absent"]));
    expect(leaveTrackerRows(late, NOW, () => true).find((entry) => entry.id === bedOf(late)!.id)!.kind).toContain(
      "Off-ward leave",
    );
  });
});

describe("fault 18: triage and seclusion lines", () => {
  const started = act(seed, { type: "RECORD_RESTRICTIVE_PRACTICE_START", practice: "seclusion", startedAt: NOW - 20 });
  const episodeId = started.units.find((unit) => unit.id === stay.unitId)!.restrictivePractice!.episodes.at(-1)!.id;
  const ended = act(started, { type: "RECORD_RESTRICTIVE_PRACTICE_END", episodeId, endedAt: NOW - 5 });
  const signed: WardFlowState = {
    ...ended,
    triages: [
      ...(ended.triages ?? []),
      {
        patientId: stay.patientId!,
        at: NOW - 2,
        by: "ward",
        urgency: "C",
        outcome: "Accepted",
        legal: "nyr",
        review: "24h",
        riskFlags: [],
      } as NonNullable<WardFlowState["triages"]>[number],
    ],
  };

  it("adds one line for each, with no detail", () => {
    expect(recent(started)).toContain("Seclusion started");
    expect(recent(signed).slice(0, 2)).toEqual(["Triage signed", "Seclusion ended"]);
    expect(recent(signed)).not.toContain("Seclusion started");
    history(signed);
    expect(screen.getByText("Triage signed")).toBeTruthy();
    expect(screen.getByText("Seclusion ended")).toBeTruthy();
  });

  it("gives a desk without the seclusion record no seclusion line", () => {
    const lines = (access: WardAccess) =>
      triageSeclusionLines(
        scopeWardFlowState(signed, access, { now: NOW, places: wardPlaceLookup(signed.units) }).state,
        stay.patientId!,
        [stay.id],
      ).map((line) => line.text);
    expect(lines({ role: "ward", scope: { kind: "ward", unitIds: [stay.unitId] } })).toEqual(
      expect.arrayContaining(["Triage signed", "Seclusion ended"]),
    );
    expect(lines({ role: "executive", scope: { kind: "statewide" } } as WardAccess)).not.toContain("Seclusion ended");
  });
});
