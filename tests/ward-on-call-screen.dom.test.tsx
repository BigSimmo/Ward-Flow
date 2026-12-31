import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithToasts as render } from "./helpers/with-toasts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OnCallScreen } from "@/components/ward-management/on-call/on-call-screen";
import {
  availability,
  buildOnCallDirectory,
  escalationChain,
  lineAt,
  shiftWindow,
  SERVICE_ORDER,
} from "@/components/ward-management/on-call/on-call-directory";
import { NETWORK_ON_CALL_ROLES, SERVICE_ON_CALL_ROLES } from "@/components/ward-management/on-call/on-call-roster";
import { REFERENCE_TEAM_NAMES, referenceTeamDetail } from "@/components/ward-management/reference/ward-reference-teams";
import { WardFlowClockContext, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { perthMidnight } from "@/components/ward-management/ward-clock";
import { resetServiceScopeForTests, setServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";

/**
 * 🔴 **WHAT A READER ACTUALLY SEES ON THE SCREEN THEY WOULD RING.**
 *
 * `ward-on-call-holds-no-people.test.ts` guards the source and the records. This file guards the
 * RENDER: the disclosure is visible text, every number on screen is a mock, nothing links to a
 * dialler or a mail client, the Show pills filter rows and Show all brings them back (OC2, 4 Nov
 * 2026), and the times shown come from the roster.
 *
 * ⚠️ **POPULATION.** jsdom at one viewport (the desktop tree; the phone tree renders under 48rem),
 * over the real site fixture with the board clock pinned at 10:42. Silent about paint and layout.
 */

const MOCK_NUMBER = /^08 5550 \d{4}$/u;

function renderOnCall() {
  return render(
    <WardFlowClockContext.Provider value={NOW_ANCHOR}>
      <OnCallScreen />
    </WardFlowClockContext.Provider>,
  );
}

/** Cover at is a menu on the top's first chip (page tops, 9 Nov 2026). */
function pickCoverAt(label: string) {
  fireEvent.click(screen.getByTestId("ward-on-call-cover"));
  fireEvent.click(screen.getByRole("menuitemradio", { name: label }));
}

const row = (id: string) => screen.getByTestId(`ward-on-call-row-${id}`);
const panel = () => within(screen.getByTestId("ward-on-call-role-panel"));
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  window.localStorage.removeItem("ward-flow:on-call:favourites");
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  resetServiceScopeForTests();
});

