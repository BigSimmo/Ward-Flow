import {
  acceptedInEdAt,
  acceptedNotPulledInEd,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// Handover reads the router (audit four): a stub, as the other screen tests give it.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { edOpenSummaries } from "@/components/ward-management/ed/ed-home-derivations";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { bedMeetingSheet } from "@/components/ward-management/capacity/bed-meeting-derivations";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { heroHighlights } from "@/components/ward-management/movements/movements-screen-helpers";
import { StatisticsScreen } from "@/components/ward-management/statistics/statistics-screen";
import { activeActNowItems } from "@/components/ward-management/ward-act-now-items";
import { alertPersonKey } from "@/components/ward-management/ward-alerts-figures";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import {
  ED_SEVERE_PRESSURE_WAIT_MINUTES,
  LONG_WAIT_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import { filterMenuItem } from "./helpers/delays-interactions";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { openEdJourneys, openJourneySplit } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Overall review, 20 Oct 2026, "fix before the next demonstration" item 1: every count label has one
 * meaning. These read the rendered words against the shared selectors on the seeded day, so a screen
 * that drifts back to its own count, or its old words, fails here.
 */
const state = seedWardFlowState();
const split = openJourneySplit(state.movements);

function inProvider(node: React.ReactNode) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>);
}

