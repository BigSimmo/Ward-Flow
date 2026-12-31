import { describe, expect, it } from "vitest";
import { plannedAdmissionReasons } from "@/components/ward-management/patients/patient-open-work";
import { patientChronology } from "@/components/ward-management/reports/patient-chronology";
import { DELAYED_DISCHARGE_REASONS } from "@/components/ward-management/ward-admissions";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { historyFactsText, lineFactsOf, sharedLineFacts } from "@/components/ward-management/ward-history-facts";
import { capturedFacts } from "@/components/ward-management/ward-history-facts-capture";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const DAY_ZERO = new Date(2026, 9, 7);
const DAY = 24 * 60;

function dateMovedTwice() {
  const seed = seedWardFlowState();
  const stay = seed.admissions.find((row) => row.state === "occupied" && row.patientId && !row.dischargeDateTrail)!;
  const move = (state: typeof seed, days: number, at: number, reason?: (typeof DELAYED_DISCHARGE_REASONS)[number]) =>
    wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: at,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: NOW + days * DAY,
      ...(reason ? { reason } : {}),
    });
  const state = move(move(seed, 3, NOW + 1), 6, NOW + 2, DELAYED_DISCHARGE_REASONS[0]);
  expect(state.rejections).toEqual([]);
  return { state, stay };
}

describe("History facts (R2-15-02, R2-37-3)", () => {
  it("shows the old and new discharge date and the listed reason", () => {
    const { state } = dateMovedTwice();
    const event = state.auditEvents!.at(-1)!;
    expect(event.action).toBe("UPDATE_EXPECTED_DISCHARGE");
    const text = historyFactsText(lineFactsOf(event), { when: (at) => `day ${(at - NOW) / DAY}` });
    expect(text).toContain("day 3");
    expect(text).toContain("day 6");
    expect(text).toContain("reason: accommodation");
    expect(sharedLineFacts(event)).toEqual(lineFactsOf(event));
  });

  it("lists every discharge date change in the chronology", () => {
    const { state, stay } = dateMovedTwice();
    const { rows } = patientChronology({
      personId: stay.patientId!,
      patients: state.patients,
      movements: state.movements,
      referrals: state.referrals,
      admissions: state.admissions,
      units: state.units,
      auditEvents: null,
      eventLog: [],
      dayZero: DAY_ZERO,
    });
    const changed = rows.filter((row) => row.action === "Expected discharge date changed");
    expect(changed.at(-1)).toMatchObject({ reason: DELAYED_DISCHARGE_REASONS[0] });
    expect(changed.at(-1)!.before).not.toBe("");
    expect(changed.at(-1)!.after).not.toBe(changed.at(-1)!.before);
  });

  it("says only that a reason was given when the words were typed (D-222)", () => {
    const state = seedWardFlowState();
    const typed = "Synthetic typed words";
    const event = {
      type: "CANCEL_TRANSPORT",
      role: "ed",
      now: NOW,
      movementId: "WF-014",
      reason: typed,
    } as unknown as WardFlowEvent;
    const facts = capturedFacts(state, state, event)!.facts;
    expect(facts).toEqual([{ t: "reason-given" }]);
    expect(JSON.stringify(facts)).not.toContain(typed);
  });

  it("keeps the other wards asked off a desk's shared line (FD-23)", () => {
    const { state } = dateMovedTwice();
    const base = state.auditEvents!.at(-1)!;
    const asked = {
      ...base,
      action: "ASK_MORE_WARDS",
      details: { kind: "history-line", line: { facts: [{ t: "wards", unitIds: [state.units[0]!.id] }] } },
    } as unknown as typeof base;
    expect(lineFactsOf(asked)).toHaveLength(1);
    expect(sharedLineFacts(asked)).toEqual([]);
  });

  it("gives a cancelled planned admission its reason in words", () => {
    const booking = {
      patientId: "PT-013",
      cancelledAt: NOW,
      cancelReason: "no_longer_needed",
      authorisationOverride: undefined,
    } as unknown as NonNullable<Parameters<typeof plannedAdmissionReasons>[1]>[number];
    const lines = plannedAdmissionReasons("PT-013", [booking]);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.text).toMatch(/^Planned admission cancelled\. \S/);
    expect(plannedAdmissionReasons("PT-014", [booking])).toEqual([]);
  });

  it("puts a check-in without fit to travel in the chronology with its reason (R2-15-01)", () => {
    const state = seedWardFlowState();
    const { rows } = patientChronology({
      personId: "PT-013",
      patients: state.patients,
      movements: state.movements.map((movement) =>
        movement.id === "WF-014"
          ? {
              ...movement,
              arrivalException: {
                step: "arrived" as const,
                gaps: ["fit_to_travel_missing" as const],
                reason: "paper_sighted" as const,
                at: NOW,
                by: "ward" as const,
              },
            }
          : movement,
      ),
      referrals: state.referrals,
      admissions: state.admissions,
      units: state.units,
      auditEvents: null,
      eventLog: [],
      dayZero: DAY_ZERO,
    });
    const row = rows.find((candidate) => candidate.action.startsWith("Checked in with: "));
    expect(row?.action).not.toContain("undefined");
    expect(row?.reason).toBeTruthy();
  });
});
