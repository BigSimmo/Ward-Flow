import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Build plan `docs/history/plans-2026-09/2026-09-17-build-plan-screens.md`, task A3 (item 52, owner
 * answer 52). `ward-rail.tsx`'s own header used to explain why the chosen service was left out of
 * the rail entirely (a colour-only `.svcStripe` bar, omitted as a judgement call). Owner answer 52
 * resolved that call: the rail now carries the chosen service too, but as a WORD next to a small
 * dot, never a colour-only bar — exactly build plan §3's "Rail (52)" wording.
 *
 * Three facts, each its own `it()`:
 * 1. Open, with a service chosen: the exact words "Service: South Metro".
 * 2. Closed, the same service chosen: just "South" — the short form, no "Service:" prefix.
 * 3. All services (nothing chosen): nothing renders at all — no dot, no word.
 *
 * Plus rail-figure truthfulness: the handover countdown comes from the demonstration clock
 * (including "Handover Due" after 15:00 on that clock), and bed-alert totals are derived rather
 * than hardcoded. The board time itself shows once, in the top bar (A7, overall review).
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const route = { pathname: "/bedchart" };
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import { NextRailBody as WardRail } from "@/components/ward-management/shell-next/next-rail-body";
// CB-1 (Josh, 6 Nov 2026): the Metro occupancy case stays on the retired rail until Josh decides. The
// live rail reads Metro aloud as "Metro 86%", without the "full" this case pins, and prints it as
// "Metro 86%" on its own line (WF-44), so it has no equivalent of the retired wording.
import { WardRail as RetiredWardRail } from "@/components/ward-management/shell/ward-rail";
import { setRailOpenPreference } from "@/components/ward-management/shell/ward-rail-preferences";
import { deriveServiceBedAlerts } from "@/components/ward-management/shell/ward-service-bed-alerts";
import { resetServiceScopeForTests, setServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function renderRail(initialNow: number = NOW_ANCHOR, Rail: () => ReactNode = WardRail) {
  return render(
    <WardFlowProvider initialNow={initialNow}>
      <Rail />
    </WardFlowProvider>,
  );
}

function seededBedAlerts() {
  const state = seedWardFlowState();
  return deriveServiceBedAlerts(state.units, state.bedReleases);
}

beforeEach(() => {
  route.pathname = "/bedchart";
  // Same jsdom rAF guard `tests/ward-shell-third-edition.dom.test.tsx` carries — the rail always
  // mounts a `<Sheet>` for "More pages", whose open-focus controller schedules via rAF even closed.
  if (typeof window.requestAnimationFrame !== "function") {
    window.requestAnimationFrame = ((cb: FrameRequestCallback) =>
      setTimeout(() => cb(Date.now()), 0) as unknown as number) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = ((id: number) =>
      clearTimeout(id as unknown as ReturnType<typeof setTimeout>)) as typeof window.cancelAnimationFrame;
  }
});

afterEach(() => {
  resetServiceScopeForTests();
  setRailOpenPreference(true);
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.documentElement.removeAttribute("data-rail");
  vi.useRealTimers();
});

describe("the rail's chosen-service word (item 52)", () => {
  // v6 rail (7 October 2026): the control read "All pages". B1 (Josh, 19 Oct 2026): the rail shows
  // the role's own menu and the control is More, which opens every other page.
  it("keeps all pages reachable from the desktop More control", () => {
    renderRail();
    expect(screen.getAllByRole("button", { name: "Menu" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "More pages" }));
    const navigation = screen.getByRole("dialog", { name: "More pages" });
    expect(within(navigation).getByRole("link", { name: /Statistics/i })).toHaveAttribute(
      "href",
      "/bedchart/statistics",
    );
    expect(within(navigation).getByRole("link", { name: "Legal forms" })).toHaveAttribute(
      "href",
      "/bedchart/legal-forms",
    );
  });

  it('reads "Service: South Metro" when the rail is open', () => {
    setRailOpenPreference(true);
    setServiceScope("South Metro");
    renderRail();
    expect(screen.getByTestId("ward-rail-service")).toHaveTextContent("Service: South Metro");
    // F-78: the service is its word only; no brand-colour dot.
    expect(screen.queryByTestId("ward-rail-service-dot")).not.toBeInTheDocument();
  });

  it('reads just "South" when the rail is closed — the short form, not the full name', () => {
    setRailOpenPreference(false);
    setServiceScope("South Metro");
    renderRail();
    expect(screen.getByTestId("ward-rail-service").textContent).toBe("South");
  });

  it("renders nothing under All services — no dot, no word", () => {
    setRailOpenPreference(true);
    setServiceScope(null);
    renderRail();
    expect(screen.queryByTestId("ward-rail-service")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-rail-service-dot")).not.toBeInTheDocument();
  });
});

describe("board time in the menu, not the header (D-258)", () => {
  it("shows no clock in the header, and the rail's shift card carries the board time", () => {
    // NOW_ANCHOR is 10:42 on the demonstration clock.
    setRailOpenPreference(true);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
        <WardBar />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-bar-demo-clock")).not.toBeInTheDocument();
    const clock = screen.getByTestId("ward-rail-live-clock");
    expect(clock).toHaveTextContent("10:42");
    // RC 2.6 (F-113): the board clock is the demo's scripted time, so it carries no real-time zone label.
    expect(clock).not.toHaveTextContent("AWST");
    expect(clock.textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/);
    expect(clock.closest("[title]")).toHaveAttribute("title", expect.stringMatching(/^Board time 10:42 am\./u));
  });
});

describe("rail handover countdown", () => {
  it("shows the handover countdown from the pinned board time, and no clock of its own", () => {
    // NOW_ANCHOR is 10:42. Day shift ends 15:00 → remaining 4 h 18 min.
    setRailOpenPreference(true);
    renderRail(NOW_ANCHOR);

    // The shift card's clock is a title, never a second labelled Board time control (D-258).
    expect(screen.queryByLabelText(/Board time 10:42/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Live Time")).not.toBeInTheDocument();

    const countdown = screen.getByRole("link", { name: /Handover countdown:/i });
    expect(countdown).toHaveAccessibleName(/4 h 18 min/);
    expect(countdown).toHaveTextContent("4 h 18 min");
    expect(countdown.textContent).not.toContain("3 h 38 min");
  });

  it('shows "Handover Due" during the shift changeover window and never the literal "3 h 38 min"', () => {
    // 14:55 on the demonstration day (within 15m of 15:00 shift end) — not the computer's wall clock.
    setRailOpenPreference(true);
    renderRail(14 * 60 + 55);

    const countdown = screen.getByRole("link", { name: /Handover countdown:/i });
    expect(countdown).toHaveAccessibleName(/Handover Due/);
    // v6 rail (7 October 2026): the visible chip reads "due now"; the accessible name keeps "Handover Due".
    expect(countdown).toHaveTextContent("due now");
    expect(countdown.textContent).not.toContain("3 h 38 min");
    expect(document.body.textContent).not.toContain("3 h 38 min");
  });
});

describe("rail bed alerts (live figures)", () => {
  it("shows a free-bed header that equals the sum of derived service rows", async () => {
    setRailOpenPreference(true);
    renderRail();
    const expected = seededBedAlerts();
    const rowSum = expected.services.reduce((sum, row) => sum + row.freeBeds, 0);
    expect(expected.totalFreeBeds).toBe(rowSum);

    const trigger = screen.getByTestId("ward-rail-capacity-alerts-trigger");
    await act(async () => {
      trigger.click();
    });

    // Audit 24-4 NA2-08: the header chip reads "N beds ready" (`readyBedsNow`, Capacity's word) and
    // each service row "N of M ready", in place of v6's "N unoccupied beds" / "N of M free".
    const header = screen.getByTestId("ward-rail-bed-alerts-free");
    expect(header).toHaveTextContent(`All wards ${expected.totalFreeBeds} ready`);
    // R-BEDS-5: the definition sits behind a tap-to-open ⓘ (D-224), not in a sentence.
    expect(within(header).getByRole("button", { name: "About Ready" })).toBeInTheDocument();
    expect(header).not.toHaveTextContent("unoccupied");

    const rows = screen.getAllByTestId("ward-rail-bed-alert-row");
    expect(rows).toHaveLength(expected.services.length);
    for (const row of expected.services) {
      const match = rows.find((element) => element.textContent?.includes(row.name));
      expect(match, `no Beds nearly full row for ${row.name}`).toBeDefined();
      expect(match).toHaveTextContent(`${row.freeBeds} of ${row.totalBeds} ready`);
    }
  });

  it("labels Metro occupancy from the three metro services only — not a fixed 96.4%", () => {
    setRailOpenPreference(true);
    renderRail(NOW_ANCHOR, RetiredWardRail);
    const expected = seededBedAlerts();
    const trigger = screen.getByTestId("ward-rail-capacity-alerts-trigger");
    expect(trigger.textContent).not.toContain("96.4%");
    expect(expected.metroOccupancyPercent).not.toBeNull();
    // The new sidebar's capacity card (Josh, 30 Oct 2026): one row per place, its name, meter and
    // occupancy as a whole percent (CL-9), read aloud as "Metro 86% full".
    expect(trigger).toHaveTextContent(`Metro${Math.round(expected.metroOccupancyPercent!)}%`);
    expect(trigger.textContent).toContain(`Metro ${Math.round(expected.metroOccupancyPercent!)}% full`);
  });
});

/** The button's spoken name: its text without the aria-hidden visible parts (the name is screen-reader text, not an aria-label). */
function spokenName(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return element.getAttribute("aria-label") ?? copy.textContent ?? "";
}

describe("rail bed alert count (#793)", () => {
  it("says it counts services over the bed alert line, never a bare 'N alerts' like the Alerts page", () => {
    setRailOpenPreference(true);
    renderRail();
    const trigger = screen.getByTestId("ward-rail-capacity-alerts-trigger");
    const label = spokenName(trigger);
    expect(label).toMatch(/Beds nearly full: (None|\d+) at or over 95% full/u);
    expect(label).not.toMatch(/\b(No alerts|\d+ alerts?)\b/u);
  });
});
