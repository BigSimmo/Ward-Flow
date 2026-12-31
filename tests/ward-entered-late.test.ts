import { describe, expect, it } from "vitest";

import {
  ENTERED_LATE_OFFER_MINUTES,
  LATE_REASON_REFUSAL,
  enteredLateNote,
  enteredLateOutage,
  enteredLateRefusal,
  needsLateReason,
  readRealTime,
} from "@/components/ward-management/ward-entered-late";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { eventLogEntryFor } from "@/components/ward-management/ward-event-log";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { buildHistoryEntry } from "@/components/ward-management/ward-history";
import type { OutageWindowRecord } from "@/components/ward-management/ward-outage-catch-up";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";

/*
 * D-339 item 3 (Josh, 1 Dec 2026), always offered since 26 Dec 2026: a person may type the real time an
 * admission, a discharge or a ward transfer happened. The event keeps `now` as its entry time and
 * carries `happenedAt`; the timeline uses `happenedAt`; history marks it "Entered late".
 *
 * Clinical sitting 26 Dec 2026, Q12, changes when: the real time may be typed at any time, with no
 * outage recorded, and more than 24 hours late needs a listed reason. A discharge or a check-in keeps
 * the last 24 hours, or a recorded outage.
 */
const DAY = 24 * 60;
const ENTRY = NOW_ANCHOR + 120;
const OUTAGE: OutageWindowRecord = {
  id: "OUT-1",
  from: NOW_ANCHOR + 10,
  to: NOW_ANCHOR + 60,
  recordedAt: NOW_ANCHOR + 90,
  by: "coordinator",
};
const seed: WardFlowState = { ...seedWardFlowState(), outageWindows: [OUTAGE] };
const newRefusals = (before: WardFlowState, after: WardFlowState) =>
  after.rejections.slice(before.rejections.length).map((row) => row.reason);
const saved = (state: WardFlowState) => JSON.parse(JSON.stringify(state)) as WardFlowState;

function discharge(stayId: string, happenedAt?: number): WardFlowEvent {
  const stay = seed.admissions.find((row) => row.id === stayId)!;
  return {
    type: "RECORD_PATIENT_DISCHARGE",
    role: "coordinator",
    now: ENTRY,
    actingUnitId: stay.unitId,
    admissionId: stay.id,
    patientId: stay.patientId!,
    expectedGeneration: seed.worldGeneration,
    expectedRevision: seed.dischargeRevisions[stay.id] ?? 0,
    leavingDestination: "discharged-to-the-community",
    ...(happenedAt === undefined ? {} : { happenedAt }),
  };
}

const arrive = (movementId: string, happenedAt?: number): WardFlowEvent => ({
  type: "PATIENT_ARRIVED",
  role: "coordinator",
  now: ENTRY,
  movementId,
  ...(happenedAt === undefined ? {} : { happenedAt }),
});

const leaver = seed.admissions.find(
  (stay) =>
    stay.state === "occupied" &&
    stay.patientId !== null &&
    (stay.arrivedAt ?? 0) < OUTAGE.from &&
    wardFlowReducer(seed, discharge(stay.id)).admissions.find((row) => row.id === stay.id)?.state === "departed",
)!;
const arriver = seed.movements.find(
  (movement) =>
    movement.closure === undefined &&
    newRefusals(seed, wardFlowReducer(seed, arrive(movement.id))).length === 0 &&
    wardFlowReducer(seed, arrive(movement.id)).movements.find((row) => row.id === movement.id)?.stage === "arrived",
)!;

