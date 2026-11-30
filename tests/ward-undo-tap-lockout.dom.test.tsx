// Item 30 (30 Nov 2026 rulings, MECH-1): after any Undo fires, a second Undo tap within half a
// second is ignored, so a neighbouring Undo that moves under the finger cannot undo another step.
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RowUndo } from "@/components/wf/row-undo";
import { UNDO_TAP_LOCKOUT_MS } from "@/components/wf/undo-tap-lockout";

afterEach(() => {
  vi.useRealTimers();
});

describe("stacked row Undo buttons share one half-second lockout", () => {
  it("acts on the first tap, ignores a second Undo within the window, and allows one after", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T02:00:00Z"));
    const first = vi.fn();
    const second = vi.fn();
    const until = Date.now() + 60 * 60 * 1000;
    render(
      <>
        <RowUndo verb="pull" until={until} now={Date.now()} onUndo={first} who="Person A" />
        <RowUndo verb="pull" until={until} now={Date.now()} onUndo={second} who="Person B" />
      </>,
    );
    const [a, b] = screen.getAllByRole("button", { name: /Undo pull/ });
    fireEvent.click(a!);
    fireEvent.click(b!);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() + UNDO_TAP_LOCKOUT_MS);
    fireEvent.click(b!);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
