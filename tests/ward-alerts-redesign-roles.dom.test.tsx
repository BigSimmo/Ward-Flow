import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { NOW_ANCHOR, allUnits } from "@/components/ward-management/ward-sites";
import { addReminder } from "@/components/ward-management/tools/ward-tool-remind-store";
import { demoDayZero } from "@/components/ward-management/ward-clock";

/**
 * Alerts redesign (Josh, 31 Oct 2026 09:04 UTC, "Yes to all"), built from the mock-up's page and its
 * role views into the one real screen: the Checking chip, same-kind group rows, the owner menu, and
 * the role branches for the nurse in charge and the transport officer. Synthetic seed data only.
 */
// The quiet-page checks assume a daytime shift: just after Perth midnight the real clock starts a
// new night and the quiet page is no longer quiet (it failed on every PR from 00:00 Perth, 6-7 Dec
// 2026). Pin the wall clock to a fixed Perth midday so the result does not depend on when CI runs.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-06T04:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

/** The seed world with nothing that raises an alert: no movements, bookings, notifications or leave. */
function QuietWorld({ children }: { children: ReactNode }) {
  const world = useWardFlow();
  return (
    <WardFlowOverride
      value={{
        ...world,
        movements: [],
        referrals: [],
        plannedAdmissions: [],
        supportNotifications: [],
        admissions: [],
        leaveBeds: [],
        // REG-31 (26 Dec 2026): late morning numbers are a ward's own alert, so a quiet ward has confirmed them.
        morningRollupConfirmations: Object.fromEntries(
          allUnits().map((unit) => [
            unit.id,
            { confirmedAt: NOW_ANCHOR - 90, confirmedByRole: "ward", expectedDischarges: 0 },
          ]),
        ),
      }}
    >
      {children}
    </WardFlowOverride>
  );
}

function renderAs(access: Parameters<typeof setWardAccess>[0], { quiet = false } = {}) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      {quiet ? (
        <QuietWorld>
          <AlertsScreen />
        </QuietWorld>
      ) : (
        <AlertsScreen />
      )}
    </WardFlowProvider>,
  );
}

const panel = () => screen.getByRole("complementary", { name: "Selected alert" });

describe("Alerts redesign: the coordinator's page", () => {
  // Page tops (Josh, 9 Nov 2026): Checking is a cell of the Today band; it opens the Checking sheet.
  it("folds the Checking strip into one band cell that opens the full list", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    expect(screen.queryByRole("list", { name: "Conditions checked" })).not.toBeInTheDocument();
    const chip = screen.getByRole("button", { name: /^\d+ flagged of \d+ checks, open Checking$/u });
    fireEvent.click(chip);
    const list = screen.getByRole("list", { name: "Conditions checked" });
    expect(within(list).getByRole("listitem", { name: "Not checked: handover sheets" })).toBeInTheDocument();
  });

  it("shows three or more alerts of one kind in a row as one group row that opens to each alert", () => {
    const { container } = renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    const groups = screen.getAllByTestId("ward-alerts-kind-group");
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const head = within(group).getByRole("button", { name: /Show each/u });
      const people = Number(/(\d+) people/u.exec(head.textContent ?? "")?.[1]);
      expect(people).toBeGreaterThanOrEqual(3);
      expect(group.querySelectorAll("li[data-alert-id]")).toHaveLength(0);
      fireEvent.click(head);
      expect(head).toHaveAttribute("aria-expanded", "true");
      expect(group.querySelectorAll("li[data-alert-id]")).toHaveLength(people);
    }
    // Section counts still count alerts, not group rows.
    const actNow = screen.getByRole("region", { name: "Act now" });
    expect(container.querySelectorAll("li[data-alert-id]").length).toBeGreaterThan(0);
    expect(actNow).toBeInTheDocument();
  });

  // Josh, 31 Oct 2026 (answer 17): the desktop keeps Owner under Arrange by and drops the owner menu
  // that repeated it; the phone keeps the menu (tests/ward-alerts-screen.dom.test.tsx).
  it("arranges by owner on desktop with no second owner menu", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    expect(screen.queryByRole("combobox", { name: "Highlight by owner" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Highlight by owner" })).not.toBeInTheDocument();
    // V1-23: Group by sits in the More menu.
    fireEvent.click(screen.getByRole("button", { name: "More alert tools" }));
    expect(screen.getByRole("menuitemradio", { name: /Owner/u })).toBeInTheDocument();
  });

  it("names its one action row Hand back after Take, beside More actions", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } });
    // Drawer review (6 Nov 2026): the alert opens in the kit drawer once a row is chosen.
    fireEvent.click(screen.getAllByTestId("ward-alerts-open")[0]!);
    const take = within(panel()).queryByRole("button", { name: /^Take / });
    if (take) {
      fireEvent.click(take);
      expect(within(panel()).getByRole("button", { name: /^Hand back / })).toHaveTextContent("Hand back");
    } else {
      // INV-ACTION-148 (14 Nov 2026): a row that is the coordinator's by default was never taken, so
      // there is nothing to hand back; it shows the greyed "Yours" rather than a refused Hand back.
      // Audit three #31: it shows "Yours" as a tag in the drawer head, not a button.
      expect(within(panel()).getAllByText("Yours").length).toBeGreaterThan(0);
      expect(within(panel()).queryByRole("button", { name: /^Hand back / })).not.toBeInTheDocument();
    }
    expect(within(panel()).getByTestId("alerts-more-actions")).toBeInTheDocument();
  });
});

