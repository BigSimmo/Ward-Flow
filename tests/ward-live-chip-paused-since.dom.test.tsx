import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveChip } from "@/components/wf";

/** R24 (1 Dec audit): a paused Live chip says when it was paused. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-10-07T10:26:00+08:00"));
});
afterEach(() => vi.useRealTimers());

describe("Live chip paused since", () => {
  it("shows the time the pause began, and nothing while live", () => {
    const { rerender } = render(<LiveChip state="live" onTogglePause={() => {}} />);
    expect(screen.queryByText(/since/)).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    rerender(<LiveChip state="paused" onTogglePause={() => {}} />);
    expect(screen.getByText(/since 10:26 am/)).toBeTruthy();
    expect(screen.getByRole("button").getAttribute("aria-label")).toMatch(/^Paused since 10:26 am/);
    rerender(<LiveChip state="live" onTogglePause={() => {}} />);
    expect(screen.queryByText(/since/)).toBeNull();
  });
});
