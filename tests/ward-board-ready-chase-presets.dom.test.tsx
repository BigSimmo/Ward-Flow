// Item 194 (friction, Josh 18 Dec 2026): the clinically ready form's "Chase by" day takes Today,
// Tomorrow or +2 days in one tap. A day further out is still typed in the date box. The since day
// (a past date) gets no presets.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ClinicallyReadyControl } from "@/components/ward-management/board/ward-board-clinically-ready";
import type { Occupant } from "@/components/ward-management/board/ward-board-model";
import { DELAYED_DISCHARGE_REASONS } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY, perthMidnight } from "@/components/ward-management/ward-clock";

afterEach(cleanup);

const DAY_ZERO = perthMidnight(2026, 11, 1);
const NOW = 10 * MINUTES_PER_DAY + 9 * 60;

const onClear = vi.fn();

function renderForm(reason: string = DELAYED_DISCHARGE_REASONS[0]) {
  const raise = vi.fn(() => ({ ok: true }));
  const occupant = {
    key: "adm-1",
    clinicallyReady: { since: 8 * MINUTES_PER_DAY, reason },
  } as unknown as Occupant;
  render(
    <ClinicallyReadyControl
      occupant={occupant}
      arrivedAt={0}
      unitId="unit-1"
      now={NOW}
      dayZero={DAY_ZERO}
      raise={raise as never}
      dispatchAndReport={(record) => {
        record();
      }}
      onClear={onClear}
      nameFor={() => "Patient A"}
    />,
  );
  return raise;
}

describe("Chase by day presets (item 194)", () => {
  it("offers Today, Tomorrow and +2 days for the chase day only", () => {
    renderForm();
    const group = screen.getByRole("group", { name: "Chase by: quick days" });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole("group", { name: /quick days/u })).toHaveLength(1);
    for (const words of [/^Today/u, /^Tomorrow/u, /^\+2 days/u]) {
      expect(screen.getByRole("button", { name: words })).toHaveAttribute("aria-pressed", "false");
    }
  });

  it("a pick fills the date box and saves that day", () => {
    const raise = renderForm();
    fireEvent.click(screen.getByRole("button", { name: /^Tomorrow/u }));
    expect(screen.getByRole("button", { name: /^Tomorrow/u })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("ward-board-ready-chase")).toHaveValue("12/12/2026");
    fireEvent.click(screen.getByTestId("ward-board-ready-record"));
    expect(raise).toHaveBeenCalledWith(
      "SET_CLINICALLY_READY",
      expect.objectContaining({ ready: expect.objectContaining({ chaseBy: 11 * MINUTES_PER_DAY }) }),
    );
  });
});

describe("Clear ready date (REG-95)", () => {
  it("is offered on a recorded date and sends the clear, with its Undo, for this person", () => {
    const raise = renderForm();
    fireEvent.click(screen.getByRole("button", { name: /^Clear ready date/u }));
    expect(onClear).toHaveBeenCalledTimes(1);
    const [record, admissionId, who] = onClear.mock.calls[0]!;
    expect([admissionId, who]).toEqual(["adm-1", "Patient A"]);
    record();
    expect(raise).toHaveBeenCalledWith("SET_CLINICALLY_READY", expect.objectContaining({ ready: null }));
  });
});
