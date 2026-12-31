// D-562 (Josh, 31 Dec 2026), lane 2: items 6 and 10, and REG-134. Synthetic seed records only.
import { describe, expect, it } from "vitest";

import { sortRows, type HandoverRow } from "@/components/ward-management/handover/handover-model";
import { sortCensusRows, type CensusRow } from "@/components/ward-management/search/patient-census";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { datedStaysLeavingToday } from "@/components/ward-management/ward-releases-expected-to-free";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { legalStatusShort } from "@/components/ward-management/ward-legal-forms";
import { rulingsDemoOverlay } from "@/components/ward-management/ward-rulings-demo";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("item 6: a person with no recorded age", () => {
  it("is booked onto a ward and keeps that ward's age group when moved", () => {
    const seed = seedWardFlowState();
    const busy = new Set([...seed.admissions, ...seed.plannedAdmissions].map((record) => record.patientId));
    const free = seed.patients.find((patient) => !busy.has(patient.id))!;
    const state: WardFlowState = {
      ...seed,
      patients: seed.patients.map((patient) => (patient.id === free.id ? { ...patient, dateOfBirth: "" } : patient)),
    };
    const youth = allUnits().find((unit) => unit.cohort === "Youth")!;
    const fields = {
      role: "coordinator" as const,
      now: NOW_ANCHOR,
      reason: "respite" as const,
      expectedArrivalAt: NOW_ANCHOR + MINUTES_PER_DAY,
      expectedStayDays: 7,
      legalStatus: "Voluntary" as const,
      calendarDate: "2026-10-09",
    };
    const booked = wardFlowReducer(state, {
      ...fields,
      type: "BOOK_PLANNED_ADMISSION",
      initials: null,
      patientId: free.id,
      sex: "Female",
      unitId: "fre-adult-open",
      ageBand: "Adult",
    });
    expect(booked.rejections).toEqual(state.rejections);
    const moved = wardFlowReducer(booked, {
      ...fields,
      type: "CHANGE_PLANNED_ADMISSION",
      plannedAdmissionId: booked.plannedAdmissions.at(-1)!.id,
      unitId: youth.id,
    });
    expect(moved.rejections).toEqual(state.rejections);
    expect(moved.plannedAdmissions.at(-1)).toMatchObject({ unitId: youth.id, ageBand: "Youth" });
  });
});

describe("item 10: no referral time goes to the top of its tier", () => {
  it("on the handover sheet, marked", () => {
    const row = (id: string, tier: number, openedAt: number, missing = false) =>
      ({ id, tier, openedAt, ...(missing ? { referralTimeNotRecorded: true } : {}) }) as unknown as HandoverRow;
    const sorted = sortRows([row("a", 1, 1), row("b", 2, 1), row("c", 2, 9, true)], "tier");
    expect(sorted.map((each) => [each.id, each.markNoReferralTime ?? false])).toEqual([
      ["a", false],
      ["c", true],
      ["b", false],
    ]);
    expect(sortRows([row("c", 2, 9, true)], "wait")[0]!.markNoReferralTime).toBeUndefined();
  });

  it("on the patient list sorted by tier", () => {
    const row = (key: string, tier: 1 | 2, waitMinutes: number, missing = false) =>
      ({
        key,
        tier,
        waitMinutes,
        name: key,
        ...(missing ? { referralTimeNotRecorded: true } : {}),
      }) as unknown as CensusRow;
    const sorted = sortCensusRows([row("a", 1, 1), row("b", 2, 900), row("c", 2, 5, true)], "tier", () => false);
    expect(sorted.map((each) => each.key)).toEqual(["a", "c", "b"]);
    expect(sorted[1]!.markNoReferralTime).toBe(true);
  });
});

describe("REG-134: Capacity counts a stay with only a discharge date, as the agenda does", () => {
  const base = seedWardFlowState().admissions.find((admission) => admission.state === "occupied")!;
  const stay = { ...base, expectedDischargeAt: NOW_ANCHOR + 1, blockReason: null, clinicallyReadySince: null };

  it("counts it once, and leaves out held up stays and ones with an open release", () => {
    expect(datedStaysLeavingToday([stay], [], NOW_ANCHOR)).toHaveLength(1);
    expect(datedStaysLeavingToday([{ ...stay, expectedDischargeAt: NOW_ANCHOR - 1 }], [], NOW_ANCHOR)).toEqual([]);
    expect(
      datedStaysLeavingToday(
        [{ ...stay, clinicallyReadySince: 1, delayedDischargeReason: "x" }] as never,
        [],
        NOW_ANCHOR,
      ),
    ).toEqual([]);
    const release = { admissionId: stay.id, state: "expected", expectedAt: NOW_ANCHOR + 1 } as never;
    expect(datedStaysLeavingToday([stay], [release], NOW_ANCHOR)).toEqual([]);
  });
});

describe("REG-288: the community treatment order examples record no legal status", () => {
  it("leaves it unrecorded, shows the form and still saves", () => {
    const seed = seedWardFlowState();
    const examples = rulingsDemoOverlay(NOW_ANCHOR).movements.filter((movement) => movement.id.startsWith("WF-RD09-5"));
    const state = { ...seed, movements: [...seed.movements, ...examples] };
    expect(examples).toHaveLength(2);
    for (const movement of examples) {
      expect(movement.legalStatus).toBeUndefined();
      expect(legalStatusShort(movement)).toMatch(/^Form 5/);
    }
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
  });
});