describe("entered late: the check (D-339 item 3)", () => {
  it("takes no time, or any time not after now (sitting Q12)", () => {
    expect(enteredLateRefusal(undefined, ENTRY, undefined)).toBeNull();
    expect(enteredLateRefusal(NOW_ANCHOR + 30, ENTRY, undefined)).toBeNull();
    expect(enteredLateRefusal(NOW_ANCHOR + 70, ENTRY, undefined), "outside the outage").toBeNull();
  });

  it("refuses a time in the future, not a whole time, or before the step it follows", () => {
    expect(enteredLateRefusal(ENTRY + 1, ENTRY, undefined)).toBe("The time it happened cannot be later than now");
    expect(enteredLateRefusal(12.5, ENTRY, undefined)).toBe("The time it happened must be a typed time");
    expect(enteredLateRefusal(NOW_ANCHOR + 30, ENTRY, undefined, { at: NOW_ANCHOR + 40, message: "Too early" })).toBe(
      "Too early",
    );
  });

  it("a discharge or check-in takes the last 24 hours without an outage, and an older time only inside one", () => {
    const limited = (state: Pick<WardFlowState, "outageWindows">, now: number) =>
      enteredLateRefusal(NOW_ANCHOR + 30, now, undefined, undefined, state);
    expect(limited({}, ENTRY)).toBeNull();
    const later = ENTRY + 2 * ENTERED_LATE_OFFER_MINUTES;
    expect(limited({}, later)).toBe("The time it happened must be in the last 24 hours");
    expect(limited(seed, later)).toBeNull();
  });

  it("needs a listed reason only past 24 hours (sitting Q12)", () => {
    expect(needsLateReason(ENTRY - DAY, ENTRY)).toBe(false);
    expect(needsLateReason(ENTRY - DAY - 1, ENTRY)).toBe(true);
    expect(enteredLateRefusal(ENTRY - DAY - 10, ENTRY, undefined)).toBe(LATE_REASON_REFUSAL);
    expect(enteredLateRefusal(ENTRY - DAY - 10, ENTRY, "Computer outage")).toBeNull();
    expect(enteredLateRefusal(ENTRY - DAY - 10, ENTRY, "because")).toBe("Choose a reason from the list.");
  });

  it("reads against an outage only when it ended within the last 24 hours", () => {
    expect(enteredLateOutage([OUTAGE], ENTRY)).toBe(OUTAGE);
    expect(enteredLateOutage([OUTAGE], OUTAGE.to + ENTERED_LATE_OFFER_MINUTES + 1)).toBeNull();
    expect(enteredLateOutage([], ENTRY)).toBeNull();
    expect(enteredLateOutage([OUTAGE], OUTAGE.to - 1), "not yet ended").toBeNull();
  });
});

describe("entered late: the reducer uses the typed time (D-339 item 3)", () => {
  it("a discharge records the typed time as the time they left", () => {
    const after = wardFlowReducer(seed, discharge(leaver.id, NOW_ANCHOR + 30));
    expect(newRefusals(seed, after)).toEqual([]);
    const stay = after.admissions.find((row) => row.id === leaver.id)!;
    expect(stay.state).toBe("departed");
    expect(stay.leftAt).toBe(NOW_ANCHOR + 30);
    // The entry time is kept beside it: the audit row is at the entry time, with the typed time.
    const audit = after.auditEvents.at(-1)!;
    expect(audit.at).toBe(ENTRY);
    expect((audit.details as { happenedAt?: number }).happenedAt).toBe(NOW_ANCHOR + 30);
    expect(isValidStoredWardFlowState(saved(after))).toBe(true);
  });

  it("a discharge in the future, or before the arrival, is refused and changes nothing", () => {
    const future = wardFlowReducer(seed, discharge(leaver.id, ENTRY + 5));
    expect(future.admissions.find((row) => row.id === leaver.id)!.state).toBe("occupied");
    // Sitting Q12: outside the outage is no longer a reason to refuse.
    const outside = wardFlowReducer(seed, discharge(leaver.id, NOW_ANCHOR + 70));
    expect(outside.admissions.find((row) => row.id === leaver.id)!.leftAt).toBe(NOW_ANCHOR + 70);
    const lateArrival = {
      ...seed,
      admissions: seed.admissions.map((row) => (row.id === leaver.id ? { ...row, arrivedAt: NOW_ANCHOR + 40 } : row)),
    };
    const refused = wardFlowReducer(lateArrival, discharge(leaver.id, NOW_ANCHOR + 30));
    expect(refused.admissions.find((row) => row.id === leaver.id)!.state).toBe("occupied");
    expect(newRefusals(lateArrival, refused).join(" ")).toMatch(/cannot be before they arrived/u);
  });

  it("an arrival records the typed time as the arrival, closure and stage change", () => {
    const after = wardFlowReducer(seed, arrive(arriver.id, NOW_ANCHOR + 30));
    expect(newRefusals(seed, after)).toEqual([]);
    const movement = after.movements.find((row) => row.id === arriver.id)!;
    expect(movement.closure?.at).toBe(NOW_ANCHOR + 30);
    expect(movement.stageChanges.at(-1)?.at).toBe(NOW_ANCHOR + 30);
    const stay = after.admissions.find((row) => row.id === movement.admissionId)!;
    expect(stay.arrivedAt).toBe(NOW_ANCHOR + 30);
    expect(isValidStoredWardFlowState(saved(after))).toBe(true);
  });

  it("an arrival typed before the journey opened, or in the future, is refused with a clear reason", () => {
    for (const [happenedAt, reason] of [
      [NOW_ANCHOR - 20 * 60, "The time they arrived cannot be before the last recorded step of this journey"],
      [ENTRY + 5, "The time it happened cannot be later than now"],
    ] as const) {
      const after = wardFlowReducer(seed, arrive(arriver.id, happenedAt));
      expect(after.movements.find((row) => row.id === arriver.id)!.stage).toBe(arriver.stage);
      expect(newRefusals(seed, after)).toContain(reason);
    }
  });

  it("the shared workspace takes the new field", () => {
    expect(validSharedCommand(arrive(arriver.id, NOW_ANCHOR + 30))).toBe(true);
    expect(validSharedCommand(discharge(leaver.id, NOW_ANCHOR + 30))).toBe(true);
    expect(validSharedCommand({ ...arrive(arriver.id), happenedAt: "02:10" })).toBe(false);
  });
});

