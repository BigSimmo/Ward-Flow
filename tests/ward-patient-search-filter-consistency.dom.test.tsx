import "@testing-library/jest-dom/vitest";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

configure({ getElementError: () => new Error("Patient filter query failed; record-bearing diagnostics suppressed.") });

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

describe("Patient census place search and structured filters", () => {
  it("keeps legitimate place matches and applies the visible state switch to them", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    fireEvent.change(screen.getByLabelText("Find a person by name, UMRN, place or date of birth"), {
      target: { value: "Armadale" },
    });
    // Synthetic movement WF-001 belongs to arm-ed. A place match is useful with no conflicting filter.
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).not.toBeNull();
    // Every filter is on screen (card 9, 26 Dec 2026): the state switch narrows, and nothing hidden does.
    expect(screen.queryByRole("combobox")).toBeNull();
    const states = within(screen.getByRole("radiogroup", { name: "Where people are now" }));
    fireEvent.click(states.getByRole("radio", { name: /Inpatient/u }));
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).toBeNull();
    fireEvent.click(states.getByRole("radio", { name: /Everyone/u }));
    expect(screen.queryByTestId("ward-patient-search-case-WF-001")).not.toBeNull();
  });
});
