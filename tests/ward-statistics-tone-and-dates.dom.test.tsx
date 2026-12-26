import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { WeeklyReportScreen } from "@/components/ward-management/reports/weekly-report-screen";
import { StatisticsCommunityScreen } from "@/components/ward-management/statistics/statistics-community-screen";
import { isPastDate } from "@/components/ward-management/statistics/statistics-dates";
import { StatisticsEdsIndexScreen } from "@/components/ward-management/statistics/statistics-eds-index";
import { StatisticsOverviewScreen } from "@/components/ward-management/statistics/statistics-overview-screen";
import { StatisticsServicesIndexScreen } from "@/components/ward-management/statistics/statistics-services-index";
import { StatisticsTeamsIndexScreen } from "@/components/ward-management/statistics/statistics-teams-index";
import { demoDayZero, MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { ToastProvider, WF_PHONE_QUERY } from "@/components/wf";

import { WorkedExamplesOn } from "./helpers/ward-worked-examples-on";

/**
 * Remaining-pages audit, 13 Oct 2026, Should items on Statistics.
 *
 * stats-9: one tone rule for a long ED wait (red at the long-wait line, amber before) on Weekly as
 * on the ED page, and the week's figure says when it stops counting.
 * stats-10 (Josh, 13 Oct 2026): no service colour dot on Statistics phone rows.
 * stats-12: a planned discharge date already passed is marked, and counted beside "Due out within 7 days".
 */

function asPhone() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === WF_PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * The demo calendar's day zero comes from the wall clock unless pinned, and the weekly report's
 * "last full week" is counted from that day's weekday. With an unpinned day zero the seeded long
 * ED waits fall outside the last full week whenever the suite runs on a Sunday (Perth), so the
 * stats-9 list was absent and this file went red every Sunday. Pinned to a fixed Saturday so the
 * same seeded week is shown on every day of the week.
 */
const PINNED_DAY_ZERO = demoDayZero(new Date("2026-10-17T12:00:00+08:00")).getTime();

function renderInProvider(node: ReactNode, initialDayZero = PINNED_DAY_ZERO) {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR} initialDayZero={initialDayZero}>
        {node}
      </WardFlowProvider>
    </ToastProvider>,
  );
}

// The report opens on this week so far (14 Nov 2026); these cases read the last full week.
/** On a phone the weekly report's lower cards are folded to one line until tapped. */
function openEdWaits() {
  const fold = screen.getByRole("button", { name: /^ED waits first passing/u });
  expect(fold).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(fold);
  expect(fold).toHaveAttribute("aria-expanded", "true");
}

function chooseLastFullWeek() {
  fireEvent.click(screen.getByRole("radio", { name: "Last full week" }));
}

