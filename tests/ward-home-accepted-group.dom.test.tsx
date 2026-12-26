import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// jsdom has no App Router context for next/link.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { actNowOrder } from "@/components/ward-management/act-now-order";
import { acceptedPullShown } from "@/components/ward-management/accepted-pull-group";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

/** Audit 13 Dec 2026 (D-436 item 2, D-437, V1-3). Synthetic seed data only. */
describe("Home's Accepted, bed not pulled group", () => {
  it("shows five rows, then all of them, oldest first as the list arrives", () => {
    const rows = [1, 2, 3, 4, 5, 6, 7];
    expect(acceptedPullShown(rows, false)).toEqual([1, 2, 3, 4, 5]);
    expect(acceptedPullShown(rows, true)).toEqual(rows);
    expect(acceptedPullShown([1, 2], false)).toEqual([1, 2]);
    // The kit's fold rule: never a "Show all" that reveals a single row.
    expect(acceptedPullShown([1, 2, 3, 4, 5, 6], false)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("orders Act now yours first, then not yet seen, then oldest first (the Alerts order)", () => {
    const entry = (id: string, mine: boolean, raised: number, seen = false) => ({
      id,
      group: "act" as const,
      mine,
      raised: raised as never,
      seen: seen ? { at: 0 as never, by: "x" } : undefined,
    });
    const list = [entry("a", false, 1), entry("b", true, 5), entry("c", true, 2, true), entry("d", true, 3)];
    expect([...list].sort(actNowOrder).map((item) => item.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("draws the tag once on a header with the count, neutral rows, and Show all", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <CoordinatorScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const group = screen.getByTestId("home-accepted-group");
    const rows = within(group).getByTestId("home-accepted-to-pull");
    // Clinical sitting 26 Dec 2026, Q16: accepted referrals and yeses on Ask wards share this list.
    const ROWS = "[data-pull-unit-id], [data-alert-id]";
    const listed = rows.querySelectorAll(ROWS);
    const head = within(group).getByRole("heading", { name: /Accepted, bed not pulled/u });
    const total = Number(head.textContent?.match(/(\d+)/u)?.[1]);
    expect(total).toBeGreaterThan(0);
    // The order sits behind the ⓘ (Josh, 26 Dec 2026), and names the wait shown (clinical sitting 26 Dec 2026, home-home-8).
    fireEvent.click(within(head).getByRole("button", { name: "About this order" }));
    expect(screen.getByText("Order: longest first.")).toBeInTheDocument();
    const folds = total - 5 >= 2;
    expect(listed).toHaveLength(folds ? 5 : total);
    // The rows no longer repeat the tag; the header says it once.
    for (const row of listed) expect(row).not.toHaveTextContent("Accepted, bed not pulled");
    // D-437 (MIND-10): no pull limit runs before the pull, so every accepted row is neutral, never red.
    expect(rows.querySelector('[data-wf-glyph="danger"]')).toBeNull();
    expect(rows.querySelectorAll('[data-wf-glyph="neutral"]').length).toBe(listed.length);
    if (folds) {
      fireEvent.click(within(group).getByRole("button", { name: `Show all ${total}` }));
      expect(rows.querySelectorAll(ROWS)).toHaveLength(total);
    }
    // V1-3: Act now says its order, as Alerts does.
    fireEvent.click(
      within(screen.getByRole("heading", { name: /^Act now/u })).getByRole("button", { name: "About this order" }),
    );
    expect(screen.getByText("Order: yours, then not yet seen, then oldest.")).toBeInTheDocument();
  });
});
