import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GovernanceWorkbench } from "@/components/ward-management/governance-registers";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { refusedLine, sessionRefusedLines, TYPED_REFUSAL_WORDS } from "@/components/ward-management/ward-refused-lines";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const state = seedWardFlowState();
const stay = state.admissions.find((row) => row.state === "occupied" && row.patientId)!;
/** A date before today is refused by the engine. */
const refused = {
  type: "UPDATE_EXPECTED_DISCHARGE",
  role: "ward",
  now: NOW,
  admissionId: stay.id,
  actingUnitId: stay.unitId,
  expectedDischargeAt: Number.NaN,
} as WardFlowEvent;

describe("refused saves on Governance (R2-15-04)", () => {
  it("keeps the patient, the action and the app's own reason", () => {
    const next = wardFlowReducer(state, refused);
    const [line, ...rest] = sessionRefusedLines(next.rejections, next.auditEvents);
    expect(rest).toEqual([]);
    expect(line).toMatchObject({
      action: "UPDATE_EXPECTED_DISCHARGE",
      outcome: "denied",
      subject: { kind: "admission", admissionId: stay.id, patientId: stay.patientId },
      details: { line: { facts: [{ t: "refused", words: next.rejections[0]!.reason }] } },
    });
    expect(next.auditEvents).toEqual(state.auditEvents);
  });

  it("never repeats typed words", () => {
    const typed = { ...refused, note: "Synthetic typed words" } as unknown as WardFlowEvent;
    const line = refusedLine(state, typed, "Synthetic typed words cannot be saved.", "denied")!;
    expect(JSON.stringify(line)).not.toContain("Synthetic");
    expect(JSON.stringify(line)).toContain(TYPED_REFUSAL_WORDS);
  });

  it("the Refused filter finds it, with its reason", () => {
    let send: (event: WardFlowEvent) => void = () => {};
    let reason = "";
    function Harness() {
      const flow = useWardFlow();
      const { dispatch, rejections, units, movements, now } = flow;
      send = (event) => void dispatch(event as never);
      reason = rejections.at(-1)?.reason ?? "";
      return <GovernanceWorkbench api={flow} movements={movements} units={units} now={now} />;
    }
    render(
      <WardFlowProvider>
        <Harness />
      </WardFlowProvider>,
    );
    act(() => send(refused));
    expect(reason).not.toBe("");
    fireEvent.click(screen.getByRole("radio", { name: /^Audit trail/ }));
    fireEvent.change(screen.getByLabelText("Filter event outcome"), { target: { value: "denied" } });
    expect(document.body.textContent).toContain("xpected discharge date");
  });
});