// A16-14 (D-175 item 1): the last full week's shorter waits are the Armadale worked examples, which
// are now opt-in, so these two cases turn them on (without them the week holds at most one wait).
describe("Weekly ED waits (stats-9)", () => {
  it("tones a wait of two days or more red, as the ED page does, and says when the figure stops", () => {
    asPhone();
    // Wednesday keeps the seeded two-day wait inside the previous week, so the
    // red-tone branch is exercised as well as the ordinary shorter waits.
    render(
      <ToastProvider>
        <WardFlowProvider
          initialNow={NOW_ANCHOR}
          initialDayZero={demoDayZero(new Date("2026-10-07T12:00:00+08:00")).getTime()}
        >
          <WorkedExamplesOn />
          <WeeklyReportScreen />
        </WardFlowProvider>
      </ToastProvider>,
    );
    chooseLastFullWeek();
    openEdWaits();
    // The seeded last full week has long waits, one still open (the audit's own example).
    const list = screen.getByRole("table", { name: /^ED waits first passing/u });
    const rows = within(list).getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.some(
        (row) => Number(/(\d+) d \d+ h/u.exec(row.querySelectorAll("td")[1]?.textContent ?? "")?.[1] ?? 0) >= 2,
      ),
    ).toBe(true);
    // D-39: never a WF- journey id; an AD- number or "Not yet admitted".
    expect(list.textContent).not.toMatch(/WF-/u);
    for (const row of rows) expect(row.textContent).toMatch(/^(AD-|Not yet admitted)/u);
    // the card foot says when the figure stops ("Waited to Sun 25 Oct").
    expect(screen.getByText(/^Waited to \w{3} \d{1,2} \w{3}$/u)).toBeInTheDocument();
    for (const row of rows) {
      const days = /(\d+) d \d+ h/u.exec(row.querySelectorAll("td")[1]?.textContent ?? "");
      const red = row.querySelector('svg[class*="danger"]');
      if (days && Number(days[1]) >= 2) expect(red, row.textContent ?? "").not.toBeNull();
      else expect(red, row.textContent ?? "").toBeNull();
    }
  });

  it("exercises both red and nonred waits in a deliberate Monday reporting calendar", () => {
    asPhone();
    const monday = demoDayZero(new Date("2026-10-12T12:00:00+08:00")).getTime();
    renderInProvider(
      <>
        <WorkedExamplesOn />
        <WeeklyReportScreen />
      </>,
      monday,
    );
    chooseLastFullWeek();
    openEdWaits();
    const rows = within(screen.getByRole("table", { name: /^ED waits first passing/u }))
      .getAllByRole("row")
      .slice(1);
    let redCount = 0;
    let nonredCount = 0;
    for (const row of rows) {
      const days = /(\d+) d \d+ h/u.exec(row.querySelectorAll("td")[1]?.textContent ?? "");
      const red = row.querySelector('svg[class*="danger"]');
      if (days && Number(days[1]) >= 2) {
        expect(red, row.textContent ?? "").not.toBeNull();
        redCount += 1;
      } else {
        expect(red).toBeNull();
        nonredCount += 1;
      }
    }
    expect(redCount).toBeGreaterThan(0);
    expect(nonredCount).toBeGreaterThan(0);
  });

  it("shows an honest empty previous week when the Sunday calendar predates the seeded waits", () => {
    asPhone();
    const sunday = demoDayZero(new Date("2026-10-18T12:00:00+08:00")).getTime();
    renderInProvider(<WeeklyReportScreen />, sunday);
    chooseLastFullWeek();
    expect(screen.getByTestId("ward-weekly-ed-count")).toHaveTextContent(/^0$/u);
    expect(screen.getByText(/^No wait first passed/u)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: /^ED waits first passing/u })).not.toBeInTheDocument();
  });
});

describe("No service colour dot on Statistics phone rows (stats-10)", () => {
  it.each([
    ["EDs", <StatisticsEdsIndexScreen key="eds" />],
    ["Overview", <StatisticsOverviewScreen key="overview" />],
    ["Services", <StatisticsServicesIndexScreen key="services" />],
    ["Teams", <StatisticsTeamsIndexScreen key="teams" />],
  ])("%s", (_name, node) => {
    asPhone();
    renderInProvider(node);
    const rows = screen.getAllByRole("listitem");
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.querySelector('[class*="svcDot"]')).toBeNull();
  });
});

describe("Planned dates already passed (stats-12)", () => {
  it("marks a date only when its day is before today", () => {
    const today = NOW_ANCHOR;
    expect(isPastDate(today - MINUTES_PER_DAY, today)).toBe(true);
    expect(isPastDate(today - 60, today)).toBe(false);
    expect(isPastDate(today + MINUTES_PER_DAY, today)).toBe(false);
  });

  it("counts past dates beside Due out on the community team phone page", () => {
    asPhone();
    renderInProvider(<StatisticsCommunityScreen teamId="midland" />);
    const past = screen.getByTestId("ward-statistics-community-past-date");
    const marked = within(screen.getByRole("list", { name: "Referred to this team, in a bed now" }))
      .getAllByRole("listitem")
      .filter((row) => row.textContent?.includes("past date")).length;
    expect(marked).toBeGreaterThan(0);
    expect(Number(past.textContent)).toBe(marked);
  });
});
