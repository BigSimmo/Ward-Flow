import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * How do I… (Josh, 30 Oct 2026; redesign round 2, 1 Nov 2026): Help shows this screen's own jobs as
 * Show me tiles, the tour as one row, then the desk's common tasks in fixed groups with topic chips.
 * Each opens to its answer with Show me, which walks the real screen. Grouping only, never ranking,
 * and only this desk's own tasks.
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const route = { pathname: "/bedchart/handover" };
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/ward-management/help/ward-tour-facts", () => ({
  useTourFacts: () => ({ facts: {}, home: "/bedchart", deskHome: "/bedchart" }),
}));

const phone = vi.hoisted(() => ({ on: false }));
vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/wf")>()),
  useIsPhone: () => phone.on,
}));

import { HOW_TO_IDS, HOW_TO_TOPICS, HOW_TOS, showMeSteps } from "@/components/ward-management/help/ward-help-howto";
import { HelpHereCard, HelpTasks } from "@/components/ward-management/help/ward-help-jobs";
import { SCREEN_HELP } from "@/components/ward-management/help/ward-help-content";
import { WardHelpSheet } from "@/components/ward-management/help/ward-help-sheet";
import { tasksForDesk } from "@/components/ward-management/help/ward-help-task-list";
import { HELP_USED_STORAGE_KEY, recordHowToUsed } from "@/components/ward-management/help/ward-help-usage";

afterEach(() => {
  route.pathname = "/bedchart/handover";
  phone.on = false;
  push.mockClear();
  window.localStorage.clear();
  window.location.hash = "";
});

const HANDOVER = { ...SCREEN_HELP.handover, id: "handover" };

function renderTasks(props: Partial<Parameters<typeof HelpTasks>[0]> = {}) {
  const view = render(
    <HelpTasks
      role="coordinator"
      home="/bedchart"
      pathname={route.pathname}
      onClose={vi.fn()}
      onShowMe={vi.fn()}
      onTour={vi.fn()}
      onSearch={vi.fn()}
      screenName={(href) => (href === "/bedchart/movements" ? "Movements" : "that screen")}
      showMeOn
      {...props}
    />,
  );
  // The landing shows the top jobs; "Your jobs" opens the whole desk list, grouped by topic.
  const jump = screen.queryByTestId("ward-help-jump-jobs");
  if (jump?.getAttribute("aria-expanded") === "false") fireEvent.click(jump);
  return view;
}

function open(row: HTMLElement, name: RegExp) {
  fireEvent.click(within(row).getByRole("button", { name }));
}