describe("the on-call screen", () => {
  it("🔴 ANTI-VACUITY — the directory has every section and every service", () => {
    const entries = buildOnCallDirectory();
    for (const section of ["hospitals", "community", "statewide"] as const) {
      expect(entries.filter((entry) => entry.section === section).length, `${section} is empty`).toBeGreaterThan(5);
    }
    for (const service of SERVICE_ORDER) {
      expect(
        entries.some((entry) => entry.service === service),
        `${service} has no contacts`,
      ).toBe(true);
    }
  });

  it("carries the synthetic-data and mock-number disclosure as visible text", () => {
    renderOnCall();
    const disclosure = screen.getByText(/Synthetic records\. Every number is a mock from an unassigned range/iu);
    expect(disclosure).toBeVisible();
    expect(disclosure.textContent).toMatch(/reserved\s+domain/iu);
  });

  it("names the page and opens on a contact card", () => {
    renderOnCall();
    const hud = screen.getByTestId("ward-on-call-hud-island");
    // Page tops (Josh, 9 Nov 2026): the heading is "Who to call now"; the answering count is a figure.
    expect(within(hud).getByRole("heading", { level: 1, name: /^On-call: Who to call now$/u })).toBeVisible();
    expect(screen.getByTestId("ward-on-call-figure-answering")).toHaveTextContent(/^\d+ answering, all lists$/u);
    expect(panel().getByRole("heading", { level: 2, name: "Bed coordinator" })).toBeVisible();
    // D-218 (Josh, 14 Nov 2026): the "Not verified" badge is gone.
    expect(panel().queryByText("Not verified")).toBeNull();
  });

  it("🔴 renders no number that is not a mock, and nothing that dials or sends", () => {
    const { container } = renderOnCall();
    const text = container.textContent ?? "";
    // Leaf by leaf, so two neighbouring values never read as one long number.
    const leaves = [...container.querySelectorAll("*")].filter((node) => node.children.length === 0);
    const runs = leaves.flatMap((node) => node.textContent?.match(/\d[\d ]{7,}\d/gu) ?? []);
    expect(runs.length, "no numbers rendered at all, so this case checks nothing").toBeGreaterThan(20);
    for (const run of runs) expect(run.trim(), `"${run}" is not an unassigned mock number`).toMatch(MOCK_NUMBER);
    const emails = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/gu) ?? [];
    expect(emails.length).toBeGreaterThan(0);
    for (const email of emails) expect(email).toMatch(/@example\.invalid/u);
    expect(
      container.querySelector('a[href^="tel:"], a[href^="mailto:"], a[href^="sms:"], a[href^="callto:"]'),
    ).toBeNull();
  });

  it("never shows a published community team number", () => {
    const { container } = renderOnCall();
    fireEvent.click(screen.getByRole("tab", { name: /^Teams/u }));
    const text = container.textContent ?? "";
    const published = REFERENCE_TEAM_NAMES.map((name) => referenceTeamDetail(name)?.publishedPhone).filter(Boolean);
    expect(published.length).toBeGreaterThan(0);
    for (const phone of published) expect(text).not.toContain(phone);
  });

  it("takes every rostered window from the roster's own words", () => {
    const entries = buildOnCallDirectory();
    const byId = (id: string) => entries.find((entry) => entry.id === id)!;
    const bedDesk = NETWORK_ON_CALL_ROLES.find((role) => role.id === "bed-coordinator")!;
    expect(byId("sw-bfc").lines[1]!.window).toEqual(shiftWindow(bedDesk.shift));
    const north = SERVICE_ON_CALL_ROLES["North Metro"].find((role) => role.role === "Coordinator on call")!;
    expect(byId("nmhs-bfc").lines.at(-1)!.window).toEqual(shiftWindow(north.shift));
    // WACHS records no coordinator, so its bed flow line is office hours only and says where to go.
    expect(SERVICE_ON_CALL_ROLES.WACHS).toHaveLength(0);
    expect(byId("wachs-bfc").lines).toHaveLength(1);
    expect(byId("wachs-bfc").note).toMatch(/State bed desk/u);
  });

  it("states the time each number is available until, and what follows", () => {
    renderOnCall();
    const bedFlow = within(row("nmhs-bfc"));
    expect(bedFlow.getByText("8:00 pm")).toBeVisible();
    expect(bedFlow.getByText("then on-call mobile")).toBeVisible();
    expect(panel().getByText(/Answering until/u)).toBeVisible();
  });

  it("shows cover at a later time, labelled as tomorrow when it has passed", () => {
    renderOnCall();
    pickCoverAt("3:00 am");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Who answers at 3:00 am tomorrow$/u);
    expect(within(row("nmhs-bfc")).getByText("8:00 am")).toBeVisible();
    expect(within(row("nmhs-bfc")).getByText("On-call mobile")).toBeVisible();
  });

  it("keeps the key lines in the hero, the State bed desk first, with the directory anchor", () => {
    const { container } = renderOnCall();
    // Page tops (Josh, 9 Nov 2026): the State bed desk is the act row; the bed flow lines and the
    // crisis line are one slim Key lines row, three shown and the rest one tap away.
    expect(screen.getByTestId("ward-on-call-act")).toHaveTextContent(/^State bed desk08 5550 \d{4}until 8:00 pm/u);
    const strip = within(screen.getByRole("list", { name: "Key lines" }));
    const keys = () =>
      strip
        .getAllByRole("button")
        .map((key) => key.dataset.testid?.replace("ward-on-call-key-", ""))
        .filter((id): id is string => id !== undefined);
    expect(keys()).toEqual(["nmhs-bfc", "emhs-bfc", "smhs-bfc"]);
    fireEvent.click(screen.getByRole("button", { name: /^Show all 6/u }));
    expect(keys()).toEqual(["nmhs-bfc", "emhs-bfc", "smhs-bfc", "cahs-bfc", "wachs-bfc", "sw-mherl"]);
    expect(container.querySelector("#ward-reach-switchboard")).toBe(screen.getByTestId("ward-on-call-directory"));
    fireEvent.click(screen.getByTestId("ward-on-call-key-sw-mherl"));
    expect(panel().getByRole("heading", { name: "Mental Health Emergency Response Line" })).toBeVisible();
    expect(screen.getByRole("tab", { name: /^State(?! bed)/u })).toHaveAttribute("aria-selected", "true");
  });

  it("copies a key line's number on a press, with the Number copied toast, and opens its card", async () => {
    renderOnCall();
    fireEvent.click(screen.getByTestId("ward-on-call-key-nmhs-bfc"));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]![0].split("\n")[1]).toMatch(MOCK_NUMBER);
    expect(await screen.findByText("Number copied")).toBeInTheDocument();
  });

  it("has no copy-only Call button, and Copy number still copies the number (D-72)", async () => {
    renderOnCall();
    expect(panel().queryByRole("button", { name: /^Call 08 5550/u })).not.toBeInTheDocument();
    fireEvent.click(panel().getAllByRole("button", { name: /^Copy .*number$/u })[0]!);
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    // D-71 item 7: every copy starts with the synthetic line, the number on the line after it.
    const [first, number] = writeText.mock.calls[0]![0].split("\n");
    expect(first).toBe("Synthetic prototype.");
    expect(number).toMatch(MOCK_NUMBER);
  });

  it("Show filters the table to matching rows, and Show all brings every row back (OC2)", () => {
    renderOnCall();
    const table = screen.getByTestId("ward-on-call-dir-table");
    const before = table.querySelectorAll("tbody tr[data-testid]").length;
    // Simplification (r10): Show offers Answering and Check due only (Ending soon and Has email went).
    fireEvent.click(screen.getByRole("button", { name: /^Check due/u }));
    expect(table.querySelectorAll("tbody tr[data-testid]").length).toBeLessThan(before);
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(table.querySelectorAll("tbody tr[data-testid]").length).toBe(before);
    expect(row("nmhs-scon")).toBeVisible();
  });

  it("follows the service chosen in the header, keeping Statewide lines (OC2, OC3)", () => {
    setServiceScope("North Metro");
    renderOnCall();
    const strip = within(screen.getByRole("list", { name: "Key lines" }));
    expect(strip.getByTestId("ward-on-call-key-nmhs-bfc")).toBeVisible();
    expect(strip.getByTestId("ward-on-call-key-nmhs-scon")).toBeVisible();
    expect(strip.queryByTestId("ward-on-call-key-emhs-bfc")).not.toBeInTheDocument();
    expect(row("nmhs-bfc")).toBeVisible();
    expect(screen.queryByTestId("ward-on-call-row-emhs-bfc")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /^State(?! bed)/u }));
    expect(row("sw-mherl")).toBeVisible();
  });

  it("copies the State bed desk's number from the top in one tap (OC3, page tops)", async () => {
    renderOnCall();
    fireEvent.click(within(screen.getByTestId("ward-on-call-act")).getByRole("button", { name: "Copy number" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const [first, number] = writeText.mock.calls[0]![0].split("\n");
    expect(first).toBe("Synthetic prototype.");
    expect(number).toMatch(MOCK_NUMBER);
  });

  it("names the answering state one way, and says the filter counts are this tab's", () => {
    renderOnCall();
    // Post-merge audit (4 Nov 2026): the desktop hero no longer repeats the Show chips' states.
    const hud = within(screen.getByTestId("ward-on-call-hud-island"));
    expect(hud.queryByRole("button", { name: /ending soon|check due|answering/iu })).not.toBeInTheDocument();
    // Show offers two states now: Answering and Check due.
    expect(screen.getByRole("button", { name: /^Answering/u })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Ending soon/u })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Show and group rows" })).toHaveTextContent(/^Answering/u);
    expect(screen.queryByText(/within the hour/iu)).not.toBeInTheDocument();
    expect(screen.queryByText("Prototype data, invented numbers")).not.toBeInTheDocument();
  });

  it("page tops: the top's three figures count every list, and Downtime card says what it holds", () => {
    renderOnCall();
    const hud = screen.getByTestId("ward-on-call-hud-island");
    // Josh approved "all lists" (9 Nov 2026): the Show chips below count this tab only.
    expect(within(hud).getByRole("group", { name: "Figures" })).toHaveTextContent(
      /^\d+ answering, all lists\d+ check due, all lists$/u,
    );
    expect(within(hud).getByRole("button", { name: /Downtime card/u })).toHaveAttribute(
      "title",
      "Key phone lines and My list, to copy for paper use",
    );
  });

  it("search highlights matches in place and lists them in the panel", () => {
    renderOnCall();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "EPIC" } });
    expect(panel().getByRole("heading", { name: "Matches" })).toBeVisible();
    expect(row("scgh-epic")).toHaveAttribute("data-highlighted", "true");
    fireEvent.click(panel().getByRole("button", { name: "Clear" }));
    expect(panel().getByRole("heading", { name: "Bed coordinator" })).toBeVisible();
  });

  it("names the panel by its Matches heading, and says politely when the matches list is cut short", () => {
    renderOnCall();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "08" } });
    expect(screen.getByRole("region", { name: "Matches" })).toBe(screen.getByTestId("ward-on-call-role-panel"));
    const note = screen.getByTestId("ward-on-call-matches-truncated");
    expect(note).toHaveAttribute("aria-live", "polite");
    expect(note.textContent).toMatch(/^Showing 30 of \d+ synthetic entries\. Refine the search\.$/u);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "EPIC" } });
    expect(screen.getByTestId("ward-on-call-matches-truncated")).toHaveTextContent("");
  });

  it("finds a site by its code, and one click on a match opens its card with a link to that ED", () => {
    renderOnCall();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "SCGH" } });
    expect(row("scgh-epic")).toHaveAttribute("data-highlighted", "true");
    const match = panel()
      .getAllByRole("button")
      .find((button) => button.textContent?.startsWith("EPIC"))!;
    fireEvent.click(match);
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(panel().getByRole("heading", { name: "EPIC" })).toBeVisible();
    expect(
      panel()
        .getByRole("link", { name: /^Open .+ workspace$/u })
        .getAttribute("href"),
    ).toMatch(/^\/bedchart\/ed\//u);
  });

  it("focuses search when / is pressed outside a field", () => {
    renderOnCall();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(screen.getByRole("searchbox")).toHaveFocus();
  });

  it("picking a key line from another tab opens that line's own tab", () => {
    // Audit three #67: on a desktop the starred lines lead Key lines; the Mine tab is the phone's.
    renderOnCall();
    fireEvent.click(screen.getByRole("tab", { name: /^Teams/u }));
    fireEvent.click(screen.getByRole("button", { name: /^Show all 6/u }));
    fireEvent.click(screen.getByTestId("ward-on-call-key-sw-mherl"));
    expect(screen.getByRole("tab", { name: /^State(?! bed)/u })).toHaveAttribute("aria-selected", "true");
    expect(row("sw-mherl")).toBeVisible();
  });

  it("switches between hospitals, community teams and statewide lines", () => {
    renderOnCall();
    fireEvent.click(screen.getByRole("tab", { name: /^Teams/u }));
    expect(screen.getByText(REFERENCE_TEAM_NAMES[0]!)).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: /^State(?! bed)/u }));
    expect(row("sw-mherl")).toBeVisible();
    expect(screen.queryByTestId("ward-on-call-row-nmhs-bfc")).toBeNull();
  });

  it("groups by role so every EPIC sits together", () => {
    renderOnCall();
    fireEvent.click(screen.getByRole("button", { name: /^By role/u }));
    const heading = screen.getByRole("button", { name: /EPIC, emergency physician in charge/u });
    expect(heading).toHaveAttribute("aria-expanded", "true");
    expect(within(row("scgh-epic")).getByText("Sir Charles Gairdner Hospital")).toBeVisible();
  });

  it("starts with one group open, as the phone does", () => {
    renderOnCall();
    const heads = screen
      .getAllByRole("button")
      .filter((button) => button.hasAttribute("aria-expanded") && button.closest("tr"));
    expect(heads.length).toBeGreaterThan(1);
    expect(heads.filter((button) => button.getAttribute("aria-expanded") === "true").length).toBeLessThanOrEqual(2);
  });

  it("collapses a group but keeps a highlighted row in view", () => {
    renderOnCall();
    const group = screen
      .getAllByRole("button", { name: /Sir Charles Gairdner Hospital/u })
      .find((button) => button.hasAttribute("aria-expanded"))!;
    // R4 (5 Dec 2026): groups start shut except the first, so open this one before shutting it.
    if (group.getAttribute("aria-expanded") === "false") fireEvent.click(group);
    expect(group).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(group);
    expect(row("scgh-sw")).toHaveAttribute("data-collapsed", "true");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Switchboard" } });
    expect(row("scgh-sw")).toBeVisible();
  });

  it("keeps a group the person opened open when they pick a contact in it, again and again (R4 review)", () => {
    renderOnCall();
    const heads = screen
      .getAllByRole("button")
      .filter((button) => button.hasAttribute("aria-expanded") && button.closest("tr"));
    const last = heads[heads.length - 1]!;
    if (last.getAttribute("aria-expanded") === "false") fireEvent.click(last);
    expect(last).toHaveAttribute("aria-expanded", "true");
    const open = [...document.querySelectorAll<HTMLElement>('tr[data-testid^="ward-on-call-row-"]')].filter(
      (tr) => !tr.hasAttribute("data-collapsed"),
    );
    const target = open[open.length - 1]!;
    const pickButton = within(target)
      .getAllByRole("button")
      .find((button) => !/Mine|Copy/u.test(button.getAttribute("aria-label") ?? button.textContent ?? ""))!;
    fireEvent.click(pickButton);
    expect(last).toHaveAttribute("aria-expanded", "true");
    expect(target).not.toHaveAttribute("data-collapsed");
    fireEvent.click(pickButton);
    expect(last).toHaveAttribute("aria-expanded", "true");
    expect(target).not.toHaveAttribute("data-collapsed");
  });

  it("orders the escalation ladder and labels it a preview", () => {
    const entries = buildOnCallDirectory();
    const ward = entries.find((entry) => entry.kind === "nurseInCharge" && entry.siteCode === "SCGH")!;
    expect(escalationChain(ward, entries).map((entry) => entry.id)).toEqual([
      "nmhs-bfc",
      "scgh-ahm",
      "nmhs-exec",
      "sw-gov",
    ]);
    renderOnCall();
    // OC1: the ladder is folded under who answers now, and opens in place.
    const fold = panel().getByText("If no answer").closest("details")!;
    expect(fold).not.toHaveAttribute("open");
    fold.open = true;
    expect(panel().getByText("Preview order")).toBeVisible();
    expect(panel().getByText("State bed flow coordinator")).toBeVisible();
  });

  it("finds each line's end at its window boundary, matching a minute-by-minute scan", () => {
    const entries = buildOnCallDirectory();
    const day = 24 * 60;
    for (const entry of entries.filter((item) => item.lines.length > 0)) {
      for (const minute of [0, 179, 480, 642, 1020, 1350, 1439]) {
        const now = availability(entry, minute);
        const current = lineAt(entry, minute);
        let step = 1;
        if (current) {
          while (step <= day && lineAt(entry, minute + step) === current) step += 1;
          if (step > day) expect(now, entry.id).toMatchObject({ kind: "on", allDay: true });
          else expect(now, `${entry.id} at ${minute}`).toMatchObject({ kind: "on", left: step });
        } else {
          while (step <= day && !lineAt(entry, minute + step)) step += 1;
          expect(now, `${entry.id} at ${minute}`).toMatchObject({ kind: "off", wait: step });
        }
      }
    }
  });

  it("sends child and country teams to their own crisis lines first", () => {
    const entries = buildOnCallDirectory();
    const team = (service: string) => entries.find((entry) => entry.kind === "community" && entry.service === service)!;
    const first = (entry: (typeof entries)[number]) => escalationChain(entry, entries)[0]?.id;
    expect(first(team("CAHS"))).toBe("cahs-ccc");
    expect(first(team("North Metro"))).toBe("sw-mherl");
    // The reference pack holds no country team yet, so a North Metro team stands in for one.
    expect(first({ ...team("North Metro"), service: "WACHS" })).toBe("sw-rural");
  });

  it("points a closed line at whoever answers now", () => {
    renderOnCall();
    pickCoverAt("3:00 am");
    fireEvent.click(within(row("nmhs-aml")).getByRole("button", { name: /^Aboriginal mental health liaison/u }));
    expect(panel().getByText(/Closed, opens/u)).toBeVisible();
    expect(panel().getByText(/Call now:/u)).toBeVisible();
  });

  it("offers no Report change control while reporting is not connected (simplification A5)", () => {
    renderOnCall();
    expect(panel().queryByRole("button", { name: /Report change/u })).toBeNull();
  });

  it("keeps Mine as contact ids only, and restores it in Key lines", async () => {
    const first = renderOnCall();
    fireEvent.click(within(row("nmhs-aml")).getByRole("button", { name: /to Mine/u }));
    expect(JSON.parse(localStorage.getItem("ward-flow:on-call:favourites")!)).toEqual(["nmhs-aml"]);
    first.unmount();
    renderOnCall();
    // Audit three #67: a starred line leads Key lines on a desktop; the Mine tab is the phone's.
    await waitFor(() => expect(screen.getByTestId("ward-on-call-key-nmhs-aml")).toBeVisible());
    expect(screen.queryByRole("tab", { name: /^Mine/u })).toBeNull();
  });

  it("rejects unknown saved ids and malformed preferences", async () => {
    localStorage.setItem("ward-flow:on-call:favourites", JSON.stringify(["nmhs-aml", "not-a-contact", 7]));
    const first = renderOnCall();
    await waitFor(() => expect(screen.getByTestId("ward-on-call-key-nmhs-aml")).toBeVisible());
    fireEvent.click(screen.getByRole("button", { name: /^Show all/u }));
    expect(screen.queryByTestId("ward-on-call-key-not-a-contact")).toBeNull();
    first.unmount();
    localStorage.setItem("ward-flow:on-call:favourites", "broken");
    renderOnCall();
    expect(screen.queryByTestId("ward-on-call-key-nmhs-aml")).toBeNull();
    expect(screen.getByRole("button", { name: /^Show all 6/u })).toBeVisible();
  });

  it("keeps Mine for the visit when storage fails, and says so", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderOnCall();
    fireEvent.click(within(row("nmhs-aml")).getByRole("button", { name: /to Mine/u }));
    expect(screen.getByTestId("ward-on-call-notice")).toHaveTextContent(/this visit only/u);
    expect(screen.getByTestId("ward-on-call-key-nmhs-aml")).toBeVisible();
  });

  it("opens the downtime card with every key line and copies it as text", async () => {
    renderOnCall();
    fireEvent.click(screen.getByRole("button", { name: "Downtime card" }));
    const card = within(await screen.findByTestId("ward-on-call-downtime"));
    expect(card.getByText("State bed flow coordinator")).toBeVisible();
    fireEvent.click(card.getByRole("button", { name: "Copy as text" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]![0]).toMatch(/State bed desk 08 5550 \d{4}, 08:00 to 20:00/u);
    expect(await card.findByTestId("ward-on-call-notice")).toHaveTextContent("Downtime card copied");
  });

  it("carries Mine saved by the earlier roster page over to the same lines", async () => {
    localStorage.setItem("ward-flow:on-call:favourites", JSON.stringify(["nm-coordinator", "governance-lead"]));
    renderOnCall();
    // The earlier page's ids map to the same lines, which lead Key lines (audit three #67).
    await waitFor(() => expect(screen.getByTestId("ward-on-call-key-sw-gov")).toBeVisible());
    fireEvent.click(screen.getByRole("button", { name: /^Show all/u }));
    expect(screen.getByTestId("ward-on-call-key-nmhs-bfc")).toBeVisible();
    expect(screen.getByTestId("ward-on-call-key-sw-gov")).toBeVisible();
  });
});