describe("entered late: history marks it (D-339 item 3)", () => {
  it("the history row keeps the entry time and says when it happened", () => {
    const event = arrive(arriver.id, NOW_ANCHOR + 30);
    const row = buildHistoryEntry(event, ENTRY);
    expect(row.instant).toBe(ENTRY);
    expect(row.summary).toContain(enteredLateNote(NOW_ANCHOR + 30, ENTRY));
    expect(row.summary).toMatch(/Entered late, happened at \d{1,2}:\d{2} (am|pm)/u);
    expect(buildHistoryEntry(arrive(arriver.id), ENTRY).summary).not.toMatch(/Entered late/u);
  });

  it("the session log keeps the typed time, and nothing else new", () => {
    expect(eventLogEntryFor(discharge(leaver.id, NOW_ANCHOR + 30), true).happenedAt).toBe(NOW_ANCHOR + 30);
    expect(eventLogEntryFor(discharge(leaver.id), true)).not.toHaveProperty("happenedAt");
  });
});

describe("D-339 item 3: reading the typed late time", () => {
  const none = { time: "", timeText: "", date: "", dateText: "" };
  const onDate = () => NOW_ANCHOR - 5000;

  it("reads yesterday from the date box, and the latest such time with no date (sitting Q12)", () => {
    const midnight = Math.floor(NOW_ANCHOR / DAY) * DAY;
    const justAfter = midnight + 5;
    const typed = { ...none, time: "23:50", timeText: "23:50" };
    expect(readRealTime(typed, justAfter, onDate)).toEqual({ kind: "ok", at: midnight - 10 });
    expect(readRealTime({ ...typed, date: "2026-09-20", dateText: "20/09/2026" }, justAfter, onDate)).toEqual({
      kind: "ok",
      at: NOW_ANCHOR - 5000,
    });
  });

  it("never reads a half typed box as now", () => {
    expect(readRealTime(none, ENTRY, onDate).kind).toBe("blank");
    expect(readRealTime({ ...none, timeText: "25:99" }, ENTRY, onDate).kind).toBe("unreadable");
    expect(readRealTime({ ...none, date: "2026-09-20", dateText: "20/09/2026" }, ENTRY, onDate).kind).toBe("date-only");
  });

  it("reads the latest such clock time when there is no outage, and names a time before the last step", () => {
    const at = (text: string, floor?: number) =>
      readRealTime({ ...none, time: text, timeText: text }, NOW_ANCHOR, onDate, {
        notBefore: floor === undefined ? undefined : { at: floor, message: "Too early" },
      });
    expect(at("")).toEqual({ kind: "blank" });
    expect(at(formatInstant(NOW_ANCHOR - 40))).toEqual({ kind: "ok", at: NOW_ANCHOR - 40 });
    expect(at(formatInstant(NOW_ANCHOR + 40)), "not reached yet today, so yesterday").toEqual({
      kind: "ok",
      at: NOW_ANCHOR + 40 - 24 * 60,
    });
    expect(at(formatInstant(NOW_ANCHOR - 40), NOW_ANCHOR - 10)).toEqual({ kind: "early", message: "Too early" });
  });

  it("a time inside yesterday's outage reads as yesterday, even when it has come round again today", () => {
    const outage = { from: NOW_ANCHOR - DAY - 60, to: NOW_ANCHOR - DAY + 60 };
    const text = formatInstant(NOW_ANCHOR - 30);
    expect(readRealTime({ ...none, time: text, timeText: text }, NOW_ANCHOR, onDate, { outage })).toEqual({
      kind: "ok",
      at: NOW_ANCHOR - DAY - 30,
    });
  });
});
