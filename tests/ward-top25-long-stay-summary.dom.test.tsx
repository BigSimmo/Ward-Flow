import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LongStaySummary } from "@/components/ward-management/handover/long-stay-summary";
import { stayEscalationHandler } from "@/components/ward-management/handover/handover-stay-escalation";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { longStaySummaries } from "@/components/ward-management/ward-stranded";

const seeded = seedWardFlowState();
const now = seeded.auditCaptureStartedAt;
const base = seeded.admissions.find((admission) => admission.state === "occupied")!;
const day = 24 * 60;
const escalateHours = CLINICAL_VALUES.delayedDischargeEscalation.value;

const waiting: Admission = {
  ...base,
  id: "ADM-WAIT",
  arrivedAt: now - 10 * day,
  expectedDischargeAt: now - (escalateHours + 6) * 60,
  blockReason: "Awaiting accommodation",
  dischargeBarrier: null,
};
const noPlan: Admission = {
  ...base,
  id: "ADM-NOPLAN",
  arrivedAt: now - (CLINICAL_VALUES.longStayPrompt.value + 2) * day,
  expectedDischargeAt: null,
  blockReason: null,
};

describe("Top 25 item 20: long stay and delayed discharge summary", () => {
  it("places the escalation point after the recorded expected discharge date", () => {
    const [summary] = longStaySummaries([waiting], now, []);
    expect(summary!.flag.reasons).toContain("ready-but-waiting");
    expect(summary!.escalationAt).toBe(waiting.expectedDischargeAt! + escalateHours * 60);
    expect(summary!.hoursPastExpected).toBe(escalateHours + 6);
    expect(summary!.escalationReached).toBe(true);
    expect(summary!.blockReason).toBe("Awaiting accommodation");
  });

  it("shows the live release hold when the stay itself records none", () => {
    const releaseOnly: Admission = { ...waiting, id: "ADM-RELEASE", blockReason: null };
    const release = {
      ...seeded.bedReleases[0]!,
      admissionId: releaseOnly.id,
      state: "confirmed",
      blocker: "Awaiting accommodation",
    } as (typeof seeded.bedReleases)[number];
    const [summary] = longStaySummaries([releaseOnly], now, [release]);
    expect(summary!.flag.waitingOn).toBe("Awaiting accommodation");
    expect(summary!.blockReason).toBe("Awaiting accommodation");
  });

  it("has no escalation point while no expected date is recorded", () => {
    const [summary] = longStaySummaries([noPlan], now, []);
    expect(summary!.flag.reasons).toEqual(["no-expected-date"]);
    expect(summary!.escalationAt).toBeUndefined();
    expect(summary!.escalationReached).toBe(false);
  });

  it("includes a stay past its expected date with no waiting hold, and skips one not yet due", () => {
    const planned: Admission = { ...waiting, id: "ADM-PLANNED", blockReason: null };
    const onTrack: Admission = { ...planned, id: "ADM-ONTRACK", expectedDischargeAt: now + day };
    const summaries = longStaySummaries([planned, onTrack], now, []);
    expect(summaries.map((summary) => summary.flag.admissionId)).toEqual(["ADM-PLANNED"]);
    // 17d: 78 hours past the date, so the passed date is no plan; before 24 hours it carries no reason.
    expect(summaries[0]!.flag.reasons).toEqual(["date-passed"]);
    const justPast: Admission = { ...waiting, id: "ADM-JUST", blockReason: null, expectedDischargeAt: now - 60 };
    expect(longStaySummaries([justPast], now, [])[0]!.flag.reasons).toEqual([]);
    expect(summaries[0]!.escalationReached).toBe(true);
  });

  it("renders one row per flagged person on the handover", () => {
    render(
      <LongStaySummary
        admissions={[waiting, noPlan]}
        bedReleases={[]}
        now={now}
        nameFor={(admission) => `Person ${admission.id}`}
        wardFor={() => "Test ward"}
      />,
    );
    const card = screen.getByTestId("ward-long-stay-summary");
    expect(card).toHaveAccessibleName("Long stays and delayed discharges");
    expect(within(card).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Escalation point reached")).toBeTruthy();
    expect(screen.getByText(/once one is recorded/)).toBeTruthy();
    // REG-248: the escalation time and how far past the date it is are two lines, not one sentence.
    expect(screen.getByText(`Now ${escalateHours + 6} hours past the expected discharge date.`)).toBeTruthy();
  });

  it("R2-3-19: shows why a ready person has not left when the ward has recorded it", () => {
    const ready = {
      ...waiting,
      id: "ADM-READY",
      clinicallyReadySince: now - day,
      delayedDischargeReason: "NDIS",
    } as Admission;
    render(
      <LongStaySummary admissions={[ready]} bedReleases={[]} now={now} nameFor={() => "P"} wardFor={() => "Ward"} />,
    );
    const row = screen.getByTestId("ward-long-stay-ADM-READY");
    expect(row).toHaveTextContent("Why not leaving: NDIS.");
    expect(row).not.toHaveTextContent("Barrier: Not recorded");
  });

  it("REG-248: everyone past the escalation point leads and shows, then five more and Show all", () => {
    const others = Array.from({ length: 9 }, (_, i) => ({
      ...noPlan,
      id: `ADM-N${i}`,
      arrivedAt: now - (60 + i) * day,
    }));
    render(
      <LongStaySummary
        admissions={[...others, waiting]}
        bedReleases={[]}
        now={now}
        nameFor={(admission) => admission.id}
        wardFor={() => "Ward"}
      />,
    );
    const rows = () => within(screen.getByTestId("ward-long-stay-summary")).getAllByRole("listitem");
    expect(rows()).toHaveLength(6);
    expect(rows()[0]).toHaveTextContent("ADM-WAIT");
    fireEvent.click(screen.getByRole("button", { name: "Show all 10" }));
    expect(rows()).toHaveLength(10);
  });
});

describe("22d: one tap records a delayed discharge escalated to a role", () => {
  it("offers the standard Undo toast for the person (item 93)", () => {
    const steps: {
      event: WardFlowEvent;
      step: { success: string; who?: string; undo?: (at: number) => WardFlowEvent };
    }[] = [];
    const handler = stayEscalationHandler((event, step) => steps.push({ event, step }), "ward", now)!;
    handler(waiting, "executive", "Person");
    expect(steps[0]!.event).toMatchObject({
      type: "MARK_STAY_ESCALATED",
      admissionId: "ADM-WAIT",
      escalatedTo: "executive",
    });
    expect(steps[0]!.step).toMatchObject({ success: "Recorded: escalated to executive", who: "Person" });
    expect(steps[0]!.step.undo!(now + 1)).toEqual({
      type: "UNDO_BED_STEP",
      role: "ward",
      now: now + 1,
      admissionId: "ADM-WAIT",
      stayStep: "stay-escalation",
      actingUnitId: waiting.unitId,
    });
    expect(stayEscalationHandler(() => undefined, "ed", now)).toBeUndefined();
  });

  it("offers three roles, and a tap hands back the stay and the role", () => {
    const taps: string[] = [];
    render(
      <LongStaySummary
        admissions={[waiting]}
        bedReleases={[]}
        now={now}
        nameFor={() => "Person"}
        wardFor={() => "Test ward"}
        onEscalate={(admission, to, who) => taps.push(`${admission.id}:${to}:${who}`)}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Bed manager" }));
    expect(taps).toEqual(["ADM-WAIT:bed_manager:Person"]);
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("shows who it went to once recorded, and no buttons", () => {
    const done: Admission = { ...waiting, stayEscalations: [{ at: now - 30, by: "ward", to: "executive" }] };
    render(
      <LongStaySummary
        admissions={[done]}
        bedReleases={[]}
        now={now}
        nameFor={() => "Person"}
        wardFor={() => "Test ward"}
        onEscalate={() => {}}
      />,
    );
    expect(screen.getByTestId("ward-long-stay-escalated-ADM-WAIT")).toHaveTextContent("Escalated to executive");
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("offers nothing to a desk that may not record it", () => {
    render(
      <LongStaySummary admissions={[waiting]} bedReleases={[]} now={now} nameFor={() => "P"} wardFor={() => "W"} />,
    );
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("the engine records it once per expected date, only past the escalation point, and refuses other wards", () => {
    let state = seedWardFlowState();
    const stay = state.admissions.find((admission) => admission.state === "occupied")!;
    const event = (changes: Record<string, unknown>) =>
      ({
        type: "MARK_STAY_ESCALATED",
        role: "coordinator",
        now,
        admissionId: stay.id,
        escalatedTo: "bed_manager",
        ...changes,
      }) as WardFlowEvent;
    state = {
      ...state,
      admissions: state.admissions.map((a) =>
        a.id === stay.id ? { ...a, expectedDischargeAt: now - (escalateHours + 6) * 60 } : a,
      ),
    };
    const before = state.rejections.length;
    const early = wardFlowReducer(state, event({ now: now - (escalateHours + 6) * 60 + 10 }));
    expect(early.rejections.length).toBe(before + 1);
    const wrongWard = wardFlowReducer(state, event({ role: "ward", actingUnitId: "not-this-ward" }));
    expect(wrongWard.rejections.length).toBe(before + 1);
    const recorded = wardFlowReducer(state, event({}));
    expect(recorded.rejections.length).toBe(before);
    expect(recorded.admissions.find((a) => a.id === stay.id)!.stayEscalations).toEqual([
      { at: now, by: "coordinator", to: "bed_manager" },
    ]);
    const twice = wardFlowReducer(recorded, event({ now: now + 5 }));
    expect(twice.rejections.length).toBe(before + 1);
  });
});