it("offers service jumps only to rendered service headers, never while grouped by role", () => {
  renderOnCall();
  expect(screen.getByRole("group", { name: "Jump to service" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /^By role/u }));
  expect(screen.queryByRole("group", { name: "Jump to service" })).not.toBeInTheDocument();
});

it("removes jumps to services emptied by each Show filter", () => {
  renderOnCall();
  const scroll = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scroll });
  const initially = screen.getAllByRole("button", { name: /^Jump to/u }).length;
  for (const name of [/^Answering/u, /^Check due/u]) {
    fireEvent.click(screen.getByRole("button", { name }));
    const jumps = screen.queryAllByRole("button", { name: /^Jump to/u });
    expect(jumps.length).toBeLessThanOrEqual(initially);
    for (const jump of jumps) {
      scroll.mockClear();
      fireEvent.click(jump);
      expect(scroll).toHaveBeenCalledOnce();
    }
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
  }
});

describe("the on-call screen for a transport officer (WF-45)", () => {
  afterEach(() => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", null);
      resetWardAccessStoreForTests();
    });
  });

  it("opens on the State tab, where every retained transport line sits", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "officer", scope: { kind: "jobs" } });
    });
    renderOnCall();
    // Item 50 (30 Nov 2026 rulings): only State has anything for an officer, so no tab row is drawn.
    expect(screen.queryByTestId("ward-on-call-tabs")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /^State(?! bed)/u })).not.toBeInTheDocument();
    expect(row("sw-sja")).toBeInTheDocument();
  });

  it("keeps the tab row for a desk with more than one filled tab", () => {
    renderOnCall();
    expect(screen.getByTestId("ward-on-call-tabs")).toBeInTheDocument();
  });
});

