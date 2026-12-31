import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import {
  delayGroups,
  legalDeadlineMinutes,
  ownerOf,
  SEVERE_CAUSES,
} from "@/components/ward-management/delays/delays-derivations";
import {
  OVER_8H,
  boardRows,
  candidateWards,
  isPinned,
  runwayBins,
} from "@/components/ward-management/delays/delays-board-model";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { isEdInTransit } from "@/components/ward-management/ward-shared-figures";
import { delayPersonDrawer, openFollowUp, showEveryDelayRow, toggleFilter } from "./helpers/delays-interactions";
import { installMatchMediaStub } from "./setup/jsdom.setup";

import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";

// r10: the person drawer is the shared movement drawer, which reads the App Router.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

/**
 * The Delays board's data views (approved Delays page mockup, October 2026; Waiting redesign round 8,
 * 31 Oct 2026): the waiting table with its row timeline, the search box, the Longest wait order in
 * wait bands, and the three graphs under the table (Next 4 hours, Where and whose move, Wait
 * spread). Each graph narrows or opens the same table rather than a view of its own, so every case
 * below checks the TABLE after pressing something in a graph.
 *
 * This replaces the PR 48 Focus table / Action workspace layouts, their pagination and the
 * separate wait timeline table, which the approved mockup removed.
 */

const state = seedWardFlowState();
const OPEN = state.movements.filter(isOpen);
const GROUPS = delayGroups(state.movements, allUnits(), NOW_ANCHOR, DEFAULT_DUE_SOON_THRESHOLDS);
const ROWS = boardRows(GROUPS, NOW_ANCHOR);

function renderDelays() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <DelaysScreen />
    </WardFlowProvider>,
  );
}

function waiting(): HTMLElement {
  return screen.getByRole("region", { name: "Waiting" });
}

function listed(): string[] {
  return within(waiting())
    .queryAllByTestId(/^delays-select-/u)
    .map((node) => (node.getAttribute("data-testid") ?? "").replace("delays-select-", ""));
}

function graphs(): HTMLElement {
  return screen.getByRole("region", { name: "Delay graphs" });
}

/** The graphs open on Next 4 hours; a user picks another graph by its tab. */
function openGraph(name: "Next 4 hours" | "Where and whose move" | "Wait spread"): void {
  fireEvent.click(within(graphs()).getByRole("tab", { name }));
}

/**
 * The redesign opens on Longest wait, grouped in wait bands, with Under 8 hours folded. A user opens
 * each folded band, then every blocker group and "Show N more", so every live row is listed.
 */
function showEveryRow(): void {
  const list = screen.queryByRole("region", { name: "Waiting" });
  if (list === null) return;
  for (const band of within(list).queryAllByTestId(/^delays-band-/u)) {
    if (band.getAttribute("aria-expanded") === "false") fireEvent.click(band);
  }
  showEveryDelayRow();
}

