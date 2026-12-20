import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import React from "react";
import { WardTable } from "@/components/ward-management/ward-table/ward-table";
import { ArrivalTimeModal } from "@/components/ward-management/referrals/arrival-time-modal";
import { ToolFormTimes } from "@/components/ward-management/tools/ward-tool-form-times";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { typeDate } from "./helpers/type-date-time";

describe("Phase 6: Accessibility & Ergonomics Polish", () => {
  it("renders WardTable scroll container with keyboard-operable region attributes", () => {
    render(
      <WardTable testId="test-scroll-table" ariaLabel="Inpatient movement list">
        <thead>
          <tr>
            <th>Patient</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Hawthornby, M.</td>
            <td>Admitted</td>
          </tr>
        </tbody>
      </WardTable>,
    );

    const scrollContainer = screen.getByTestId("test-scroll-table");
    expect(scrollContainer).toHaveAttribute("tabindex", "0");
    expect(scrollContainer).toHaveAttribute("role", "region");
    expect(scrollContainer).toHaveAttribute("aria-label", "Inpatient movement list");
  });

  it("renders ArrivalTimeModal with an accessible group of ETA time buttons that fill the typed box", () => {
    const seed = seedWardFlowState();
    const movement = seed.movements[0];

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ArrivalTimeModal isOpen={true} onClose={() => {}} movement={movement} />
      </WardFlowProvider>,
    );

    const presetGroup = screen.getByRole("group", { name: /Estimated Time of Arrival/i });
    expect(presetGroup).toBeInTheDocument();

    // D-91 (31 Oct 2026): the kit's time buttons (Now, +15m, +30m, +1h) each say the time they set
    // and write it into the typed box. They are actions, not toggles, so they carry no aria-pressed
    // and none is pressed before a person picks one.
    const presetButtons = screen.getAllByRole("button", { name: /^(?:Now|\+\d+[mh]), sets \d{2}:\d{2}$/u });
    expect(presetButtons).toHaveLength(4);
    presetButtons.forEach((btn) => expect(btn).not.toHaveAttribute("aria-pressed"));

    fireEvent.click(screen.getByRole("button", { name: /^\+30m/u }));
    expect(screen.getByLabelText("Type the ETA")).toHaveValue("11:12");
  });

  it("gives every Form times control a visible label, so it is reachable by name from the keyboard", () => {
    // Form times replaced the MHA form calculator's tabbed panels (Tools review, 15 Oct 2026); the
    // Tools overhaul (#1316) moved it to the kit Menu and fields (ward-tool-form-times.tsx).
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToolFormTimes onNavigate={() => {}} />
      </WardFlowProvider>,
    );

    // The picker's name is its visible label and its value, so it reads "Form" before a choice.
    const form = screen.getByRole("button", { name: "Form Choose a form" });
    fireEvent.click(form);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^Form 3A/u }));
    expect(screen.getByTestId("ward-form-times-form")).toHaveAccessibleName(/^Form Form 3A/u);
    const dateBox = screen.getByLabelText("End date on form");
    typeDate(dateBox, "2026-09-26");
    // The kit's typed date box: a DD/MM/YYYY text box whose id is tied to its visible label.
    expect(dateBox).toHaveAttribute("type", "text");
    expect(dateBox).toHaveValue("26/09/2026");
    expect(dateBox.id).not.toBe("");
    const dateLabel = Array.from(document.querySelectorAll("label")).find((label) => label.htmlFor === dateBox.id);
    expect(dateLabel).toHaveTextContent("End date on form");
    // W14 (design audit, 5 Nov 2026): the kit typed HH:MM box, not the browser time picker.
    expect(screen.getByLabelText("End time on form")).toHaveAttribute("type", "text");
    // The result shows only a typed time (rule D5), so type one before reading it back.
    fireEvent.change(screen.getByLabelText("End time on form"), { target: { value: "09:15" } });
    expect(screen.getByTestId("ward-form-times-result")).toHaveTextContent(/^Form 3A/u);
  });
});
