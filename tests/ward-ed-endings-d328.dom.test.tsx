import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** Q3 (D-328): Record outcome offers six endings; each asks first. WF-002 at `fsh-ed`, synthetic seed. */
describe("Record outcome: six ED endings", () => {
  it("shows six buttons in order, and Died asks first then records", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <EdScreen edId="fsh-ed" />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-ed-outcome-toggle-WF-002"));
    const form = screen.getByTestId("ward-ed-outcome-form-WF-002");
    expect(
      within(form)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([
      "For discharge",
      "For community follow-up",
      "Admitted to a medical bed",
      "Transferred to another hospital",
      "Left before being seen",
      "Died",
    ]);
    fireEvent.click(screen.getByTestId("ward-ed-outcome-died-WF-002"));
    const confirm = screen.getByTestId("ward-ed-outcome-died-WF-002-confirm");
    expect(confirm).toHaveTextContent(/: died\?/u);
    expect(confirm).toHaveTextContent("This ends the bed search");
    fireEvent.click(within(confirm).getAllByRole("button").at(-1)!);
    expect(screen.queryByTestId("ward-ed-outcome-form-WF-002")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-ed-patient-WF-002")).toBeInTheDocument();
    expect(screen.getByTestId("ward-ed-mark-left-WF-002")).toBeInTheDocument();
  });
});
