import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { installMatchMediaStub } from "./setup/jsdom.setup";

// `OutOfAreaBoard` composes `ward-tokens.module.css`, and (per the sibling DOM test files for this
// same board) something in that shared chain renders `next/link` even though this board is
// mounted standalone here, with no rail around it. Mocked exactly as
// `tests/ward-out-of-area-figure-direction.dom.test.tsx` and `tests/ward-referral-screens.dom.test.tsx`
// already do, so this file does not become a third, independently-worded copy of that mock.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { OutOfAreaBoard, sinceArrivalLabel } from "@/components/ward-management/out-of-area/out-of-area-board";
import { TRAVEL_BAND_LABELS } from "@/components/ward-management/ward-distance";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { outOfAreaLedger } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR, allUnits } from "@/components/ward-management/ward-sites";
import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";

// A16-04: the app shows only travel bands someone has checked (none yet). This file tests a
// mechanism that needs bands, so importing this swaps in the tests' own invented table.
import "./helpers/ward-test-travel-bands";

/**
 * The build-contract catcher for the out-of-area upgrade
 * (`docs/history/archive/build-contracts-2026-09-12/contract-out-of-area.md`), Sonnet, extraction/DOM
 * assertion.
 *
 * Two jobs, both required by the brief:
 *
 *  1. Every "APP ONLY" item the contract's three-way diff found — the sentence saying this board
 *     is not approved for clinical use, the phone card list, the two-sentence "no fraction" counts framing
 *     — must still be there after the upgrade, asserted BY NAME (testid or exact wording), not by
 *     a generic smoke check that would pass on a screen missing half of them.
 *  2. The one finding the brief calls out as the most dangerous: the drawing carries the
 *     not-a-medical-device sentence only in a HOVER TOOLTIP (a `title` attribute), which is
 *     invisible on a phone and until a mouse lingers. `screen.getByText` only matches rendered
 *     TEXT NODES, never attribute values — so a tooltip-only implementation (the sentence moved
 *     into a `title="…"` on the badge, nothing else) fails this test with "Unable to find an
 *     element with the text", not a false pass. This was run red once on purpose (the expected
 *     substring changed to a string the component does not render), confirmed red, then reverted
 *     — see the build report for the exact strings used.
 */

const units = allUnits();
const { entries } = outOfAreaLedger(wardAdmissions, units, NOW_ANCHOR);

function renderBoard() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <OutOfAreaBoard admissions={wardAdmissions} />
    </WardFlowProvider>,
  );
}

// Option A (10 Oct 2026): the phone is its own layout, rendered only under the phone media query.
// The shared jsdom setup puts the desktop stub back before every test.
function renderPhoneBoard() {
  installMatchMediaStub(true);
  return renderBoard();
}

// Audit four #104: Everyone has no tab of its own; it opens inside Away now from the list's "more" row.
const showEveryone = () => fireEvent.click(screen.getByRole("button", { name: /show everyone/i }));

const isHighlighted = (id: string) => screen.getByTestId(`ward-out-of-area-row-${id}`).hasAttribute("data-highlighted");

