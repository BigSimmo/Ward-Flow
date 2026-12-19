import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";

import { ToastProvider } from "@/components/wf";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

/**
 * Item 94 (D-471, Josh's sign-off 19 Dec 2026): "Record outcome" keeps its second question, which
 * now says Undo is offered for 5 minutes, and the toast offers the standard Undo. WF-002 (`fsh-ed`,
 * synthetic seed) as in `ward-ed-outcome-controls.dom.test.tsx`. The engine side (exact restore,
 * refusal once changed, nothing orphaned) is `ward-ed-outcome-undo.test.ts`.
 */
function renderEd() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>
        <EdScreen edId="fsh-ed" />
      </ToastProvider>
    </WardFlowProvider>,
  );
}

describe("item 94: Record outcome keeps its question and gains Undo", () => {
  it("asks first, says Undo lasts 5 minutes, and Undo brings the outcome controls back", () => {
    renderEd();
    fireEvent.click(screen.getByTestId("ward-ed-outcome-toggle-WF-002"));
    fireEvent.click(screen.getByTestId("ward-ed-outcome-community-WF-002"));
    const confirm = screen.getByTestId("ward-ed-outcome-community-WF-002-confirm");
    expect(confirm).toHaveTextContent("You can undo this for 5 minutes, unless another desk changes it first.");
    // Nothing is recorded until the second answer.
    expect(screen.queryByTestId("ward-ed-mark-left-WF-002")).not.toBeInTheDocument();
    fireEvent.click(within(confirm).getAllByRole("button").at(-1)!);

    expect(screen.getByTestId("ward-ed-mark-left-WF-002")).toBeInTheDocument();
    const said = screen.getByText(/^Recorded for community follow-up for /u);
    fireEvent.click(within(said.closest<HTMLElement>("[data-tone]")!).getByRole("button", { name: /Undo/u }));

    expect(screen.queryByTestId("ward-ed-mark-left-WF-002")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-ed-outcome-toggle-WF-002")).toBeInTheDocument();
    expect(screen.getByText(/^Outcome undone for /u)).toBeInTheDocument();
  });
});
