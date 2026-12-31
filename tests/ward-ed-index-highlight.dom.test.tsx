import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { EdIndex } from "@/components/ward-management/ed/ed-index";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * All EDs, v10 (10 Oct 2026): the hero carries at most five highlight chips. Diagnosed issues E1
 * (Josh, 3 Nov 2026) replaced v10 rule 5: the hero chips and the service and status filters now hide
 * the EDs they leave out, and a "Showing" line says what is shown and in what order. Since the October
 * 2026 design review (Josh, 31 Oct 2026) a department with nobody waiting sits on one shared line
 * (`ed-index-clear-<id>`) rather than as a card, and the keyword box is gone (D-91).
 */
function renderIndex() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <EdIndex />
    </WardFlowProvider>,
  );
}

afterEach(() => window.history.replaceState(null, "", "/"));

/** Audit three #15: the status radiogroup left the row; the status filter is still read from the address. */
function renderWithStatus(status: "clear" | "waiting" | "past-target") {
  window.history.replaceState(null, "", `/bedchart/ed?status=${status}`);
  return renderIndex();
}

/** Every department in the Cards view: a card for each with someone waiting, a clear-line entry for the rest. */
const cards = () => screen.getAllByTestId(/^ed-index-(card|clear)-/u);

/**
 * Page tops (Josh, 9 Nov 2026): the highlights are the hero's pressable figures (past 24h, over 8h,
 * no bed yet) and the Under a form and Accepted chips. Every one is a pressed toggle.
 */
function highlightToggles(): HTMLElement[] {
  const figures = within(screen.getByRole("group", { name: "Highlight people waiting" })).queryAllByRole("button");
  const chips = within(screen.getByRole("list", { name: "Common jobs" }))
    .queryAllByRole("button")
    .filter((button) => button.hasAttribute("aria-pressed"));
  return [...figures, ...chips];
}

describe("All EDs — hero chips", () => {
  it("has five highlight chips at most, each a pressed toggle", () => {
    renderIndex();
    const chips = highlightToggles();
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.length).toBeLessThanOrEqual(5);
    for (const chip of chips) expect(chip).toHaveAttribute("aria-pressed", "false");
  });

  it("hides EDs a chip does not match, says so, and clears", () => {
    renderIndex();
    const total = cards().length;
    const chip = highlightToggles().find((toggle) => /over 24 h/iu.test(toggle.textContent ?? ""))!;
    expect(chip, "no past 24h highlight").toBeDefined();
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(cards().length).toBeLessThan(total);
    expect(cards().length).toBeGreaterThan(0);
    expect(screen.getByTestId("ed-index-highlight-note")).toHaveTextContent("the rest are hidden");

    fireEvent.click(within(screen.getByTestId("ed-index-highlight-note")).getByRole("button", { name: "Clear" }));
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(cards()).toHaveLength(total);
  });
});