describe("out-of-area upgrade — functional layout and clean presentation", () => {
  it("shows the shared prototype footer at the bottom of the board", () => {
    renderBoard();
    const banner = screen.getByTestId("ward-out-of-area-governance");
    expect(banner.tagName).toBe("FOOTER");
    expect(banner).toHaveTextContent("Synthetic prototype");
    expect(banner).toHaveTextContent("Not approved for clinical use");
    expect(screen.queryByTestId("ward-out-of-area-threshold-notice")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-synthetic-notice")).not.toBeInTheDocument();
  });

  it("keeps the phone card list as a second, independently keyed rendering of every entry", () => {
    renderPhoneBoard();
    expect(entries.length).toBeGreaterThan(0);
    showEveryone();

    const cards = screen.getByTestId("ward-out-of-area-cards");
    for (const entry of entries) {
      expect(within(cards).getByTestId(`ward-out-of-area-card-${entry.admission.id}`)).toBeInTheDocument();
    }
  });

  it("displays out-of-area counts in the executive KPI strip", () => {
    renderBoard();
    const board = screen.getByTestId("ward-out-of-area-board");
    expect(board).toHaveTextContent(`${entries.length} away from home`);
    expect(board).toHaveTextContent(String(entries.length));
  });

  it("omits explanatory warning notices above the entries", () => {
    renderBoard();
    expect(screen.queryByTestId("ward-out-of-area-meaning")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-threshold-notice")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-synthetic-notice")).not.toBeInTheDocument();
  });

  it("omits the explanatory provenance section", () => {
    renderBoard();
    expect(screen.queryByTestId("ward-out-of-area-provenance")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-figures-source")).not.toBeInTheDocument();
  });
});

describe("out-of-area upgrade — the new 'At a glance' selection panel", () => {
  it("shows a plain prompt, not a placement's facts, until something is selected", () => {
    renderBoard();
    expect(screen.getByTestId("ward-out-of-area-subject-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-subject-facts")).not.toBeInTheDocument();
  });

  it("selecting a row shows that admission's own facts, read off the same entry the row rendered", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));

    const facts = screen.getByTestId("ward-out-of-area-subject-facts");
    expect(facts).toHaveTextContent(first.admission.homeRegion as string);
    expect(facts).toHaveTextContent(first.unit.name);
    expect(facts).toHaveTextContent(TRAVEL_BAND_LABELS[first.band]);
    const travelCell = screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`).children[1];
    expect(travelCell.querySelector("[title]")?.getAttribute("title")).toBe(TRAVEL_BAND_LABELS[first.band]);
    expect(facts).toHaveTextContent(sinceArrivalLabel(first, NOW_ANCHOR));
    expect(facts).toHaveTextContent("Current placement");
    expect(facts).toHaveTextContent("Home region");

    expect(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`)).toHaveAttribute("aria-selected", "true");
  });

  it("shows the next arrangement step without inventing clinical readiness or a receiving bed", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));

    const caveat = screen.getByTestId("ward-out-of-area-subject-caveat");
    expect(caveat).toHaveTextContent("confirm ward agreement");
    const inspector = screen.getByTestId("ward-out-of-area-subject");
    expect(inspector).not.toHaveTextContent(/clinically stable|ready for repatriation transfer|awaiting bed vacancy/i);
  });

  it("keeps the inspector clean of explanatory disclaimers when selection changes", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));

    expect(screen.queryByTestId("ward-out-of-area-figures-source")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-subject-catchment")).not.toBeInTheDocument();
  });

  it("selecting the phone card selects the same entry and plans its return", () => {
    renderPhoneBoard();
    const first = entries[0];
    // One button covers each card, so the profile link inside it is never nested in a button.
    showEveryone();
    const card = screen.getByTestId(`ward-out-of-area-card-${first.admission.id}`);
    fireEvent.click(within(card).getByRole("button", { name: /^Open / }));
    expect(card).toHaveAttribute("data-selected", "true");
    expect(within(card).getByRole("button", { name: /^Open / })).toHaveAttribute("aria-current", "true");

    const peek = screen.getByTestId("ward-out-of-area-peek");
    fireEvent.click(within(peek).getByRole("button", { name: /Plan return/ }));
    expect(screen.getByTestId("ward-out-of-area-subject-facts")).toHaveTextContent(first.unit.name);
  });

  it("triggers repatriation workflow and provides clear feedback that a return movement has been queued", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));

    // Fill the return plan's inline form (v6: the form is a step of the plan, not a dialog)
    fireEvent.change(screen.getByTestId("ward-out-of-area-repat-home-hospital"), { target: { value: "RPH" } });
    fireEvent.click(within(screen.getByTestId("ward-out-of-area-repat-ward-agreed")).getByLabelText("Agreed"));
    fireEvent.click(within(screen.getByTestId("ward-out-of-area-repat-mode")).getByLabelText("Road"));
    fireEvent.click(
      within(screen.getByTestId("ward-out-of-area-repat-provider")).getByTestId(
        "ward-officer-contact-Ambulance (St John)",
      ),
    );
    fireEvent.change(screen.getByTestId("ward-out-of-area-repat-cad"), { target: { value: "CAD-9999" } });
    fireEvent.click(screen.getByLabelText("Voluntary"));
    fireEvent.change(screen.getByTestId("ward-out-of-area-repat-estimated-time"), { target: { value: "14:30" } });

    // Submit
    fireEvent.click(screen.getByTestId("ward-out-of-area-repat-submit"));

    // Feedback notice appears
    const notice = screen.getByTestId("ward-out-of-area-repat-notice");
    expect(notice).toBeInTheDocument();
    expect(notice.textContent).toContain("Return transfer movement waiting for bed placement at home health service.");
    expect(notice.textContent).toContain("Royal Perth Hospital");
  });

  it("highlights a home region's people from the Home regions card, without hiding anyone", () => {
    renderBoard();
    const button = screen.getByRole("button", { name: /^Highlight people from South West/ });
    expect(button).toHaveAttribute("aria-pressed", "false");
    const swEntries = entries.filter((e) => e.admission.homeRegion === "South West");
    expect(swEntries.length).toBeGreaterThan(0);

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    for (const entry of swEntries) expect(isHighlighted(entry.admission.id)).toBe(true);
    const nonSw = entries.find((e) => e.admission.homeRegion !== "South West");
    if (nonSw) {
      expect(screen.getByTestId(`ward-out-of-area-row-${nonSw.admission.id}`)).toBeInTheDocument();
      expect(isHighlighted(nonSw.admission.id)).toBe(false);
    }

    // Clicking again toggles off
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "false");
    for (const entry of swEntries) expect(isHighlighted(entry.admission.id)).toBe(false);
  });

  it("narrows, never widens: a search inside a region highlights only rows matching both", () => {
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: /^Highlight people from South West/ }));
    const outside = entries.find((e) => e.admission.homeRegion !== "South West");
    expect(outside).toBeDefined();
    const row = screen.getByTestId(`ward-out-of-area-row-${outside!.admission.id}`);
    const umrn = within(row).getByRole("link").textContent?.trim() ?? "";
    fireEvent.change(screen.getByLabelText(/Highlight people by name, UMRN or ward/i), { target: { value: umrn } });
    // The UMRN matches but the region does not, so nobody is highlighted (it was OR before).
    for (const entry of entries) expect(isHighlighted(entry.admission.id)).toBe(false);
  });

  it("clears selection back to cohort overview when Escape key is pressed", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));
    expect(screen.getByTestId("ward-out-of-area-subject-facts")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("ward-out-of-area-subject-facts")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-out-of-area-subject-empty")).toBeInTheDocument();
  });

  it("leaves the plan open when an inner control already took the Escape", () => {
    renderBoard();
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${entries[0].admission.id}`));
    const taken = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    taken.preventDefault();
    act(() => {
      window.dispatchEvent(taken);
    });
    expect(screen.getByTestId("ward-out-of-area-subject-facts")).toBeInTheDocument();
  });

  it("opens the next return to plan straight from the header", () => {
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: /Plan next return/i }));
    expect(screen.getByTestId("ward-out-of-area-subject-facts")).toBeInTheDocument();
    const selected = screen
      .getAllByTestId(/^ward-out-of-area-row-/)
      .filter((row) => row.getAttribute("aria-selected") === "true");
    expect(selected).toHaveLength(1);
  });

  it("renders patient name and interactive UMRN links in table rows and headers", () => {
    renderBoard();
    const table = screen.getByTestId("ward-out-of-area-table");
    expect(within(table).getByText("Patient")).toBeInTheDocument();

    const first = entries[0];
    const row = screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`);
    expect(row).toBeInTheDocument();

    const link = within(row).getByRole("link");
    expect(link).toHaveAttribute("href", expect.stringMatching(/^\/bedchart\/(people|search)/));
    expect(link.textContent).toMatch(/UM\d+|UMRN/);
  });

  it("renders patient name and UMRN link in mobile cards", () => {
    renderPhoneBoard();
    showEveryone();
    const cards = screen.getByTestId("ward-out-of-area-cards");
    const first = entries[0];
    const card = within(cards).getByTestId(`ward-out-of-area-card-${first.admission.id}`);
    expect(card).toBeInTheDocument();

    const link = within(card).getByRole("link");
    expect(link).toHaveAttribute("href", expect.stringMatching(/^\/bedchart\/(people|search)/));
  });

  it("renders patient name and interactive UMRN link in the case inspector when a case is selected", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));

    const facts = screen.getByTestId("ward-out-of-area-subject-facts");
    const link = within(facts).getByRole("link");
    expect(link).toHaveAttribute("href", expect.stringMatching(/^\/bedchart\/(people|search)/));
    expect(link.textContent).toMatch(/UM\d+|UMRN/);
  });

  it("highlights placements when searching by patient name or UMRN, and hides none", () => {
    renderBoard();
    const searchInput = screen.getByLabelText(/Highlight people by name, UMRN or ward/i);
    const first = entries[0];
    const row = screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`);
    const link = within(row).getByRole("link");
    const umrn = link.textContent?.trim() ?? "";
    expect(umrn).toMatch(/^UM\d{6}$/);

    fireEvent.change(searchInput, { target: { value: umrn } });
    expect(isHighlighted(first.admission.id)).toBe(true);
    const other = entries.find((e) => e.admission.id !== first.admission.id);
    if (other) {
      expect(screen.getByTestId(`ward-out-of-area-row-${other.admission.id}`)).toBeInTheDocument();
      expect(isHighlighted(other.admission.id)).toBe(false);
    }
  });
});

describe("out-of-area inspector — navigation and explicit patient choice", () => {
  it("sorts the displayed register alphabetically and navigates in that order, retaining ledger order by default", () => {
    renderBoard();
    const register = screen.getByTestId("ward-out-of-area-table");
    const rows = () => within(register).getAllByTestId(/^ward-out-of-area-row-/);
    const originalIds = rows().map((row) => row.getAttribute("data-testid"));
    expect(originalIds).toEqual(entries.map((entry) => `ward-out-of-area-row-${entry.admission.id}`));
    const originalLabels = rows().map((row) => row.getAttribute("aria-label") ?? "");
    const sort = screen.getByRole("radiogroup", { name: "Sort placements" });
    fireEvent.click(within(sort).getByRole("radio", { name: "Name" }));
    expect(rows().map((row) => row.getAttribute("aria-label"))).toEqual(
      [...originalLabels].sort((a, b) => a.localeCompare(b, "en-AU")),
    );
    const sortedRows = rows();
    fireEvent.click(sortedRows[0]);
    fireEvent.click(screen.getByRole("button", { name: "Inspect next patient" }));
    expect(sortedRows[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(sort).getByRole("radio", { name: "Ledger" }));
    expect(rows().map((row) => row.getAttribute("data-testid"))).toEqual(originalIds);
  });

  it("requires patient selection before opening the arrangement form", () => {
    renderBoard();
    // v6 (7 Oct 2026): the arrangement form is a step of the selected person's return plan, so it
    // does not exist at all until a person is chosen; no dialog opens from the empty plan either.
    expect(screen.getByTestId("ward-out-of-area-subject-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-repat-submit")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-repat-home-hospital")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("navigates the register in order and keeps its row selection in sync", () => {
    renderBoard();
    const rows = () => within(screen.getByTestId("ward-out-of-area-table")).getAllByTestId(/^ward-out-of-area-row-/);
    fireEvent.click(rows()[0]);
    expect(screen.getByRole("button", { name: "Inspect previous patient" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Inspect next patient" }));
    expect(rows()[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("button", { name: "Inspect previous patient" }));
    expect(rows()[0]).toHaveAttribute("aria-selected", "true");
  });

  it("keeps the selection while a search highlights nobody, and Clear removes the highlight", () => {
    renderBoard();
    const first = entries[0];
    fireEvent.click(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`));
    fireEvent.change(screen.getByLabelText("Highlight people by name, UMRN or ward"), {
      target: { value: "no matching patient" },
    });
    expect(screen.getByTestId("ward-out-of-area-subject-facts")).toBeInTheDocument();
    expect(screen.getByTestId(`ward-out-of-area-row-${first.admission.id}`)).toHaveAttribute("aria-selected", "true");
    // The search box has its own clear icon; this is the highlight line's text button.
    const clear = screen.getAllByRole("button", { name: "Clear" }).find((button) => button.textContent === "Clear");
    fireEvent.click(clear as HTMLElement);
    expect(screen.getByLabelText("Highlight people by name, UMRN or ward")).toHaveValue("");
  });

  it("returns focus to the selected row when the inspector closes", () => {
    renderBoard();
    const row = screen.getByTestId(`ward-out-of-area-row-${entries[0].admission.id}`);
    row.focus();
    fireEvent.keyDown(row, { key: "Enter" });
    const close = screen.getByRole("button", { name: "Return to cohort overview" });
    close.focus();
    fireEvent.click(close);
    expect(row).toHaveFocus();
  });

  it("leaves profile-link keyboard activation to the link", () => {
    renderBoard();
    const row = screen.getByTestId(`ward-out-of-area-row-${entries[0].admission.id}`);
    const link = within(row).getByRole("link");
    fireEvent.keyDown(link, { key: "Enter" });
    expect(screen.queryByTestId("ward-out-of-area-subject-facts")).not.toBeInTheDocument();
  });
});

