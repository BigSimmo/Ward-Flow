import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { openAlertKindGroups } from "./helpers/alerts-kind-groups";
import { installMatchMediaStub } from "./setup/jsdom.setup";

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** Alerts redesign safety rules (approved 1 Nov 2026, spec in #1225). Synthetic seed data only. */
function renderScreen() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <AlertsScreen />
    </WardFlowProvider>,
  );
}

/** Choosing a check closes the list (DA-023), so each step opens it again. */
function openChecks() {
  fireEvent.click(screen.getByRole("button", { name: /^\d+ flagged of \d+ checks, open Checking$/u }));
  return within(screen.getByRole("list", { name: "Conditions checked" }));
}

describe("Alerts redesign safety rules", () => {
  it("never dims an act-now row for any reachable condition highlight", () => {
    renderScreen();
    for (const expand of screen.queryAllByRole("button", { name: /^Show each/u })) fireEvent.click(expand);
    const names = openChecks()
      .getAllByRole("button")
      .map((button) => button.textContent);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    const check = (name: string | null) =>
      openChecks()
        .getAllByRole("button")
        .find((button) => button.textContent === name)!;
    // A chosen check lists each alert of its kind (DA-023), so every group is opened before counting.
    openAlertKindGroups();
    const actCount = document.querySelectorAll('[data-alert-id][data-act="true"]').length;
    expect(actCount).toBeGreaterThan(0);
    expect(names.length).toBeGreaterThan(1);
    let dimmedRowsObserved = 0;
    for (const name of names) {
      fireEvent.click(check(name));
      expect(screen.queryByRole("list", { name: "Conditions checked" })).not.toBeInTheDocument();
      // Letting go of a check folds its group again, so every group is opened before counting.
      openAlertKindGroups();
      expect(document.querySelectorAll('[data-alert-id][data-act="true"]')).toHaveLength(actCount);
      expect(document.querySelectorAll('[data-alert-id][data-act="true"][data-dim="true"]')).toHaveLength(0);
      dimmedRowsObserved += document.querySelectorAll('[data-alert-id][data-dim="true"]').length;
      const pressed = check(name);
      expect(pressed).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(pressed);
      expect(document.querySelectorAll('[data-alert-id][data-dim="true"]')).toHaveLength(0);
    }
    expect(dimmedRowsObserved).toBeGreaterThan(0);
  });

  it("never dims an act-now row when a condition check is highlighted", () => {
    renderScreen();
    fireEvent.click(openChecks().getByRole("button", { name: /No eligible bed/u }));
    expect(openChecks().getByRole("button", { name: /No eligible bed/u })).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelectorAll('[data-alert-id][data-act="true"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[data-alert-id][data-act="true"][data-dim="true"]')).toHaveLength(0);
  });

  it("never dims an act-now row for any reachable phone owner highlight", () => {
    installMatchMediaStub(true);
    renderScreen();
    for (const expand of screen.queryAllByRole("button", { name: /^Show each/u })) fireEvent.click(expand);
    const actCount = document.querySelectorAll('[data-alert-id][data-act="true"]').length;
    expect(actCount).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Highlight by owner" }));
    const ownerCount = screen.getAllByRole("menuitemradio").length - 1;
    expect(ownerCount).toBeGreaterThan(0);
    let highlightedRowsObserved = 0;
    let dimmedRowsObserved = 0;
    for (let index = 1; index <= ownerCount; index += 1) {
      if (index > 1) fireEvent.click(screen.getByRole("button", { name: "Highlight by owner" }));
      fireEvent.click(screen.getAllByRole("menuitemradio")[index]!);
      const owner = screen.getByRole("button", { name: /^Highlighting /u });
      highlightedRowsObserved += document.querySelectorAll('[data-alert-id][data-highlighted="true"]').length;
      expect(document.querySelectorAll('[data-alert-id][data-act="true"]')).toHaveLength(actCount);
      expect(document.querySelectorAll('[data-alert-id][data-act="true"][data-dim="true"]')).toHaveLength(0);
      dimmedRowsObserved += document.querySelectorAll('[data-alert-id][data-dim="true"]').length;
      fireEvent.click(owner);
      expect(screen.getAllByRole("menuitemradio")[index]).toHaveAttribute("aria-checked", "true");
      fireEvent.click(screen.getByRole("menuitemradio", { name: "Any owner" }));
      expect(screen.getByRole("button", { name: "Highlight by owner" })).toBeInTheDocument();
      expect(document.querySelectorAll('[data-alert-id][data-highlighted="true"]')).toHaveLength(0);
      expect(document.querySelectorAll('[data-alert-id][data-dim="true"]')).toHaveLength(0);
    }
    expect(highlightedRowsObserved).toBeGreaterThan(0);
    expect(dimmedRowsObserved).toBeGreaterThan(0);
  });

  it("lists act now first inside each owner in the Owner view", () => {
    renderScreen();
    // V1-23: Group by sits in the More menu.
    fireEvent.click(screen.getByRole("button", { name: "More alert tools" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Owner/u }));
    // Each owner's own section: one holding rows and no further section. The page's Alerts section
    // holds every owner in turn, and since D-221 more than one owner has act-now rows, so "act now
    // first" is checked owner by owner, as the rule says.
    const groups = [...document.querySelectorAll<HTMLElement>("section[aria-label]")].filter(
      (section) => section.querySelector("[data-alert-id]") !== null && section.querySelector("section") === null,
    );
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const acts = [...group.querySelectorAll("li[data-alert-id]")].map(
        (row) => row.getAttribute("data-act") === "true",
      );
      const firstWait = acts.indexOf(false);
      if (firstWait >= 0) expect(acts.slice(firstWait)).not.toContain(true);
    }
  });

  // P39: the quiet "Seen" tick sits before the row's action and is never the row's action.
  it("only the first-in-line row's action is a filled button", () => {
    renderScreen();
    // K9: the oldest row is now one of the "Bed agreed" run, which folds into a group until opened.
    openAlertKindGroups();
    const actNow = screen.getAllByRole("region", { name: "Act now" })[0]!;
    const rows = [...actNow.querySelectorAll<HTMLElement>("li[data-alert-id]")];
    expect(rows.length).toBeGreaterThan(1);
    const filled = rows.filter((row) => {
      const action = row.querySelector(
        "a, button:not([data-testid='ward-alerts-open']):not([data-testid='alerts-row-seen'])",
      );
      return action !== null && /(^|_)pri(_|\s|$)/u.test(action.className);
    });
    expect(filled).toHaveLength(1);
  });
});