describe("All EDs — filters hide what they leave out (E1, 3 Nov 2026)", () => {
  it("shows only the clear EDs when the status filter is Clear, and says how many", () => {
    window.history.replaceState(null, "", "/");
    const base = renderIndex();
    const total = cards().length;
    base.unmount();
    renderWithStatus("clear");
    expect(cards().length).toBeLessThan(total);
    expect(screen.queryAllByTestId(/^ed-index-card-/u)).toHaveLength(0);
    expect(screen.getByTestId("ed-index-match-count")).toHaveTextContent(
      `Showing ${cards().length} of ${total} EDs · Clear`,
    );
  });

  it("has no keyword box (D-91): the header search finds an ED", () => {
    renderIndex();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    // "/" is left for the header search.
    const slash = new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true });
    window.dispatchEvent(slash);
    expect(slash.defaultPrevented).toBe(false);
  });

  it("says No match when the filters match nothing, and Clear filters brings every ED back", () => {
    window.history.replaceState(null, "", "/");
    const base = renderIndex();
    const total = cards().length;
    base.unmount();
    renderWithStatus("clear");
    // Each service count applies the other filters, so a service at 0 leaves no ED shown. Page tops
    // (Josh, 9 Nov 2026): on a desktop the services are the quiet filter tabs beside the view tabs.
    const empty = within(screen.getByRole("radiogroup", { name: "Health service" }))
      .getAllByRole("radio")
      .find((radio) => /\D0$/u.test(radio.textContent ?? ""));
    expect(empty).toBeDefined();
    fireEvent.click(empty!);
    expect(screen.queryAllByTestId(/^ed-index-(card|clear)-/u)).toHaveLength(0);
    expect(screen.getByText("No match")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    expect(cards()).toHaveLength(total);
  });

  it("numbers each card by its place in the chosen order", () => {
    renderIndex();
    const ranks = screen.getAllByTestId(/^ed-index-card-/u).map((card) => card.querySelector("h2")?.textContent ?? "");
    ranks.forEach((title, index) => expect(title.startsWith(String(index + 1))).toBe(true));
    // The order is stated once, by the Order control beside the cards (the "Sorted …" echo went with
    // the one-row filter bar, page tops, Josh 9 Nov 2026).
    expect(
      within(screen.getByRole("radiogroup", { name: "Sort" })).getByRole("radio", { checked: true }),
    ).toHaveTextContent("Longest wait");
  });
});

describe("All EDs — v10 pass 3: RowSpark, preview and service bars", () => {
  it("leads each card with its longest wait and says the 12 hour change as a clock time", () => {
    renderIndex();
    const card = screen.getByTestId("ed-index-card-arm-ed");
    // DA-061 and D-87: the change is said against a clock time, under the longest wait at the top right.
    expect(card).toHaveTextContent(/longest wait/u);
    expect(within(card).getByText(/^(?:(?:Up|Down) \d+ since|Same as) 10:42 pm yesterday$/u)).toBeInTheDocument();
  });

  it("opens a preview of who is waiting, with Enter pinned, and steps to the next ED", async () => {
    renderIndex();
    fireEvent.click(screen.getByTestId("ed-index-preview-arm-ed"));
    // The preview body loads lazily (phone script budget), so wait for it to draw.
    const body = await screen.findByTestId("ed-index-preview-body");
    expect(within(body).getByText("Waiting, longest in ED first")).toBeInTheDocument();
    expect(screen.getByTestId("ed-index-preview-enter")).toHaveAttribute("href", "/bedchart/ed/arm-ed");
    fireEvent.click(screen.getByRole("button", { name: "Next ED" }));
    expect(screen.getByTestId("ed-index-preview-enter")).not.toHaveAttribute("href", "/bedchart/ed/arm-ed");
  });

  it("opens on Waiting by ED, whose bars open that ED's preview", async () => {
    renderIndex();
    expect(screen.getByRole("heading", { name: "Waiting by ED" })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("ed-index-ed-bar-arm-ed"));
    await screen.findByTestId("ed-index-preview-body");
    expect(screen.getByTestId("ed-index-preview-enter")).toHaveAttribute("href", "/bedchart/ed/arm-ed");
  });

  it("filters to one service from the health service tabs and clears again (audit two #120: the By service bars are gone)", () => {
    renderIndex();
    const total = cards().length;
    expect(screen.queryByRole("radiogroup", { name: "Waiting by" })).toBeNull();
    const tabs = within(screen.getByRole("radiogroup", { name: "Health service" }));
    fireEvent.click(tabs.getByRole("radio", { name: /^South/u }));
    expect(cards().length).toBeGreaterThan(0);
    expect(cards().length).toBeLessThan(total);
    for (const card of screen.getAllByTestId(/^ed-index-card-/u))
      expect(card).toHaveAttribute("data-service", "South Metro");
    fireEvent.click(tabs.getByRole("radio", { name: /^All/u }));
    expect(cards()).toHaveLength(total);
  });

  it("steps the preview only through the EDs the filters show", async () => {
    renderIndex();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Health service" })).getByRole("radio", { name: /^South/u }),
    );
    const shownIds = cards().map((card) => card.getAttribute("data-testid")?.replace(/^ed-index-(card|clear)-/u, ""));
    expect(shownIds.length).toBeGreaterThan(1);
    fireEvent.click(screen.getByTestId(`ed-index-preview-${shownIds[0]}`));
    await screen.findByTestId("ed-index-preview-body");
    for (let step = 0; step < shownIds.length + 1; step += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Next ED" }));
      const href = screen.getByTestId("ed-index-preview-enter").getAttribute("href") ?? "";
      expect(shownIds).toContain(href.replace("/bedchart/ed/", ""));
    }
  });
});

