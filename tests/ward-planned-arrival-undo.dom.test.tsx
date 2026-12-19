// Item 93 (18 Dec 2026, the D-421 pattern): a planned arrival recorded on the Planned panel keeps
// its identity check, then offers the standard Undo toast; Undo books the person again. Synthetic
// seed data only, through the real provider.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";

import { PlannedAdmissionsPanel } from "@/components/ward-management/capacity/planned-admissions-panel";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf/toast-provider";

describe("planned arrival Undo (item 93)", () => {
  it("records the arrival after the identity check, and Undo brings the booking back", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PlannedAdmissionsPanel now={NOW_ANCHOR} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(within(screen.getByTestId("ward-planned-PA-SEED-03")).getByRole("button", { name: "Arrived" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
    });
    expect(screen.queryByTestId("ward-planned-PA-SEED-03")).toBeNull();
    expect(await screen.findByText(/^Arrival recorded for /)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    });
    expect(await screen.findByText(/^Undone: Arrival for .+\. The booking is back/)).toBeInTheDocument();
    expect(screen.getByTestId("ward-planned-PA-SEED-03")).toHaveTextContent(/arrival not recorded/);
  });
});