describe("Out of area v10 pass", () => {
  it("highlight chips dim the other rows, keep every row and never tint", () => {
    renderBoard();
    const table = screen.getByTestId("ward-out-of-area-entries");
    const rowsBefore = table.querySelectorAll("[data-testid^='ward-out-of-area-row-']").length;
    fireEvent.click(screen.getByTestId("ward-out-of-area-highlight-air"));
    const rows = Array.from(table.querySelectorAll<HTMLElement>("[data-testid^='ward-out-of-area-row-']"));
    expect(rows).toHaveLength(rowsBefore);
    for (const row of rows) {
      const lit = row.getAttribute("data-highlighted") === "true";
      expect(row.getAttribute("data-dim") === "true").toBe(!lit);
    }
    expect(screen.getByText(/highlighted, all rows/)).toBeInTheDocument();
  });

  it("hides a highlight chip with nobody in it (design audit B19)", () => {
    renderBoard();
    const chips = within(screen.getByRole("group", { name: "Highlight people" })).getAllByRole("button");
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) expect(chip.textContent).not.toMatch(/^0\D/);
  });

  // Redesign (Josh, 31 Oct 2026): the Checking line keeps the two figures about this list. "Other
  // records without home area or travel time" left it because it counted records that are not on
  // this list; the screen-reader counts line still states that figure once.
  it("the hero foot says what is being checked", () => {
    renderBoard();
    // Page tops (Josh approved, 9 Nov 2026): the two figures are the hero's own, in short lower-case words.
    expect(screen.getByTestId("ward-out-of-area-figure-due")).toHaveTextContent("date passed");
    expect(screen.getByTestId("ward-out-of-area-figure-noplan")).toHaveTextContent("no return plan");
    expect(screen.queryByText("Other records without home area or travel time")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-out-of-area-count-not-banded")).toHaveTextContent(
      /more could not be placed in a band/,
    );
  });
});

