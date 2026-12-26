// Clinical sitting 26 Dec 2026, Q11, Q12 and Q28g on screen: the correction window, the desk it is
// offered to, the typed real time, and "Where they want to be". Synthetic seed only.
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { describe, expect, it, vi } from "vitest";

import { CorrectExaminationButton } from "@/components/ward-management/corrections/correct-buttons";
import { CorrectedEntry } from "@/components/ward-management/corrections/corrected-entry";
import { LateStepDialog } from "@/components/ward-management/corrections/late-step-dialog";
import { PatientPlaceWishes } from "@/components/ward-management/patients/patient-place-wishes";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { typeDate } from "./helpers/type-date-time";

const NOW = NOW_ANCHOR + 60;
const ID = "WF-001";
const probe: { current: ReturnType<typeof useWardFlow> | null } = { current: null };

/** Opens a list picker and chooses one row. */
function pick(testId: string, label: string) {
  fireEvent.click(screen.getByTestId(testId));
  fireEvent.click(screen.getByRole("option", { name: label }));
}

function Probe() {
  const flow = useWardFlow();
  useLayoutEffect(() => {
    probe.current = flow;
  });
  return null;
}

function Page({ role }: { role: WardFlowRole }) {
  const flow = useWardFlow();
  const movement = flow.movements.find((row) => row.id === ID)!;
  return (
    <>
      <Probe />
      <CorrectExaminationButton movement={movement} role={role} who="Synthetic, Person" />
      <PatientPlaceWishes patient={flow.patients[0]!} />
    </>
  );
}

function openPage(role: WardFlowRole) {
  render(
    <WardFlowProvider initialNow={NOW}>
      <Page role={role} />
    </WardFlowProvider>,
  );
}

const recordOutcome = () =>
  act(() => {
    void probe.current!.dispatch({
      type: "RECORD_EXAMINATION",
      role: "ed",
      now: NOW - 30,
      movementId: ID,
      outcome: "revoked",
    });
  });

describe("correcting an examination on screen", () => {
  it("needs a reason and a change, keeps the search ended, and keeps the old entry", async () => {
    openPage("ed");
    expect(screen.queryByTestId(`ward-correct-examination-open-${ID}`)).toBeNull();
    recordOutcome();
    // Josh, 26 Dec 2026: the search ends on "Not going ahead", no longer on the outcome alone.
    act(() => {
      void probe.current!.dispatch({
        type: "RECORD_AFTER_EXAMINATION",
        role: "ed",
        now: NOW - 30,
        movementId: ID,
        decision: "not_going_ahead",
      });
    });
    const closed = probe.current!.movements.find((row) => row.id === ID)!.closure;
    expect(closed).toBeDefined();
    fireEvent.click(screen.getByTestId(`ward-correct-examination-open-${ID}`));
    const dialog = within(await screen.findByTestId("ward-correct-examination"));
    const save = () => dialog.getByRole("button", { name: "Save correction" });
    expect(dialog.getByText(/The bed search stays ended/u)).toBeVisible();
    expect(dialog.getByText("The old entry stays on view, marked Corrected.")).toBeVisible();
    expect(save()).toHaveAttribute("aria-disabled", "true");
    pick("ward-correct-examination-reason", "Wrong option chosen");
    expect(save(), "nothing has been changed yet").toHaveAttribute("aria-disabled", "true");
    fireEvent.click(dialog.getAllByRole("radio").find((radio) => !(radio as HTMLInputElement).checked)!);
    fireEvent.click(save());
    expect(screen.queryByTestId("ward-correct-examination")).toBeNull();
    const after = probe.current!.movements.find((row) => row.id === ID)!;
    expect(after.closure).toEqual(closed);
    expect(after.examination?.outcome).not.toBe("revoked");
    expect(after.examinationCorrections?.[0]).toMatchObject({
      reason: "Wrong option chosen",
      previous: { outcome: "revoked", at: NOW - 30 },
    });
  });

  it("offers no correction to a desk that did not record it", () => {
    openPage("ward");
    recordOutcome();
    expect(screen.queryByTestId(`ward-correct-examination-open-${ID}`)).toBeNull();
  });

  it("shows the old entry marked Corrected, with who and why", () => {
    render(<CorrectedEntry now={NOW} entry={{ text: "Old words", at: NOW, by: "ed", reason: "Typing mistake" }} />);
    const old = screen.getByTestId("ward-corrected-entry");
    expect(old).toHaveTextContent("Old words");
    expect(old).toHaveTextContent("Corrected");
    expect(old).toHaveTextContent(/by the ED\. Typing mistake/u);
  });
});

describe("a step entered late", () => {
  it("says the day before saving, and past 24 hours asks for a reason", () => {
    const onSave = vi.fn();
    render(
      <WardFlowProvider initialNow={NOW}>
        <Probe />
        <LateStepDialog
          testId="late"
          title="Mark absent"
          description="Synthetic, Person"
          confirmLabel="Mark absent"
          onSave={onSave}
          onClose={() => {}}
        />
      </WardFlowProvider>,
    );
    const confirm = () => screen.getByRole("button", { name: "Mark absent" });
    fireEvent.change(screen.getByTestId("late-time"), { target: { value: formatInstant(NOW - 20) } });
    expect(screen.getByTestId("late-time-note")).toHaveTextContent(/^Will show as .* today, entered .* today\.$/u);
    const twoDaysAgo = new Date(probe.current!.dayZero!.getTime() - 2 * 864e5).toLocaleDateString("en-CA", {
      timeZone: "Australia/Perth",
    });
    typeDate(screen.getByTestId("late-time-date"), twoDaysAgo);
    expect(confirm()).toHaveAttribute("aria-disabled", "true");
    pick("late-time-reason", "Missed at the time");
    fireEvent.click(confirm());
    expect(onSave).toHaveBeenCalledWith({ happenedAt: NOW - 20 - 2 * 1440, lateReason: "Missed at the time" });
  });
});

describe("Where they want to be", () => {
  it("records the person's answer from the list and shows it", () => {
    openPage("coordinator");
    expect(screen.getByTestId("ward-patient-place-wish-person")).toHaveTextContent("Not recorded");
    fireEvent.click(screen.getByTestId("ward-patient-place-wish-add-person"));
    const dialog = within(screen.getByTestId("ward-patient-place-wish-dialog"));
    pick("ward-patient-place-wish-choice", "Close to home");
    fireEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(screen.getByTestId("ward-patient-place-wish-person")).toHaveTextContent("Close to home");
    expect(screen.getByTestId("ward-patient-place-wish-family")).toHaveTextContent("Not recorded");
  });
});