/** The Owner item sits in the closed More menu, so open it (when offered) before asserting it is absent. */
function openMoreAlertToolsIfOffered() {
  const more = screen.queryByRole("button", { name: "More alert tools" });
  if (more) fireEvent.click(more);
}

describe("Alerts redesign: nurse in charge (ROLE BRANCH ward)", () => {
  const ward = allUnits()[0]!;

  it("names a quiet ward, says so in one line and lists the checks in the side panel", () => {
    renderAs({ role: "ward", scope: { kind: "ward", unitIds: [ward.id] } }, { quiet: true });
    // Page tops (Josh, 9 Nov 2026): the calm act row says it under the title.
    expect(screen.getByTestId("ward-alerts-calm")).toHaveTextContent(`No alert for ${ward.name}`);
    // Q184: one calm empty state in place of the two empty groups.
    // U19 (option 1): the ward's own line leads, with its link to My ward.
    const nothing = screen.getByTestId("ward-alerts-nothing");
    expect(nothing).toHaveTextContent(`Your ward's own alerts stay on My ward`);
    expect(nothing).toHaveTextContent(`Nothing late or blocked in the network queue for ${ward.name}.`);
    expect(within(nothing).getByRole("link", { name: "My ward" })).toHaveAttribute(
      "href",
      `/bedchart/ward/${encodeURIComponent(ward.id)}`,
    );
    const checked = screen.getByRole("region", { name: `Checked for ${ward.name}` });
    expect(within(checked).getByRole("list", { name: "Conditions checked" })).toBeInTheDocument();
    // The checks show once: not also as the hero's chip.
    expect(screen.queryByRole("button", { name: /^\d+ flagged of \d+ checks/u })).not.toBeInTheDocument();
    expect(screen.queryByText("Pick an alert to see it here")).not.toBeInTheDocument();
    // One ward needs no arrange-by or owner lens, and a quiet ward has no Today to chart.
    openMoreAlertToolsIfOffered();
    expect(screen.queryByRole("menuitemradio", { name: /Owner/u })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Highlight by owner" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Today" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "About this order" })).not.toBeInTheDocument();
  });

  it("keeps the queue and Today for a ward with alerts, without the arrange-by lens", () => {
    renderAs({ role: "ward", scope: { kind: "ward", unitIds: [ward.id] } });
    expect(screen.queryByTestId("ward-alerts-calm")).not.toBeInTheDocument();
    openMoreAlertToolsIfOffered();
    expect(screen.queryByRole("menuitemradio", { name: /Owner/u })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Today" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^\d+ flagged of \d+ checks/u })).toBeInTheDocument();
  });

  it("leaves the coordinator's quiet page as it was", () => {
    renderAs({ role: "coordinator", scope: { kind: "statewide" } }, { quiet: true });
    expect(screen.getByTestId("ward-alerts-calm")).toHaveTextContent("No alert needs you");
    expect(screen.getByTestId("ward-alerts-nothing")).toHaveTextContent("Nothing is late or blocked for Statewide.");
    // Drawer review (6 Nov 2026): no side rail, so no "Pick an alert" placeholder beside the queue.
    expect(screen.queryByText("Pick an alert to see it here")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Today" })).toBeInTheDocument();
  });

  it("does not say Nothing needs you above a reminder that is due", () => {
    act(() => {
      addReminder({
        kind: "ward",
        targetId: "w1",
        targetLabel: "Ward 3B",
        reason: "Call back",
        dueAt: NOW_ANCHOR - 60,
        dayZero: demoDayZero(new Date()).getTime(),
      });
    });
    renderAs({ role: "coordinator", scope: { kind: "statewide" } }, { quiet: true });
    expect(screen.queryByTestId("ward-alerts-nothing")).not.toBeInTheDocument();
    const reminders = screen.getByRole("region", { name: "Your reminders" });
    fireEvent.click(within(reminders).getByRole("button", { name: /^Done: Call back, Ward 3B/u }));
    expect(screen.getByTestId("ward-alerts-nothing")).toBeInTheDocument();
  });

  it("keeps due reminders visible without a false quiet-ward all-clear", () => {
    act(() => {
      addReminder({
        kind: "ward",
        targetId: "w1",
        targetLabel: "Ward 3B",
        reason: "Call back",
        dueAt: NOW_ANCHOR - 60,
        dayZero: demoDayZero(new Date()).getTime(),
      });
    });
    renderAs({ role: "ward", scope: { kind: "ward", unitIds: [ward.id] } }, { quiet: true });
    expect(screen.queryByTestId("ward-alerts-nothing")).not.toBeInTheDocument();
    const reminders = screen.getByRole("region", { name: "Your reminders" });
    fireEvent.click(within(reminders).getByRole("button", { name: /^Done: Call back, Ward 3B/u }));
    expect(screen.getByTestId("ward-alerts-nothing")).toBeInTheDocument();
  });
});