describe("count labels say what they count", () => {
  it("Waiting leads with the one waiting figure and leaves the people in transit to their group heading", () => {
    inProvider(<DelaysScreen />);
    const hero = screen.getByTestId("delays-hero");
    expect(split.notWaiting.in_transit, "the seed has people in transit").toBeGreaterThan(0);
    // Page tops (Josh, 9 Nov 2026): the title is "ED waits right now"; the figures lead with the
    // one waiting count and name the people in transit beside it.
    const stats = within(hero).getByRole("group", { name: "Filter by the headline counts" });
    expect(within(stats).getByTestId("delays-stat-waiting").textContent).toBe(
      // FLOW-1: accepted, bed not pulled, in an ED are waiting too.
      `${split.waiting + acceptedNotPulledInEd(acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements)).length} in ED`,
    );
    // Item 76 (Josh, 19 Dec 2026): in transit is counted once, on its group heading, not in the figures.
    expect(stats).not.toHaveTextContent("in transit");
    // Audit four item 54: the list head says "Waiting" only; its "N of N" count shows only once the list is
    // narrowed, since the hero already gives the counts. Unnarrowed, the list holds everybody.
    expect(screen.queryByTestId("delays-shown-count")).toBeNull();
  });

  it("Waiting keeps its views and drops the chips that repeated them", () => {
    inProvider(<DelaysScreen />);
    const waiting = screen.getByRole("region", { name: "Waiting" });
    // Simplification mock-up (26 Nov 2026): the views are items of the list head's one Filters menu.
    expect(filterMenuItem(/^Due soon or on you/u)).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(within(waiting).queryByRole("button", { name: /^12h\+/u })).toBeNull();
    expect(within(waiting).queryByRole("button", { name: /^No update 2h\+/u })).toBeNull();
    // "Yours" read as the Needs me now view; the tile is whose move it is, in different words.
    expect(screen.getByTestId("delays-owner-yours")).toHaveTextContent("Waiting on you");
    expect(screen.getByTestId("delays-owner-yours")).not.toHaveTextContent(/Yours/u);
  });

  it("an ED's title says how its board splits, and the waiting part is its own tile", () => {
    inProvider(<EdScreen edId="rph-ed" />);
    const rphSummary = edOpenSummaries(state.movements, NOW_ANCHOR).find((summary) => summary.ed.id === "rph-ed")!;
    // FLOW-1: accepted, bed not pulled, in this ED are waiting too.
    const rph = {
      waiting:
        rphSummary.waiting +
        acceptedInEdAt(
          acceptedNotPulledInEd(acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements)),
          rphSummary.ed.siteCode,
        ),
    };
    // Audit two #91: the split is read in the first figure's breakdown, over the people it counts.
    fireEvent.click(screen.getByTestId("ward-ed-figure-on-board-breakdown"));
    const popup = screen.getByRole("dialog");
    expect(within(popup).getByText("Waiting").parentElement).toHaveTextContent(new RegExp(`${rph.waiting}`, "u"));
    expect(within(popup).getByText("In transit")).toBeInTheDocument();
    fireEvent.keyDown(popup, { key: "Escape" });
    // Page tops (Josh, 9 Nov 2026): this department's
    // waiting count is its own cell on the hero's "Switch ED" band (other departments' cells are links
    // named "N waiting"; this one is not a link).
    expect(screen.getByText("Waiting at each ED. The board also includes people in transit.")).toBeVisible();
    const band = screen.getByRole("list", { name: "Switch ED" });
    const rphTile = within(band).getByTestId("ward-ed-switch-rph-ed");
    expect(rphTile.querySelector('[class*="cellValue"]')).toHaveTextContent(new RegExp(`^${rph.waiting}$`, "u"));
    expect(rphTile).toHaveTextContent(new RegExp(`^RPH\\s*${rph.waiting}`, "u"));
  });

  // Q111/Q112 (Josh, 1 Nov 2026): Act now counts accepted referrals with no bed pulled, as Home
  // does, with no "new to you" clause. Page tops (Josh, 9 Nov 2026): the counts are the top's first
  // two figures, "{act} act now" then "{waiting} waiting", under the title "Alerts needing a person".
  // Clinical sitting 26 Dec 2026, Q16 and Q18: accepted is no longer act now, and a person counts once.
  it("Alerts leads with Home's Act now figure, then the waiting figure", () => {
    inProvider(<AlertsScreen />);
    const actNow = new Set(activeActNowItems(state, NOW_ANCHOR).map((item) => alertPersonKey(item))).size;
    expect(actNow).toBeGreaterThan(0);
    const figures = within(screen.getByTestId("ward-alerts-top")).getByRole("group", { name: "Figures" });
    // HeroFigures puts a space between a figure and its label (spoken "4 act now").
    expect(figures.textContent).toMatch(new RegExp(`^${actNow} ?act now\\d+ ?waiting`, "u"));
    expect(screen.getByTestId("ward-alerts-top").textContent).not.toMatch(/new to you/u);
  });

  // Audit 6 (Josh, 20 Oct 2026): the figures the audit found still counting for themselves.
  it("Statistics names open ED movements and retains them through transit", () => {
    // FLOW-1: plus the people in an ED accepted by a ward with no bed pulled yet (no movement exists).
    const expected =
      state.movements.filter(
        (movement) => isOpen(movement) && movement.sourceAdmissionId === undefined && movement.originEdId !== undefined,
      ).length +
      acceptedNotPulledInEd(acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements)).length;
    inProvider(<StatisticsScreen />);
    const chips = screen.getByRole("group", { name: "Network at a glance" });
    // Page tops (9 Nov 2026): the count is a hero figure, a number then its label.
    const journeys = within(chips)
      .getByText("Open ED movements", { exact: true })
      .closest<HTMLElement>("[data-wf-hero-figure]")!;
    expect(
      openEdJourneys(
        state.movements,
        NOW_ANCHOR,
        acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements),
      ).total,
    ).toBe(expected);
    expect(journeys.textContent).toBe(`${expected} Open ED movements`);
  });

  it("Handover's Act now is Alerts' act-now list, with flagged urgent on its own line", () => {
    inProvider(<HandoverPage />);
    // Page tops (9 Nov 2026): the top's figures; "urgent" (flagged urgent) is its own figure.
    const strip = screen.getByTestId("ward-handover-hero");
    // Audit 24-4 decision 5 (Josh): the figure's spoken name gives people and alerts separately.
    const act = within(strip).getByRole("button", { name: /^\d+ act now ?\(\d+ (?:person|people), \d+ alerts?\)$/u });
    expect(act).toHaveTextContent(new RegExp(`, ${activeActNowItems(state, NOW_ANCHOR).length} alerts?\\)$`, "u"));
    expect(within(strip).getByRole("button", { name: /^\d+ flagged urgent$/u })).toBeInTheDocument();
  });

  // NA3-03 (audit 26 Oct 2026): and only people still in an ED, as Waiting counts them.
  it("Over 8h counts 8 hours or more in an ED, past 24 hours included", () => {
    const at = NOW_ANCHOR + 13 * 60 + 15;
    const over = heroHighlights(at, LONG_WAIT_MINUTES).find((highlight) => highlight.id === "over")!;
    const open = state.movements.filter(isOpen);
    const expected = open.filter(
      (movement) => isWaitingInEd(movement) && at - movement.openedAt >= ED_SEVERE_PRESSURE_WAIT_MINUTES,
    ).length;
    expect(open.some((movement) => at - movement.openedAt >= LONG_WAIT_MINUTES)).toBe(true);
    expect(open.filter(over.test).length).toBe(expected);
  });

  it("the TV's over 24 hours is everyone in an ED for 24 hours or more", () => {
    const at = NOW_ANCHOR + 13 * 60 + 15;
    const sheet = bedMeetingSheet({
      units: state.units,
      movements: state.movements,
      bedReleases: state.bedReleases,
      admissions: state.admissions,
      leaveBeds: state.leaveBeds,
      now: at,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      service: null,
      nameOf: (movement) => movement.id,
    });
    const expected = state.movements.filter(
      (movement) => isWaitingInEd(movement) && at - movement.openedAt >= LONG_WAIT_MINUTES,
    ).length;
    expect(expected).toBeGreaterThan(0);
    expect(sheet.ed.overLongWait).toBe(expected);
  });
});
