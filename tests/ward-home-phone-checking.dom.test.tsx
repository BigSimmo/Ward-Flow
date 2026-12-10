import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider } from "@/components/wf";

vi.mock("@/components/ward-management/coordinator/home-layout", () => ({ useHomeLayout: () => "phone" }));
// Phone Home's "More for this list" menu opens Alerts history through the app router.
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/**
 * P109 (27 Oct 2026): a stale bed count or a ward not reporting must stay visible on a phone.
 * Plan 2i (Josh, 4 Nov 2026, question 5): the phone hero folds to its title and next step, so the
 * Checking line now sits under the step, and the hero foot is not drawn on a phone.
 */
describe("phone Home Checking line", () => {
  it("counts recorded stale confirmations without calling those wards non-reporting", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <CoordinatorScreen />
        </ToastProvider>
      </WardFlowProvider>,
    );
    // Batch 4 item 24 (D-142): the line ends with a pointer to the old outage packs, when any.
    // Root-cause fix 3.3: packs never printed are counted and worded apart from packs over 24h old.
    const line = screen.getByTestId("home-next-checking");
    // Fix round 2: each part has a long and a phone-short text; the long one is what wider boxes show.
    const longText = (el: HTMLElement) => {
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('[class*="shortText"]').forEach((node) => node.remove());
      return clone.textContent ?? "";
    };
    expect(longText(line)).toMatch(
      /^Checking: [1-9]\d* bed counts? to confirm, 0 wards not reporting(, \d+ downtime packs? never printed)?(, \d+ over 24h old)?$/,
    );
    expect(longText(screen.getByTestId("home-next-old-packs"))).toMatch(/^\d+ downtime packs? never printed$/);
    expect(screen.getAllByTestId("home-next-checking")).toHaveLength(1);
    expect(line.closest("[data-wf-hero-next]")).not.toBeNull();
    expect(screen.queryByTestId("wf-checking-foot")).not.toBeInTheDocument();
  });
});
