import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/statistics/weekly",
  useRouter: () => ({ push: vi.fn() }),
}));

import { ToastProvider } from "@/components/wf";
import { WeeklyReportScreen } from "@/components/ward-management/reports/weekly-report-screen";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { installMatchMediaStub } from "./setup/jsdom.setup";

/** The week picker is the kit menu (owner polish, 3 Nov 2026): items run from -1 (this week so far) to 7. */
function chooseWeek(offset: number) {
  fireEvent.click(screen.getByTestId("ward-weekly-week"));
  fireEvent.click(screen.getAllByRole("menuitemradio")[offset + 1]!);
}

afterEach(() => {
  cleanup();
  installMatchMediaStub(false);
});

function report() {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR} initialDayZero={perthMidnight(2026, 9, 23).getTime()}>
        <WeeklyReportScreen />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

it("carries complete Perth period boundaries and a dated generation stamp on detached reports", () => {
  report();
  const period = screen.getByTestId("ward-weekly-period");
  // The report opens on this week so far (R-HOME-1 pack, 14 Nov 2026); pick the last full week first.
  chooseWeek(0);
  expect(period).toHaveTextContent("Mon 12 Oct 2026, 00:00 demo time (inclusive)");
  expect(period).toHaveTextContent("Mon 19 Oct 2026, 00:00 demo time (exclusive)");
  expect(period).not.toHaveTextContent("Counted to");
  expect(screen.getByTestId("ward-weekly-range")).toHaveTextContent("Generated Fri 23 Oct 2026, 10:42 demo time");

  chooseWeek(-1);
  expect(period).toHaveTextContent("Mon 19 Oct 2026, 00:00 demo time (inclusive)");
  expect(period).toHaveTextContent("Mon 26 Oct 2026, 00:00 demo time (exclusive)");
  expect(period).toHaveTextContent("Counted to Fri 23 Oct 2026, 10:42 demo time (exclusive)");
});

it("keeps the ED opening date and switches its clock face when printing", () => {
  report();
  const opened = () => within(screen.getByTestId("ward-weekly-ed-table")).getAllByText(/^Opened /u)[0]!;
  const onScreen = opened().textContent!;
  expect(onScreen).toMatch(/^Opened \w{3} \d{1,2} \w+, \d{1,2}:\d{2} (am|pm)$/u);
  try {
    act(() => window.dispatchEvent(new Event("beforeprint")));
    expect(opened()).toHaveTextContent(new RegExp(`^${onScreen.split(",")[0]}, \\d{2}:\\d{2}$`, "u"));
  } finally {
    act(() => window.dispatchEvent(new Event("afterprint")));
  }
  expect(opened()).toHaveTextContent(onScreen);
});

it("keeps a historical selected week and its honest occupied-time label when the phone print tree takes over", () => {
  const listeners = new Set<() => void>();
  let phone = false;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: query === "(max-width: 46.4375rem)" && phone,
    media: query,
    onchange: null,
    addEventListener: (_event: string, notify: EventListenerOrEventListenerObject) =>
      listeners.add(notify as () => void),
    removeEventListener: (_event: string, notify: EventListenerOrEventListenerObject) =>
      listeners.delete(notify as () => void),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  report();
  chooseWeek(1);
  const historicalPercent = screen.getByTestId("ward-weekly-occupancy").textContent;
  act(() => {
    phone = true;
    for (const notify of listeners) notify();
  });

  expect(screen.getByTestId("ward-weekly-phone")).toBeInTheDocument();
  // The phone hero names the week; the line under the week switch says only when it was made.
  expect(document.body).toHaveTextContent("Mon 5 Oct to Sun 11 Oct");
  expect(screen.getByTestId("ward-weekly-range")).toHaveTextContent(/^Generated /);
  expect(screen.getByTestId("ward-weekly-period")).toHaveTextContent("Mon 5 Oct 2026, 00:00 demo time (inclusive)");
  expect(screen.getByTestId("ward-weekly-occupancy")).toHaveTextContent(historicalPercent!);
  expect(screen.queryByText("Average in use, this week so far")).not.toBeInTheDocument();
  // the phone band says "Occupied bed time"; the tile keeps the full, honest name.
  expect(screen.getAllByText("Recorded occupied bed time")).toHaveLength(1);
  expect(
    within(screen.getByTestId("ward-weekly-occupancy-definition")).getByText(/Closed beds stay in the denominator/),
  ).toBeInTheDocument();
});

it.each([false, true])(
  "distinguishes current in-use beds from historical occupied-time percentages (phone=%s)",
  (phone) => {
    installMatchMediaStub(phone);
    report();
    const definition = screen.getByTestId("ward-weekly-occupancy-definition");
    expect(definition).toHaveTextContent("current total bed count and counted time");
    expect(definition).toHaveTextContent("time pulled for arrival is excluded");
    expect(definition).toHaveTextContent("Historical bed capacity and pull times are not reconstructed");
    // Audit two (#98): the desktop hero says "N of M in use now" under the figure; the phone's tile
    // says "In use now N of M".
    expect(screen.getByText(phone ? /^In use now/ : /^\d+ of \d+ in use now$/)).toBeInTheDocument();
    expect(screen.queryByText("Average occupancy", { exact: true })).not.toBeInTheDocument();
  },
);

it("shows Last week beside each headline figure and a Referral pressure block (D-331)", () => {
  report();
  chooseWeek(0);
  // ED waits, out of area, delayed discharge and occupancy each carry the week before.
  expect(screen.getAllByTestId("ward-weekly-last-week")).toHaveLength(4);
  for (const line of screen.getAllByTestId("ward-weekly-last-week")) expect(line).toHaveTextContent(/^Last week \S/);
  const block = screen.getByTestId("ward-weekly-referral-pressure");
  expect(within(block).getByTestId("ward-weekly-waited")).toHaveTextContent(/^\d+$/);
  expect(within(block).getByTestId("ward-weekly-on-lists")).toHaveTextContent(/^\d+$/);
  expect(within(block).getByTestId("ward-weekly-to-bed")).toBeInTheDocument();
});

it("N-40: this week so far shows last week as a full week, with no change words on the print", () => {
  report();
  chooseWeek(-1);
  for (const line of screen.getAllByTestId("ward-weekly-last-week"))
    expect(line).toHaveTextContent(/^Last full week \S/);
  const print = screen.getByTestId("ward-weekly-one-page");
  expect(print).toHaveTextContent(/Last full week \d/);
  expect(print.textContent).not.toMatch(/\b(Up|Down) \d|No change|from .+ last week/);
  chooseWeek(0);
  expect(screen.getByTestId("ward-weekly-one-page")).not.toHaveTextContent(/Last full week \d/);
});

it("R2-39-05: shows bed searches that ended without a bed by reason, on screen and on the print", () => {
  report();
  chooseWeek(-1);
  const list = screen.getByTestId("ward-weekly-ended-searches");
  // The seed's one search that did not proceed today carries words from no fixed list.
  expect(list).toHaveTextContent(/^Other1$/);
  expect(screen.getByTestId("ward-weekly-one-page")).toHaveTextContent("Bed searches ended without a bed1 · Other 1");
});