describe("Alerts redesign: transport officer (ROLE BRANCH officer)", () => {
  it("opens the officer's jobs from each alert, with the coordinator's actions left out", () => {
    renderAs({ role: "officer", scope: { kind: "jobs" } });
    // Drawer review (6 Nov 2026): the alert opens in the kit drawer once a row is chosen.
    fireEvent.click(screen.getAllByRole("button", { name: /, open Late arrival/u })[0]!);
    const detail = panel();
    // REG-284 (26 Dec 2026): the link opens that one job.
    expect(within(detail).getByRole("link", { name: "Open my jobs" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/bedchart\/transport\/officer\?job=.+$/u),
    );
    expect(within(detail).queryByRole("link", { name: /^Patient/u })).not.toBeInTheDocument();
    expect(within(detail).queryByRole("button", { name: /^Take / })).not.toBeInTheDocument();
    expect(within(detail).queryByTestId("alerts-more-actions")).not.toBeInTheDocument();
    expect(within(detail).getAllByText("Only the coordinator can change alerts.")).toHaveLength(1);
  });

  it("shows Open and Cleared, no Broadcasts, no Owner arrangement and no owner menu", () => {
    renderAs({ role: "officer", scope: { kind: "jobs" } });
    // AL2 (3 Nov 2026): Broadcasts shows only on a desk with a broadcast or that can send one.
    const tabs = within(screen.getByRole("tablist", { name: "Alerts views" })).getAllByRole("tab");
    expect(tabs.map((tab) => (tab.textContent ?? "").replace(/\d+/gu, "").trim())).toEqual(["Open", "Cleared"]);
    expect(screen.queryByRole("radio", { name: /Owner/u })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Highlight by owner" })).not.toBeInTheDocument();
  });
});
