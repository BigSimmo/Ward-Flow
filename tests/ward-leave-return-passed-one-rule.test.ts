// Live ward desk review (20 Dec 2026): two people due back from leave at 6:29 and 7:59 pm were still
// out after 10 pm, and only Tools > Due back called them overdue. Every reader now uses the one rule
// (`leaveReturnPassed`, the Due back read): the ward's Act now, the bed tile and card, the task row
// and the shift brief. Typed times only, never a duration (D-93). Synthetic seed only.
import { leaveRows } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { describe, expect, it } from "vitest";

import { notBackFromLeaveLine } from "@/components/ward-management/board/ward-daily-sheet-model";
import { leaveStatus } from "@/components/ward-management/leave/leave-tracker";
import {
  leaveReturnPassedInboxItems,
  onOrderLeaveReturnPassed,
  voluntaryLeaveReturnPassed,
} from "@/components/ward-management/ward-absence-tasks";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { leaveReturnPassed, type LeaveBed, type Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { stayStatus } from "@/components/ward-management/ward/ward-bed-dossier-bits";
import {
  bedGlyphTone,
  NOT_BACK_FROM_LEAVE,
  leaveStateWord,
  type BedItem,
} from "@/components/ward-management/ward/ward-bed-tone";
import { stayAbsenceVoluntary } from "@/components/ward-management/ward-stay-legal";
import { wardLiveFormAlerts } from "@/components/ward-management/ward/ward-screen-derivations";

const now = NOW_ANCHOR + 600;
const seed = seedWardFlowState();
const COUNTDOWN = /\d+\s*(h|hr|min|m)\b.*(left|remaining|ago|overdue)|overdue by|late by/i;

/** A seed stay on leave, with its legal status set on the movement and the patient. */
function onLeave(legalStatus: string | undefined, extra: Partial<LeaveBed> = {}): WardFlowState {
  const stay = seed.admissions.find(
    (admission) => admission.state === "occupied" && !seed.leaveBeds.some((bed) => bed.admissionId === admission.id),
  )!;
  return {
    ...seed,
    movements: seed.movements.map((movement) =>
      movement.admissionId === stay.id || movement.id === stay.movementId
        ? { ...movement, legalStatus: legalStatus as Movement["legalStatus"] }
        : movement,
    ),
    patients: seed.patients.map((patient) =>
      patient.id === stay.patientId ? { ...patient, legalStatus: legalStatus as never } : patient,
    ),
    leaveBeds: [
      ...seed.leaveBeds,
      {
        id: "LB-review",
        unitId: stay.unitId,
        admissionId: stay.id,
        expectedReturn: now - 150,
        confirmedAt: now - 400,
        confirmedBy: "ward",
        ...extra,
      } as LeaveBed,
    ],
  };
}
const reviewBed = (state: WardFlowState) => state.leaveBeds.find((bed) => bed.id === "LB-review")!;

describe("leaveReturnPassed is the Tools > Due back rule", () => {
  const bed = reviewBed(onLeave("Voluntary"));

  it("agrees with Due back's Overdue before, at and after the typed time", () => {
    for (const at of [bed.expectedReturn - 1, bed.expectedReturn, bed.expectedReturn + 1, bed.expectedReturn + 300]) {
      expect(leaveReturnPassed(bed, at)).toBe(leaveStatus(bed, at) === "overdue");
    }
    expect(leaveReturnPassed(bed, bed.expectedReturn)).toBe(false);
    expect(leaveReturnPassed(bed, bed.expectedReturn + 1)).toBe(true);
  });

  it("never counts an absence without leave (its own row, D-38)", () => {
    expect(leaveReturnPassed({ ...bed, absentWithoutLeave: { since: now - 10, steps: [] } }, now)).toBe(false);
  });

  it("the task row and the voluntary row use the same instant as Due back", () => {
    const order = onLeave("Involuntary inpatient order", { expectedReturn: now });
    const voluntary = onLeave("Voluntary", { expectedReturn: now });
    // At the typed minute itself Due back says not yet overdue, so neither row is raised.
    expect(leaveStatus(reviewBed(order), now)).not.toBe("overdue");
    expect(leaveReturnPassedInboxItems(order, now).some((row) => row.id.endsWith(reviewBed(order).admissionId))).toBe(
      false,
    );
    expect(voluntaryLeaveReturnPassed(voluntary, now).some(({ leaveBed }) => leaveBed.id === "LB-review")).toBe(false);
  });
});

describe("the ward's own Act now lists a person on an order past their return time", () => {
  it("raises one red live alert, words only, as the task list does", () => {
    const state = onLeave("Involuntary inpatient order");
    const passed = onOrderLeaveReturnPassed(state, now).filter(({ leaveBed }) => leaveBed.id === "LB-review");
    expect(passed).toHaveLength(1);
    const { liveFormAlerts } = wardLiveFormAlerts({
      resolvePatientIdentity: () => ({ formalName: "Synthetic Person" }) as never,
      accepted: [],
      now,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      overdueLeaveBeds: [],
      unit: seed.units[0]!,
      onOrderReturnPassed: passed,
    });
    expect(liveFormAlerts).toHaveLength(1);
    expect(liveFormAlerts[0]).toMatchObject({ tone: "critical", title: "Return time has passed" });
    expect(liveFormAlerts[0]!.text).toMatch(/as typed by the ward/u);
    expect(liveFormAlerts[0]!.text).not.toMatch(COUNTDOWN);
  });

  it("a recorded Voluntary stays on the amber row, never both", () => {
    const state = onLeave("Voluntary");
    expect(onOrderLeaveReturnPassed(state, now).some(({ leaveBed }) => leaveBed.id === "LB-review")).toBe(false);
    expect(voluntaryLeaveReturnPassed(state, now).some(({ leaveBed }) => leaveBed.id === "LB-review")).toBe(true);
  });
});

describe("the bed tile and card say Not back from leave", () => {
  const base = { admissionId: "AD-X", status: "leave", statusText: "On leave" } as unknown as BedItem;
  const withBack = (returnPassed: boolean, onOrder: boolean): BedItem => ({
    ...base,
    leaveBack: { dueBack: "18:29", absentWithoutLeave: false, returnPassed, onOrder },
  });

  it("is red on an order, amber when voluntary, and neutral before the time", () => {
    expect(bedGlyphTone(withBack(true, true))).toBe("danger");
    expect(bedGlyphTone(withBack(true, false))).toBe("warning");
    expect(bedGlyphTone(withBack(false, true))).toBe("neutral");
  });

  it("words the card from the typed time, never a duration", () => {
    const status = stayStatus(withBack(true, true))!;
    expect(status).toMatchObject({ tone: "danger", word: NOT_BACK_FROM_LEAVE });
    expect(status.text).toMatch(/Due back 18:29, as typed by the ward/u);
    expect(status.text).not.toMatch(COUNTDOWN);
    expect(stayStatus(withBack(false, true))).toMatchObject({ word: "On leave" });
  });
});

describe("Ward home and Coming and going say the same (R2-46-01, REG-109)", () => {
  it("words a passed return as Not back from leave, an absence first", () => {
    const back = { dueBack: "18:29", absentWithoutLeave: false, onOrder: true };
    expect(leaveStateWord({ statusText: "On leave", leaveBack: { ...back, returnPassed: true } })).toBe(
      NOT_BACK_FROM_LEAVE,
    );
    expect(leaveStateWord({ statusText: "On leave", leaveBack: { ...back, returnPassed: false } })).toBe("On leave");
    expect(leaveStateWord({ statusText: "Absent without leave" })).toBe("Absent without leave");
  });

  it("never says absent without leave for a voluntary patient (NEW-2)", () => {
    const voluntaryFor = (state: WardFlowState) => {
      const leave = state.leaveBeds.find((bed) => bed.id === "LB-review")!;
      return stayAbsenceVoluntary(
        state.admissions.find((stay) => stay.id === leave.admissionId)!,
        state,
      );
    };
    expect(voluntaryFor(onLeave("Voluntary"))).toBe(true);
    expect(voluntaryFor(onLeave("Involuntary inpatient order"))).toBe(false);
    expect(voluntaryFor(onLeave(undefined))).toBe(false);

    const leave = { ...onLeave("Voluntary").leaveBeds.find((bed) => bed.id === "LB-review")! };
    leave.absentWithoutLeave = { since: now - 10, steps: [] } as never;
    const bedFor = (voluntary: boolean) =>
      ({
        bedNumber: 18,
        bedLabel: "Bed 18",
        status: "leave",
        statusText: "Absent without leave",
        admissionId: leave.admissionId,
        leaveBack: { dueBack: "18:29", absentWithoutLeave: true, voluntary },
      }) as unknown as BedItem;
    expect(leaveStateWord(bedFor(true))).toBe(NOT_BACK_FROM_LEAVE);
    expect(leaveStateWord(bedFor(false))).toBe("Absent without leave");
    expect(leaveRows([leave], [bedFor(true)], now)[0]!.lines[0]).toMatch(/not back from leave$/u);
    expect(leaveRows([leave], [bedFor(false)], now)[0]!.lines[0]).toMatch(/absent without leave$/u);
  });

  it("marks only the leave rows whose return time has passed as not back", () => {
    const state = onLeave("Voluntary");
    const bed = state.leaveBeds.find((leaveBed) => leaveBed.id === "LB-review")!;
    expect(leaveRows([bed], [], now)[0]!.notBack).toBe(true);
    expect(leaveRows([bed], [], bed.expectedReturn - 1)[0]!.notBack).toBe(false);
  });
});

describe("the shift brief names how many are not back, by the same rule", () => {
  it("lists the passed return times on this ward only, oldest first", () => {
    const state = onLeave("Involuntary inpatient order");
    const unitId = reviewBed(state).unitId;
    const expected = state.leaveBeds.filter((bed) => bed.unitId === unitId && leaveReturnPassed(bed, now)).length;
    const line = notBackFromLeaveLine(state.leaveBeds, unitId, now);
    expect(expected).toBeGreaterThan(0);
    expect(line).toMatch(new RegExp(`^${expected} (person|people), due back `, "u"));
    expect(line).toMatch(/as typed by the ward/u);
    expect(line).not.toMatch(COUNTDOWN);
    const beforeAll = Math.min(...state.leaveBeds.map((bed) => bed.expectedReturn)) - 1;
    expect(notBackFromLeaveLine(state.leaveBeds, unitId, beforeAll)).toBe("none.");
    expect(notBackFromLeaveLine(state.leaveBeds, "no-such-ward", now)).toBe("none.");
  });
});
