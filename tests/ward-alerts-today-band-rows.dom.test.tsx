import { raisedCounts } from "@/components/ward-management/alerts/alerts-today-marks";
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TodayBand, markGapMinutes } from "@/components/ward-management/alerts/alerts-today-band";
import type { Instant } from "@/components/ward-management/ward-clock";

describe("Today band rows", () => {
  it("opens another row instead of drawing a fourth mark over the first", () => {
    const now = 600 as Instant;
    const raised = ["A1", "A2", "A3", "A4", "A5"].map((id) => ({
      id,
      at: 540 as Instant,
      shape: "act" as const,
      title: `Synthetic alert ${id}`,
    }));
    render(<TodayBand raised={raised} acted={[]} broadcasts={[]} now={now} onPick={() => {}} noTimeCount={0} />);
    const bottoms = raised.map((point) => screen.getByRole("button", { name: point.title }).style.bottom);
    expect(new Set(bottoms).size).toBe(raised.length);
    const track = screen.getByRole("group", { name: "Alerts raised and acted on today" });
    expect(track.style.height).toBe("calc(6px + 5 * var(--alerts-row, 26px))");
  });

  it("puts marks from before the window in the labelled Earlier lane, never at the first hour (V1-25)", () => {
    // Now 600 puts the window at 420 to 660 (todayWindow), so marks at 100, 200 and 300 are before it.
    const raised = [100, 200, 300].map((at, index) => ({
      id: `E${index}`,
      at: at as Instant,
      shape: "act" as const,
      title: `Synthetic early alert ${index}`,
    }));
    render(
      <TodayBand raised={raised} acted={[]} broadcasts={[]} now={600 as Instant} onPick={() => {}} noTimeCount={5} />,
    );
    const lane = screen.getByRole("group", { name: "Earlier today, and alerts with no time" });
    for (const point of raised) {
      const mark = within(lane).getByRole("button", { name: point.title });
      expect(mark.style.left).toBe("");
    }
    expect(lane).toHaveTextContent("5 no time");
    expect(screen.queryByText(/with no time, not shown/u)).toBeNull();
  });

  describe("marks never overlap into small targets (A8, accessibility check 2 Nov 2026)", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("needs more minutes between marks on a narrow track", () => {
      expect(markGapMinutes(0)).toBe(10);
      expect(markGapMinutes(1200)).toBe(10);
      // 26px of a 500px six-hour track is about 19 minutes.
      expect(markGapMinutes(500)).toBe(19);
      expect(markGapMinutes(320)).toBe(30);
    });

    // C-7 (26 Dec 2026): one column for each 15 minutes; a mark sits at the middle of its column.
    it("stacks marks in one column for each 15 minutes", () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
      const raised = [540, 546, 552, 558].map((at, index) => ({
        id: `T${index}`,
        at: at as Instant,
        shape: "wait" as const,
        title: `Synthetic transport alert ${index}`,
      }));
      render(
        <TodayBand raised={raised} acted={[]} broadcasts={[]} now={600 as Instant} onPick={() => {}} noTimeCount={0} />,
      );
      const bottoms = raised.map((point) => screen.getByRole("button", { name: point.title }).style.bottom);
      const lefts = raised.map((point) => screen.getByRole("button", { name: point.title }).style.left);
      // 9:00, 9:06 and 9:12 share a column on three rows; 9:18 starts the next column at its foot.
      expect(new Set(lefts.slice(0, 3)).size).toBe(1);
      expect(new Set(bottoms.slice(0, 3)).size).toBe(3);
      expect(lefts[3]).not.toBe(lefts[0]);
      expect(bottoms[3]).toBe(bottoms[0]);
    });
  });
});

describe("Raised today counts only today (REG-305)", () => {
  it("counts an alert open since an earlier day apart", () => {
    const now = (2 * 1440 + 600) as Instant;
    const entries = [{ raised: now - 30 }, { raised: now - 1440 }, { raised: now - 2000 }, { raised: undefined }];
    expect(raisedCounts(entries, now)).toEqual({ raised: 1, raisedEarlier: 2 });
  });
});
