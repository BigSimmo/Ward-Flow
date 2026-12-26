import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveChip, publishLiveClock } from "@/components/wf";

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

  it("shows the board's time, not the device's, and holds it while paused", () => {
    act(() => publishLiveClock("10:42 am"));
    const { rerender } = render(<LiveChip state="live" onTogglePause={() => {}} />);
    rerender(<LiveChip state="paused" onTogglePause={() => {}} />);
    act(() => publishLiveClock("10:43 am"));
    expect(screen.getByRole("button").getAttribute("aria-label")).toMatch(/^Paused since 10:42 am/);
    rerender(<LiveChip state="paused" age="9:15 am" onTogglePause={() => {}} />);
    expect(screen.getByText(/since 9:15 am/)).toBeTruthy();
  });

  it("uses the board's own clock when it has one, held at the pause (REG-127)", () => {
    act(() => publishLiveClock("4:12 pm"));
    const { rerender } = render(<LiveChip state="live" onTogglePause={() => {}} />);
    rerender(<LiveChip state="paused" onTogglePause={() => {}} />);
    expect(screen.getByText(/since 4:12 pm/)).toBeTruthy();
    act(() => publishLiveClock("4:13 pm"));
    expect(screen.getByText(/since 4:12 pm/)).toBeTruthy();
    act(() => publishLiveClock(undefined));
  });
});
