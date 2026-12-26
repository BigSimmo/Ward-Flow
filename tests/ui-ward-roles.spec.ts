import { expect, test, type Locator, type Page } from "playwright/test";

import { isOpen } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { edById, unitById } from "@/components/ward-management/ward-sites";
import { clearToasts } from "./helpers/clear-toasts";
import { openWardList } from "./helpers/ward-release-gate";

import { openEdLists } from "./helpers/ward-ed-lists";
import {
  homeFlowCard,
  openPlacementFromWaiting,
  showAllFlowRows,
  showEveryoneWaitingOn,
  waitingRow,
} from "./helpers/ward-home-page";

/**
 * Home placement redesign (Josh, 19 Oct 2026), then r10 (28 Nov 2026): Flow folded into Waiting. Pick
 * a movement the way a coordinator now does: its Waiting row (opening folded groups when it sits
 * further down), the person's drawer, then the drawer's Open on Home, which opens Placement over Home.
 * Returns the Placement drawer.
 */
async function pickQueueRow(queue: Locator, movementId: string): Promise<Locator> {
  return openPlacementFromWaiting(queue.page(), movementId);
}

/**
 * PR 46 ("Coordinator Shortlist Panel & Action Compaction") defaults the shortlist's Candidates
 * section and its Eligibility checks disclosure to closed. Open both before reading or clicking
 * inside them; idempotent, so it is safe after every queue selection.
 */