describe("All EDs — design review (Josh, 31 Oct 2026): title count and the nobody-waiting line", () => {
  const cardsOnly = () => screen.getAllByTestId(/^ed-index-card-/u);
  const clearOnly = () => screen.queryAllByTestId(/^ed-index-clear-/u);

  it("counts every department in the hero, and the ones with someone waiting are the cards", () => {
    renderIndex();
    const total = cards().length;
    const withWaiting = cardsOnly().length;
    // Page tops (Josh, 9 Nov 2026): the count is the hero's first figure, "N waiting in M EDs"; the
    // departments with someone waiting are the cards, and the rest share the nobody-waiting line.
    expect(screen.getByTestId("ed-index-figure-waiting")).toHaveTextContent(
      new RegExp(`^\\d+\\s*waiting in ${total} EDs$`, "u"),
    );
    expect(withWaiting).toBeGreaterThan(0);
    expect(clearOnly()).toHaveLength(total - withWaiting);
  });

  it("puts each department with nobody waiting on one line, with its own Open button (Enter until 20 Nov 2026) and no card", () => {
    renderIndex();
    const line = screen.getByRole("group", { name: "Departments with nobody waiting" });
    expect(within(line).getByText("Nobody waiting")).toBeInTheDocument();
    const clear = clearOnly();
    expect(clear.length).toBeGreaterThan(0);
    for (const entry of clear) {
      expect(line).toContainElement(entry);
      const id = entry.getAttribute("data-testid")!.replace("ed-index-clear-", "");
      expect(within(entry).getByRole("link", { name: /^Open / })).toHaveAttribute("href", `/bedchart/ed/${id}`);
      expect(screen.queryByTestId(`ed-index-card-${id}`)).not.toBeInTheDocument();
    }
    // Every card has someone waiting, and reads the chip's own words for forms.
    for (const card of cardsOnly()) expect(card).toHaveTextContent(/\d+ on a form/u);
  });

  it("hides the nobody-waiting departments when the filter is Has waiting (E1)", () => {
    renderIndex();
    expect(clearOnly().length).toBeGreaterThan(0);
    cleanup();
    renderWithStatus("waiting");
    expect(clearOnly()).toHaveLength(0);
  });
});

describe("All EDs: every person waiting is in one of the two bed figures (N-27)", () => {
  it("adds No bed yet and Accepted up to the number waiting", () => {
    renderIndex();
    const cardIds = screen.getAllByTestId(/^ed-index-card-/u);
    expect(cardIds.length).toBeGreaterThan(0);
    const figure = (card: HTMLElement, label: RegExp) => Number(label.exec(card.textContent ?? "")?.[1]);
    for (const card of cardIds) {
      const waiting = Number(within(card).getAllByText(/^\d+$/u, { selector: "b" })[0].textContent);
      expect(figure(card, /(\d+) no bed/u) + figure(card, /(\d+) accepted/u)).toBe(waiting);
    }
  });
});

describe("All EDs — cards", () => {
  it("print no sort-order line beside the dots (LE-10)", () => {
    renderIndex();
    expect(cards().length).toBeGreaterThan(0);
    expect(document.body).not.toHaveTextContent("Waits, oldest first");
  });
});