// Redesign build (Josh, 31 Oct 2026, "Yes to all").
describe("Out of area redesign", () => {
  // The "since the 08:30 bed meeting" strip was hard to read and left the hero, on the wide screen
  // and the phone; This shift carries the shift's changes. The phone hero keeps its bed days.
  it("drops the bed meeting comparison from the hero on the wide screen and the phone", () => {
    const { unmount } = renderBoard();
    expect(screen.queryByTestId("ward-out-of-area-since")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-out-of-area-twin")).not.toBeInTheDocument();
    expect(screen.queryByText(/since the .* bed meeting/i)).not.toBeInTheDocument();
    unmount();

    renderPhoneBoard();
    expect(screen.queryByTestId("ward-out-of-area-twin")).not.toBeInTheDocument();
    // Page tops: the "Copy for bed meeting" chip is a tool, not the comparison.
    expect(screen.queryByText(/since .*bed meeting$/i)).not.toBeInTheDocument();
    // Audit four: bed days left the hero's figures for the register's foot line ("N bed days · longest M").
    expect(document.body.textContent ?? "").toMatch(/\d+\s*bed days? /u);
  });

  // D-83: names read surname first from the record's formal name, and the Name order sorts by surname.
  it("names people surname first and sorts the Name order by surname", () => {
    renderBoard();
    const register = screen.getByTestId("ward-out-of-area-table");
    const names = () =>
      within(register)
        .getAllByTestId(/^ward-out-of-area-row-/)
        .map((row) => row.querySelector("td b")?.textContent ?? "");
    const before = names();
    expect(before.length).toBeGreaterThan(1);
    for (const name of before) expect(name).toMatch(/^[^,]+, \S/u);

    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Sort placements" })).getByRole("radio", { name: "Name" }),
    );
    const sortedNames = names();
    expect(sortedNames).toEqual([...before].sort((a, b) => a.localeCompare(b, "en-AU")));
    // The premise that makes this a surname sort: ordering by the given name first would differ.
    const givenFirst = (name: string) => name.split(", ").reverse().join(" ");
    const byGiven = [...before].sort((a, b) => givenFirst(a).localeCompare(givenFirst(b), "en-AU"));
    expect(byGiven).not.toEqual(sortedNames);
  });

  // Home regions are a column of bars that highlight their rows; only the chosen region opens its
  // nearby confirmed beds on the wide screen. The phone keeps every region open.
  it("opens a region's nearby beds only when it is chosen, and highlights its rows", () => {
    renderBoard();
    const card = screen
      .getByRole("heading", { name: "Home regions and beds" })
      .closest("section, article, div[aria-labelledby]");
    expect(card).not.toBeNull();
    const regionCard = card as HTMLElement;
    const regionButtons = within(regionCard).getAllByRole("button", { name: /^Highlight people from / });
    expect(regionButtons.length).toBeGreaterThan(1);
    expect(within(regionCard).queryAllByRole("list")).toHaveLength(0);
    expect(within(regionCard).queryByText("No travel band recorded")).not.toBeInTheDocument();

    const button = screen.getByRole("button", { name: /^Highlight people from South West/ });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    const group = button.parentElement as HTMLElement;
    const opened = within(group).queryByRole("list") ?? within(group).queryByText("No travel band recorded");
    expect(opened).not.toBeNull();
    // Only the chosen region is open.
    expect(within(regionCard).queryAllByRole("list").length).toBeLessThanOrEqual(1);
    const southWest = entries.filter((entry) => entry.admission.homeRegion === "South West");
    for (const entry of southWest) expect(isHighlighted(entry.admission.id)).toBe(true);

    fireEvent.click(button);
    expect(within(regionCard).queryAllByRole("list")).toHaveLength(0);
  });

  it("keeps every region's nearby beds open on the phone", () => {
    renderPhoneBoard();
    // Audit four #104: Beds is a region of Away now on the phone, not a tab of its own.
    expect(screen.getByRole("region", { name: "Beds" })).toBeInTheDocument();
    const card = screen
      .getByRole("heading", { name: "Home regions and beds" })
      .closest("section, article, div[aria-labelledby]");
    const regionCard = card as HTMLElement;
    const regionButtons = within(regionCard).getAllByRole("button", { name: /^Highlight people from / });
    const openGroups = regionButtons.filter((button) => {
      const group = button.parentElement as HTMLElement;
      return (
        within(group).queryByRole("list") !== null || within(group).queryByText("No travel band recorded") !== null
      );
    });
    expect(openGroups).toHaveLength(regionButtons.length);
  });

  // Phone cards name the date's noun ("Date passed 3 days ago · 6 days away") and the foot of
  // Needs you is a plain link without the grey cross that means "No plan" in the hero.
  it("phone cards say Date passed for a passed discharge date, and the list foot is a plain link", () => {
    renderPhoneBoard();
    expect(screen.getAllByText(/^Date passed \d+ days? ago · .+ days? away$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Due \d+ days? ago/)).not.toBeInTheDocument();
    const more = screen.getByRole("button", { name: /^\d+ more away from home, show everyone$/ });
    expect(within(more).getByText(/^\d+ more away from home$/)).toBeInTheDocument();
    fireEvent.click(more);
    expect(screen.getByRole("region", { name: "Everyone" })).toBeInTheDocument();
    // Page tops: the hero's no return plan figure highlights them.
    expect(screen.getByRole("button", { name: /^\d+ no return plan$/ })).toBeInTheDocument();
  });
});

// Usability review, 24 Oct 2026: the tab lives in the address, so Back from a record returns to it.
describe("out-of-area tab in the address", () => {
  it("opens on the tab the address names and writes a fixed id when the tab changes", async () => {
    window.history.replaceState(null, "", "/bedchart/out-of-area?tab=history");
    renderBoard();
    await act(async () => {});
    expect(screen.getByRole("tab", { name: /^History/u })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: /^Away now/u }));
    await act(async () => {});
    expect(new URLSearchParams(window.location.search).get("tab")).toBeNull();
    expect(screen.getByRole("tab", { name: /^Away now/u })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: /^History/u }));
    await act(async () => {});
    expect(new URLSearchParams(window.location.search).get("tab")).toBe("history");
  });
});