describe("How do I… task list", () => {
  it("files every how-to under a known group, and keeps Show me off the answer-only ones", () => {
    for (const howTo of HOW_TOS) expect(HOW_TO_TOPICS, howTo.id).toContain(howTo.topic);
    const answerOnly = HOW_TOS.filter((howTo) => !howTo.showMe?.length).map((howTo) => howTo.id);
    // Legal times are shown only as typed (D-70), Undo has no single control to point at, and the
    // paper downtime answer is for logins with no Handover screen to point at. The desk twins of
    // Book and Cancel transport walked their own controls from 5 Nov 2026.
    expect(answerOnly.toSorted()).toEqual(["downtime-paper", "mha-times", "undo"]);
  });

  it("gives every desk with few jobs more of its own, each with Show me (5 Nov 2026)", () => {
    const own: Readonly<Record<string, readonly string[]>> = {
      officer: ["officer-arrived", "officer-divert", "officer-cad", "officer-forms-pack", "officer-history"],
      executive: ["executive-capacity", "statistics-compare", "statistics-weekly"],
      admin: ["answer-access-request", "remove-role", "access-log", "governance-review"],
      bed_manager: ["close-bed-or-ward", "site-sign-off", "planned-admission", "send-bed-call"],
      community: ["record-team-contact", "record-cto", "take-referral", "log-call-desk"],
      ed: ["ed-mark-arrived", "ed-medical-clearance", "ed-outcome", "ed-withdraw-referral"],
    };
    for (const [role, ids] of Object.entries(own)) {
      const desk = tasksForDesk(role as Parameters<typeof tasksForDesk>[0]);
      for (const id of ids) {
        const task = desk.find((howTo) => howTo.id === id);
        expect(task, `${role} ${id}`).toBeDefined();
        expect(task?.showMe?.length, `${role} ${id}`).toBeGreaterThan(0);
      }
    }
  });

  it("lists only this desk's own tasks", () => {
    renderTasks({ role: "officer" });
    const listed = screen.getAllByTestId(/^ward-help-task-answer-/).map((row) => row.dataset.testid);
    expect(listed).toEqual(
      expect.arrayContaining(tasksForDesk("officer").map((howTo) => `ward-help-task-answer-${howTo.id}`)),
    );
    expect(listed).toHaveLength(tasksForDesk("officer").length);
    expect(screen.queryByTestId("ward-help-task-answer-pull-bed")).toBeNull();
  });

  it("puts this screen's jobs first under On this screen; a title opens its steps, never the walk (item 29)", () => {
    const onShowMe = vi.fn();
    const onOpenJob = vi.fn();
    render(
      <HelpHereCard
        role="coordinator"
        home="/bedchart"
        pathname={route.pathname}
        screen={HANDOVER}
        showMeOn
        onShowMe={onShowMe}
        onOpenJob={onOpenJob}
      />,
    );
    const here = within(screen.getByTestId("ward-help-tasks-here"));
    expect(here.getByText(/On this screen:/)).toBeTruthy();
    fireEvent.click(here.getByRole("button", { name: /Hand over to the next shift/ }));
    expect(onOpenJob).toHaveBeenCalledWith("sign-off-handover");
    expect(onShowMe).not.toHaveBeenCalledWith("sign-off-handover");
  });

  it("lists answers opened recently, newest first, and reopens one in place (9 Nov 2026)", async () => {
    expect(screen.queryByTestId("ward-help-recent")).toBeNull();
    recordHowToUsed("sign-off-handover", HOW_TO_IDS);
    renderTasks();
    const recent = within(screen.getByTestId("ward-help-recent"));
    fireEvent.click(recent.getByRole("button", { name: /Hand over to the next shift/ }));
    const answer = screen.getByTestId("ward-help-task-answer-sign-off-handover");
    const head = within(answer).getByRole("button", { expanded: true });
    // Focus follows the reopened answer (PR #1558 review).
    await waitFor(() => expect(document.activeElement).toBe(head));
  });

  it("keeps this desk's recent answers even after many newer ones from elsewhere", () => {
    recordHowToUsed("sign-off-handover", HOW_TO_IDS);
    const mine = new Set(tasksForDesk("coordinator").map((task) => task.id));
    for (const id of [...HOW_TO_IDS].filter((each) => !mine.has(each)).slice(0, 8)) recordHowToUsed(id, HOW_TO_IDS);
    renderTasks();
    expect(within(screen.getByTestId("ward-help-recent")).getByText(/Hand over to the next shift/)).toBeTruthy();
  });

  it("draws no On this screen card on a page Help has nothing for", () => {
    route.pathname = "/bedchart/somewhere-else";
    renderTasks({ pathname: route.pathname });
    expect(screen.queryByTestId("ward-help-tasks-here")).toBeNull();
    expect(screen.getByTestId("ward-help-tour-row")).toBeTruthy();
  });

  it("narrows the jobs by topic chip, grouping only", () => {
    renderTasks();
    const chips = within(screen.getByRole("group", { name: "Show jobs about" }));
    fireEvent.click(chips.getByRole("button", { name: /Transport/ }));
    const listed = screen.getAllByTestId(/^ward-help-task-answer-/).map((row) => row.dataset.testid?.slice(22));
    const transport = tasksForDesk("coordinator").filter((howTo) => howTo.topic === "Transport");
    expect(listed).toEqual(transport.map((howTo) => howTo.id));
  });

  it("opens one answer at a time, with its steps, Show me on screen and Go to", () => {
    const onShowMe = vi.fn();
    renderTasks({ onShowMe });
    const row = screen.getByTestId("ward-help-task-answer-pull-bed");
    open(row, /Pull the bed for a patient/);
    expect(
      within(row)
        .getByRole("button", { name: /Pull the bed for a patient/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    // One list item per Show me step on a computer, so the full walkthrough is listed (full walkthroughs, Josh, 15 Nov 2026).
    const pullSteps = showMeSteps(
      HOW_TOS.find((howTo) => howTo.id === "pull-bed"),
      "desk",
    ).length;
    expect(pullSteps).toBeGreaterThan(2);
    expect(within(row).getAllByRole("listitem")).toHaveLength(pullSteps);
    expect(within(row).getByTestId("ward-help-task-go").getAttribute("href")).toBe("/bedchart/movements");
    expect(within(row).getByTestId("ward-help-task-go").textContent).toContain("Go to Movements");
    fireEvent.click(within(row).getByTestId("ward-help-task-show-me"));
    expect(onShowMe).toHaveBeenCalledWith("pull-bed");

    const other = screen.getByTestId("ward-help-task-answer-book-transport");
    open(other, /Book transport/);
    expect(within(row).queryByTestId("ward-help-task-show-me")).toBeNull();
  });

  it("offers no Go to for a task done on this screen", () => {
    renderTasks({ openTask: "sign-off-handover" });
    const row = screen.getByTestId("ward-help-task-answer-sign-off-handover");
    expect(within(row).getByTestId("ward-help-task-show-me")).toBeTruthy();
    expect(within(row).queryByTestId("ward-help-task-go")).toBeNull();
  });

  it("keeps Go to another Settings tab while Help is open on Settings", () => {
    route.pathname = "/bedchart/settings";
    renderTasks({ openTask: "theme", showMeOn: false });
    const row = screen.getByTestId("ward-help-task-answer-theme");
    expect(within(row).getByTestId("ward-help-task-go").getAttribute("href")).toBe("/bedchart/settings#display");
  });

  it("tells a phone that a computer-only task is done on a computer, instead of offering Show me", () => {
    phone.on = true;
    renderTasks({ openTask: "print-handover" });
    const row = screen.getByTestId("ward-help-task-answer-print-handover");
    expect(within(row).getByText("On a computer")).toBeTruthy();
    expect(within(row).getByTestId("ward-help-task-computer-only")).toBeTruthy();
    expect(within(row).queryByTestId("ward-help-task-show-me")).toBeNull();
    // A task the phone does draw keeps its Show me.
    const signOff = screen.getByTestId("ward-help-task-answer-sign-off-handover");
    open(signOff, /Hand over to the next shift/);
    expect(within(signOff).getByTestId("ward-help-task-show-me")).toBeTruthy();
  });

  it("does not list a task on a screen this desk cannot open, and answers it another way", () => {
    renderTasks({ role: "executive", home: "/bedchart/statistics" });
    expect(screen.queryByTestId("ward-help-task-answer-downtime")).toBeNull();
    const row = screen.getByTestId("ward-help-task-answer-downtime-paper");
    open(row, /./);
    expect(within(row).queryByTestId("ward-help-task-show-me")).toBeNull();
    expect(row.textContent).not.toContain("Handover");
  });

  it("counts an answer opened, Show me and Go to, by id only", () => {
    renderTasks();
    const row = screen.getByTestId("ward-help-task-answer-pull-bed");
    open(row, /Pull the bed for a patient/);
    fireEvent.click(within(row).getByTestId("ward-help-task-show-me"));
    fireEvent.click(within(row).getByTestId("ward-help-task-go"));
    expect(window.localStorage.getItem(HELP_USED_STORAGE_KEY)).toBe("pull-bed:3");
  });

  it("reveals an On this screen tile's task even when a topic chip hides it, and again on a second tap", () => {
    sheet({ showMeOn: false });
    fireEvent.click(screen.getByTestId("ward-help-jump-jobs"));
    const chips = screen.getByRole("group", { name: "Show jobs about" });
    const transport = within(chips).getByRole("button", { name: /Transport/ });
    fireEvent.click(transport);
    expect(transport.getAttribute("aria-pressed")).toBe("true");
    const tiles = within(screen.getByTestId("ward-help-tasks-here")).getAllByRole("button");
    const tile = tiles.find((each) => {
      const job = HOW_TOS.find((howTo) => each.textContent?.startsWith(howTo.title));
      return job && job.topic !== "Transport";
    });
    expect(tile, "a tile whose job is not Transport").toBeTruthy();
    const id = HOW_TOS.find((howTo) => tile!.textContent?.startsWith(howTo.title))!.id;
    const head = () => screen.getByTestId(`ward-help-task-answer-${id}`).querySelector("[aria-expanded]")!;
    fireEvent.click(tile!);
    expect(head().getAttribute("aria-expanded")).toBe("true");
    expect(
      within(screen.getByRole("group", { name: "Show jobs about" }))
        .getByRole("button", { name: /Transport/ })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    // Collapse, then tap the same tile again: it opens once more.
    fireEvent.click(head());
    expect(head().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(tile!);
    expect(head().getAttribute("aria-expanded")).toBe("true");
  });

  it("reads as answers only, with no Show me, when Show me is off", () => {
    renderTasks({ showMeOn: false, openTask: "pull-bed" });
    expect(screen.queryByTestId("ward-help-task-show-me")).toBeNull();
    expect(screen.queryByLabelText("Has Show me")).toBeNull();
    expect(screen.getByTestId("ward-help-task-go")).toBeTruthy();
  });
});

function sheet(props: Partial<Parameters<typeof WardHelpSheet>[0]> = {}) {
  return render(
    <WardHelpSheet
      view="tasks"
      showMeOn
      onView={vi.fn()}
      onClose={vi.fn()}
      onTour={vi.fn()}
      onShowMe={vi.fn()}
      {...props}
    />,
  );
}

describe("How do I… in the Help sheet", () => {
  it("lists each job once: On this screen's tiles stay out of Most useful jobs, and show a chevron, not the play mark (D-399)", () => {
    sheet();
    const here = screen.getByTestId("ward-help-tasks-here");
    const tiles = within(here)
      .getAllByRole("button")
      .filter((button) => button.className.includes("tile"));
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) {
      expect(tile.textContent).not.toContain("Show me available");
      const id = HOW_TOS.find((howTo) => tile.textContent?.startsWith(howTo.title))?.id;
      expect(id).toBeTruthy();
      expect(screen.queryByTestId(`ward-help-task-answer-${id}`)).toBeNull();
    }
  });

  it("is the first of four tabs and opens a task handed back from Show me", () => {
    sheet({ task: "sign-off-handover" });
    const tabs = within(screen.getByRole("tablist", { name: "Help sections" })).getAllByRole("tab");
    // What's new may carry this device's unread count after its name.
    expect(tabs.map((tab) => tab.textContent?.replace(/\d+$/u, ""))).toEqual([
      "How to",
      "Questions",
      "Reference",
      "What\u2019s new",
    ]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    const row = screen.getByTestId("ward-help-task-answer-sign-off-handover");
    expect(
      within(row)
        .getByRole("button", { name: /Hand over to the next shift/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("opens How do I… for the older This screen way in, and Your desk as its own view", () => {
    const { unmount } = sheet({ view: "screen" });
    const tabs = within(screen.getByRole("tablist", { name: "Help sections" })).getAllByRole("tab");
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("ward-help-tasks-here")).toBeTruthy();
    unmount();
    const onView = vi.fn();
    sheet({ view: "desk", onView });
    expect(screen.queryByRole("tablist")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to Help" }));
    expect(onView).toHaveBeenCalledWith("tasks");
  });

  it("names the screen beside the title, with the desk, and offers quick jumps", () => {
    sheet();
    const sheetEl = screen.getByTestId("ward-help-sheet");
    expect(sheetEl.textContent).toContain("Bed coordinator");
    expect(sheetEl.textContent).toMatch(/Helpon Handover/);
    expect(screen.getByTestId("ward-help-jump-checklists").textContent).toMatch(/Checklists.*5$/);
    expect(screen.getByTestId("ward-help-jump-jobs").textContent).toMatch(/Your jobs.*\d+$/);
  });

  it("puts the jumps, Show me around and the tabs aside while searching", () => {
    sheet({ showMeOn: true });
    fireEvent.change(screen.getByTestId("ward-help-search"), { target: { value: "release" } });
    expect(screen.queryByTestId("ward-help-jump-jobs")).toBeNull();
    expect(screen.queryByTestId("ward-help-show-me-around")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("opens Your desk and Shortcuts from the foot, each as a view inside Help", () => {
    const onView = vi.fn();
    sheet({ onView });
    fireEvent.click(screen.getByTestId("ward-help-desk-open"));
    expect(onView).toHaveBeenCalledWith("desk");
    fireEvent.click(screen.getByTestId("ward-help-shortcuts"));
    expect(onView).toHaveBeenCalledWith("keys");
  });
});

describe("Search Help in the sheet", () => {
  it("shows the chosen answer straight away when a result is picked with Enter", () => {
    sheet();
    const field = screen.getByRole("combobox", { name: "Search Help" });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: "pull the bed" } });
    fireEvent.keyDown(field, { key: "Enter" });
    const row = screen.getByTestId("ward-help-task-answer-pull-bed");
    expect(row.querySelector("[aria-expanded]")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("opens another Settings tab by fragment while Help is open on Settings", () => {
    route.pathname = "/bedchart/settings";
    sheet();
    const field = screen.getByRole("combobox", { name: "Search Help" });
    fireEvent.change(field, { target: { value: "ED wait target" } });
    fireEvent.click(screen.getAllByRole("button", { name: /ED wait target/ })[0]);
    expect(window.location.hash).toBe("#rules");
    expect(push).not.toHaveBeenCalled();
  });
});