describe("On-call on a weekend or public holiday (R2-24-2, D-762)", () => {
  function atDate(dayZero: Date) {
    return render(
      <WardFlowProvider initialNow={NOW_ANCHOR} initialDayZero={dayZero.getTime()}>
        <OnCallScreen />
      </WardFlowProvider>,
    );
  }
  it.each([
    ["Saturday", perthMidnight(2027, 0, 23), "Weekend hours not confirmed"],
    ["Australia Day", perthMidnight(2027, 0, 26), "Holiday hours not confirmed"],
  ])("says office hours are not confirmed on %s", (_day, dayZero, text) => {
    atDate(dayZero);
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });
  it("counts fewer lines as answering in each service's heading on a Saturday than on a Wednesday", () => {
    const answering = (dayZero: Date) => {
      const view = atDate(dayZero);
      const heads = [...view.container.querySelectorAll('tr[id^="ward-on-call-svc-"]')].map((row) => row.textContent);
      view.unmount();
      expect(heads.length).toBeGreaterThan(1);
      return heads.reduce((sum, text) => sum + Number(/(\d+) of \d+/u.exec(text ?? "")?.[1] ?? NaN), 0);
    };
    expect(answering(perthMidnight(2027, 0, 23))).toBeLessThan(answering(perthMidnight(2027, 0, 27)));
  });
  it("says nothing of the kind on a Wednesday", () => {
    atDate(perthMidnight(2027, 0, 27));
    expect(screen.queryByText(/hours not confirmed/u)).toBeNull();
  });
});
