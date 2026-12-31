// Clinical sitting 26 Dec 2026, Q7, Q8 and Q28k: everyone who needs watching, one row each, on
// Handover, its copy and its sign-off; and past absences counted with small numbers hidden.
import { describe, expect, it } from "vitest";

import { summaryText } from "@/components/ward-management/handover/handover-model";
import { handoverSignOffChecks } from "@/components/ward-management/handover/handover-sign-off-checks";
import { paginateHandoverItems, type PaperItem } from "@/components/ward-management/handover/handover-print-pagination";
import { needsWatching, watchLine } from "@/components/ward-management/handover/needs-watching";
import { handoverFormsText } from "@/components/ward-management/legal-forms/legal-forms-view";
import { pastAbsenceRows, pastAbsences } from "@/components/ward-management/statistics/past-absences";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR + 5;
const seed: WardFlowState = { ...seedWardFlowState(), leaveBeds: [] };
const unit = seed.units.find(
  (candidate) =>
    seed.admissions.filter((stay) => stay.unitId === candidate.id && stay.state === "occupied").length >= 4,
)!;
const [first, second, third] = seed.admissions
  .filter((stay) => stay.unitId === unit.id && stay.state === "occupied")
  .map((stay) => ({ ...stay, observation: undefined, awayAtEmergencyDepartmentSince: null }) as unknown as Admission);
const constant = { level: "arms_length" } as unknown as Admission["observation"];

function watch(stays: Admission[], state: WardFlowState = seed) {
  return needsWatching({
    stays,
    rows: [],
    units: state.units,
    leaveBeds: state.leaveBeds,
    movements: [],
    patients: state.patients,
    referrals: state.referrals,
    plannedAdmissions: [],
    now: NOW,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  });
}
const leave = (stay: Admission, extra: object) =>
  ({
    id: `LV-${stay.id}`,
    unitId: stay.unitId,
    admissionId: stay.id,
    confirmedAt: NOW - 300,
    confirmedBy: "ward",
    expectedReturn: NOW - 5,
    ...extra,
  }) as WardFlowState["leaveBeds"][number];

/** The seed's patients with the first person's recorded legal status set. */
const withStatus = (legalStatus: string | undefined) =>
  seed.patients.map((patient) =>
    patient.id === first!.patientId ? { ...patient, legalStatus } : patient,
  ) as WardFlowState["patients"];

describe("Needs watching", () => {
  it("lists settled inpatients in order, one row each, with every reason", () => {
    const secluded = wardFlowReducer(seed, {
      type: "RECORD_RESTRICTIVE_PRACTICE_START",
      role: "ward",
      now: NOW,
      unitId: unit.id,
      actingUnitId: unit.id,
      admissionId: third!.id,
      practice: "seclusion",
      startedAt: NOW - 20,
    } as never);
    const state = {
      ...secluded,
      patients: withStatus("Involuntary inpatient"),
      leaveBeds: [leave(second!, {}), leave(first!, { absentWithoutLeave: { since: NOW - 60, steps: [] } })],
    };
    const rows = watch([third!, { ...second!, observation: constant }, first!], state);
    expect(rows.map((row) => row.reasons.map((reason) => reason.words))).toEqual([
      ["Absent without leave"],
      ["Not back from leave", "Constant observation"],
      ["Seclusion in use"],
    ]);
    expect(rows[0]!.reasons[0]!.tone).toBe("danger");
    expect(rows[2]!.reasons[0]!.tone).toBe("warning");
    // D-493: the same absence for a patient recorded Voluntary reads "Not back from leave", amber; unknown stays red.
    const absence = (legalStatus?: string) =>
      watch([first!], { ...state, patients: withStatus(legalStatus) })[0]!.reasons;
    expect(absence("Voluntary")).toMatchObject([{ kind: "absent", words: "Not back from leave", tone: "warning" }]);
    expect(absence(undefined)).toMatchObject([{ kind: "absent", words: "Absent without leave", tone: "danger" }]);
    expect(watchLine(rows[2]!)).toMatch(/Bed \d\d, Seclusion in use started \d\d:\d\d/);
  });

  it("names a person away at an ED with how long, and nobody on time", () => {
    expect(watch([first!])).toEqual([]);
    const [row] = watch([{ ...first!, awayAtEmergencyDepartmentSince: NOW - 11 * 60 }]);
    expect(row!.reasons.map((reason) => [reason.words, reason.detail("screen")])).toEqual([["Away at an ED", "11 h"]]);
  });

  it("opens the copied handover, the print and the sign-off checks", () => {
    const rows = watch([{ ...first!, observation: constant }]);
    const text = summaryText(
      [],
      "Ward",
      "day",
      NOW,
      NOW,
      "AWST" as never,
      undefined,
      rows.map((row) => watchLine(row)),
    );
    expect(text).toContain("Needs watching (1)");
    expect(text).toContain("Constant observation");
    const items: PaperItem[] = [
      { kind: "watchHead", count: 1, continued: false },
      { kind: "watch", watch: rows[0]! },
    ];
    expect(paginateHandoverItems(items, 400, 0, null)).toEqual([items]);
    const checks = handoverSignOffChecks({
      rows: [],
      watching: 1,
      wards: [],
      now: NOW,
      cutoff: NOW,
      dueCount: 0,
      preparedAt: null,
      meetings: [],
    });
    expect(checks.map((check) => check.text)).toContain("1 needs watching, listed first");
  });
});

describe("Copy forms for handover", () => {
  it("is headed, dated and says how many it leaves out", () => {
    const text = handoverFormsText(["one"], 3, "Sat 26 Dec 2026, 15:42", 480);
    expect(text.split("\n")[0]).toBe("Legal forms for handover, Sat 26 Dec 2026, 15:42 (synthetic)");
    expect(text).toContain("2 more on a form not listed");
    expect(handoverFormsText(["one"], 1, "now", 480)).not.toContain("not listed");
  });
});

describe("past absences without leave (Q28k)", () => {
  const ended = (count: number, extra: object = {}) =>
    ({
      ...first!,
      endedLeaves: Array.from({ length: count }, (_, index) => ({
        id: `E${index}`,
        expectedReturn: NOW - 200,
        confirmedAt: NOW - 300,
        confirmedBy: "ward",
        endedAt: NOW - 100,
        absentWithoutLeave: { since: NOW - 150, steps: [] },
        ...extra,
      })),
    }) as Admission;

  it("counts ended absences in the window only", () => {
    expect(pastAbsences([ended(2)], NOW)).toBe(2);
    expect(pastAbsences([ended(2, { absentWithoutLeave: undefined })], NOW)).toBe(0);
    expect(pastAbsences([ended(2, { endedAt: NOW - 31 * 1440 })], NOW)).toBe(0);
  });

  it("hides a very small count for a hospital", () => {
    const sites = [{ code: "A", name: "Hospital A", unitIds: [unit.id] }];
    expect(pastAbsenceRows(sites, [ended(1)], NOW)[0]!.text).not.toBe("1");
    expect(pastAbsenceRows(sites, [ended(20)], NOW)[0]!.text).toBe("20");
    expect(pastAbsenceRows(sites, [ended(0)], NOW)).toEqual([]);
  });
});
