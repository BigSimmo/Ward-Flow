// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DayPresets } from "@/components/wf";

describe("DayPresets (item 7)", () => {
  it("offers Today, Tomorrow and +2 days and reports the pick", () => {
    const onPick = vi.fn();
    render(<DayPresets label="Leaving day" value={0} onPick={onPick} />);
    const group = screen.getByRole("group", { name: "Leaving day: quick days" });
    expect(group.querySelectorAll("button")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "+2 days" }));
    expect(onPick).toHaveBeenCalledWith(2);
  });

  it("picks nothing for null and shows a recorded day outside the three without offering it", () => {
    const onPick = vi.fn();
    const { rerender } = render(<DayPresets label="Leaving day" value={null} onPick={onPick} />);
    for (const name of ["Today", "Tomorrow", "+2 days"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("aria-pressed", "false");
    }
    rerender(<DayPresets label="Leaving day" value={5} otherLabel="In 5 days" onPick={onPick} />);
    expect(screen.getByText("In 5 days")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("does nothing while unavailable", () => {
    const onPick = vi.fn();
    render(<DayPresets label="Leaving day" value={0} onPick={onPick} unavailable />);
    fireEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    expect(onPick).not.toHaveBeenCalled();
  });
});
