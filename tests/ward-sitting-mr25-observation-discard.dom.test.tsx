import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { askBeforeLosingObservation } from "@/components/ward-management/ward/observation-discard";
import { WardObservationControl } from "@/components/ward-management/ward/ward-observation-control";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { pickObservationLevel } from "./helpers/ward-choice-chips";

/* MR-25 (clinical sitting 26 Dec 2026): a chosen observation level is asked about before its box closes. */
const observation = { level: "general", intervalMinutes: null, reviewAt: null } as const;
function open() {
  render(<WardObservationControl observation={observation} now={NOW_ANCHOR} onSave={vi.fn()} />);
  fireEvent.click(screen.getByTestId("ward-observation-change"));
}

describe("an observation level chosen but not recorded", () => {
  afterEach(cleanup);

  it("closes at once when nothing was changed", () => {
    open();
    const leave = vi.fn();
    askBeforeLosingObservation(leave);
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it("asks first, keeps the choice on Keep editing, and leaves only on Discard", () => {
    open();
    pickObservationLevel("within_sight");
    const leave = vi.fn();
    act(() => void askBeforeLosingObservation(leave));
    expect(leave).not.toHaveBeenCalled();
    const question = screen.getByRole("alertdialog", { name: "Discard the observation level?" });
    expect(question).toHaveAccessibleDescription(/The level you chose is not recorded yet\./);
    expect(question).toContainElement(document.activeElement as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-observation-save")).toBeVisible();
    act(() => void askBeforeLosingObservation(leave));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(leave).toHaveBeenCalledTimes(1);
    askBeforeLosingObservation(leave);
    expect(leave).toHaveBeenCalledTimes(2);
  });
});
