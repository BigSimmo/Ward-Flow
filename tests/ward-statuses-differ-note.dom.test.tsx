// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StatusesDifferNote } from "@/components/ward-management/statuses-differ-note";

afterEach(cleanup);

describe("the Statuses differ note", () => {
  it("names both recorded statuses without opening the row underneath, and closes on Escape", () => {
    const openRow = vi.fn();
    render(
      <div onClick={openRow}>
        <StatusesDifferNote
          id="WF-1"
          here="This movement"
          hereStatus="Voluntary"
          recordStatus="Involuntary inpatient"
        />
      </div>,
    );
    const button = screen.getByRole("button", { name: /^Statuses differ/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    // REG-83: a legal warning still prints, though globals.css hides every unmarked button on paper.
    expect(button).toHaveAttribute("data-print-show");

    fireEvent.click(button);
    const note = document.querySelector('[role="note"]');
    expect(note).toHaveTextContent("This movementVoluntary");
    expect(note).toHaveTextContent("Patient recordInvoluntary inpatient");
    expect(note).toHaveTextContent("Check which is current.");
    expect(openRow).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.querySelector('[role="note"]')).toBeNull();
    expect(button).toHaveFocus();
  });
});
