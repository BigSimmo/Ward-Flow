import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";

import { ToastProvider } from "@/components/wf";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { edStepSaid } from "@/components/ward-management/ed/ed-screen-model";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

/**
 * Item 7 (D-330): "Left the department" and "Withdraw referral" keep their confirm, then the toast
 * names the person and offers the standard Undo. WF-002 (`fsh-ed`, synthetic seed) as in
 * `ward-ed-outcome-controls.dom.test.tsx`.
 */
const ED_ID = "fsh-ed";

function renderEd() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <EdScreen edId={ED_ID} />
      </ToastProvider>
    </WardFlowProvider>,
  );
}

function confirmStep(testId: string) {
  fireEvent.click(screen.getByTestId(testId));
  const confirm = screen.getByTestId(`${testId}-confirm`);
  fireEvent.click(within(confirm).getAllByRole("button").at(-1)!);
  return confirm;
}

describe("item 7: Undo for three ED steps", () => {
  it("words the three toasts with the person's name and no figures", () => {
    const who = "SYNTHETIC, Test";
    const base = { role: "ed", now: 0, movementId: "m" } as const;
    expect(edStepSaid({ ...base, type: "RECORD_LEFT_DEPARTMENT" }, who)).toBe("SYNTHETIC, Test left the department");
    expect(edStepSaid({ ...base, type: "RECORD_NO_REFERRAL" }, who)).toBe("No referral recorded for SYNTHETIC, Test");
    expect(edStepSaid({ ...base, type: "WITHDRAW_REFERRAL" }, who)).toBe("Referral withdrawn for SYNTHETIC, Test");
  });

  it("Left the department: says Undo is offered, then Undo brings the row back", () => {
    renderEd();
    fireEvent.click(screen.getByTestId("ward-ed-outcome-toggle-WF-002"));
    confirmStep("ward-ed-outcome-community-WF-002");
    fireEvent.click(screen.getByTestId("ward-ed-mark-left-WF-002"));
    expect(screen.getByTestId("ward-ed-mark-left-WF-002-confirm")).toHaveTextContent(
      "This takes them off this board. Undo is offered once recorded.",
    );
    fireEvent.click(within(screen.getByTestId("ward-ed-mark-left-WF-002-confirm")).getAllByRole("button").at(-1)!);
    expect(screen.queryByTestId("ward-ed-patient-WF-002")).not.toBeInTheDocument();
    const leftSaid = screen.getByText(/left the department$/u);
    // Item 94 (D-471): the outcome recorded first has its own Undo toast too, so press this one's.
    fireEvent.click(within(leftSaid.closest<HTMLElement>("[data-tone]")!).getByRole("button", { name: /Undo/u }));
    expect(screen.getByTestId("ward-ed-patient-WF-002")).toBeInTheDocument();
    expect(screen.getByTestId("ward-ed-mark-left-WF-002")).toBeInTheDocument();
  });

  it("Withdraw referral: says Undo is offered, then Undo brings the referral back", () => {
    renderEd();
    fireEvent.click(screen.getByTestId("ward-ed-withdraw-referral-toggle-WF-002"));
    expect(screen.getByTestId("ward-ed-withdraw-referral-WF-002")).toHaveTextContent("Undo is offered once recorded.");
    fireEvent.click(screen.getByTestId("ward-ed-withdraw-referral-confirm-WF-002"));
    expect(screen.getByTestId("ward-ed-withdrawn-reason-WF-002")).toBeInTheDocument();
    expect(screen.getByText(/^Referral withdrawn for /u)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Undo/u }));
    expect(screen.queryByTestId("ward-ed-withdrawn-reason-WF-002")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-ed-withdraw-referral-toggle-WF-002")).toBeInTheDocument();
  });
});
