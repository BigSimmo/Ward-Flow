import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveChip, publishLiveRefresh } from "@/components/wf";

/**
 * Item 4 (30 Nov 2026 rulings, hazard H-28): on the shared board a page's Pause ends by itself after
 * five minutes. The demo device publishes no shared refresh, and its Pause is unchanged (D-229).
 */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
});
afterEach(() => {
  act(() => publishLiveRefresh(undefined));
  vi.useRealTimers();
});

describe("Pause ends by itself on the shared board only", () => {
  it("resumes a paused shared-board page after five minutes", () => {
    act(() => publishLiveRefresh({ unavailable: false, receivedAt: Date.now(), staleAfterMs: 60_000 }));
    const toggle = vi.fn();
    render(<LiveChip state="paused" onTogglePause={toggle} />);
    act(() => vi.advanceTimersByTime(5 * 60_000 - 1000));
    expect(toggle).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it("never resumes a live chip, and a resume by hand cancels the timer", () => {
    act(() => publishLiveRefresh({ unavailable: false, receivedAt: Date.now(), staleAfterMs: 60_000 }));
    const toggle = vi.fn();
    const view = render(<LiveChip state="paused" onTogglePause={toggle} />);
    act(() => vi.advanceTimersByTime(60_000));
    view.rerender(<LiveChip state="live" onTogglePause={toggle} />);
    act(() => vi.advanceTimersByTime(10 * 60_000));
    expect(toggle).not.toHaveBeenCalled();
  });

  it("leaves the demo device's Pause held (D-229)", () => {
    const toggle = vi.fn();
    render(<LiveChip state="paused" onTogglePause={toggle} />);
    act(() => vi.advanceTimersByTime(30 * 60_000));
    expect(toggle).not.toHaveBeenCalled();
  });
});
