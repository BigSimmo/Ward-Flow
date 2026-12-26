import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { MovementsScreen } from "@/components/ward-management/movements/movements-screen";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * P099 (Josh, 27 Oct 2026, 10:32 PM AWST): the Movements row's wait cue is about time waited in ED,
 * not a form deadline, so it never says "Due soon" or "Overdue". Since the clinical sitting of
 * 26 Dec 2026 (Q15) it carries no "Long wait" or "Over target" flag either: it names its clock.
 * Form-deadline chips elsewhere keep their own words.
 */
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

function waitCells(): HTMLElement[] {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <MovementsScreen />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Show all \d+$/u }));
  const rows = document.querySelectorAll<HTMLElement>("[data-ward-primitive='record-row'][data-record-key]");
  const cells: HTMLElement[] = [];
  rows.forEach((row) => {
    const timer = row.querySelector<HTMLElement>("[role='timer']");
    if (timer?.parentElement?.parentElement) cells.push(timer.parentElement.parentElement);
  });
  return cells;
}

describe("Movements row ED wait words (P099)", () => {
  // Clinical sitting 26 Dec 2026, Q15 (RR-01) and N-09: a wait names its clock and is never flagged.
  it("names the clock and flags no wait, however long", () => {
    const cells = waitCells();
    expect(cells.length).toBeGreaterThan(0);
    const text = cells.map((cell) => cell.textContent ?? "");
    for (const t of text) expect(t).not.toMatch(/Due soon|Overdue/u);
    for (const t of text) expect(t).not.toMatch(/Over target|Long wait/u);
    expect(text.some((t) => t.includes("in ED"))).toBe(true);
    for (const cell of cells) expect(cell.querySelector("svg")).toBeNull();
  });
});