describe("the Delays board's data views", () => {
  it("has the populations the cases below need, or they prove nothing", () => {
    expect(OPEN.length).toBeGreaterThan(20);
    expect(
      ROWS.some((row) => row.waited >= OVER_8H),
      "nobody has waited 8h",
    ).toBe(true);
    expect(OPEN.some((movement) => legalDeadlineMinutes(movement, NOW_ANCHOR) !== undefined)).toBe(true);
    expect(
      runwayBins(ROWS).some((bin) => bin.ids.size > 0),
      "nothing crosses a line in the next 4 hours, so the runway has nothing to filter",
    ).toBe(true);
  });

  it("opens the chosen person's timeline in their drawer, naming arrival, now, and any recorded legal time", () => {
    renderDelays();
    const withDue = ROWS.filter((row) => row.dueIn !== undefined && row.dueIn >= 0)[0];
    expect(withDue, "no open person carries a future legal time").toBeDefined();
    showEveryRow();
    fireEvent.click(screen.getByTestId(`delays-select-${withDue.movement.id}`));
    const timeline = screen.getByTestId(`delays-row-timeline-${withDue.movement.id}`);
    expect(timeline).toHaveTextContent(/Arrived, /u);
    expect(timeline).toHaveTextContent(/Now/u);
    // The recorded legal time only as typed (D-93): never a countdown, "left" or "overdue".
    expect(timeline).toHaveTextContent(new RegExp(`Form ${withDue.movement.legalForm!.code} ends`, "u"));
    expect(timeline).not.toHaveTextContent(/\b(left|overdue)\b/u);
    expect(screen.getByTestId(`delays-select-${withDue.movement.id}`)).toHaveAttribute("aria-expanded", "true");

    // Choosing the same row again closes it; only one row's timeline is ever open.
    fireEvent.click(screen.getByTestId(`delays-select-${withDue.movement.id}`));
    expect(screen.queryByTestId(`delays-row-timeline-${withDue.movement.id}`)).toBeNull();
  });

  it("finds a person by name, and the count follows", () => {
    renderDelays();
    showEveryRow();
    const first = within(waiting()).getAllByTestId(/^delays-select-/u)[0];
    const name = first.querySelector("b")?.textContent ?? "";
    expect(name, "the first row shows no name").not.toBe("");
    fireEvent.change(screen.getByRole("searchbox", { name: "Find a person or ED" }), { target: { value: name } });
    showEveryRow();
    expect(listed().length, "the search matched more than that one person").toBeGreaterThanOrEqual(1);
    for (const button of within(waiting()).getAllByTestId(/^delays-select-/u)) {
      expect(button).toHaveTextContent(name);
    }
    expect(screen.getByTestId("delays-shown-count").textContent).toBe(`${listed().length} of ${OPEN.length}`);
  });

  // Simplification mock-up (26 Nov 2026): one list, longest wait first. The whose-move tiles do the job
  // the "By hold-up" order did, so neither order tab remains and there is no remembered order.
  it("opens on one list headed Waiting, with no order tabs", () => {
    renderDelays();
    expect(within(waiting()).getByRole("heading", { level: 2 })).toHaveTextContent(/^Waiting$/u);
    expect(screen.queryByRole("tab", { name: "Longest wait" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "By hold-up" })).toBeNull();
    expect(screen.queryByRole("tablist", { name: "Order the table" })).toBeNull();
  });

  it("orders each waiting population longest first and keeps the recorded form-time markers", () => {
    renderDelays();
    // D-343: the pinned group leads, followed by the ordinary wait bands, then the separate transit group.
    showEveryRow();
    const ids = listed();
    expect(ids).toHaveLength(OPEN.length);
    const byId = new Map<string, (typeof ROWS)[number]>(ROWS.map((row) => [row.movement.id, row]));
    const waitBands: string[] = [];
    const inTransit: string[] = [];
    // 5 Dec 2026 audit: a flagged person in transit stays in the pinned group at the top (D-343 only
    // said to count them separately), so they are not in the transit group below the wait bands.
    const pinned: string[] = [];
    let group: string[] | undefined = pinned;
    for (const node of waiting().querySelectorAll('[data-testid^="delays-band-"], [data-testid^="delays-select-"]')) {
      const testId = node.getAttribute("data-testid") ?? "";
      if (testId.startsWith("delays-band-")) {
        group = testId === "delays-band-transit" ? inTransit : waitBands;
      } else {
        group?.push(testId.replace("delays-select-", ""));
      }
    }
    expect(waitBands.length, "no person sits under a wait band").toBeGreaterThan(0);
    for (const groupIds of [waitBands, inTransit]) {
      const waits = groupIds.map((id) => byId.get(id)!.waited);
      expect(waits, "the group does not list the longest wait first").toEqual([...waits].sort((a, b) => b - a));
    }
    const transitIds = OPEN.filter(isEdInTransit)
      .map((movement) => movement.id)
      .filter((id) => !pinned.includes(id));
    expect(transitIds.length, "the seed has nobody in transit").toBeGreaterThan(0);
    expect([...inTransit].sort()).toEqual(transitIds.sort());
    expect(ids.slice(-transitIds.length), "the transit group follows the wait bands").toEqual(inTransit);
    const due = ids.filter((id) => isPinned(byId.get(id)!, DEFAULT_DUE_SOON_THRESHOLDS));
    for (const id of due) expect(screen.getByTestId(`delays-row-${id}`)).toHaveAttribute("data-form-due", "true");
    expect(screen.queryByText("Pinned first")).toBeNull();
  });

  it("the spread graph's lane label filters the table to that owner", () => {
    renderDelays();
    openGraph("Wait spread");
    const lane = within(graphs()).getByRole("button", { name: /^Wards\b/u });
    fireEvent.click(lane);
    showEveryRow();
    const expected = ROWS.filter((row) => ownerOf(row.cause) === "wards").map((row) => row.movement.id);
    expect(new Set(listed())).toEqual(new Set(expected));
    expect(lane).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("delays-owner-wards"), "the tile and the lane disagree").toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("never draws two people's dots on the same spot, however many share a wait", () => {
    // Fourteen people with the same wait: more than the eleven slots the first version searched.
    // Round 4: a pile stacks at most five dots, then a "+n" pill counts the rest, so nobody is lost.
    const base = OPEN.find((movement) => movement.acceptedUnitId === undefined)!;
    const crowd = Array.from({ length: 14 }, (_, index) => ({
      ...base,
      id: `WF-CROWD-${index}` as typeof base.id,
      patientId: undefined,
    }));
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={crowd} />
      </WardFlowProvider>,
    );
    openGraph("Wait spread");
    const spots = [...graphs().querySelectorAll<HTMLElement>("button[aria-label*='waited']")].map(
      (dot) => `${dot.style.left}|${dot.style.top}`,
    );
    expect(spots.length, "no dots drawn").toBeGreaterThan(0);
    expect(new Set(spots).size, "two dots overlap").toBe(spots.length);
    const piled = [...graphs().querySelectorAll<HTMLElement>("span")]
      .map((span) => /^\+(\d+)$/u.exec(span.textContent ?? "")?.[1])
      .filter((n): n is string => n !== undefined)
      .reduce((sum, n) => sum + Number(n), 0);
    expect(spots.length + piled, "a person is neither drawn nor counted in a +n pill").toBe(crowd.length);
  });

  it("keeps the table's column headers and cell roles, which the phone card layout relies on", () => {
    renderDelays();
    const table = within(waiting()).getByRole("table");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((th) => th.textContent),
    ).toEqual(["Tier", "Person", "Waited", "Why waiting", "Legal", "Last update", "Action"]);
    const people = within(table).getAllByTestId(/^delays-select-/u);
    expect(people.length).toBeGreaterThan(0);
    for (const person of people) {
      expect(within(person.closest("tr")!).getAllByRole("cell"), "a person's row lost its cells").toHaveLength(7);
    }
  });

  it("the person panel lists candidate wards for someone no ward has been asked about", () => {
    const fresh = OPEN.find(
      (movement) =>
        movement.referredUnitIds.length === 0 &&
        movement.declines.length === 0 &&
        movement.acceptedUnitId === undefined,
    );
    expect(fresh, "everyone in the fixture has been referred somewhere").toBeDefined();
    const expected = candidateWards(fresh!, state.units, NOW_ANCHOR);
    expect(expected.offerable.length, "nobody could take this person, so this proves nothing").toBeGreaterThan(0);
    expect(expected.unavailable.length, "no unavailable ward, so the disclosure is untested").toBeGreaterThan(0);

    renderDelays();
    showEveryRow();
    // The Movement drawer carries the wards in place, under its own Wards section.
    const panel = delayPersonDrawer(fresh!.id);
    const section = within(panel).getByTestId(`delays-candidates-${fresh!.id}`);
    // Round 7: the first five, then Show more. Every offerable ward is reachable, none cut to a count.
    const more = within(section).queryByRole("button", { name: /^Show (?:all )?\d+(?: more)?$/u });
    if (expected.offerable.length > 5) {
      expect(more, "more than five candidates, and no Show more").not.toBeNull();
      fireEvent.click(more!);
    }
    const offerable = within(section).getByRole("list", { name: "Wards that could take this person" });
    expect(within(offerable).getAllByRole("listitem")).toHaveLength(expected.offerable.length);
    expect(offerable).toHaveTextContent(expected.offerable[0].name);

    const disclosure = within(section).getByTestId(`delays-candidates-unavailable-${fresh!.id}`);
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    expect(disclosure).toHaveTextContent(`${expected.unavailable.length} ward`);
    expect(within(section).queryByRole("list", { name: "Wards that cannot take this person" })).toBeNull();
    fireEvent.click(disclosure);
    const blocked = within(section).getByRole("list", { name: "Wards that cannot take this person" });
    expect(within(blocked).getAllByRole("listitem")).toHaveLength(expected.unavailable.length);
    expect(blocked).toHaveTextContent(`Unavailable: ${expected.unavailable[0].reason}`);
  });

  it("a dot on the spread graph opens that person's row and panel", () => {
    renderDelays();
    const target = ROWS.find((row) => row.cause === "awaiting_transport")!;
    expect(target, "nobody is awaiting transport").toBeDefined();
    openGraph("Wait spread");
    const dots = within(graphs()).getAllByRole("button", { pressed: false });
    const row = within(waiting()).queryByTestId(`delays-select-${target.movement.id}`);
    expect(row, "transport starts folded, so this proves the dot unfolds it").toBeNull();
    const name = resolveSubjectPatient(target.movement, state).formalName;
    const dot = dots.find((button) => (button.getAttribute("aria-label") ?? "").startsWith(`${name}, waited`));
    expect(dot, `no spread dot names ${target.movement.id}`).toBeDefined();
    fireEvent.click(dot!);
    expect(screen.getByTestId(`delays-detail-${target.movement.id}`)).toBeInTheDocument();
    const opened = within(waiting())
      .getAllByTestId(/^delays-select-/u)
      .find((button) => button.getAttribute("aria-expanded") === "true");
    expect(opened, "no row opened from the dot").toBeDefined();
    expect(opened, "the dot opened somebody else's row").toHaveAttribute(
      "data-testid",
      `delays-select-${target.movement.id}`,
    );
  });

  // Round 4 (Josh, 31 Oct 2026): the runway's half-hour column chart, and its half-hour filter, became
  // a named "Next 4 hours" list. It names who crosses a line in the window, and a row opens that person.
  it("Next 4 hours names everyone who crosses a line in it, if nobody moves, and a row opens that person", () => {
    renderDelays();
    const tab = within(graphs()).getByRole("tab", { name: "Next 4 hours" });
    expect(tab, "the graphs no longer open on Next 4 hours").toHaveAttribute("aria-selected", "true");
    const crossings = within(graphs()).getByTestId("delays-next-crossings");
    expect(within(crossings).getByRole("group", { name: "Next 4 hours, if nobody moves" })).toBeInTheDocument();
    const more = within(crossings).queryByRole("button", { name: /^Show (?:all )?\d+(?: more)?$/u });
    if (more !== null) fireEvent.click(more);

    const crossingIds = new Set(runwayBins(ROWS).flatMap((bin) => [...bin.ids]));
    expect(crossingIds.size, "nobody crosses a line in the next 4 hours").toBeGreaterThan(0);
    const nameOf = (id: string) => resolveSubjectPatient(ROWS.find((row) => row.movement.id === id)!.movement, state);
    const list = within(crossings).getByRole("list", { name: "Next 4 hours, in time order" });
    const items = within(list).getAllByRole("button");
    // The row's accessible name starts with its visible text (A6-F04), so read the bold name.
    const nameIn = (item: HTMLElement) => item.querySelector("b")?.textContent ?? "";
    const named = new Set(items.map(nameIn));
    expect(named).toEqual(new Set([...crossingIds].map((id) => nameOf(id).formalName)));
    // Legal times in the list are as typed, never a countdown.
    for (const item of items) expect(item).not.toHaveTextContent(/\b(left|overdue)\b/u);

    const target = [...crossingIds][0];
    const item = items.find((candidate) => nameIn(candidate) === nameOf(target).formalName)!;
    fireEvent.click(item);
    expect(screen.getByTestId(`delays-detail-${target}`)).toBeInTheDocument();
    // Someone who crosses 8h soon has waited under 8h, a band that starts folded. Opened the way a
    // user would, their row reads open. (The pick does not unfold the band itself: reported.)
    showEveryRow();
    expect(screen.getByTestId(`delays-select-${target}`)).toHaveAttribute("aria-expanded", "true");
  });

  it("a matrix cell filters to that catchment and owner, and pressing it again clears both", () => {
    renderDelays();
    fireEvent.click(within(graphs()).getByRole("tab", { name: "Where and whose move" }));
    const cell = within(graphs()).getByRole("button", { name: /^East Metro, Waiting on you: \d+ waiting/u });
    const count = Number(/: (\d+) waiting/u.exec(cell.getAttribute("aria-label") ?? "")?.[1]);
    expect(count, "nobody is in that cell").toBeGreaterThan(0);
    fireEvent.click(cell);
    showEveryRow();
    expect(listed()).toHaveLength(count);
    expect(screen.getByRole("button", { name: "Remove filter East Metro" })).toBeInTheDocument();
    fireEvent.click(within(graphs()).getByRole("button", { name: /^East Metro, Waiting on you: \d+ waiting/u }));
    expect(screen.queryByTestId("delays-shown-count"), "the list still reads as narrowed").toBeNull();
  });

  it("opening a person the filters hide shows everyone first, so their row is there", () => {
    renderDelays();
    // Longest quiet lists the seven quietest not already in "Waiting on you" or pinned under "Needs attention" (device audit, 11 Oct
    // 2026); take the first of them a locked-bed filter hides.
    const topQuiet = ROWS.filter(
      (row) => row.silent && row.cause !== "awaiting_coordinator" && !SEVERE_CAUSES.includes(row.cause),
    )
      .sort((a, b) => b.quiet - a.quiet)
      .slice(0, 7);
    const target = topQuiet.find((row) => !row.locked);
    expect(target, "every one of the quietest needs a locked bed, so the filter cannot hide them").toBeDefined();
    showEveryDelayRow();
    const name = screen.getByTestId(`delays-select-${target!.movement.id}`).querySelector("b")?.textContent ?? "";
    expect(name).not.toBe("");

    toggleFilter(/^Locked bed/u);
    expect(within(waiting()).queryByTestId(`delays-select-${target!.movement.id}`)).toBeNull();

    openFollowUp();
    const rail = screen.getByRole("region", { name: "Escalations and resolved" });
    const button = within(rail)
      .getAllByRole("button")
      .find((candidate) => candidate.textContent?.startsWith(name));
    expect(button, "the hidden person is not in Longest quiet").toBeDefined();
    fireEvent.click(button!);

    expect(screen.queryByTestId("delays-shown-count"), "Show everyone did not clear the filters").toBeNull();
    expect(screen.getByTestId(`delays-select-${target!.movement.id}`)).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId(`delays-detail-${target!.movement.id}`)).toBeInTheDocument();
  });

  it("on a phone or tablet, opening a person from the rail moves focus to their sheet", () => {
    installMatchMediaStub(true);
    const frame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    try {
      renderDelays();
      // Phone (v10 mockup, 11 Oct 2026): the rail's Longest quiet list opens from its own card.
      const quietCard = screen.queryByRole("button", { name: /^Longest quiet/u });
      if (quietCard) fireEvent.click(quietCard);
      const rail = screen.getByRole("region", { name: "Escalations and resolved" });
      const quietButton = within(rail)
        .getAllByRole("button")
        .find(
          // Longest quiet names people under the other blockers (device audit, 11 Oct 2026).
          (button) => button.closest("section") === rail && button.querySelector("small") !== null,
        );
      expect(quietButton, "Longest quiet lists nobody").toBeDefined();
      fireEvent.click(quietButton!);
      // Drawer review (6 Nov 2026): the person opens in the kit drawer; focus goes to its Close button.
      const sheet = screen
        .getByRole("region", { name: "Why this person is waiting" })
        .closest<HTMLElement>('[role="dialog"]')!;
      expect(sheet.contains(document.activeElement), "focus stayed on the covered table").toBe(true);
      // The sheet is in the shared modal stack, which answers Escape at the window.
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByRole("region", { name: "Why this person is waiting" })).toBeNull();
    } finally {
      frame.mockRestore();
      installMatchMediaStub(false);
    }
  });

  it("a blocker filter that stopped applying stays gone when its people come back", () => {
    const wf018 = OPEN.find((movement) => movement.id === "WF-018")!;
    const view = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={OPEN} />
      </WardFlowProvider>,
    );
    fireEvent.click(within(graphs()).getByRole("tab", { name: "Where and whose move" }));
    fireEvent.click(within(graphs()).getByRole("button", { name: "Why waiting" }));
    fireEvent.click(within(graphs()).getByRole("button", { name: /, Family: 1 waiting/u }));
    expect(screen.getByTestId("delays-shown-count").textContent).toBe(`1 of ${OPEN.length}`);

    const without = OPEN.filter((movement) => movement.id !== wf018.id);
    view.rerender(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={without} />
      </WardFlowProvider>,
    );
    view.rerender(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={OPEN} />
      </WardFlowProvider>,
    );
    // The catchment half of the cell's filter still applies; the blocker half must not return.
    expect(
      screen.queryByRole("button", { name: /^Remove filter Patient or family$/u }),
      "the emptied blocker filter came back",
    ).toBeNull();
    const sameOrigin = ROWS.filter((row) => row.origin === ROWS.find((r) => r.movement.id === wf018.id)!.origin);
    expect(screen.getByTestId("delays-shown-count").textContent).toBe(`${sameOrigin.length} of ${OPEN.length}`);
  });

  it("a filter that hides the open person closes their panel rather than leave it beside no row", () => {
    renderDelays();
    const open = ROWS.find((row) => !row.locked)!;
    showEveryRow();
    fireEvent.click(screen.getByTestId(`delays-select-${open.movement.id}`));
    expect(screen.getByTestId(`delays-detail-${open.movement.id}`)).toBeInTheDocument();
    toggleFilter(/^Locked bed/u);
    expect(screen.queryByTestId(`delays-detail-${open.movement.id}`)).toBeNull();
    // Clearing the filter must not quietly reopen a panel nobody chose again.
    toggleFilter(/^Locked bed/u);
    showEveryRow();
    expect(screen.getByTestId(`delays-select-${open.movement.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`delays-detail-${open.movement.id}`), "the hidden panel came back").toBeNull();
  });

  it("a headline count with nobody behind it is plain text, never a button that empties the table", () => {
    const short = OPEN.filter((movement) => NOW_ANCHOR - movement.openedAt < OVER_8H);
    expect(short.length, "nobody has waited under 8h").toBeGreaterThan(0);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DelaysScreen movements={short} />
      </WardFlowProvider>,
    );
    // Item 76 (Josh, 19 Dec 2026): the hero's over 24h figure went; its group heading counts it.
    expect(screen.queryByTestId("delays-stat-over24")).toBeNull();
    for (const id of ["delays-stat-over8"]) {
      expect(screen.getByTestId(id).tagName, `${id} is a button at zero`).not.toBe("BUTTON");
    }
  });

  it("moves between people with the arrow keys, Home and End", () => {
    renderDelays();
    const people = within(waiting()).getAllByTestId(/^delays-select-/u);
    people[0].focus();
    fireEvent.keyDown(people[0], { key: "ArrowDown" });
    expect(people[1]).toHaveFocus();
    fireEvent.keyDown(people[1], { key: "End" });
    expect(people[people.length - 1]).toHaveFocus();
    fireEvent.keyDown(people[people.length - 1], { key: "Home" });
    expect(people[0]).toHaveFocus();
    fireEvent.keyDown(people[0], { key: "ArrowUp" });
    expect(people[0]).toHaveFocus();
  });

  it("Escape closes the panel and returns focus to the row that opened it", () => {
    const frame = (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    };
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = frame;
    try {
      renderDelays();
      const person = within(waiting()).getAllByTestId(/^delays-select-/u)[0];
      fireEvent.click(person);
      const id = (person.getAttribute("data-testid") ?? "").replace("delays-select-", "");
      expect(screen.getByTestId(`delays-detail-${id}`)).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByTestId(`delays-detail-${id}`)).toBeNull();
      expect(within(waiting()).getAllByTestId(/^delays-select-/u)[0]).toHaveFocus();
    } finally {
      window.requestAnimationFrame = original;
    }
  });
});