async function openShortlistSections(shortlist: Locator) {
  const toggle = shortlist.getByTestId("ward-shortlist-candidates-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const checks = shortlist.locator('details[aria-label="Eligibility checks"]');
  if ((await checks.count()) > 0 && !(await checks.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await checks.locator("summary").click();
  }
}

/**
 * shell-10 (13 Oct 2026) added a route `loading.tsx`, so every Ward Flow page now streams behind a
 * Suspense boundary: the server parks the page in a hidden `S:` copy and an inline script swaps it
 * in on a timer. A test that has paused the browser clock stops that timer, leaving the hidden copy
 * (and every duplicated id) in place. Step the paused clock until the swap has happened.
 */
async function settleStreamUnderPausedClock(page: Page): Promise<void> {
  const staged = page.locator('div[hidden][id^="S:"]');
  // D-137: a fresh device's first load is held behind a loading page until the app has read its
  // desk, which happens after hydration, so keep stepping until that page has gone as well.
  const held = page.getByTestId("ward-flow-loading");
  await expect(async () => {
    await page.clock.runFor(100);
    await expect(staged).toHaveCount(0, { timeout: 500 });
    await expect(held).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
}

async function gotoWard(page: Page, unitId: string): Promise<Locator> {
  await page.goto(`/bedchart/ward/${unitId}`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  const wardScreen = page.locator('[data-testid="ward-unit-screen"]:visible');
  // App Router can briefly retain the previous render while hydrating this route,
  // especially when emulated media or the browser clock is configured before
  // navigation. Operate on the one visible route surface, never a hidden transition copy.
  await expect(wardScreen).toHaveCount(1, { timeout: 15_000 });
  await expect(wardScreen).toBeVisible();
  return wardScreen;
}

/**
 * ⚠️ **RE-DERIVED, Task 8, 2026-09-11.** `WardDemoControls` and `WardRoleSwitcher` used to live
 * directly in `ClinicalRail` — always in the DOM, never behind a control of their own — so every
 * call site below that reached for "Change view" or the demo-controls trigger found it
 * immediately. The third-edition shell (`shell/ward-bar.tsx`) moves both into its own Tools
 * drawer instead (a `<Sheet>`, which renders nothing at all while closed), per the master plan's
 * own ruling that nothing a demonstration needs may be lost in the move. Opening it is now a
 * precondition for every one of those call sites, not a step this spec used to need.
 *
 * Checks `aria-expanded` rather than clicking unconditionally, in both directions: `WardBar`'s
 * Tools trigger TOGGLES the drawer, so an unconditional click when it is already in the target
 * state would flip it the wrong way. `ensureToolsOpen` matters because this journey calls into
 * the drawer more than once per test (the role-switcher loop changes role four times); Playwright
 * mid-retry could otherwise find it already open and close it by clicking again.
 *
 * `ensureToolsClosed` matters for a sharper reason, found live rather than reasoned out: `WardBar`
 * persists across the client-side navigation `switchTo` triggers below (same layout, same
 * component instance — a route change alone never unmounts it), so its own `openPanel` state
 * persists too. Left open, the Tools `<Sheet>`'s own backdrop — a `position: fixed` overlay
 * covering the page — stayed in the DOM on the destination screen and intercepted every pointer
 * event meant for it, which is exactly what timed out clicking a queue row on Coordinator right
 * after switching there. `switchTo` closes the drawer itself once the destination is chosen,
 * rather than leaving that to every call site.
 */
async function ensureToolsOpen(page: Page): Promise<void> {
  // One door to Go to a desk (A27, 26 Nov 2026, r10): Tools no longer holds Change view; the rail's
  // person button opens Go to a desk. So "open the switcher's home" now means a closed Tools sheet,
  // whose backdrop would otherwise cover the rail.
  await ensureToolsClosed(page);
}

/**
 * ⚠️ **NOT `trigger.click()` AGAIN — found live, after the first version of this helper (which
 * re-clicked `ward-bar-tools-trigger` to toggle the drawer shut) itself timed out.** The Tools
 * `<Sheet placement="right">` renders OVER the header once open — the same header the trigger
 * lives in — so the trigger sits behind the drawer it opened and a second click on it is
 * intercepted by the drawer's own chrome, the identical failure shape this whole helper exists to
 * fix, one click later. `<Sheet>`'s own dedicated close button (`aria-label="Close"`, next to the
 * "Tools" title) is never covered by anything, because it is part of the drawer that would be
 * doing the covering.
 */
async function ensureToolsClosed(page: Page): Promise<void> {
  const trigger = page.getByTestId("ward-bar-tools-trigger");
  if ((await trigger.getAttribute("aria-expanded")) === "true") {
    // Scoped to the dialog, not a bare page-wide `getByRole("button", { name: "Close" })` —
    // found live: `WardRail`'s own open/closed toggle reads "Close" too (`ward-rail.tsx`'s
    // `{open ? "Close" : "Open"}`), an unrelated control for the NAVIGATION rail, not this
    // drawer, and a page-wide query resolved both in strict mode. `<Sheet>`'s own `role="dialog"`
    // carries `title="Tools"` as its accessible name, which the rail's toggle does not share.
    await page.getByRole("dialog", { name: "Tools" }).getByRole("button", { name: "Close", exact: true }).click();
  }
}

/**
 * Ward Hub (9 Oct 2026): the Arrivals tab was folded into the Home tab's Ward flow card. The full
 * arrivals view still exists and opens from that card's Admissions pane via "All arrivals".
 */
async function openAllArrivals(page: Page) {
  // Wave 4 (D-191): All arrivals opens from the Coming and going card, with no Admissions switch.
  await openWardList(page, "Admissions");
}

/**
 * Device audit, October 2026: the dev build can still be hydrating a heavy screen after
 * `networkidle` (measured live on the ED board and the transport officer screen: the control carried
 * no React props at that instant), and a click before React attaches its listeners changes nothing.
 * Wait for the control itself to hydrate before the first click on it.
 */
async function waitForHydrated(page: Page, testId: string): Promise<void> {
  await page.waitForFunction((id) => {
    const control = document.querySelector(`[data-testid="${id}"]`);
    return control?.isConnected === true && Object.keys(control).some((key) => key.startsWith("__reactProps$"));
  }, testId);
}

async function waitForEdRowHydration(page: Page, movementId: string): Promise<void> {
  await waitForHydrated(page, `ward-ed-unfold-${movementId}`);
}

/**
 * ED board A2: the board row is plain text, so the outstanding item (the presentation control that
 * carries `data-kind`) lives in the patient's side sheet, opened from the row's name. An action's
 * sub-form opens the same sheet and closes it again on confirm, so wait for that close to finish
 * before opening it from the name; a visibility check alone races the closing sheet.
 */
async function openEdPatientSheet(page: Page, movementId: string): Promise<Locator> {
  const sheet = page.getByTestId(`ward-ed-phone-sheet-${movementId}`);
  await expect(sheet).toBeHidden();
  await page.getByTestId(`ward-ed-row-name-${movementId}`).click();
  await expect(sheet).toBeVisible();
  return sheet;
}

async function closeEdPatientSheet(page: Page, movementId: string): Promise<void> {
  const sheet = page.getByTestId(`ward-ed-phone-sheet-${movementId}`);
  if (await sheet.isVisible()) await sheet.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(sheet).toBeHidden();
}

test.describe("@mockup Ward screen", () => {
  test.describe.configure({ timeout: 45_000 });

  test("shows one unit's own capacity and answers an incoming referral", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    const wardScreen = await gotoWard(page, "bty-adult-secure");

    // One unit, not twenty-two.
    await expect(wardScreen).toContainText("BTY Adult Secure");
    await expect(wardScreen.locator('[data-testid^="ward-unit-card-"]')).toHaveCount(1);

    // Its beds reconcile on screen.
    // Integration QA (3 Nov 2026): Ready and Occupied sit once, in the hero; the grid has the rest.
    // Simplification 26 Nov 2026 (item 6): off the phone the squares strip is gone and its note
    // ("1 pulled · 2 closed", D-191) is a quiet line in the Every bed card's head.
    const beds = wardScreen.getByRole("region", { name: "Every bed", exact: true });
    // The head line runs into the next control in textContent ("2 closedPlace or move"), so the end
    // of each count is a lookahead for a lower-case letter rather than \b.
    await expect(beds).toContainText(/\b\d+\spulled(?![a-z])/u);
    await expect(beds).toContainText(/\b\d+\sclosed(?![a-z])/u);

    // A decline requires a reason from the fixed list, and "Belongs to another service" is offered
    // (the old out of catchment, D-78).
    // Unconditional: bty-adult-secure holds a live referral at seed (WF-017, verified against
    // the real fixture — see the task report), so this must not hide behind an `if (count())`
    // that can silently never run.
    // v6 ward home: Awaiting your answer is its own card beside Every bed, always shown (no switch).
    const incoming = wardScreen.locator('[data-testid^="ward-incoming-"]');
    await expect(incoming).not.toHaveCount(0);
    await incoming
      .first()
      .getByRole("button", { name: /Decline/ })
      .click();
    const reasons = page.getByRole("group", { name: /Decline reason/ });
    await expect(reasons).toContainText(/Belongs to another service/i);
  });

  /**
   * Addendum R40 (Global Constraint): an id `unitById` cannot resolve must render an explicit
   * empty state (since shell-12 it quotes no id) — never a substituted unit, never `?? allUnits()[0]`. This id is
   * checked against the real fixture below to prove it genuinely resolves to nothing, so the test
   * cannot silently start passing against a real unit if the fixture ever grows an id like this.
   */
  test("shows a plain not-found for an unresolved unit id rather than substituting a different ward", async ({
    page,
  }) => {
    const bogusUnitId = "nonexistent-unit-does-not-exist";
    expect(unitById(bogusUnitId), "fixture assumption: this id resolves to no real unit").toBeUndefined();

    // DA-32 (overall review, 20 Oct 2026): an unknown ward shows the app's own "Page not found"
    // instead of the ward screen with a message inside it.
    await page.goto(`/bedchart/ward/${bogusUnitId}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "We could not find that page" })).toBeVisible({ timeout: 15_000 });

    // Not-found pages quote no ids (shell-12, 13 Oct 2026), and never a substituted unit.
    await expect(page.locator("body")).not.toContainText(bogusUnitId);
    await expect(page.getByTestId("ward-unit-screen")).toHaveCount(0);
    await expect(page.locator('[data-testid^="ward-unit-card-"]')).toHaveCount(0);
    await expect(page.getByTestId("ward-unit-beds")).toHaveCount(0);
  });

  /**
   * Whole-branch review I3. Spec §2 decision 5 ("Does the clock move? Yes, with a jump-forward
   * control") and §5 ("+15m, +1 hour … so a held bed can be watched expiring in seconds
   * rather than in an hour") — `ADVANCE_CLOCK` was implemented and tested in the reducer from
   * Task 3 onward but dispatched only from test-harness buttons; no product surface ever raised
   * it. WF-003 is fixture-pinned `accepted_awaiting_bed` at `rph-adult-secure`
   * (`ward-movements.ts`), so Hold needs no prior referral/accept steps here.
   */
  test("the demo clock control advances a held bed toward expiry, and reads as demo scaffolding", async ({ page }) => {
    // The countdown floors wall-clock minutes. Pin the browser clock so crossing a minute
    // boundary between the hold action and the assertion cannot turn 4 h 00 min into 3 h 59 min.
    // install() starts the fake clock RUNNING from its time, so pausing at that same instant
    // failed under load ("Cannot fast-forward to the past") whenever any time passed between the
    // two calls. Installing a minute earlier leaves pauseAt a real step forward; the paused time is
    // still exactly 10:00:00.
    await page.clock.install({ time: new Date("2026-08-26T09:59:00Z") });
    await page.clock.pauseAt(new Date("2026-08-26T10:00:00Z"));
    await page.goto("/bedchart/ward/rph-adult-secure", { waitUntil: "domcontentloaded" });
    await settleStreamUnderPausedClock(page);
    await page.waitForLoadState("networkidle");
    const wardScreen = page.locator('[data-testid="ward-unit-screen"]:visible');
    await expect(wardScreen).toHaveCount(1, { timeout: 15_000 });

    await openAllArrivals(page);
    const card = wardScreen.getByTestId("ward-accepted-WF-003");
    await expect(card).toBeVisible();
    await card.getByTestId("ward-pull-WF-003").click();
    await expect(card).toContainText("Bed pull 4 h left");

    // The header has no clock now (D-258, 16 Nov 2026): the Tools sheet footer's board clock opens
    // Tools at its Demo row, a layout-level sibling of `wardScreen`, so `page`-scoped.
    // Since #1488 the demo controls open like any tool: in the pane on a desktop, as a page below.
    // The browser clock is paused, so the footer pill's close-then-reopen step is moved on by hand.
    await page.getByTestId("ward-bar-tools-trigger").click();
    const toolsSheet = page.getByTestId("ward-bar-tools-sheet");
    await expect(toolsSheet).toBeVisible();
    await toolsSheet.getByRole("button", { name: /Open demo controls$/ }).click();
    await page.clock.runFor(1_000);

    // The menu must never be mistaken for a clinical action, checked in words, not merely by
    // colour: its heading row and its opening notice both say so explicitly.
    const menu = page.getByTestId("ward-bar-tools-sheet").getByRole("region", { name: "Demo controls", exact: true });
    await expect(menu).toContainText(/synthetic data only/i);
    const panel = menu.getByTestId("ward-tools-demo-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(/change the synthetic data only, never a clinical record/i);

    const advanceClockHour = panel.getByRole("button", { name: "+1 hour", exact: true });
    await advanceClockHour.click();
    await advanceClockHour.click();
    await advanceClockHour.click();
    const advanceClock = panel.getByRole("button", { name: "+15 min", exact: true });
    await advanceClock.click();
    await advanceClock.click();
    await advanceClock.click();

    // The one thing spec §5 says the control exists to demonstrate: a held bed watched
    // expiring in seconds. 3 hours 45 minutes advanced against a 240-minute (4-hour) hold leaves 15.
    await expect(card).toContainText("Bed pull 15 min left");
    await expect(card).not.toContainText("Bed pull 4 h left");
  });

  // Change 8 (D-77), updated 31 Oct 2026: the header has no Synthetic pill, so the Board time pill in
  // the Tools sheet footer closes the sheet and reopens Tools at its Demo row, holding focus there
  // rather than leaving it behind a closed sheet (Codex, #558).
  test("the Tools sheet footer's Board time pill reopens Tools at the Demo row", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/bedchart/referrals", { waitUntil: "domcontentloaded" });
    await page.getByTestId("ward-bar-tools-trigger").click();
    const sheet = page.getByTestId("ward-bar-tools-sheet");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: /Open demo controls$/ }).click();

    const menu = sheet.getByRole("region", { name: "Demo controls", exact: true });
    await expect(menu.getByTestId("ward-tools-demo-panel")).toBeVisible();
    await expect.poll(() => sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  });

  /**
   * Deferred item 1. `tests/ui-ward-management.spec.ts`'s "retains its operating structure in
   * dark, forced-colours, and print modes" already proves this for the coordinator command view;
   * the four role screens had none of it. This copies that established `emulateMedia` sequence
   * explicitly — dark, then forced-colours, then print — and asserts the same class of thing it
   * does: that the screen's *operating structure* survives each mode. It deliberately makes no
   * assertion about colour, contrast or appearance, because nothing here measures those.
   */
  test("retains its operating structure in dark, forced-colours, and print modes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: "dark" });
    const wardScreen = await gotoWard(page, "bty-adult-secure");
    // The ward screen is tabbed since 3ac951fcd1 (22 Sept): "Awaiting your answer" is on Home and
    // the bed figures ("Ward figures, right now", `ward-unit-beds`) are on Decisions. An inactive
    // tab panel is `display: none`, so each region is asserted on the tab that shows it — the same
    // four regions as before, none dropped.
    const homeTab = wardScreen.getByRole("tab", { name: "Ward home (Worth Your Attention)" });
    const decisionsTab = wardScreen.getByRole("tab", { name: "Decisions (Ward record)" });
    const assertStructure = async () => {
      await expect(wardScreen.getByTestId("ward-unit-governance")).toBeVisible();
      await homeTab.click();
      // v6 ward home: Awaiting your answer is its own card beside Every bed, always shown (no switch).
      await expect(wardScreen.getByRole("region", { name: "Awaiting your answer" })).toBeVisible();
      // Off the phone the squares strip is gone (26 Nov 2026); the Every bed card carries the beds.
      await expect(wardScreen.getByRole("region", { name: "Every bed", exact: true })).toBeVisible();
      // Wave 4 (D-191): the ward's figures sit in the hero, the "This ward" region.
      await expect(wardScreen.getByRole("region", { name: "This ward", exact: true })).toBeVisible();
      await decisionsTab.click();
      await expect(wardScreen.getByRole("region", { name: "Staffing" })).toBeVisible();
    };

    await assertStructure();

    await page.emulateMedia({ forcedColors: "active" });
    await assertStructure();

    // Print keeps whichever tab is active, and the tab buttons are hidden, so Home is selected
    // before print.
    await homeTab.click();
    await page.emulateMedia({ colorScheme: "light", forcedColors: "none", media: "print" });
    // Approved print change (26 Dec 2026, D-520, set app-print-1): the ward page prints its bed list
    // alone, on one page. The list is its own print-only region, so the Every bed card and the screen's
    // governance footer stay off paper; the list's head and the page foot carry the synthetic-data words.
    const printedBeds = wardScreen.getByRole("region", { name: "BTY Adult Secure bed list for printing", exact: true });
    await expect(printedBeds).toBeVisible();
    await expect(printedBeds.getByRole("row").nth(1)).toBeVisible();
    await expect(printedBeds).toContainText("Synthetic data.");
    await expect(wardScreen.getByRole("region", { name: "Every bed", exact: true })).toBeHidden();
    await expect(wardScreen.getByTestId("ward-unit-governance")).toBeHidden();
  });
});

test.describe("@mockup Transport officer screen", () => {
  test.describe.configure({ timeout: 45_000 });

  /**
   * Task 9-12 preflight, Task 9 section: the brief's own test takes `.first()` of the job
   * locator, and ruling R24 already found `.first()` breaks the moment fixture order shifts.
   * WF-005 is pinned deliberately instead — verified against the real fixture (see the task
   * report's re-measurement) to carry `escortRequired: true` and to be the screen's own default
   * selection (first in `movements` array order among the eight jobs not yet arrived). Since
   * Transport page A no job opens by default, so the test chooses it.
   */
  test("gives the officer four actions and nothing else", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart/transport/officer", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-officer-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-officer-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const job = page.getByTestId("ward-officer-job-WF-005");
    await expect(job).toContainText(/escort/i);

    await waitForHydrated(page, "ward-officer-select-WF-005");
    // Transport page A (9 Oct 2026): the job opens as a bottom sheet once chosen. Device audit
    // (11 Oct 2026, `renderPhoneNextStep`): the sheet lists the four stages as Steps and pins ONE
    // button, the next stage, to its foot instead of four equal pills. The officer's action set is
    // still the four stages and nothing else; the phone just offers the one that can run next.
    await page.getByTestId("ward-officer-select-WF-005").click();
    const sheet = page.getByTestId("ward-officer-detail");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("list", { name: /^Progress/ }).getByRole("listitem")).toHaveText([
      /Accepted/,
      /On the way to collect/,
      /Collected/,
      // Transport mock-up (Josh, 1 Nov 2026): the progress line reads "Arrived"; the step button still
      // reads "Check in".
      /Arrived/,
    ]);
    const stageButtons = sheet.locator(
      '[data-testid$="-WF-005"]:is([data-testid^="ward-officer-accept-"], [data-testid^="ward-officer-enroute-"], [data-testid^="ward-officer-collect-"], [data-testid^="ward-officer-arrive-"])',
    );
    // WF-005 is at Accepted in the seed, so the pinned next step is En route.
    await expect(stageButtons).toHaveCount(1);
    await expect(stageButtons).toHaveAttribute("data-testid", "ward-officer-enroute-WF-005");
    await expect(stageButtons).toHaveText("On the way to collect");
    // Pinned and reachable without scrolling, at a full tap height. Kit (Josh, 31 Oct 2026): the
    // phone button is drawn 40px and an invisible ::after cover makes up the 48px tap area.
    const box = await stageButtons.boundingBox();
    const tapHeight = await stageButtons.evaluate((button) => {
      const cover = getComputedStyle(button, "::after");
      const drawn = button.getBoundingClientRect().height;
      if (cover.content === "none" || cover.position !== "absolute") return drawn;
      return drawn - parseFloat(cover.top) - parseFloat(cover.bottom);
    });
    expect(tapHeight).toBeGreaterThanOrEqual(48);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // Transport mock-up (Josh, 1 Nov 2026): the foot pins the one next step at every width, so
    // desktop shows the same single En route step, in view without scrolling.
    // Item 182 (D-483): at 390 px the job drawer is a page, and its labelled way out is Back.
    await page.getByTestId("wf-sheet-page-back").last().click();
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.getByTestId("ward-officer-select-WF-005").click();
    const desktopSteps = page
      .getByTestId("ward-officer-detail")
      .locator(
        '[data-testid$="-WF-005"]:is([data-testid^="ward-officer-accept-"], [data-testid^="ward-officer-enroute-"], [data-testid^="ward-officer-collect-"], [data-testid^="ward-officer-arrive-"])',
      );
    await expect(desktopSteps).toHaveCount(1);
    await expect(desktopSteps).toHaveText("On the way to collect");
    await expect(desktopSteps).toBeInViewport();
  });

  /**
   * Spec §7: the model carries no officer identity, so this screen must say — on screen, in
   * real text — that it shows every job rather than a filtered "yours". Global Constraint:
   * display less rather than something plausible.
   */
  test("states it is showing every job rather than inventing an officer to own them", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart/transport/officer", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-officer-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-officer-screen")).toBeVisible({ timeout: 15_000 });

    // Worded "All outstanding jobs..." on screen now, not "every" — same claim, different word.
    await expect(page.getByTestId("ward-officer-governance")).toContainText(/all outstanding jobs/i);
    // Re-measured 2026-09-17 after the sample-data addition: 8 became 13 (`isOfficerJob` itself is
    // unchanged; the seed simply carries more open, unarrived transport jobs now). All of them are
    // on screen — never filtered to an inferred "mine".
    // Item 179 (18 Dec 2026): on a phone the Next job card is job 1 and the list starts at job 2, so
    // 12 rows plus the card show all 13.
    await expect(page.locator('[data-testid^="ward-officer-job-"]')).toHaveCount(12);
    await expect(page.getByLabel("Next action")).toBeVisible();
  });

  /**
   * Deferred item 1, same pattern as the ward screen's copy of it above. The officer screen is
   * the one role screen tested at phone width, so it is emulated at phone width here too — the
   * structure that has to survive is the job list and its governance banner, not a desktop
   * layout the officer never sees.
   */
  /**
   * 🔴 **HANDED BACK, 2026-09-17.** The dark-mode and forced-colours arms below both pass. Only
   * the print arm's `ward-officer-governance` check fails ("element(s) not found" against
   * `:visible`) — `ward-officer-joblist`, further down the same `.jobsPanel` section, stays
   * visible under the identical emulation, which rules out a whole-section print collapse. The KPI
   * strip / guards panel this screen gained above the governance banner
   * (`officer-screen.tsx`'s "4-card KPI Strip matching third-edition") is new since this test was
   * last green and is a plausible site for the regression, but nothing found in
   * `officer.module.css`'s print block or its two `.governanceBanner` rule sets (one plain, one
   * under a narrower-width override) explains why print specifically, and only this one element
   * of two nearby, loses visibility. Left failing rather than guessed at.
   */
  test("retains its operating structure in dark, forced-colours, and print modes", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/bedchart/transport/officer", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-officer-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-officer-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("ward-officer-governance")).toBeVisible();
    await expect(page.getByTestId("ward-officer-joblist")).toBeVisible();
    await expect(page.getByTestId("ward-officer-job-WF-005")).toBeVisible();

    await page.emulateMedia({ forcedColors: "active" });
    await expect(page.getByTestId("ward-officer-governance")).toBeVisible();
    await expect(page.getByTestId("ward-officer-joblist")).toBeVisible();
    await expect(page.getByTestId("ward-officer-job-WF-005")).toBeVisible();

    await page.emulateMedia({ colorScheme: "light", forcedColors: "none", media: "print" });
    await expect(page.locator('[data-testid="ward-officer-joblist"]:visible')).toBeVisible();
    await expect(page.locator('[data-testid="ward-officer-governance"]:visible')).toBeVisible();
  });
});

/**
 * MERGE 03 (owner-approved 2026-09-05) folded the coordinator's live transport tracker into
 * `MovementsScreen`, and `/bedchart/transport` became a redirect. These three tests kept
 * navigating to that route and waiting for `ward-live-tracker`, an id nothing renders any more —
 * so they failed on `main` from the moment the merge landed, and would have gone on failing
 * whatever else changed.
 *
 * They are re-pointed rather than deleted because the facts they pin did not go anywhere:
 * `MovementsScreen`'s own doc comment records that `LiveTracker` "WAS THE ONLY SURFACE IN THE APP
 * THAT EVER RENDERED THE TRANSPORT FACTS BELOW" and that all of them were carried onto its
 * transport panel. The figures survive the move unchanged — the same 8 legs out of the same 43
 * open movements, leaving the same 35 with no vehicle booked.
 *
 * Scoped by the panel's accessible name rather than by a new test id: `WardPanel` already names
 * every panel via `aria-label`, so this needs no hook added to a screen for a test's benefit.
 */
test.describe("@mockup Movements — transport panel", () => {
  test.describe.configure({ timeout: 45_000 });

  /**
   * One button per booked transport leg, in "Transport right now"'s own feed (f997ac75a1, 22 Sept).
   * "Who is being carried" was removed on 18 Sept (aa139ece55); under the 25 Sept "current design
   * is the reference" ruling this re-points to where the same facts now render.
   */
  // Item 77 (Josh, 19 Dec 2026): Transport now left the desk's side card; the phone keeps it as a
  // sheet, so the legs are read there. Callers set a phone viewport and open the sheet first.
  async function openPhoneTransport(page: Page) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /^Transport now/u }).click();
  }
  function transportLegRows(page: Page) {
    return (
      page
        .getByRole("region", { name: "Active transport legs" })
        // Movements M4 (3 Nov 2026): each leg row now has a Check in button beside it, so count the
        // rows by their own name ("Inspect …"), not every button in the feed.
        .getByRole("button", { name: /^Inspect / })
    );
  }

  /**
   * Task 10 brief, Step 1 — appended verbatim. On its own this only proves that the legs the seed
   * fixture happens to contain today render correctly; the task-10 preflight's LATE ADDITION
   * section flags that a passing version of this exact assertion cannot tell a screen that renders
   * all the legs correctly apart from one that renders only the legs the fixture happens to
   * contain. `tests/tracker-derivations.test.ts` (node environment) closes that gap by unit-testing
   * the leg/stamp helper across every leg plus cancelled plus absence, none of which the seed
   * fixture currently exercises end to end. The next test in this file strengthens the
   * browser-level assertion further, by pinning the exact row count instead of `> 0`.
   *
   * The leg words are `LEG_STATE_LABEL` (movements-screen.tsx), not the old tracker's: MERGE 03
   * renamed "Accepted" to "Booked" on screen and dropped "Requested" from the state union
   * entirely (`MovementLegState` excludes it). Asserting the retired words would pin a vocabulary
   * the product no longer speaks. Audit round 2 (A4-18, 13 Oct 2026) renamed "Booked" back to
   * "Accepted", so the leg reads the same word here as on the officer page.
   */
  test("tracks every vehicle by leg and by how long since the last stamp", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/bedchart/movements", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-movements-page")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-movements-page")).toBeVisible({ timeout: 15_000 });

    // ⚠️ **RETARGETED, 2026-09-17.** This panel used to render `WardRecordRow`
    // (`data-ward-primitive="record-row"`); the coordinator's same-day fix restored it as its own
    // compact summary instead ("never `TransportRow`/`WardRecordRow`" — that file's own comment,
    // `movements-screen.tsx`, right above the `<WardPanel title="Who is being carried">` this
    // scopes to) so a design-lock DOM test's "renders exactly twice" invariant stays true without
    // a second copy of the shared row primitive. `getByRole("listitem")` is semantic rather than
    // a CSS-module class, so it survives the next rename the way the primitive selector used to.
    await openPhoneTransport(page);
    const rows = transportLegRows(page);
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThan(0);

    // Every row names its leg and its age. The leg is read from the row's accessible name
    // ("…, <leg> via <provider>"), NOT its text: every card's footer reads "Accepted … ago" (audit
    // round 2, A4-18 renamed "Booked" to "Accepted"), so a text match on /Accepted|…/ would pass
    // for every row whatever its leg. The age must be a real, non-negative duration (the footer no longer clamps at zero the way "since booked" did).
    for (const row of await rows.all()) {
      await expect(row).toHaveAccessibleName(/, (Accepted|On the way to collect|Collected|Arrived|Cancelled) via /);
      // Movements redesign (1 Nov 2026): the row reads its leg and time since booked ("Collected 53m ago").
      // Movements M4 (3 Nov 2026): it reads "Collected, booked 53m ago".
      // 9 Nov 2026 (WCAG 2.5.3): the spoken name is now the row's own text plus a spoken tail,
      // "…, Collected via Patient transport service, booked 53m ago".
      await expect(row).toContainText(
        /(Accepted|On the way to collect|Collected|Arrived|Cancelled) via .+, booked \d+ (d|h|min)( \d+ (h|min))? ago/,
      );
    }
  });

  /**
   * Re-measured directly against this branch's fixture: 70 open movements, 13 of which carry a
   * transport job. Pinning the row count at exactly 13 (never `> 0`) catches a filter regression
   * that silently widens or narrows which movements count as "a vehicle" — the brief's own wording
   * is "no row may claim a leg it has not reached", and a screen that also rendered the 57
   * transport-less movements would either fabricate a leg for them or need a sixth, non-leg cell
   * that this exact-count assertion would catch drifting either way. "The day"'s own figures state
   * the excluded count in real text instead — that is the "explicit absence" the Global Constraint
   * asks for.
   *
   * `MovementsScreen` scopes the feed to OPEN movements only, the same scope `LiveTracker` used
   * (its own comment says so explicitly), which is why the figures carry over unchanged.
   *
   * 🔴 **2026-09-25 RE-MEASURE:** the rulings overlay (`ward-rulings-demo.ts`, folded 22 Sept) adds
   * 17 open movements — 7 named plus 10 `clockMovements` — none of which set a `transport` field,
   * so 53/13/40 became 70/13/57: only the open-movement total and the excluded count moved, the
   * booked-transport count did not. Re-derived from the fixture itself (`isOpen` plus
   * `transport.acceptedAt !== undefined`, counted across `wardMovements` and the overlay together),
   * not adjusted by guesswork.
   *
   * 🔴 **13 Nov 2026 (A16-14 / D-197 item 14):** worked examples are off until switched on in Tools,
   * so the rulings overlay no longer loads by default and the open total is back to 53. It is now
   * read from the default seed with the screen's own `isOpen`, not pinned, so the next seed change
   * cannot leave a stale figure here.
   */
  test("lists exactly the movements that carry a transport job, and states the rest explicitly", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/bedchart/movements", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-movements-page")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-movements-page")).toBeVisible({ timeout: 15_000 });

    // Page tops (Josh, 9 Nov 2026): the hero's figures put the number first (<b>), then its words.
    const dayMetric = (label: RegExp) =>
      page.getByTestId("movements-day-metric").filter({ hasText: label }).locator("b");
    // The default seed (worked examples off), counted with the screen's own `isOpen`.
    // FLOW-1 (D-420): the Open figure also counts accepted referrals whose bed is not yet pulled.
    const seed = seedWardFlowState();
    const openInSeed =
      seed.movements.filter(isOpen).length +
      acceptedNotPulled(acceptedReferralsAwaitingPull(seed.referrals, seed.units, seed.movements)).length;
    // r10: the hero figure reads "Open, any origin", capitalised as a figure label.
    await expect(dayMetric(/open, any origin$/iu)).toHaveText(String(openInSeed));
    // 13 legs as re-measured 17 Sept; the worked examples (off by default since A16-14) add none.
    // Item 77: read on the phone's Transport now sheet, whose card states the explicit absence
    // ("8 without"; audit round 2, A4-18: movements that need a vehicle and have none).
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("button", { name: /^Transport now/u })).toContainText(/\b8 without/u);
    await openPhoneTransport(page);
    await expect(transportLegRows(page)).toHaveCount(13);
  });
});

/**
 * 🟢 **RE-POINTED, NOT RETIRED, 2026-09-06.** This case used to live in the `Live tracker` block
 * above, against `/transport`.
 *
 * ⚠️ **Retiring it with its siblings would have dropped LIVE coverage of a LIVE screen.** The
 * screen changed; the property did not. Movements is reachable, is what absorbed transport, and
 * "still usable in dark, forced-colours and print" is exactly as true a requirement of it.
 *
 * **A test whose SUBJECT was retired is retired; a test whose PROPERTY survived onto the
 * replacement is re-pointed.** Retiring both is how a consolidation quietly loses coverage of the
 * screen it chose to keep.
 *
 * Asserted against what Movements ACTUALLY exposes rather than the tracker's old handles: its root,
 * and the two panel headings that are its operating structure. As before, this makes no claim about
 * how anything looks — only that the structure is still there in each mode.
 */
test.describe("@mockup Movements — operating structure in dark, forced-colours and print", () => {
  test.describe.configure({ timeout: 45_000 });

  test("retains its operating structure in dark, forced-colours, and print modes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/bedchart/movements", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-movements-page")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-movements-page")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    /*
     * 🔴 **BY REGION, NEVER BY HEADING — AND THE FIRST VERSION OF THIS GOT IT WRONG.**
     *
     * I first asserted the panel HEADINGS. It passed in dark and forced-colours and failed under
     * print, and the screen was right both times: `src/app/globals.css`'s print block hides every
     * `header`, `nav` and `button` with `display: none !important`, app-wide — and `WardPanel`
     * renders its title inside `<header className={styles.panelHeader}>`. **So a panel heading is
     * invisible in print BY DESIGN, and a test demanding it is demanding a regression.**
     *
     * The panel itself is `<section aria-label={title}>`, which is a region, and a section is not
     * hidden in print. `WardPanel`'s own docblock says exactly this: *"`title` is already the
     * section's accessible name, so `getByRole("region", { name })` reaches every panel without
     * one."* Asserting the region is both the documented contract and the only one true in all
     * three modes — so it is used in all three rather than weakening just the print arm.
     */
    const structure = () => [
      page.getByTestId("ward-movements-page"),
      // 🔴 THE THIRD SITE OF ONE RENAME, AND THE ONLY ONE NO VITEST RUN CAN SEE. The M2 rebuild
      // retitled this panel; two vitest tests reddened on the six-branch union and this one did
      // not, because Playwright specs are not in that suite at all. It was broken from the moment
      // of the rename and nothing would have said so until somebody's next browser pass — where it
      // would have surfaced as a mystery red with no obvious author.
      //
      // ⚠️ **RETARGETED AGAIN, 2026-09-17.** The "Every movement today" panel this prefix regex
      // named is gone: `movements-screen.tsx` now wraps a `role="tablist"` ("Every movement" /
      // "Resolved today", `boardTab` state) inside one `<WardPanel title="Movement worklist">`.
      // That section is the region a coordinator actually reaches in every mode now, so this
      // checks it instead of a title that no longer exists on this screen.
      page.getByRole("region", { name: "Movement worklist" }),
      // Item 77 (19 Dec 2026): the side card is Shape of the day alone.
      page.getByRole("region", { name: "Shape of the day" }),
    ];

    for (const part of structure()) await expect(part).toBeVisible();

    await page.emulateMedia({ forcedColors: "active" });
    for (const part of structure()) await expect(part).toBeVisible();

    await page.emulateMedia({ colorScheme: "light", forcedColors: "none", media: "print" });
    for (const part of structure()) await expect(part).toBeVisible();
  });
});

test.describe("@mockup Emergency department screen", () => {
  test.describe.configure({ timeout: 45_000 });

  /**
   * Task 11 brief, Step 1 — appended verbatim.
   */
  test("shows a department its own patients, both clocks, and one outstanding item each", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const rows = page.locator('[data-testid^="ward-ed-patient-"]');
    expect(await rows.count()).toBeGreaterThan(0);

    // Its own patients only.
    for (const row of await rows.all()) {
      await expect(row).toHaveAttribute("data-origin-ed", "peel-ed");
    }

    // The department clock and the form clock are shown as different things — Task T1
    // (docs/history/plans-2026-09/2026-09-17-build-plan-legal-clinical.md item 1, owner answer 1): the
    // form column reads only a clinician's own typed expiry, never the department's arrival time.
    // ED handover table (1 Nov 2026): the department clock is the table's own In ED column.
    await expect(page.getByRole("columnheader", { name: "In ED" }).first()).toBeVisible();
    await expect(page.getByTestId("ward-ed-screen")).toContainText(/expiry written on the form|no end time recorded/i);

    // At least one patient carrying a legal form shows the form-expiry line — the form column is
    // rendered as its own thing, not folded into the department clock above it.
    const formExpiryLines = page.locator('[data-testid^="ward-ed-form-expiry-"]');
    expect(await formExpiryLines.count()).toBeGreaterThan(0);

    // A department can raise a referral: off the phone from the app bar's New referral (deep audit, 4 Nov 2026).
    await expect(page.getByTestId("ward-bar-primary-action")).toBeVisible();
    await expect(page.getByTestId("ward-ed-raise-referral-toggle")).toHaveCount(0);
  });

  /**
   * Addendum R40 (Global Constraint), the same rule `ward-screen.tsx`'s unresolved-unit test
   * proves: an id `edById` cannot resolve must render an explicit empty state (since shell-12 it
   * quotes no id) — never a substituted department. Checked against the real fixture first so this test cannot
   * silently start passing against a real department if one is ever added with this id.
   */
  test("shows a plain not-found for an unresolved emergency department id rather than substituting a different one", async ({
    page,
  }) => {
    const bogusEdId = "nonexistent-ed-does-not-exist";
    expect(edById(bogusEdId), "fixture assumption: this id resolves to no real department").toBeUndefined();

    // DA-32 (overall review, 20 Oct 2026): an unknown department shows the app's own "Page not
    // found" instead of the ED screen with a message inside it.
    await page.goto(`/bedchart/ed/${bogusEdId}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "We could not find that page" })).toBeVisible({ timeout: 15_000 });

    // Not-found pages quote no ids (shell-12, 13 Oct 2026), and never a substituted department.
    await expect(page.locator("body")).not.toContainText(bogusEdId);
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(0);
    await expect(page.locator('[data-testid^="ward-ed-card-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="ward-ed-patient-"]')).toHaveCount(0);
  });

  /**
   * 🔴 **RE-POINTED, Task T1 (docs/history/plans-2026-09/2026-09-17-build-plan-legal-clinical.md item 1),
   * NOT DELETED — its premise (a merged "legal clock" dated from `formedAt` or `openedAt`) is gone,
   * but the fixture facts it was pinned to are still true and still worth proving on a rendered
   * page.**
   *
   * `peel-ed` carries WF-005 and WF-009, both a legal form with no `dueAt` recorded (re-measured
   * against this branch's fixture, pinned by id rather than `.first()`, the same discipline ruling
   * R24 asked for). Both must now show the SAME form-expiry line — "No expiry recorded from the
   * form." — because that line reads only `legalForm.dueAt`, never `formedAt` and never which
   * department clock a patient happens to carry. `data-minutes-in-department` is untouched by any
   * of this: it still reads only `openedAt`, so WF-005's figure stays exactly 330, the same number
   * the test this replaces pinned. And the two deleted attributes, `data-community-formed` and
   * `data-minutes-legal-clock`, must not have quietly come back on either row.
   */
  test("a form with no end time recorded reads identically for every patient who carries one, and the department clock is unmoved", async ({
    page,
  }) => {
    // Keep the fixture's exact department duration stable across hydration and network waits.
    // Install before the paused instant so pauseAt cannot race the running fake clock.
    await page.clock.install({ time: new Date("2026-08-26T09:59:00Z") });
    await page.clock.pauseAt(new Date("2026-08-26T10:00:00Z"));
    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await settleStreamUnderPausedClock(page);
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const communityRow = page.getByTestId("ward-ed-patient-WF-005");
    await expect(communityRow).toHaveAttribute("data-minutes-in-department", "330");
    await expect(page.getByTestId("ward-ed-form-expiry-WF-005")).toHaveText("No end time recorded");
    await expect(communityRow).not.toHaveAttribute("data-community-formed");
    await expect(communityRow).not.toHaveAttribute("data-minutes-legal-clock");

    const plainRow = page.getByTestId("ward-ed-patient-WF-009");
    await expect(page.getByTestId("ward-ed-form-expiry-WF-009")).toHaveText("No end time recorded");
    await expect(plainRow).not.toHaveAttribute("data-community-formed");
    await expect(plainRow).not.toHaveAttribute("data-minutes-legal-clock");
  });

  /**
   * WF-005 (task report finding): carries an un-examined Form 1A AND an already-accepted
   * transport job at the same time. The honest single outstanding item is the transport that is
   * actually in motion — not the older, non-blocking examination gap — because stage governs
   * `outstandingItem`'s priority before the examination check ever runs (see that function's own
   * comment in `ed-screen.tsx`). Pinned by id, per the task's own warning not to assume.
   */
  test("names transport, not examination, as WF-005's honest outstanding item", async ({ page }) => {
    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await waitForEdRowHydration(page, "WF-005");

    // ED board A2: the outstanding item is shown in the patient's sheet, not the plain-text row.
    const sheet = await openEdPatientSheet(page, "WF-005");
    const outstanding = sheet.getByTestId("ward-ed-outstanding-WF-005");
    await expect(outstanding).toHaveAttribute("data-kind", "transport");
    await expect(outstanding).toContainText(/Accepted/);
  });

  /**
   * `HANDOVER_READY` requires stage `pulled` and nothing else (`ward-flow-reducer.ts`'s own
   * `case "HANDOVER_READY"`). WF-016 (`peel-ed`, `pulled`) proves the control is live and that
   * dispatching it actually changes the outstanding item to transport; WF-303 (`peel-ed`,
   * `accepted_awaiting_bed`) proves the control never advertises an action the reducer would
   * refuse — `aria-disabled`, never native `disabled`, naming the movement's real stage.
   */
  test("marks ready to move only once a bed is pulled and transport is booked, mirroring the reducer's own precondition", async ({
    page,
  }) => {
    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    // Interacting (the click below) before hydration completes silently no-ops — a plain DOM
    // click with no React listener attached yet throws nothing and changes nothing. Every other
    // interactive test in this file waits for `networkidle` before its first click (see
    // `gotoWard`'s own such wait above); this test originally omitted it and the click reliably
    // did nothing as a result — diagnosed directly against the live app (see the task report),
    // not assumed. The other four tests in this describe block are read-only against static
    // server-rendered attributes and do not need it, but this is the one that clicks.
    await page.waitForLoadState("networkidle");
    await waitForEdRowHydration(page, "WF-016");

    const blockedHandover = page.getByTestId("ward-ed-handover-WF-303");
    await expect(blockedHandover).toHaveAttribute("aria-disabled", "true");
    await expect(blockedHandover).toHaveAttribute("title", /no bed pulled yet/i);

    const readyHandover = page.getByTestId("ward-ed-handover-WF-016");
    // HANDOVER_READY now refuses a movement with no transport booked — the reducer's own
    // `case "HANDOVER_READY"` says so, dated 2026-08-31, and `handoverBlockedReason` mirrors it on
    // this screen. WF-016 sits at `pulled` with no transport in the fixture, so the control is
    // blocked before booking and states the real reason, exactly like the WF-303 case above.
    //
    // ⚠️ The repair BOOKS transport rather than asserting less. Relaxing the assertion would have
    // made the test green against a precondition it no longer exercises; this satisfies the
    // precondition and adds two assertions the test did not previously make.
    await expect(readyHandover).toHaveAttribute("aria-disabled", "true");
    await expect(readyHandover).toHaveAttribute("title", /no transport booked/i);

    const unfoldEd16 = page.getByTestId("ward-ed-unfold-WF-016");
    if (await unfoldEd16.isVisible()) await unfoldEd16.click();
    await page.getByTestId("ward-ed-book-transport-toggle-WF-016").click();
    await page.getByTestId("ward-ed-transport-provider-WF-016").selectOption("Ambulance (St John)");
    await page.getByTestId("ward-ed-transport-escort-no-WF-016").check();
    // Owner's third ruling, 2026-09-17: the three phone-logged facts, required and never defaulted.
    await page.getByTestId("ward-ed-transport-cad-number-WF-016").fill("CAD-ROLES-0016");
    // D-436 item 4: a legal answer taken from Legal now is folded behind Change.
    if ((await page.locator("[data-legal-change]").count()) > 0) await page.locator("[data-legal-change]").click();
    await page.getByTestId("ward-ed-transport-legal-status-voluntary-WF-016").check();
    // A34 and D-187 item 10: no medical clearance is recorded for WF-016, so the booking asks for a
    // reason every time (fit to travel not recorded), as a status differing from Legal now does.
    const legalReason016 = page.getByTestId("ward-ed-transport-legal-reason-WF-016");
    await expect(legalReason016).toBeVisible();
    await legalReason016.selectOption("treating_team_confirmed");
    await page.getByTestId("ward-ed-transport-estimated-time-WF-016").fill("14:30");
    // Item 44 (30 Nov 2026 rulings): the day is asked only once the typed time has passed today.
    {
      const day = page.getByTestId("ward-ed-transport-estimated-day-today-WF-016");
      if (await day.isVisible()) await day.check();
    }
    await page.getByTestId("ward-ed-book-transport-confirm-WF-016").click();

    await expect(readyHandover).not.toHaveAttribute("aria-disabled", "true");
    if ((await unfoldEd16.getAttribute("aria-expanded")) !== "true") await unfoldEd16.click();
    await readyHandover.click();
    // D-187 item 10: with no medical clearance recorded, Mark ready to move asks for the reason
    // first (never a block).
    const handoverCheck016 = page.getByTestId("ward-ed-handover-check-WF-016");
    await expect(handoverCheck016).toBeVisible();
    await page.getByTestId("ward-ed-handover-check-WF-016-reason").selectOption("treating_team_confirmed");
    await handoverCheck016.getByRole("button", { name: "Mark ready to move, record reason", exact: true }).click();
    await expect(handoverCheck016).toHaveCount(0);

    // `HANDOVER_READY` writes a brand-new `transport` object with no timestamps at all
    // (`ward-flow-reducer.ts`'s own `case "HANDOVER_READY"`), so `transportLeg` resolves it to
    // the "Requested" leg — never `undefined` (that value is reserved for a movement with no
    // `transport` object at all — reachable in the reducer's own type, `movement.transport` being
    // optional, though ruling R64 established that no fixture record actually reaches
    // "handover_ready" without one: HANDOVER_READY is the only producer of that stage and it
    // always creates the job in the same update. WF-319 used to be exactly that unreachable
    // state — a fixture defect this ruling corrected — so it is no longer this case's example).
    // Re-measured directly against the live app (see the task report) rather than assumed, after
    // an earlier version of this assertion got it wrong.
    // ED board A2: read the outstanding item from the patient's sheet.
    const outstanding = (await openEdPatientSheet(page, "WF-016")).getByTestId("ward-ed-outstanding-WF-016");
    await expect(outstanding).toHaveAttribute("data-kind", "transport");
    await expect(outstanding).toContainText(/Requested/);
  });

  /**
   * Exactly one police arrival exists in the whole 48-movement fixture, and it is WF-009 at
   * `peel-ed` (re-measured against this branch's fixture — see the task report). Pinned by id so
   * a fixture change that removes it fails loudly rather than this count silently reading zero.
   */
  test("flags exactly the one police arrival at peel-ed, and no other patient", async ({ page }) => {
    // Every peel-ed row opens two surfaces now (sheet, then record), measured at about five seconds
    // a row against the dev server, so the describe block's 45 seconds no longer covers the walk.
    test.setTimeout(120_000);
    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    // Wait for the first record trigger to hydrate: until React owns the node, a click lands on a
    // button whose handlers are not attached.
    await page.waitForFunction(() => {
      const trigger = document.querySelector('button[title^="View patient details"]');
      return trigger?.isConnected === true && Object.keys(trigger).some((key) => key.startsWith("__reactProps$"));
    });
    // Police presence belongs to the recorded detail, as requested for the compact board.
    // Check every patient record: exactly WF-009 carries this information.
    const rows = page.locator('[data-testid^="ward-ed-patient-"]');
    const rowIds = await rows.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-testid")!),
    );
    expect(rowIds).toContain("ward-ed-patient-WF-009");
    for (const id of rowIds) {
      // ED board A2: the row's name opens the patient's sheet; its "Where their time went" opens the
      // full recorded detail, which is where police presence lives (A12-04: "Open patient" now opens
      // the patient page).
      await page.getByTestId(id).locator('button[title^="View patient details"]').click();
      const sheet = page.getByTestId(id.replace("ward-ed-patient-", "ward-ed-phone-sheet-"));
      await sheet.getByRole("button", { name: "Where their time went", exact: true }).click();
      await expect(sheet).toBeHidden();
      const record = page.getByRole("dialog").filter({
        has: page.getByRole("button", { name: "Close patient details" }),
      });
      await expect(record).toBeVisible();
      // Item 9 (10 Nov 2026): the police crew's typed times replace "Police in attendance".
      await expect(record.getByText("Police crew", { exact: true })).toHaveCount(
        id === "ward-ed-patient-WF-009" ? 1 : 0,
      );
      if (id === "ward-ed-patient-WF-009")
        await expect(record.getByTestId("ward-ed-crew-crewArrivedAt")).toContainText("Not recorded");
      await record.getByRole("button", { name: "Close patient details" }).click();
      await expect(record).toBeHidden();
    }
  });

  /**
   * Deferred item 1, completing the four role screens. The ED screen's operating structure is its
   * two working sections — raising a referral, and the department's own patient list — plus the
   * governance banner; each must still be present in dark, forced-colours and print.
   */
  test("retains its operating structure in dark, forced-colours, and print modes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("ward-ed-governance")).toBeVisible();
    // Audit round 2 (option B, 13 Oct 2026): Raise referral opens the one shared referral slide-out
    // rather than an inline ED form, so raising a referral is that slide-out here. Off the phone the
    // app bar's New referral is the one button for it (deep audit, 4 Nov 2026).
    // Triage and risk (7 Nov 2026): New offers Triage or Referral; Referral opens the same slide-out.
    await page.getByTestId("ward-bar-primary-action").click();
    await page.getByTestId("ward-new-referral").click();
    const referralSheet = page.getByTestId("ward-bar-referral-sheet");
    await expect(referralSheet).toBeVisible();
    await expect(page.getByRole("region", { name: "This department's patients" })).toBeVisible();

    await page.emulateMedia({ forcedColors: "active" });
    await expect(page.getByTestId("ward-ed-governance")).toBeVisible();
    await expect(referralSheet).toBeVisible();
    await expect(page.getByRole("region", { name: "This department's patients" })).toBeVisible();

    await page.emulateMedia({ colorScheme: "light", forcedColors: "none", media: "print" });
    await expect(page.locator('[data-testid="ward-ed-governance"]:visible')).toBeVisible();
    await expect(page.locator('[data-testid="ward-ed-patient-WF-005"]:visible')).toBeVisible();
  });

  /**
   * RF-009 exists to make this screen demonstrable, and until now nothing had looked at it.
   *
   * It was added 2026-08-30 because every emergency department's psychiatry inbox was empty and the
   * screen was "indistinguishable from a working one with nothing to show". `rph-ed` was the ONLY
   * department whose inbox was non-empty at the time, and `rph-ed` appeared in **zero** of the 46
   * `ui-*.spec.ts` files before this test, against a control of `peel-ed` appearing 13 times in this
   * one. A fixture added to make a screen demonstrable, and no browser ever opened the screen.
   *
   * ⚠️ **`peel-ed`'s inbox stopped being empty on 2026-09-03, and this test asserted the old state
   * for eight days without anybody noticing** (no routine gate runs a `@mockup` spec). `RF-013` —
   * the origin of `WF-009`, `police` arrival at `peel-ed` — carries a `triagedAt` and one
   * destination, `{ kind: "emergency_department", edId: "peel-ed", purpose: "psychiatric_review" }`,
   * `state: "accepted"`. `edArrivedFor` (`ward-referrals.ts`) admits `queued` AND `accepted` rows —
   * the owner's ruling that accepting a referral does not make anybody arrive, so acceptance alone
   * cannot drop a row off this list — and `hasArrivedInDepartment` reads `inDepartmentAt ??
   * triagedAt`, which `RF-013`'s `triagedAt` satisfies. Every condition
   * `edArrivedFor(referrals, "peel-ed", "psychiatric_review")` checks is met.
   *
   * ⚠️ Confirmed by RENDERING the department, not by this reasoning alone: two causes fit the old
   * failure equally well from the seed side — a stale fixture assumption (this one) or a genuine
   * regression that stopped filtering the inbox by department — and only opening the screen tells
   * them apart. `peel-ed` shows "Referrals · 1 patient", `RF-013`, "In department", "7 h 20 min since
   * triage" — one row, matching the predicate above exactly.
   *
   * The proof this test exists for — that each department's list is SELECTED for it, not rendered
   * for every department alike — now needs both directions stated, since neither department's inbox
   * is empty any more: `rph-ed` must show its own referral and never `peel-ed`'s, and `peel-ed` must
   * show its own and never `rph-ed`'s.
   *
   * ⚠️ **THE TWO ROWS ARE IN DIFFERENT STATES, WHICH IS WHY THIS TEST'S NAME DOES NOT SAY
   * "QUEUED".** `RF-009` at `rph-ed` is `queued` — nobody has answered it. `RF-013` at `peel-ed` is
   * `accepted`, answered by "ED mental health" at the moment `WF-009`'s journey opened. This list is
   * `edArrivedFor` — the people who are HERE — and NOT a worklist, so it holds both; the section's
   * own heading is "Referrals" rather than "Inbox" for exactly that reason, and the decline control
   * renders only on a `queued` row. A name calling both rows queued would say, of `peel-ed`, that a
   * patient is waiting on an answer their department has already given.
   */
  test("shows rph-ed and peel-ed each their own arrived psychiatric-review referral, and never the other's", async ({
    page,
  }) => {
    expect(edById("rph-ed"), "fixture assumption: rph-ed resolves to a real department").toBeDefined();
    expect(edById("peel-ed"), "fixture assumption: peel-ed resolves to a real department").toBeDefined();

    await page.goto("/bedchart/ed/rph-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    // r10: Board and My list are two tabs on a desktop too, and the inbox renders only on My list,
    // so the list is opened before the rows are counted.
    await openEdLists(page);
    // Exact, not `> 0`: RF-009 is the only referral this department's inbox should hold.
    await expect(page.locator('[data-testid^="ward-ed-inbox-row-"]')).toHaveCount(1);
    const rphRow = page.getByTestId("ward-ed-inbox-row-RF-009");
    await expect(rphRow).toBeVisible();
    await expect(rphRow).toHaveAttribute("data-ed-id", "rph-ed");
    await expect(rphRow).toHaveAttribute("data-purpose", "psychiatric_review");
    await expect(page.getByTestId("ward-ed-inbox-purpose-RF-009")).toContainText("For psychiatric review");

    // Both clocks render. Their VALUES are deliberately not pinned: the provider ticks every 30s and
    // `now` is live in the browser, so 245 and 35 minutes increment while the page is open. Asserting
    // the numbers would buy nothing and would flake on a slow load.
    await expect(page.getByTestId("ward-ed-inbox-department-clock-RF-009")).toBeVisible();
    await expect(page.getByTestId("ward-ed-inbox-referral-clock-RF-009")).toBeVisible();

    // And never peel-ed's own referral — the scoping property this test exists to prove.
    await expect(page.getByTestId("ward-ed-inbox-row-RF-013")).toHaveCount(0);

    await page.goto("/bedchart/ed/peel-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    await openEdLists(page);
    // Exact, not `> 0`: RF-013 is the only referral this department's inbox should hold.
    await expect(page.locator('[data-testid^="ward-ed-inbox-row-"]')).toHaveCount(1);
    const peelRow = page.getByTestId("ward-ed-inbox-row-RF-013");
    await expect(peelRow).toBeVisible();
    await expect(peelRow).toHaveAttribute("data-ed-id", "peel-ed");
    await expect(peelRow).toHaveAttribute("data-purpose", "psychiatric_review");
    await expect(page.getByTestId("ward-ed-inbox-purpose-RF-013")).toContainText("For psychiatric review");
    await expect(page.getByTestId("ward-ed-inbox-department-clock-RF-013")).toBeVisible();
    await expect(page.getByTestId("ward-ed-inbox-referral-clock-RF-013")).toBeVisible();

    // And never rph-ed's own referral.
    await expect(page.getByTestId("ward-ed-inbox-row-RF-009")).toHaveCount(0);
  });

  /**
   * The decline control, landed 2026-09-01 and until now covered by unit tests only.
   *
   * ⚠️ Three things here would each produce a confusing red if assumed rather than checked, and all
   * three are behaviour rather than markup:
   *
   *  - The confirm is `aria-disabled`, NEVER natively `disabled`, so a Playwright `toBeDisabled()`
   *    fails against a control that is working correctly. The control keeps its tab stop on purpose,
   *    so the reason it is unavailable can be reached by a screen reader.
   *  - No reason is preselected, deliberately. The owner ruled the reason list likely incomplete, so
   *    a default would have a clinician record the closest available reason and thereby file a
   *    clinical fact nobody chose.
   *  - Only two of the six decline reasons are offered here, derived by filtering rather than
   *    hand-listed: this screen answers a request for REVIEW, and the other four answer a request for
   *    a BED. Asserting their absence is the closest a browser can get to "this screen is not
   *    answering a bed question".
   *
   * On confirm the row LEAVES the inbox — `edReferralsFor` keeps only `queued` addressings — so the
   * proof of success is disappearance, not a changed state in place. What the browser cannot show is
   * WHO was recorded as deciding, or the reason stored against it: nothing renders `decidedBy` or the
   * reason anywhere on this screen. That half stays a DOM test, and this test does not pretend to it.
   */
  test("rph-ed cannot record a decline without a reason, and the referral leaves the inbox once it can", async ({
    page,
  }) => {
    await page.goto("/bedchart/ed/rph-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    // r10: the inbox renders only on the My list tab, so it is opened before the rows are counted.
    await openEdLists(page);
    await expect(page.locator('[data-testid^="ward-ed-inbox-row-"]')).toHaveCount(1);
    await page
      .getByTestId("ward-ed-inbox-row-RF-009")
      // r10: "Open referral" on the phone (ed-screen-inbox.tsx), "Show referral" on a desktop.
      .getByRole("button", { name: /^(?:Open|Show) referral/u })
      .click();
    await page.getByTestId("ward-ed-inbox-decline-RF-009").click();
    await expect(page.getByTestId("ward-ed-inbox-decline-panel-RF-009")).toBeVisible();

    const confirm = page.getByTestId("ward-ed-inbox-decline-confirm-RF-009");
    await expect(confirm, "unavailable-with-a-reason uses aria-disabled, never native disabled").toHaveAttribute(
      "aria-disabled",
      "true",
    );

    const reason = page.getByTestId("ward-ed-inbox-decline-reason-RF-009");
    // Exact set, not a subset: the assertion that matters is that the four BED-shaped reasons are
    // absent, and a `toContainText` on the two present ones would pass whether or not they were.
    // ⚠️ A FOURTH OPTION ARRIVED ON 2026-09-02 AND THIS EXACT-SET ASSERTION IS WHY THAT IS SAFE.
    // The owner added a catch-all to `REFERRAL_DECLINE_REASONS`; `ED_DECLINE_REASONS` derives by
    // EXCLUDING the four bed-shaped reasons, so a non-bed-shaped member arrives here on its own
    // rather than being silently dropped — which is the whole point of writing that filter as an
    // exclusion. The exact set is KEPT, not relaxed to a subset: the property pinned is still that
    // the four bed-shaped reasons are ABSENT, and a subset check would pass either way.
    //
    // ⚠️ ADDED BY WARD BUILDER TWO, WHICH CANNOT RUN PLAYWRIGHT. This line is REASONED from the
    // filter and the label, never observed. If the rendered text differs, trust this line least.
    // L31: the reason is the kit list picker. It reads "Choose a reason" until one is picked, and
    // its options are read while it is open, then it is closed again.
    await expect(reason).toHaveText("Choose a reason");
    await reason.click();
    await expect(page.locator('[role="option"][data-value]')).toHaveText([
      "Belongs to another service",
      "Referred elsewhere",
      "Another reason — needs follow-up",
    ]);
    await page.keyboard.press("Escape");

    // Pressing it while unavailable must change nothing — the handler is inert, not merely styled.
    //
    // ⚠️ `force` IS LOAD-BEARING AND ITS ABSENCE READS AS FLAKE, NOT AS FAILURE. Playwright's
    // actionability check treats `aria-disabled="true"` as not-enabled and refuses to click, so
    // without `force` this line does not fail loudly — it retries for 45s and times out. That is
    // the repo convention working against the test: `aria-disabled` + an inert handler is chosen
    // precisely so the control KEEPS its tab stop and its stated reason, and the only way to prove
    // the handler is inert is to dispatch the click anyway. Same shape as
    // `ui-caring-contact-mockup.spec.ts:276` and five sites in `ui-ward-coordinator.spec.ts`.
    await confirm.click({ force: true });
    await expect(page.getByTestId("ward-ed-inbox-row-RF-009")).toBeVisible();

    await reason.click();
    await page.getByRole("option", { name: "Referred elsewhere" }).click();
    await expect(confirm).not.toHaveAttribute("aria-disabled", "true");

    await confirm.click();

    await expect(page.getByTestId("ward-ed-inbox-row-RF-009")).toHaveCount(0);
    // ED handover table (1 Nov 2026): on a desktop the Lists card drops its New referral group once
    // the inbox is empty, as the mock-up does; the phone list keeps its empty line.
    await expect(page.getByTestId("ward-ed-inbox-group")).toHaveCount(0);
  });

  /*
   * THE THIRD PROPERTY THIS JOURNEY WAS ASKED FOR — that an emergency department may not decline a
   * WARD bed — is deliberately not tested here, because this screen cannot express the violation.
   *
   * The inbox is built from `edReferralsFor(referrals, edId, "psychiatric_review")`, which drops any
   * addressing whose kind is not `emergency_department`, so a ward-addressed row can never render and
   * there is no control to click. `submitDecline` then hardcodes `destinationKind:
   * "emergency_department"`, so even a row that somehow rendered would dispatch the ED kind.
   *
   * The rule itself lives in the reducer's `answerableBy` map and is pinned in
   * `tests/ward-referral-decision-scope.test.ts`, in BOTH directions: "REFUSES AN EMERGENCY DEPARTMENT
   * DECIDING ON A PSYCHIATRIC WARD'S BED" and "REFUSES A WARD DECIDING ON AN EMERGENCY
   * DEPARTMENT'S REFERRAL — the same rule, mirrored". A browser step here would assert the filter, not
   * the rule, while reading as though it proved the rule — which is worse than leaving it out.
   */
});

test.describe("@mockup Role switcher — the loop", () => {
  test.describe.configure({ timeout: 60_000 });

  /**
   * Task 12 (addendum R41/R42/R48/R52/R67). One patient, WF-315, walked through all four roles
   * in a single browser window — the journey that proves Ward Flow Phase 3 actually works, not
   * just that eleven screens each work in isolation.
   *
   * WF-315 was chosen and verified against the real fixture and reducer, not assumed (see the
   * task report): seed stage `placement_requested`, `originEdId: "arm-ed"`, a 1A form with no
   * examination recorded yet, and exactly three eligible candidates
   * (`rph-adult-secure`/`fsh-adult-secure`/`rgh-adult-secure`). The whole ten-dispatch chain
   * below was driven through `wardFlowReducer` directly from a fresh seed before this test was
   * written, with `state.rejections` staying empty at every step.
   *
   * THE ONE RULE THAT MATTERS MORE THAN ANY SINGLE ASSERTION HERE: this journey navigates by
   * CLICKING the role switcher, never by `page.goto()`. A `goto` is a full page load — it
   * re-mounts `WardFlowProvider` and resets every movement back to the seed fixture, so the
   * journey would pass or fail for reasons entirely unrelated to the code while still looking
   * like it proved the loop. The one permitted `goto` below is the very first navigation, which
   * opens the ED screen the journey starts from (R67: a patient is reviewed before a bed is
   * sought).
   */
  test("walks WF-315 through all four roles in one browser window without ever reloading", async ({ page }) => {
    // ED board A2 adds a sheet open and close around each outstanding-item read, and the walk
    // measured over a minute against a loaded dev server, so give it room beyond the block's 60s.
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 1024 });

    // Fixture assumptions, checked against the real data rather than assumed — if either ever
    // stops resolving, this test should fail loudly here rather than several steps later against
    // a confusing downstream symptom.
    const originEd = edById("arm-ed");
    const destinationUnit = unitById("rph-adult-secure");
    expect(originEd, "fixture assumption: arm-ed resolves to a real department").toBeDefined();
    expect(destinationUnit, "fixture assumption: rph-adult-secure resolves to a real unit").toBeDefined();

    function switcherTrigger() {
      // r10 (A27): the rail's person button opens the account menu, the one door to Go to a desk.
      return page.getByTestId("ward-rail-persona-trigger");
    }

    /**
     * Opens Change view's Switch workstation drawer and clicks the named statewide tile or Patient
     * in focus chip — never a rank (ruling R41 retired `.first()` for the whole phase). Each name
     * must resolve to exactly one link there, so a Playwright substring match here can never
     * silently resolve to the wrong destination.
     *
     * `ensureToolsOpen`/`ensureToolsClosed` bracket the switch: the switcher lives inside
     * `WardBar`'s Tools drawer now (Task 8, 2026-09-11) — see those helpers' own header.
     */
    async function switchTo(menuItemName: string, afterNavigate?: () => Promise<void>) {
      await ensureToolsOpen(page);
      await switcherTrigger().click();
      await page.getByRole("menuitem", { name: "Try another desk (demo)" }).click();
      const matches = page
        .getByRole("dialog", { name: "Go to a desk" })
        .getByRole("group", { name: /^(Statewide desks|Patient in focus)$/ })
        .getByRole("link", { name: menuItemName });
      await expect(matches, `"${menuItemName}" must resolve to exactly one drawer link`).toHaveCount(1);
      const href = await matches.getAttribute("href");
      await matches.click();
      // Let the navigation commit before closing the drawer: closing calls history.back() while the
      // drawer's entry is current, which undid a slow pending navigation (roles:1030, 26 Sept).
      if (href) {
        const target = new URL(href, page.url()).pathname;
        await page.waitForURL((url) => url.pathname === target, { timeout: 15_000 });
      }
      // A screen that opens a modal of its own on arrival (Home's placement drawer for the patient
      // in focus) covers the Tools sheet, so the caller deals with it first.
      await afterNavigate?.();
      await ensureToolsClosed(page);
      await expect(
        page.locator('div[hidden][id^="S:"]'),
        "React's streamed content is still staged, so the whole screen is duplicated in the document",
      ).toHaveCount(0, { timeout: 15_000 });
    }

    // --- Step 1: ED — record the examination (R67). The one permitted `goto`. ---
    await page.goto("/bedchart/ed/arm-ed", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await waitForEdRowHydration(page, "WF-315");

    // Since 687f018d6d (24 Sept) every ED row action, the primary one included, sits in a folded
    // "Actions ▾" menu. Unfold it only if folded — the toggle flips, so an unconditional click on
    // an already-open menu would close it (same reason as `ensureToolsOpen`). Step 6 below unfolds
    // the same way for transport.
    const unfoldEd315AtStart = page.getByTestId("ward-ed-unfold-WF-315");
    if ((await unfoldEd315AtStart.getAttribute("aria-expanded")) !== "true") await unfoldEd315AtStart.click();
    await page.getByTestId("ward-ed-examine-toggle-WF-315").click();
    const examineForm = page.getByTestId("ward-ed-examine-form-WF-315");
    await expect(examineForm).toBeVisible();
    await examineForm.getByRole("radio", { name: "Inpatient treatment order" }).check();
    await examineForm.getByRole("button", { name: "Save outcome" }).click();
    // Since 2026-08-24 the examination does NOT change the form — WF-315 stays on its 1A — and
    // the movement remains referable. What changes is that the examination is now recorded, so
    // the outstanding item for WF-315 must no longer read "Examination" once this submits. The
    // assertion below is unchanged; only the reason it holds is different.
    // ED board A2: the outstanding item is read from the patient's sheet, which is then closed so its
    // scrim cannot cover the Tools drawer the next step opens.
    const sheetAfterExamination = await openEdPatientSheet(page, "WF-315");
    await expect(sheetAfterExamination.getByTestId("ward-ed-outstanding-WF-315")).not.toHaveAttribute(
      "data-kind",
      "examination",
    );
    await closeEdPatientSheet(page, "WF-315");

    // --- Step 2: Coordinator — select WF-315, refer to all three candidates. ---
    await switchTo("Bed coordinator");
    await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const queue = homeFlowCard(page);
    const shortlist = page.getByRole("complementary", { name: "Placement", exact: true });
    await pickQueueRow(queue, "WF-315");
    await openShortlistSections(shortlist);
    await shortlist.getByTestId("ward-shortlist-candidate-rph-adult-secure").click();
    // 🔴 2026-09-17: retargeted from `fsh-adult-secure` to `bty-adult-secure`. Re-measured against
    // the current fixture (`eligibleCandidatesAmong` for WF-315): the 17 September sample-data and
    // capacity changes moved Bunbury Adult Secure into WF-315's shortlist and Fremantle Hospital
    // Adult Secure out of it. The property this step proves — three live candidates, all
    // referable in parallel — is unchanged; only which third unit qualifies moved.
    await shortlist.getByTestId("ward-shortlist-candidate-bty-adult-secure").click();
    await shortlist.getByTestId("ward-shortlist-candidate-rgh-adult-secure").click();
    // Option B (Josh, 13 Oct 2026; D-30): Home's Refer now opens the referral slide-out (a referral
    // for the coordinator queue) rather than offering the wards at once. Override still offers the
    // chosen wards directly, with a reason (D-86: no second sign-off), so the loop offers through it.
    await shortlist.getByTestId("ward-shortlist-override-toggle").click();
    await shortlist.getByLabel(/Reason for overriding/).selectOption("Clinical urgency outweighs the mismatch");
    await shortlist.getByRole("button", { name: "Record override" }).click();
    // Three live referrals — exactly why the ward hop below cannot be inferred and must use the
    // picker (addendum R52). Whole-branch review M3: the old regex-based `toContainText` assertion
    // was satisfied by a single "Parallel referral" badge, so it never actually checked the claim
    // this comment makes. `toHaveCount(3)` on the real badge locator checks the stated claim.
    //
    // ⚠️ SPLIT 2026-09-02, AND THE SECOND LINE IS WHAT MAKES THE FIRST MEAN ANYTHING. Until today
    // `shortlist-panel.tsx` gave BOTH badge arms — the resolved one and the "referral to an
    // unresolved unit" one — the same testid, so this count summed two different kinds. It read
    // three and could not tell three resolved referrals from two resolved plus one unresolved,
    // which is the exact confusion the count exists to detect. All three units referred above
    // (RPH, BTY, RGH Adult Secure) are real and resolve, so the correct reading is 3 and 0.
    await expect(shortlist.getByTestId("ward-shortlist-referred-badge")).toHaveCount(3);
    await expect(shortlist.getByTestId("ward-shortlist-unresolved-referred-badge")).toHaveCount(0);
    // Placement is the patient drawer over the page on every screen size (H7, Josh 3 Nov 2026);
    // close it, as a coordinator would, before changing view. The patient stays in focus.
    await page.getByRole("button", { name: "Close placement" }).click();
    await expect(page.getByRole("complementary", { name: "Placement", exact: true })).toHaveCount(0);

    // --- Step 3: Ward, reached via the picker (three live referrals — R52). ---
    await switchTo("Dabakarn");
    await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    // v6 ward home: Awaiting your answer is its own card beside Every bed, always shown (no switch).
    const incoming = page.getByTestId("ward-incoming-WF-315");
    await expect(incoming).toBeVisible();
    await incoming.getByRole("button", { name: "Accept", exact: true }).click();
    // Q93: Accept opens the named accept dialog; choose the standard pull time limit and confirm.
    const acceptDialog = page.getByTestId("ward-accept-dialog");
    await acceptDialog.getByRole("radio", { name: /standard/u }).click();
    await acceptDialog.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(acceptDialog).toHaveCount(0);

    // --- Step 4: Ward — hold a bed. ---
    await openAllArrivals(page);
    const accepted = page.getByTestId("ward-accepted-WF-315");
    await expect(accepted).toBeVisible();
    await accepted.getByRole("button", { name: "Pull the bed" }).click();

    // --- Step 5 (recommended): Coordinator — confirm the acceptance is visible from another
    // role. The shared `focusMovementId` (ward-flow-provider.tsx) re-selects WF-315 on this
    // remount without another click — proving the selection itself, not just the movement data,
    // survived the two role switches so far. ---
    await switchTo("Bed coordinator", async () => {
      await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("complementary", { name: "Placement", exact: true })).toContainText(
        "Accepted destination: Dabakarn",
      );
      // Placement is the patient drawer over the page on every screen size (H7, Josh 3 Nov 2026);
      // close it, as a coordinator would, before changing view. The patient stays in focus.
      await page.getByRole("button", { name: "Close placement" }).click();
      await expect(page.getByRole("complementary", { name: "Placement", exact: true })).toHaveCount(0);
    });

    // --- Step 6: ED — book transport, then mark ready to move. Without a booked transport job,
    // every officer action below would be refused (addendum R42).
    //
    // Since commit 5cc23173a (2026-08-31), `HANDOVER_READY` REQUIRES a pre-booked transport job
    // instead of fabricating one on the spot — see `ward-flow-reducer.ts`'s own
    // `case "HANDOVER_READY"` and its screen-side mirror `handoverBlockedReason` in
    // `ed-screen.tsx`. WF-315 is a generated fixture movement (`routineMovements(30, 300)` index
    // 315), so `stageFields("placement_requested")` gives it no `transport` at seed, and
    // `PULL_PATIENT` (step 4 above) never sets one either — it only touches `stage`,
    // `pullExpiresAt` and `admissionId`. Without the booking sequence below, the handover click
    // would render `aria-disabled="true"` and do nothing, and the outstanding-item assertion that
    // used to follow it directly would time out waiting for a change that never happens. ---
    await switchTo("Armadale Hospital Emergency Department");
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const handoverButton = page.getByTestId("ward-ed-handover-WF-315");
    const unfoldEd315 = page.getByTestId("ward-ed-unfold-WF-315");
    if (await unfoldEd315.isVisible()) await unfoldEd315.click();
    await page.getByTestId("ward-ed-book-transport-toggle-WF-315").click();
    await page.getByTestId("ward-ed-transport-provider-WF-315").selectOption("Patient transport service");
    await page.getByTestId("ward-ed-transport-escort-no-WF-315").check();
    // Owner's third ruling, 2026-09-17: the three phone-logged facts, required and never defaulted.
    await page.getByTestId("ward-ed-transport-cad-number-WF-315").fill("CAD-ROLES-0315");
    // D-436 item 4: a legal answer taken from Legal now is folded behind Change.
    if ((await page.locator("[data-legal-change]").count()) > 0) await page.locator("[data-legal-change]").click();
    await page.getByTestId("ward-ed-transport-legal-status-voluntary-WF-315").check();
    // A34 and D-187 item 10: no medical clearance is recorded for WF-315, so the booking asks for a
    // reason every time (fit to travel not recorded), as a status differing from Legal now does.
    const legalReason315 = page.getByTestId("ward-ed-transport-legal-reason-WF-315");
    await expect(legalReason315).toBeVisible();
    await legalReason315.selectOption("treating_team_confirmed");
    await page.getByTestId("ward-ed-transport-estimated-time-WF-315").fill("14:30");
    // Item 44 (30 Nov 2026 rulings): the day is asked only once the typed time has passed today.
    {
      const day = page.getByTestId("ward-ed-transport-estimated-day-today-WF-315");
      if (await day.isVisible()) await day.check();
    }
    await page.getByTestId("ward-ed-book-transport-confirm-WF-315").click();
    // Proves the booking actually landed rather than just asserting the clicks happened: before
    // this, `handoverBlockedReason` renders the control `aria-disabled="true"` and a click on it
    // is inert.
    await expect(handoverButton).not.toHaveAttribute("aria-disabled", "true");

    if ((await unfoldEd315.getAttribute("aria-expanded")) !== "true") await unfoldEd315.click();
    await handoverButton.click();
    // D-187 item 10: with no medical clearance recorded, Mark ready to move asks for the reason
    // first (never a block).
    const handoverCheck315 = page.getByTestId("ward-ed-handover-check-WF-315");
    await expect(handoverCheck315).toBeVisible();
    await page.getByTestId("ward-ed-handover-check-WF-315-reason").selectOption("treating_team_confirmed");
    await handoverCheck315.getByRole("button", { name: "Mark ready to move, record reason", exact: true }).click();
    await expect(handoverCheck315).toHaveCount(0);
    const sheetAfterHandover = await openEdPatientSheet(page, "WF-315");
    await expect(sheetAfterHandover.getByTestId("ward-ed-outstanding-WF-315")).toHaveAttribute(
      "data-kind",
      "transport",
    );
    await closeEdPatientSheet(page, "WF-315");

    // --- Steps 7-10: Officer — Accepted, En route, Collected, Arrived at ward. ---
    await switchTo("Transport officer");
    await expect(page.getByTestId("ward-officer-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    const job = page.getByTestId("ward-officer-job-WF-315");
    const selectJob = page.getByTestId("ward-officer-select-WF-315");
    // The select button toggles (`selectJob` in officer-screen.tsx: a second click closes the
    // panel), and nothing is selected when the screen opens. The old step clicked only if
    // `count()` found the row at that instant, and `count()` does not wait: a row not yet
    // rendered skipped the click, and a click before hydration was lost, so the panel never
    // opened (the flake). Wait for the row, then click until the row reports it is open, never
    // clicking an already-open row closed.
    await expect(job).toBeVisible();
    await expect(async () => {
      if ((await selectJob.getAttribute("aria-expanded")) !== "true") await selectJob.click();
      await expect(selectJob).toHaveAttribute("aria-expanded", "true", { timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    // Transport mock-up (Josh, 1 Nov 2026): the panel pins one next step at a time, so each stage is
    // clicked in turn as it becomes the pinned step. Josh, 26 Oct 2026 (H-0808, H-0809): the fourth
    // still dispatches PATIENT_ARRIVED.
    const panel = page.getByTestId("ward-officer-detail");
    for (const stage of ["accept", "enroute", "collect", "arrive"] as const) {
      const step = panel.getByTestId(`ward-officer-${stage}-WF-315`);
      // Item 5 (30 Nov 2026 rulings): collection needs the identity check first.
      if (stage === "collect") await page.getByTestId("ward-officer-identity-check-WF-315").click();
      await expect(step).not.toHaveAttribute("aria-disabled", "true");
      await clearToasts(page);
      await step.click();
      // FLOW-5 (Josh, 13 Dec 2026): arrival records straight away; Undo covers it, so no confirm dialog.
      if (stage === "arrive")
        await expect(page.getByRole("alertdialog", { name: "Check in at the ward?" })).toHaveCount(0);
      // Audit fix (13 Oct 2026): WF-315 has no Form 4A or fit to travel recorded, so Collected asks
      // for a coded reason before it records. The officer is warned, never blocked.
      if (stage === "collect") {
        const collectCheck = page.getByTestId("ward-officer-collect-check");
        await expect(collectCheck).toBeVisible();
        await page.getByTestId("ward-officer-collect-check-reason").selectOption("paper_sighted");
        await collectCheck.getByRole("button", { name: "Collected, record reason" }).click();
      }
    }

    // --- Step 10b: Ward — confirm arrival. Audit round 2 (A4-16, Josh 13 Oct 2026): the officer's
    // Arrived at ward ends the transport leg only and leaves the movement open; the receiving ward closes
    // it by confirming arrival. The Patient in focus ward chips show only from a coordinator page,
    // so the switch goes through the coordinator, as step 4 did. The coordinator reopens Placement
    // for the patient in focus, so it is closed first, as in step 5. ---
    await switchTo("Bed coordinator", async () => {
      await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Close placement" }).click();
      await expect(page.getByRole("complementary", { name: "Placement", exact: true })).toHaveCount(0);
    });
    await switchTo("Dabakarn");
    await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await openAllArrivals(page);
    await page.getByTestId("ward-confirm-arrival-WF-315").click();
    // Walk-through WT-11: the ward checks the name and UMRN before the arrival is recorded.
    await page.getByTestId("ward-arrival-identity").getByRole("button", { name: "Record check-in" }).click();
    await expect(page.getByTestId("ward-accepted-WF-315")).toHaveCount(0);

    // --- Step 11: Coordinator — the patient has left the system. ---
    await switchTo("Bed coordinator");
    await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await showEveryoneWaitingOn(page);
    // r10: Flow folded into Waiting. Open every Waiting group first, so a missing row means gone,
    // not merely folded or below a group's first rows.
    await showAllFlowRows(homeFlowCard(page));
    await expect(waitingRow(homeFlowCard(page), "WF-315")).toHaveCount(0);
  });

  /**
   * L15-6 (1 Dec 2026 four audits): the one browser journey for a ward saying no. The coordinator
   * offers WF-315 to a ward, the ward declines with a reason, the coordinator offers it to a second
   * ward, and that ward accepts. Same rule as the walk above: the only `goto` is the first
   * navigation, because a reload resets every movement to the seed. Written from the walk's own
   * steps and test ids; not yet run against a browser (see the L15-6 report).
   */
  test("a ward declines WF-315, the coordinator offers it again, and a second ward accepts", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 1024 });

    const firstWard = unitById("rph-adult-secure");
    const secondWard = unitById("bty-adult-secure");
    expect(firstWard, "fixture assumption: rph-adult-secure resolves to a real unit").toBeDefined();
    expect(secondWard, "fixture assumption: bty-adult-secure resolves to a real unit").toBeDefined();

    async function switchTo(menuItemName: string) {
      await ensureToolsOpen(page);
      await page.getByTestId("ward-rail-persona-trigger").click();
      await page.getByRole("menuitem", { name: "Try another desk (demo)" }).click();
      const matches = page
        .getByRole("dialog", { name: "Go to a desk" })
        .getByRole("group", { name: /^(Statewide desks|Patient in focus)$/ })
        .getByRole("link", { name: menuItemName });
      await expect(matches, `"${menuItemName}" must resolve to exactly one drawer link`).toHaveCount(1);
      const href = await matches.getAttribute("href");
      await matches.click();
      if (href) {
        const target = new URL(href, page.url()).pathname;
        await page.waitForURL((url) => url.pathname === target, { timeout: 15_000 });
      }
      await ensureToolsClosed(page);
      await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0, { timeout: 15_000 });
    }

    /** The coordinator picks WF-315 and offers it to one ward by the override route, as the walk does. */
    async function offerTo(unitId: string) {
      await switchTo("Bed coordinator");
      await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
      await page.waitForLoadState("networkidle");
      const shortlist = page.getByRole("complementary", { name: "Placement", exact: true });
      // The coordinator reopens Placement for the last selected patient on return (see the walk
      // above); close it first, or its drawer covers the rail link pickQueueRow needs.
      const reopened = await shortlist
        .waitFor({ state: "visible", timeout: 3_000 })
        .then(() => true)
        .catch(() => false);
      if (reopened) {
        await page.getByRole("button", { name: "Close placement" }).click();
        await expect(shortlist).toHaveCount(0);
      }
      await pickQueueRow(homeFlowCard(page), "WF-315");
      await openShortlistSections(shortlist);
      await shortlist.getByTestId(`ward-shortlist-candidate-${unitId}`).click();
      await shortlist.getByTestId("ward-shortlist-override-toggle").click();
      await shortlist.getByLabel(/Reason for overriding/).selectOption("Clinical urgency outweighs the mismatch");
      await shortlist.getByRole("button", { name: "Record override" }).click();
      await expect(shortlist.getByTestId("ward-shortlist-referred-badge")).toHaveCount(1);
      await page.getByRole("button", { name: "Close placement" }).click();
      await expect(page.getByRole("complementary", { name: "Placement", exact: true })).toHaveCount(0);
    }

    // Start at the ED, record the examination (as the walk does), then offer to the first ward.
    await page.goto("/bedchart/ed/arm-ed", { waitUntil: "domcontentloaded" });
    await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-ed-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await waitForEdRowHydration(page, "WF-315");
    const unfold = page.getByTestId("ward-ed-unfold-WF-315");
    if ((await unfold.getAttribute("aria-expanded")) !== "true") await unfold.click();
    await page.getByTestId("ward-ed-examine-toggle-WF-315").click();
    const examineForm = page.getByTestId("ward-ed-examine-form-WF-315");
    await expect(examineForm).toBeVisible();
    await examineForm.getByRole("radio", { name: "Inpatient treatment order" }).check();
    await examineForm.getByRole("button", { name: "Save outcome" }).click();

    await offerTo("rph-adult-secure");

    // The first ward declines, with a reason.
    await switchTo("Dabakarn");
    await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    const incoming = page.getByTestId("ward-incoming-WF-315");
    await expect(incoming).toBeVisible();
    await incoming.getByTestId("ward-decline-toggle-WF-315").click();
    const declineForm = page.getByTestId("ward-decline-form-WF-315");
    // A real decline reason: "No suitable bed" (the first radio) wait-lists the ward instead of
    // declining (MECH-4), so the referral would stay live.
    await declineForm.getByRole("radio", { name: /Locked bed unavailable/ }).check();
    await declineForm.getByRole("button", { name: "Confirm decline" }).click();
    await expect(page.getByTestId("ward-incoming-WF-315")).toHaveCount(0);

    // The coordinator offers it again, to the second ward.
    await offerTo("bty-adult-secure");

    // The second ward accepts.
    await switchTo(secondWard!.name);
    await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    const reoffered = page.getByTestId("ward-incoming-WF-315");
    await expect(reoffered).toBeVisible();
    await reoffered.getByRole("button", { name: "Accept", exact: true }).click();
    const acceptDialog = page.getByTestId("ward-accept-dialog");
    await acceptDialog.getByRole("radio", { name: /standard/u }).click();
    await acceptDialog.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(acceptDialog).toHaveCount(0);
    await openAllArrivals(page);
    await expect(page.getByTestId("ward-accepted-WF-315")).toBeVisible();

    // The coordinator sees the second ward as the accepted destination, not the first.
    await switchTo("Bed coordinator");
    await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("complementary", { name: "Placement", exact: true })).toContainText(
      `Accepted destination: ${secondWard!.name}`,
    );
  });
});

/**
 * Whole-branch review Critical 1, permanent regression coverage. Reproduces the reviewer's own
 * decisive live proof, verbatim in shape: a ward drops its own confirmed capacity to zero, and
 * every screen that reads that unit's capacity — starting with the ward's own — must reflect it
 * on the very next render, with no `page.goto()` anywhere in the sequence. A `goto` would
 * re-mount `WardFlowProvider` and re-seed `state.units` from the frozen fixture, which would
 * make every assertion below pass whether or not the fix actually threads live `units` through —
 * exactly the class of test that could not have caught C1 in the first place.
 *
 * This is added as a permanent test, not a one-off manual probe: C1 was spec §4's own
 * predicted "correction that most changes the phase", so its rule (a ward's own bed grid, its
 * own Hold control, and the coordinator's own diagram/shortlist must never disagree about the
 * same unit at the same instant) is exactly the kind of property that regresses silently — the
 * whole-branch review found it was wrong for the entirety of Phase 3's development without a
 * single existing test noticing.
 */
test.describe("@mockup Live capacity — a ward's own action reaches every screen that reads it", () => {
  test.describe.configure({ timeout: 45_000 });

  test("a ward confirming zero allocatable beds updates its own screen, then the coordinator, without ever reloading", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1100 });

    function switcherTrigger() {
      // r10 (A27): the rail's person button opens the account menu, the one door to Go to a desk.
      return page.getByTestId("ward-rail-persona-trigger");
    }
    // `ensureToolsOpen`/`ensureToolsClosed` bracket the switch: the switcher lives inside
    // `WardBar`'s Tools drawer now (Task 8, 2026-09-11) — see those helpers' own header.
    async function switchTo(menuItemName: string) {
      await ensureToolsOpen(page);
      await switcherTrigger().click();
      await page.getByRole("menuitem", { name: "Try another desk (demo)" }).click();
      const matches = page
        .getByRole("dialog", { name: "Go to a desk" })
        .getByRole("group", { name: /^(Statewide desks|Patient in focus)$/ })
        .getByRole("link", { name: menuItemName });
      await expect(matches, `"${menuItemName}" must resolve to exactly one drawer link`).toHaveCount(1);
      const href = await matches.getAttribute("href");
      await matches.click();
      // Let the navigation commit before closing the drawer: closing calls history.back() while the
      // drawer's entry is current, which undid a slow pending navigation (roles:1030, 26 Sept).
      if (href) {
        const target = new URL(href, page.url()).pathname;
        await page.waitForURL((url) => url.pathname === target, { timeout: 15_000 });
      }
      await ensureToolsClosed(page);
    }

    // --- Step 1: the ward's own screen, before the drop. Dabakarn seeds with
    // allocatable = 1 (Ready 1 · Closed 1) and carries WF-003 accepted-awaiting-bed, whose Hold
    // control is therefore fully live: no `aria-disabled`, no `title`. ---
    const wardScreen = await gotoWard(page, "rph-adult-secure");

    // Off the phone the squares strip is gone (26 Nov 2026); its "1 closed" note is in the Every bed head.
    // Found by its id, not its role: the capacity dialog below makes the page behind it aria-hidden,
    // and the card is read again while that dialog is open.
    const bedGrid = wardScreen.locator("#bed-capacity");
    await expect(wardScreen.getByTestId("ward-hero-ready")).toHaveText("1");
    await expect(bedGrid).toContainText(/\b1\sclosed(?![a-z])/u);

    // ⚠️ The testid below is the PULL one, not the older spelling. The merge with main took
    // main's copy of this line, and main predates this line's rename of that control -- so the
    // query looked for a testid the ward screen no longer renders, while line 83 of this same
    // file already used the current one. The file contradicted itself and only a browser run
    // could see it.
    await openAllArrivals(page);
    const pullButton = wardScreen.getByTestId("ward-pull-WF-003");
    await expect(pullButton).toBeVisible();
    await expect(pullButton).not.toHaveAttribute("aria-disabled");
    await expect(pullButton).not.toHaveAttribute("aria-describedby");

    // --- Step 2: confirm zero allocatable beds, on this same page, no reload. ---
    // The capacity form opens from "Confirm numbers". It is not on the Decisions queue.
    // Redesign (31 Oct 2026): it is the shared dialog, which opens over the page from <body>, so it
    // is found on the page rather than inside the ward screen. The beds alone are confirmed by
    // "Confirm beds only" while the morning numbers are due, or by "Confirm beds" once they are in.
    await wardScreen.getByRole("button", { name: /Confirm (today.s )?numbers/ }).click();
    const confirmDialog = page.getByRole("dialog", { name: /Confirm capacity figures/ });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByTestId("ward-capacity-input").fill("0");
    await confirmDialog.getByRole("button", { name: /^Confirm beds( only)?$/u }).click();

    // --- Step 3: the ward's own screen must move. This is the exact proof the reviewer
    // performed and found failing: "typing 0 into Confirm allocatable beds ... beds: Ready 2
    // ... Currently confirmed 2" — the screen that raised the event never moved. ---
    // Ready sits once, in the hero (#1360); the strip keeps Pulled and Closed.
    await expect(wardScreen.getByTestId("ward-hero-ready").first()).toHaveText("0");
    await expect(bedGrid).toContainText(/\b2\sclosed(?![a-z])/u); // the physically-empty pool is unchanged; it is now not offered rather than ready
    // Item 158: the dialog closes once the beds are confirmed.
    await expect(confirmDialog).toHaveCount(0);

    // --- Step 4: the Hold control must stop advertising an action the reducer would now
    // refuse — the reviewer's Proof 2 ("hold button ... aria-disabled = null ... nothing
    // happened"). It must carry BOTH aria-disabled and a stated reason naming this ward. ---
    await openAllArrivals(page);
    await expect(pullButton).toHaveAttribute("aria-disabled", "true");
    // The wf Button carries the reason as an accessible description plus tooltip, not `title`.
    await expect(pullButton).toHaveAccessibleDescription(/No bed ready on this ward/);

    // --- Step 5: click through to the coordinator — the role switcher's real <Link>, never a
    // goto. Coordinator is never ambiguous (spec §9: "Statewide — no ward or department"). ---
    await switchTo("Bed coordinator");
    await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    // --- Step 6: the reviewer's Proof 3. The coordinator opens Capacity from the menu and reads
    // Dabakarn's own card on the bed map, which reads the unit's live capacity rather than the
    // frozen `allUnits()` list (Critical 1). ---
    await page
      .getByRole("navigation", { name: "BedChart views" })
      .getByRole("link", { name: /^Capacity\b/u })
      .click();
    await expect(page.getByTestId("ward-capacity-screen")).toBeVisible({ timeout: 15_000 });
    // Capacity issue 7 (Josh, 3 Nov 2026): State bedflow is gone, and each ward's card on the bed
    // map carries its live ready count instead.
    const rphCard = page.getByTestId("capacity-map-ward-rph-adult-secure");
    await expect(rphCard).toContainText(/\b0 ready\b/u);

    // Back on Home, a patient whose Placement explains Dabakarn: WF-003, already accepted there,
    // so its eligibility checks are Dabakarn's own.
    await page
      .getByRole("navigation", { name: "BedChart views" })
      .getByRole("link", { name: /^Home\b/u })
      .click();
    await expect(page.getByTestId("ward-coordinator")).toBeVisible({ timeout: 15_000 });
    await pickQueueRow(homeFlowCard(page), "WF-003");
    const placement = page.getByRole("complementary", { name: "Placement", exact: true });
    // L3 (12 Oct 2026): an accepted patient's card keeps the bed list behind "Find another bed".
    await placement.getByTestId("ward-shortlist-find-another-bed").click();
    await expect(placement.getByText("Eligibility checks · Dabakarn")).toBeVisible();

    const shortlist = page.getByRole("complementary", { name: "Placement", exact: true });
    await expect(shortlist).toContainText("Dabakarn");
    const allocatableGate = shortlist.getByTestId("ward-gate-allocatable_bed");
    await expect(allocatableGate).toHaveAttribute("data-pass", "false");
    await expect(allocatableGate).toContainText("0 allocatable");
  });
});

test("@mockup on-call printing includes every directory line and preserves screen collapse", async ({ page }) => {
  // October 2026 contacts directory: collapsing a group hides its lines on screen only. Printing
  // lists every line, and returning to the screen keeps the group collapsed.
  await page.goto("/bedchart/on-call");
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the whole screen is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
  const table = page.getByTestId("ward-on-call-dir-table");
  const group = table.locator("button[aria-expanded]").first();
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "false");

  const collapsed = table.locator('tr[data-testid^="ward-on-call-row-"][data-collapsed]');
  const count = await collapsed.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) await expect(collapsed.nth(i)).toBeHidden();

  await page.emulateMedia({ media: "print" });
  for (let i = 0; i < count; i++) await expect(collapsed.nth(i)).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  for (let i = 0; i < count; i++) await expect(collapsed.nth(i)).toBeHidden();
  await expect(group).toHaveAttribute("aria-expanded", "false");
});
