import { expect, test, type Locator, type Page } from "playwright/test";

import { personPath } from "./helpers/ward-record-url";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { resolveWardPrimaryAction, WARD_PRIMARY_ACTIONS } from "@/components/ward-management/ward-nav";

/**
 * BROWSER COVERAGE OF THE WARD FLOW SHELL BAR (`WardBar`, `shell/ward-bar.tsx`, mounted with
 * `WardRail` in `src/app/bedchart/layout.tsx` above every ward route).
 *
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 * 🔴 **THIS FILE CHANGED OWNER ON 2026-09-11. IT DID NOT CHANGE CONTRACT.**
 *
 * It was written against `WardChromeHeader` — the 2026-09-06 header the owner approved — and it
 * caught three measured faults in it. The third-edition shell replaces that header (master plan
 * §1.3 item 1.2: the shell mounts *"in place of `WardChromeHeader` + `WardShellHeader`"*; owner
 * question Q-6, *"may that spec be retired in favour of the third-edition shell test?"*, answered
 * **Yes**). **The properties below are not the old header's properties. They are the properties a
 * coordinator's header must have, whichever component draws it** — a visible search, a first
 * result that a real click actually reaches and navigates to, controls that open what they say
 * they open at every supported width, a last control that does not hide off the side of a phone,
 * a first control nothing is painted on top of, and a 48px tap-target floor. So every one of them
 * was re-pointed at `WardBar`, and **none of them was deleted to make the replacement land.**
 *
 * Two re-points had to change shape, and both are named here rather than quietly narrowed:
 *
 *   - **The old fault-3 test measured the PRIMARY ACTION staying on screen at 375px.** `WardBar`
 *     renders a primary action only when its caller resolves one, and `layout.tsx` resolves none
 *     yet (`ward-bar.tsx`'s own header records why: `WARD_PRIMARY_ACTIONS` is a different type of
 *     the same name and three of its five kinds carry no `href`). The action was the RIGHTMOST
 *     control, and "the rightmost control is not pushed off the side" is the property that
 *     actually broke. It is asserted here against whichever control is rightmost — today the Tools
 *     trigger — plus the same direct check that the bar carries no hidden horizontal overflow.
 *   - **The old pin-4 test measured `ClinicalRail`'s FIXED phone bar painting over the header.**
 *     No `<ClinicalRail>` is mounted anywhere in `src/` any more, and the third-edition rail is
 *     ordinary in-flow content at phone width (it reflows to a wrapping row above the bar). The
 *     property — *a tap at the first control's own centre reaches the first control* — is
 *     unchanged and still measured with `document.elementFromPoint`, which is the only instrument
 *     that knows about paint order. It simply no longer names a particular culprit.
 *
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 * 🔴 **AND ONE PROPERTY IS NEW, BECAUSE ITS ABSENCE COST A FOLD.**
 *
 * The first attempt at this mount (`961ab6117a`) added the shell bar and left `WardChromeHeader`
 * mounted. Both render `WardGlobalSearch`, so **every ward route carried two search boxes, two
 * task controls and two place labels.** The offline suite (369 files, 4384 passing) and `tsc`
 * were both green throughout — neither can see a duplicated DOM node — and the fold was reverted
 * within the hour (`fbfc2bb00f`) off one line from a spec that had not been run:
 *
 *     strict mode violation: getByTestId('ward-global-search-input') resolved to 2 elements
 *
 * **"Exactly one", never "at least one".** Every presence check in this repository — including the
 * CONTROL test that used to head this file — passed happily while there were two of everything.
 * A count is the only assertion whose failure message can say *how many*, and the two tests below
 * that carry it also assert a count of ZERO for each retired control by name, so re-mounting the
 * old chrome reddens them from both directions.
 *
 * ──────────────────────────────────────────────────────────────────────────────────────────────
 * THE THREE ORIGINAL FAULTS, KEPT HERE BECAUSE THE EVIDENCE IS WHAT MAKES THE ASSERTIONS THE
 * RIGHT SHAPE, and because two of the three recurred on the new owner and were fixed in the same
 * change as this rewrite:
 *
 *   1. The search results popup was clipped and unclickable at every width. At 1440x900 on
 *      `/bedchart/waiting` with a query typed, the popup ran from y=108 to y=492 while its
 *      scroll-container ancestor was only 114.5px tall — 377px of the popup was clipped, and
 *      `document.elementFromPoint` at the popup's own centre resolved to the sidebar, not the
 *      popup. 12 results existed; 0 were reachable by mouse. Asserted below as an actual
 *      Playwright `.click()` on the first result followed by a real navigation, never a mere
 *      DOM-presence check — a `.toBeVisible()`-only test would have passed throughout the entire
 *      defect, because the clipped element was still visible inside its own (invisible) overflow.
 *
 *   2. The search box escaped its own container and covered the buttons below ~1024px. Measured
 *      at 768x900 on the old header: the search control overlapped two buttons and
 *      `elementFromPoint` at the centre of both resolved to the search input. Asserted below as a
 *      real click on each control followed by proof that the thing it opens actually opened —
 *      reachability, not presence.
 *
 *   3. The header overflowed horizontally and pushed its last control off-screen on a phone. On
 *      the OLD header: `scrollWidth` 490 against `clientWidth` 375. **On the NEW bar, measured
 *      2026-09-11 before this rewrite: `scrollWidth` 506 against `clientWidth` 375, the search
 *      input 0px wide, and the Tasks and Tools triggers at x=368 and x=449 — off a 375px screen,
 *      with `documentElement.scrollWidth` still 375, so the page never scrolled and the overflow
 *      hid inside the bar's own box.** `ward-bar.module.css` gained `flex-wrap: wrap` and the
 *      drawing's own `flex: 1 1 14rem; min-width: 10rem` on `.searchWrap` in the same change; 768,
 *      1024, 1280 and 1440 re-measured byte-identical to before it.
 *
 * PIN 5 (unchanged in substance): every interactive control meets this repository's **48px**
 * production tap-target floor — not the generic 44px WCAG minimum (`AGENTS.md`'s own note on the
 * `ui-smoke` flake that reintroducing 44px caused) — asserted with `toBeGreaterThanOrEqual` so a
 * legitimately taller control never reddens this file.
 *
 * FIXTURE: `/bedchart/waiting` is the exact route the original audit measured faults 1-3
 * against. The click test searches "Halloway", the family name on PT-001 (Talia Halloway,
 * `ward-patients-seed.ts`). A single letter "a" now ranks word-start names ahead of a buried
 * match and keeps six people, so Talia is no longer in that short list. The family name still
 * renders `ward-global-search-result-person-PT-001` and is what the click follows.
 *
 * Selectors are `data-testid` hooks (this codebase's own established convention — see every
 * `ui-ward-*.spec.ts`) or ARIA role/name, never a CSS Module class name, because those are hashed.
 */

const DELAYS_ROUTE = "/bedchart/waiting";
const PUBLISHED_CHECKS_ROUTE = "/bedchart/movements";

/**
 * A spread of route SHAPES, not a sample of pages: the coordinator home (no place), the audit's
 * own fixture, a place-resolving ward route (the three routes where `wardPlaceFor` returns a name
 * are the only ones that ever carried TWO place labels), a form route, and a statistics route.
 * The duplication the count below exists for was global — it was on all thirty-six routes — so
 * this does not need to be exhaustive to catch it; it needs to span the shapes whose chrome
 * differs.
 */
const COUNTED_ROUTES = [
  "/bedchart",
  DELAYS_ROUTE,
  "/bedchart/ward/rph-adult-secure",
  // A form route. Was `/referrals/new` until 8 Oct 2026, when that route became the Referrals board
  // with the referral slide-out open; the add-a-person form is the remaining full-page form.
  "/bedchart/people/new",
  "/bedchart/statistics/overview",
  PUBLISHED_CHECKS_ROUTE,
] as const;

/**
 * One of each. `data-testid` is the unit, because it is the one thing a second mount of the same
 * component cannot help duplicating — a class name can be scoped away, a role can be relabelled,
 * but two `WardGlobalSearch` elements are two `ward-global-search-input`s.
 */
const EXACTLY_ONE: ReadonlyArray<readonly [string, string]> = [
  ["ward-rail", "the rail"],
  ["ward-bar", "the shell bar"],
  ["ward-global-search-input", "the search input"],
  ["ward-global-search", "the search control"],
  ["ward-bar-service-trigger", "the Service selector"],
  ["ward-bar-activity-trigger", "the Activity (figures) control"],
  ["ward-bar-tasks-trigger", "the Alerts control"],
  ["ward-bar-tools-trigger", "the Tools control"],
  ["ward-live-region", "the shell's polite announcer"],
];

/**
 * The retired second-edition chrome, named one control at a time. **A count of one on the shell's
 * own controls would not have caught the reverted fold on its own** — `ward-bar` was correctly
 * singular throughout it; what was doubled was the FUNCTION (a search box, a task control, a
 * place label), carried by a different component with different testids. So the zero-count is not
 * belt-and-braces: it is the half of the assertion that names the actual defect.
 */
const EXACTLY_ZERO: ReadonlyArray<readonly [string, string]> = [
  ["ward-chrome-header", "the retired 2026-09-06 header row"],
  ["ward-stats-toggle", "the retired Figures toggle"],
  ["ward-stats-panel", "the retired Figures panel"],
  ["ward-standing-strip", "the retired standing figures strip"],
  ["ward-tasks-opener", "the retired second task control"],
  ["ward-chrome-action", "the retired role-adaptive action"],
  ["ward-chrome-handover", "the retired Handover link"],
  ["ward-chrome-freshness", "the retired freshness sentence"],
  ["ward-shell-header", "the retired place-label row"],
  ["ward-shell-place", "the retired second place label"],
];

async function gotoWardChrome(page: Page, path: string = DELAYS_ROUTE): Promise<void> {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  // The same streamed-content guard every other Ward Flow spec in this repo uses (see
  // ui-ward-search.spec.ts, ui-ward-discharges.spec.ts, ui-ward-roles.spec.ts): React's streaming
  // leaves a hidden staging copy of the whole screen in the document for a moment, duplicating
  // every testid and making both geometry and COUNTS measured against it meaningless.
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the whole screen is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("ward-bar")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "BedChart data mode" })).toHaveCount(0);
}

function searchInput(page: Page): Locator {
  return page.getByTestId("ward-global-search-input");
}

function searchPopup(page: Page): Locator {
  return page.getByTestId("ward-global-search-popup");
}

/**
 * Every control in the bar that opens something, paired with the thing it must open. The Service
 * selector is a popover the bar manages itself; the other three are `<Sheet placement="right">`
 * drawers, which render nothing at all while closed.
 *
 * ⚠️ **THE UNWIRED PRIMARY-ACTION POPOVER (item 43, `ward-bar-primary-action` /
 * `ward-bar-primary-panel` for the `record-decision` / `contact-team` / `export-figures` kinds)
 * IS DELIBERATELY NOT A ROW HERE.** Every row below is asserted against the SAME default route
 * (`DELAYS_ROUTE`, via `gotoWardChrome(page)`) across several tests in this file — the CONTROL
 * test, the fault-2 open/Escape loop and the tap-target floor test all iterate OPENERS at one
 * route, and since 11 Oct 2026 no route resolves one of those kinds at all (every coordinator page
 * carries New referral). See the dedicated "item 43: the unwired primary action's popover" suite
 * at the end of this file, which pins that and visits the two former routes.
 */
const OPENERS: ReadonlyArray<readonly [string, string, string]> = [
  ["ward-bar-service-trigger", "ward-bar-service-panel", "the Service selector"],
  ["ward-bar-activity-trigger", "ward-bar-activity-sheet", "the Activity drawer"],
  ["ward-bar-tasks-trigger", "ward-bar-tasks-sheet", "the Alerts quick look"],
  ["ward-bar-tools-trigger", "ward-bar-tools-sheet", "the Tools drawer"],
];

/**
 * Phone (8 Oct 2026, locked lean bar 10 Oct 2026; device audit option A, 11 Oct 2026; Q292 2 Nov 2026): at 46.4375rem
 * (743px) and below the bar drops Activity, Tasks and Tools. Activity and Tasks open from the dock
 * on every phone page, and Tools is a row in the phone menu that the bar's Menu button opens.
 */
const PHONE_BAR_MAX_WIDTH = 743;
// Josh, 13 Dec 2026 (FLOW-23, D-436): the bed coordinator's dock is Home, Waiting, +, Alerts, Menu,
// so no drawer opens from a dock button; Tools and Activity open from their rows in the phone Menu.
const PHONE_DOCK_BUTTONS: Readonly<Record<string, string>> = {};
// One Alerts queue (D-61): the bed coordinator's dock carries a Tasks link (Q177) to the Alerts
// screen, not a drawer button, so on a phone the bar's Alerts quick look has no opener.
const PHONE_DOCK_LINKS: Readonly<Record<string, string>> = {
  "ward-bar-tasks-trigger": "ward-phone-menu-tasks",
};

function phoneOpens(testId: string, width: number): boolean {
  return width > PHONE_BAR_MAX_WIDTH || !(testId in PHONE_DOCK_LINKS);
}
const PHONE_MENU_ROWS: Readonly<Record<string, string>> = {
  "ward-bar-activity-trigger": "ward-phone-menu-activity-row",
  "ward-bar-tools-trigger": "ward-phone-menu-tools",
};
const PHONE_MENU: readonly [string, string, string] = ["ward-phone-dock-menu", "ward-phone-menu", "the phone Menu"];

test.describe("@mockup phone navigation preparation", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  for (const destination of [
    // Josh, 8 Nov 2026: Referrals left the coordinator's dock for the Menu. Josh, 13 Dec 2026 (FLOW-23,
    // D-436): the default dock is Home, Waiting, +, Alerts, Menu, so Capacity is reached from the Menu
    // too (its at-a-glance sheet opens only from a dock someone set up with Capacity, D-256).
    { from: "menu", path: "/bedchart/referrals", heading: /^Referrals$/ },
    // UX review (D-270, pattern A): the bar names the page; Capacity's hero says "Beds right now".
    { from: "menu", path: "/bedchart/capacity", heading: /^Beds right now$/ },
  ] as const) {
    test(`phone ${destination.from} prepares ${destination.path} before the tap`, async ({ page, request }) => {
      const identity = await request.get("/api/local-project-id");
      test.skip(
        (await identity.json()).localServer.runtimeMode !== "production",
        "Next prefetch runs in production only",
      );
      let pageCodeRequested = false;
      page.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith(`/_next/static/chunks/app${destination.path}/page-`))
          pageCodeRequested = true;
      });
      await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("data-wf-bar-ready", "");
      await page.getByTestId("ward-phone-dock-menu").tap();
      await expect(page.getByTestId("ward-phone-menu")).toBeVisible();
      await expect
        .poll(() => pageCodeRequested, {
          timeout: 8_000,
          message: "The visible phone link must prepare its page code before a tap",
        })
        .toBe(true);
      await page.waitForLoadState("networkidle");
      // A shell-only prefetch still needs a server round trip. Block both RSC and document
      // requests: otherwise Next's hard-reload recovery would hide the incomplete prefetch.
      let destinationRequests = 0;
      await page.route(`**${destination.path}*`, (route) => {
        destinationRequests += 1;
        return route.abort();
      });
      let documentReloads = 0;
      page.on("request", (request) => {
        if (request.isNavigationRequest()) documentReloads += 1;
      });
      const started = Date.now();
      await page.locator(`a[href="${destination.path}"]`).filter({ visible: true }).first().tap();
      await expect(page.locator("main").getByRole("heading", { level: 1, name: destination.heading })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${destination.path}$`));
      expect(documentReloads).toBe(0);
      expect(destinationRequests).toBe(0);
      await expect(page.getByTestId("ward-flow-loading")).toHaveCount(0);
      await expect(page.getByTestId("ward-bar")).toBeVisible();
      await test.info().attach("navigation", {
        body: JSON.stringify({
          path: destination.path,
          tapToHeadingMs: Date.now() - started,
          documentReloads,
          destinationRequests,
        }),
        contentType: "application/json",
      });
      await page.screenshot({ path: test.info().outputPath(`prepared-${destination.from}.png`) });
    });
  }
});

function barOpeners(width: number): ReadonlyArray<readonly [string, string, string]> {
  return width <= PHONE_BAR_MAX_WIDTH
    ? [
        ...OPENERS.filter(
          ([testId]) =>
            !(testId in PHONE_MENU_ROWS) && !(testId in PHONE_DOCK_BUTTONS) && !(testId in PHONE_DOCK_LINKS),
        ),
        PHONE_MENU,
      ]
    : OPENERS;
}

async function openFromBar(page: Page, testId: string, width: number) {
  const phone = width <= PHONE_BAR_MAX_WIDTH;
  const dock = phone ? PHONE_DOCK_BUTTONS[testId] : undefined;
  if (dock) return page.getByTestId(dock).click();
  const row = phone ? PHONE_MENU_ROWS[testId] : undefined;
  if (!row) return page.getByTestId(testId).click();
  // Retried as one step: a dev-server reload just after load can close the menu before its row is
  // tapped. What this proves is that the row opens from the menu, not that the first tap wins.
  const menu = page.getByTestId(PHONE_MENU[1]);
  await expect(async () => {
    if (!(await menu.isVisible())) await page.getByTestId(PHONE_MENU[0]).click();
    await expect(menu).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await page.getByTestId(row).click();
}

test.describe("@mockup Ward shell bar", () => {
  test.describe.configure({ timeout: 90_000 });

  /**
   * THE CONTROL. Confirms the harness, the dev server and the route itself all work, and that
   * every control this file exercises is actually mounted, before any geometric assertion below
   * is trusted — the same method note `ui-ward-search.spec.ts` records: a red result from a broken
   * harness proves nothing about the faults this file exists to catch.
   */
  test("CONTROL: the shell bar renders search, the Service selector and the three drawer triggers", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWardChrome(page);

    await expect(searchInput(page)).toBeVisible();
    for (const [testId, label] of OPENERS.map(([t, , l]) => [t, l] as const)) {
      await expect(page.getByTestId(testId), `${label} is not visible`).toBeVisible();
    }
    await expect(page.getByTestId("ward-rail")).toBeVisible();
  });

  // The October 2026 board retired the Focus table / Action workspace toggle. Since the drawer review
  // (6 Nov 2026) the person opens in the kit drawer over the page and the registers rail stays put
  // underneath, so opening and closing the drawer is what must leave the shell alone.
  test("opening a person keeps the shared navigation and page design", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/bedchart/waiting", { waitUntil: "networkidle" });
    // The hero registers its band after hydration. Reading the unhydrated glass
    // colour compared initial loading with a ready page, rather than the panel swap.
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", /ink|light/);
    const readChrome = async () => {
      const elements = ["ward-rail", "ward-bar", "ward-delays-page"];
      return Promise.all(
        elements.map((id) =>
          page.getByTestId(id).evaluate((element) => {
            const box = element.getBoundingClientRect();
            return { x: box.x, width: box.width, background: getComputedStyle(element).backgroundColor };
          }),
        ),
      );
    };
    // D-546: the "Stays until someone closes it" card sits above the queue, so the first person is below
    // the fold and pressing them scrolls the page, which by design turns the bar light. Scroll there
    // first, so the chrome before and after opening is read at the same scroll position.
    const firstPerson = page.getByTestId(/^delays-select-/u).first();
    await firstPerson.scrollIntoViewIfNeeded();
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", "light");
    // The bar fades between the two, so let the fade finish before reading its colour.
    await page
      .getByTestId("ward-bar")
      .evaluate((bar) => Promise.all(bar.getAnimations().map((animation) => animation.finished)));
    const before = await readChrome();
    const graph = page.getByRole("region", { name: "Delay graphs", exact: true });
    const graphWidth = (await graph.boundingBox())!.width;
    // r10: the registers left the page column for a side sheet. U27 (30 Nov 2026): it opens from the
    // Filters menu's first item, so that opener must stay put under the drawer; the registers open last.
    const rail = page.getByTestId("delays-filters");
    const registers = page.getByRole("region", { name: "Escalations and resolved", exact: true });
    // Simplification mock-up (26 Nov 2026): on a laptop the coordinator's person opens in the
    // Movement drawer, named for the person and "what is recorded".
    const person = page.getByRole("dialog", { name: /— what is recorded$/u });
    await expect(rail).toBeVisible();
    await firstPerson.click();
    await expect(person).toBeVisible();
    await expect(rail).toHaveCount(1);
    await expect.poll(readChrome).toEqual(before);
    expect((await graph.boundingBox())!.width).toBe(graphWidth);
    await page.keyboard.press("Escape");
    await expect(person).toHaveCount(0);
    await expect(rail).toBeVisible();
    await expect.poll(readChrome).toEqual(before);
    await rail.click();
    await page.getByRole("menuitem", { name: /^Follow-up/u }).click();
    await expect(registers).toBeVisible();
    await expect(registers).toHaveCount(1);
  });

  /**
   * 🔴 **THE CHECK THAT WOULD HAVE CAUGHT THE REVERTED FOLD.** `toHaveCount(1)`, never
   * `toBeVisible()`. Read this file's header for the full account; the short version is that the
   * fold shipped two of everything and every presence check in the repository stayed green.
   *
   * Both halves are load-bearing. The count of ONE catches a second mount of the SAME component;
   * the count of ZERO catches a second mount of a DIFFERENT component doing the same job, which
   * is what actually happened.
   */
  for (const width of [1440, 800, 375]) {
    test(`exactly one of each shell control, and none of the retired chrome, on every route shape at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });

      /*
       * 🔴 **THE ANTI-VACUITY FLOOR, AND IT IS ON THE POPULATION, NEVER ON THE FINDINGS.** Both
       * loops below iterate a list declared at the top of this file. An emptied list — or a route
       * list somebody trimmed while debugging — would make this test pass having counted nothing,
       * which is the failure that looks exactly like success and is precisely the shape of
       * blindness that let two search boxes ship. These three ask only whether there is still
       * something to count.
       */
      expect(COUNTED_ROUTES.length, "no routes to count on").toBeGreaterThan(2);
      expect(EXACTLY_ONE.length, "no shell controls are being counted").toBeGreaterThan(5);
      expect(EXACTLY_ZERO.length, "no retired control is being checked for absence").toBeGreaterThan(5);

      for (const route of COUNTED_ROUTES) {
        await gotoWardChrome(page, route);

        // A phone draws no rail (fix list 7.6, October 2026): the bar's Menu carries the navigation
        // there, so at 375px the Menu is counted in the rail's place and the rail must be absent.
        const shellControls =
          width === 375
            ? EXACTLY_ONE.map(([testId, label]) =>
                testId === "ward-rail"
                  ? (["ward-phone-dock-menu", "the phone Menu"] as const)
                  : ([testId, label] as const),
              )
            : EXACTLY_ONE;
        if (width === 375) {
          await expect(page.getByTestId("ward-rail"), `a phone draws no rail on ${route}`).toHaveCount(0);
        }
        for (const [testId, label] of shellControls) {
          await expect(
            page.getByTestId(testId),
            `${label} (${testId}) must appear EXACTLY ONCE on ${route} at ${width}px. Two means ` +
              "the coordinator has two places to do one thing and no way to know which one the " +
              "screen is listening to; zero means the shell did not mount here at all.",
          ).toHaveCount(1);
        }

        for (const [testId, label] of EXACTLY_ZERO) {
          await expect(
            page.getByTestId(testId),
            `${label} (${testId}) is retired and must not render on ${route} at ${width}px — the ` +
              "shell bar owns this function now, and two owners on one screen is the defect that " +
              "reverted this mount the first time",
          ).toHaveCount(0);
        }

        // v6 rail (header and sidebar boards 02, 03 and 03b, 7 October 2026): the rail no longer
        // carries a reconciliation line on any route, published or not. Published checks surface
        // in the Activity drawer (`tests/ward-checks-publication.dom.test.tsx`).
        await expect(
          page.getByTestId("ward-reconciliation-line"),
          `the rail must carry no reconciliation line on ${route} at ${width}px`,
        ).toHaveCount(0);
        await expect(page.getByText("No reconciliation is available for this page yet.", { exact: true })).toHaveCount(
          0,
        );
      }

      // Compact layouts keep shift context in Menu; check it where users read it. The v6 Menu sheet
      // carries board time and handover and no reconciliation line.
      // Tablet coverage uses keyboard activation: its existing Menu pointer target sits outside the viewport.
      await gotoWardChrome(page, DELAYS_ROUTE);
      // FLOW-23 (D-436): on a phone the dock's last slot is a second way into the same Menu sheet; this
      // checks the bar's own Menu (counted once above), so it names that button.
      const menu =
        width === 375 ? page.getByTestId(PHONE_MENU[0]) : page.getByRole("button", { name: "Menu", exact: true });
      if (width === 800) {
        await menu.focus();
        await page.keyboard.press("Enter");
      } else if (width === 375) await menu.click();
      await expect(page.getByTestId("ward-reconciliation-line")).toHaveCount(0);
      // Both Menus open on the time (D-258); the tablet sheet (800) names it Board time beside Handover.
      if (width <= 1000) {
        const sheetId = width === 375 ? "ward-phone-menu" : "ward-rail-more-pages";
        const sheet = page.getByTestId(sheetId);
        if (width === 375) await expect(sheet).toBeVisible();
        else await expect(sheet.getByText("Board time", { exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByTestId(sheetId)).toHaveCount(0);
        await expect(menu).toBeFocused();
        await expect(page.getByTestId("ward-reconciliation-line")).toHaveCount(0);
      }
    });
  }

  /**
   * FAULT 1. The popup must be genuinely reachable, not merely present in the DOM. `.click()`
   * carries Playwright's own actionability checks (visible, stable, receives events, not covered
   * by another element) before it fires — exactly the property `elementFromPoint` measured as
   * broken in the audit, so a real click is the right instrument, and a click landing anywhere
   * other than the intended result would be an actionability timeout, not a silent false pass.
   *
   * The click is a real, unmodified left click on the actual `<a>` `next/link` renders (per
   * `ward-global-search.tsx`'s own doc comment, this control intercepts navigation only when a
   * test supplies `onNavigate`, which real usage — and this test — never does), so it proves the
   * FULL path: the row is visible, it is hittable, and the browser actually follows the link.
   * `expect(page).toHaveURL(...)` polls rather than trusting a fixed sleep, per this repo's
   * zero-retry Playwright policy.
   */
  test("the first search result is visible and clickable, and a click actually navigates to it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWardChrome(page);

    await searchInput(page).fill("Halloway");
    await expect(searchPopup(page)).toBeVisible();

    const firstResult = page.getByTestId("ward-global-search-result-person-PT-001");
    await expect(
      firstResult,
      "the first result must be genuinely visible, not merely present behind a clipped ancestor",
    ).toBeVisible();

    // A real, unmodified click — not a DOM presence check. If the popup is clipped by an
    // ancestor's scroll box (fault 1's exact shape), Playwright's actionability check fails this
    // click outright rather than silently succeeding against an unreachable element.
    await firstResult.click();
    await expect(page, "clicking the first visible result must navigate to that person's own record").toHaveURL(
      new RegExp(`${personPath("PT-001")}(?:$|[/?#])`),
      { timeout: 10_000 },
    );
  });

  /**
   * FAULT 2. Below ~1024px the old header's search control used to escape its own grid column and
   * physically cover the buttons beside it, so `elementFromPoint` at the centre of both resolved
   * to the search input rather than either button. A real `.click()` on each — followed by proof
   * of what that control is actually supposed to open — is the right instrument for the same
   * reason as fault 1: reachability, not presence, is the property that broke.
   *
   * Four widths, not one: 1280 and 1024 bracket the point the old search control's `flex-basis`
   * used to derive itself from the header's own width; 768 is the exact width the audit measured
   * the overlap at; 375 is the narrowest supported width, where the bar has wrapped onto a second
   * line and the drawer triggers sit on their own row entirely.
   *
   * ⚠️ **EACH PANEL IS CLOSED BEFORE THE NEXT IS OPENED, AND THAT IS NOT TIDINESS.** The three
   * drawers are `<Sheet>`s, which mark the rest of the page `inert` while open (see
   * `sheet-focus.ts`) — a click on the next trigger would then fail as an actionability timeout
   * for a reason that has nothing to do with the property under test. Escape is the shell's own
   * documented close (`ward-bar.tsx`'s Escape order), so closing this way exercises the real path
   * rather than reaching around it.
   *
   * Each width gets a fresh navigation so no panel state can leak into the next width's
   * assertions.
   */
  for (const width of [1280, 1024, 768, 375]) {
    test(`every control in the bar is clickable and opens its own panel at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoWardChrome(page);

      for (const [triggerId, panelId, label] of OPENERS.filter(([testId]) => phoneOpens(testId, width))) {
        const panel = page.getByTestId(panelId);

        await expect(panel, `${label} must start closed`).toHaveCount(0);
        await openFromBar(page, triggerId, width);
        await expect(
          panel,
          `${label} did not open after a real click on ${triggerId} at ${width}px — the control ` +
            "exists in the DOM but a real click could not reach it, or reached the wrong element",
        ).toBeVisible();

        await page.keyboard.press("Escape");
        await expect(panel, `${label} did not close on Escape at ${width}px`).toHaveCount(0);
      }
    });
  }

  /**
   * FAULT 3, on the new owner. Two properties, both about a control escaping the visible bar:
   *   - the RIGHTMOST control's bounding box must lie entirely inside the 375px viewport (not
   *     merely `toBeVisible()`, which is true for an element most of which is scrolled off-screen
   *     inside its own ancestor — exactly what was measured here on 2026-09-11: the Tools trigger
   *     at x=449 on a 375px screen);
   *   - the bar itself must carry no hidden horizontal overflow (`scrollWidth` no more than a
   *     rounding hair past `clientWidth`) — the root cause on both owners, and the reason the
   *     document's own scrollbar never appears to report it.
   *
   * ⚠️ **"RIGHTMOST", NOT "THE PRIMARY ACTION".** The old header always rendered a role-adaptive
   * action link and this test named it. `WardBar` renders a primary action only when its caller
   * resolves one and `layout.tsx` resolves none yet, so naming it here would make this test pass
   * by finding nothing. It is computed from the rendered boxes instead, which is the property the
   * audit actually measured and which survives whatever the last control turns out to be.
   */
  test("the bar's rightmost control stays fully on screen and the bar carries no hidden horizontal overflow at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await gotoWardChrome(page);

    const boxes: { label: string; x: number; right: number }[] = [];
    for (const [testId, , label] of barOpeners(375)) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box, `${label} has no measurable box at 375px`).not.toBeNull();
      boxes.push({ label, x: box!.x, right: box!.x + box!.width });
    }
    expect(boxes.length, "no bar controls were measured, so this test compared nothing").toBeGreaterThan(0);

    const rightmost = boxes.reduce((worst, candidate) => (candidate.right > worst.right ? candidate : worst));
    expect(rightmost.x, `${rightmost.label} starts left of the viewport`).toBeGreaterThanOrEqual(0);
    expect(
      rightmost.right,
      `${rightmost.label} extends to ${Math.round(rightmost.right)}px, past the 375px viewport`,
    ).toBeLessThanOrEqual(376);

    const overflow = await page.getByTestId("ward-bar").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(
      overflow.scrollWidth - overflow.clientWidth,
      `the bar's own scrollWidth (${overflow.scrollWidth}) exceeds its clientWidth ` +
        `(${overflow.clientWidth}) at 375px — content is hiding inside the bar's own scroll box ` +
        "rather than wrapping onto a new line or being visible",
    ).toBeLessThanOrEqual(2);
  });

  /**
   * PIN 4, generalised. The original named `ClinicalRail`'s `.phoneBar` (`position: fixed;
   * z-index: 30`) as the thing painting over the header's first control at phone width. No
   * `<ClinicalRail>` is mounted anywhere in `src/` any more, so the culprit is gone — but the
   * PROPERTY is about paint order, not about that one element, and a bar sitting under any fixed
   * sibling would be equally untappable.
   *
   * `elementFromPoint` at the first control's own centre is the direct instrument: it returns
   * whichever element the browser would actually deliver a real tap to at that point, which is
   * exactly the property a bounding-box-only check (which knows nothing about paint order or an
   * overlapping fixed sibling) cannot see.
   */
  test("the bar's first control is not painted over by anything at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await gotoWardChrome(page);

    const firstControl = page.getByTestId("ward-global-search");
    await expect(
      firstControl,
      "`ward-bar.tsx` renders the search control as the first INTERACTIVE thing in the row — if " +
        "this fails, the bar's own render order changed and this test's premise (which control " +
        "is 'first') needs updating with it, not weakening",
    ).toBeVisible();

    const hit = await firstControl.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const target = document.elementFromPoint(cx, cy);
      return {
        reachesControl: target !== null && (el === target || el.contains(target)),
        hitDescription: target ? `${target.tagName.toLowerCase()}.${Array.from(target.classList).join(".")}` : null,
        rect: { top: Math.round(rect.top), bottom: Math.round(rect.top + rect.height) },
      };
    });

    expect(
      hit.reachesControl,
      "a tap at the bar's first control's own centre resolves to " +
        `${hit.hitDescription} instead of the control itself (control spans y=${hit.rect.top}-` +
        `${hit.rect.bottom}) — something else is painted on top of it`,
    ).toBe(true);
  });

  /**
   * PIN 5. This repository's production tap-target floor is 48px, not the generic 44px WCAG
   * minimum (`AGENTS.md`'s own note on the `ui-smoke` flake that reintroducing 44px caused) — and
   * it is a FLOOR, asserted with `toBeGreaterThanOrEqual`, never an exact equality, so a
   * legitimately taller control never reddens this test.
   *
   * Three widths: 1440 (no wrapping), 768 (the audit's own overlap width), and 375 (narrowest
   * supported, where the bar has wrapped onto a second line).
   */
  for (const width of [1440, 768, 375]) {
    test(`every interactive control in the bar meets the 48px tap-target floor at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoWardChrome(page);

      const controls: ReadonlyArray<readonly [Locator, string]> = [
        [searchInput(page), "the global search input"],
        ...barOpeners(width).map(([testId, , label]) => [page.getByTestId(testId), label] as const),
      ];

      const failures: string[] = [];
      for (const [control, label] of controls) {
        await expect(control, `${label} is not visible at ${width}px`).toBeVisible();
        const box = await control.boundingBox();
        expect(box, `${label} has no measurable box at ${width}px`).not.toBeNull();
        // Phone (8 Oct 2026): the Service selector is the title's one-line scope, and its tap area
        // is an absolutely positioned ::before that reaches past the text. Measure that area.
        const reach = await control.evaluate((element) => {
          const before = getComputedStyle(element, "::before");
          if (before.position !== "absolute") return { x: 0, y: 0 };
          const outset = (value: string) => Math.max(0, -(Number.parseFloat(value) || 0));
          return {
            x: outset(before.left) + outset(before.right),
            y: outset(before.top) + outset(before.bottom),
          };
        });
        const smallerDimension = Math.min(box!.width + reach.x, box!.height + reach.y);
        if (smallerDimension < 48) {
          failures.push(`${label}: ${Math.round(box!.width)}x${Math.round(box!.height)}px`);
        }
      }

      expect(failures, `control(s) under the 48px production tap-target floor at ${width}px (width x height)`).toEqual(
        [],
      );
    });
  }
});

/**
 * ITEM 43 (build plan A1, owner answers 2026-09-17): the three "not wired" primary-action kinds
 * (`record-decision`, `contact-team`, `export-figures` — `ward-bar.tsx`'s archived D-16 comment) open their
 * own popover whose body reads exactly "Not wired in this prototype.".
 *
 * ⚠️ **RETARGETED, 11 Oct 2026 (device audit item 6, "keep the shell stable").** No route resolves
 * one of those kinds any more: Movements, a Movement and a Community team now carry New referral in
 * the header, as Statistics has since v10 (10 Oct 2026). The unwired popover is therefore no longer
 * reachable from the header on any route, and this browser suite cannot click it. `WardBar` no
 * longer draws it (SA-20, D-606). What stays here is the browser half: the CONTROL pins that no route resolves an unwired
 * kind (so re-routing one back reddens this file and the suite must visit it again), and the two
 * former routes are clicked for real to prove their header primary opens the live New referral
 * menu and that Escape closes it with focus back on the trigger.
 *
 * The community route uses `COMMUNITY_TEAM_PAGES[0]` — a REAL derived team, never a hand-typed
 * placeholder id that could stop matching `ward-nav.ts`'s `community/[teamId]` route.
 */
const UNWIRED_PRIMARY_KINDS: ReadonlySet<string> = new Set(["record-decision", "contact-team", "export-figures"]);
const FORMER_UNWIRED_ROUTES: ReadonlyArray<readonly [string, string, string]> = [
  ["/bedchart/movements", "Record a decision", "Movements"],
  [`/bedchart/community/${COMMUNITY_TEAM_PAGES[0]!.id}`, "Contact a team", "a community team"],
];

test.describe("@mockup Ward shell bar — item 43: the unwired primary action's popover", () => {
  test.describe.configure({ timeout: 90_000 });

  test("CONTROL: no route resolves an unwired primary kind, so the header shows none of them", () => {
    const unwired = WARD_PRIMARY_ACTIONS.filter((entry) => UNWIRED_PRIMARY_KINDS.has(entry.action.kind));
    expect(unwired.map((entry) => entry.route)).toEqual([]);
    for (const [route] of FORMER_UNWIRED_ROUTES) {
      expect(resolveWardPrimaryAction(route)?.kind, `${route} no longer resolves New referral`).toBe("new-referral");
    }
  });

  for (const [route, formerLabel, routeLabel] of FORMER_UNWIRED_ROUTES) {
    test(`on ${routeLabel}, the header primary is New, not "${formerLabel}", and its Referral opens the referral slide-out, which closes on Escape with focus returning to the button`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await gotoWardChrome(page, route);

      const trigger = page.getByTestId("ward-bar-primary-action");
      await expect(trigger, `the primary action is not visible on ${route}`).toBeVisible();
      // Triage and risk (7 Nov 2026): the primary reads New and offers Triage or Referral.
      await expect(trigger).toHaveText(/^\s*New\s*$/u);
      await expect(trigger).not.toHaveText(formerLabel);

      // UX audit (21 Oct 2026): the slide-out's own "Refer to" switch chooses where it goes.
      const sheet = page.getByTestId("ward-bar-referral-sheet");
      const referralRow = page.getByTestId("ward-new-referral");
      await expect(sheet, "the referral slide-out must start closed").toHaveCount(0);

      // A real click, not a DOM presence check: reachability is the property that matters. Retried
      // as one step, because a dev-server reload just after load can close the slide-out again.
      await expect(async () => {
        if (!(await sheet.isVisible())) {
          if (await referralRow.isVisible()) await referralRow.click();
          else await trigger.click();
        }
        await expect(sheet, "the referral slide-out did not open after New, then Referral").toBeVisible({
          timeout: 2_000,
        });
      }).toPass({ timeout: 20_000 });
      await expect(page.getByTestId("ward-bar-primary-panel")).toHaveCount(0);

      await page.keyboard.press("Escape");
      await expect(sheet, "the referral slide-out did not close on Escape").toHaveCount(0);
      await expect(trigger, "focus did not return to the trigger after Escape").toBeFocused();
    });
  }
});

// Offline Tools crash (22 Oct 2026): opening Tools for the first time with no connection threw the
// failed code fetch to the route error boundary, and the whole page became "Something went wrong".
// A4-07 (13 Nov 2026): the stand-in tries again by itself when the connection returns, so Tools
// opens without a press; Try again once online is covered in tests/ward-load-retry.dom.test.tsx.
test("@mockup Tools opened offline shows Try again, then opens by itself once back online", async ({
  page,
  context,
}) => {
  // No idle preloads, so the Tools code is first asked for when Tools opens, as on a slow phone.
  await page.addInitScript(() => {
    window.requestIdleCallback = () => 0;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoWardChrome(page);
  await context.setOffline(true);
  await page.getByTestId("ward-bar-tools-trigger").click();
  const tools = page.getByRole("dialog", { name: "Tools", exact: true });
  const retry = tools.getByTestId("ward-load-retry");
  await expect(retry).toContainText("Tools did not load");
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  const tryAgain = await retry.getByRole("button", { name: "Try again" }).boundingBox();
  expect(tryAgain?.height, "Try again is under the 44px tap floor").toBeGreaterThanOrEqual(44);
  await expect(page.getByTestId("ward-bar")).toBeVisible();

  // Try again while still offline keeps the line; once back online the sheet draws by itself.
  await retry.getByRole("button", { name: "Try again" }).click();
  await expect(retry).toContainText("Tools did not load");
  await context.setOffline(false);
  // UX review (D-270): with no search, Tools opens on Most used.
  await expect(tools.getByRole("heading", { name: /^Most used/u })).toBeVisible();
  await expect(retry).toHaveCount(0);
});

// The Tasks and Referrals drawers draw their own header, so their stand-in also carries Close.
test("@mockup the Tasks and Referrals drawers opened offline show Try again and Close", async ({ page, context }) => {
  await page.addInitScript(() => {
    window.requestIdleCallback = () => 0;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoWardChrome(page);
  await context.setOffline(true);

  // Triage and risk (7 Nov 2026): offline before the New menu has loaded, New opens the referral
  // slide-out directly; once loaded, Referral in the menu does.
  await page.getByTestId("ward-bar-primary-action").click();
  const referral = page.getByTestId("ward-bar-referral-sheet");
  const referralRow = page.getByTestId("ward-new-referral");
  await expect(referral.or(referralRow).first()).toBeVisible();
  if (await referralRow.isVisible()) await referralRow.click();
  await expect(referral.getByTestId("ward-load-retry")).toContainText("Referrals did not load");
  await referral.getByRole("button", { name: "Close" }).click();
  await expect(referral).toHaveCount(0);

  await page.getByTestId("ward-bar-tasks-trigger").click();
  const tasks = page.getByTestId("ward-bar-tasks-sheet");
  await expect(tasks.getByTestId("ward-load-retry")).toContainText("Alerts did not load");
  await expect(page.getByText("Something went wrong")).toHaveCount(0);

  // A4-07: back online, the drawer loads by itself (no Try again press to race).
  await context.setOffline(false);
  await expect(tasks.getByRole("button", { name: /^Close (tasks|alerts) panel$/u })).toBeVisible();
  await expect(tasks.getByTestId("ward-load-retry")).toHaveCount(0);
});

test("@mockup drawer workspace keeps All figures focus and every alert reachable on a short phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 568 });
  await gotoWardChrome(page);
  const bar = page.getByTestId("ward-bar");
  await expect(bar.getByTestId("ward-tools-service-now")).toHaveCount(0);
  await openFromBar(page, "ward-bar-tools-trigger", 390);
  const tools = page.getByRole("dialog", { name: "Tools" });
  // Simplification A5 (19 Oct 2026): Tools no longer repeats the headline figures; All figures stays.
  await expect(tools.getByTestId("ward-tools-service-now")).toHaveCount(0);
  const figures = tools.getByTestId("ward-tools-toggle-figures");
  await figures.click();
  // Josh, 6 Nov 2026: on a phone the tool opens as its own page; Escape goes back to the list first.
  const toolPage = tools.getByTestId("ward-tools-page");
  await expect(toolPage).toHaveAttribute("aria-label", "Statistics");
  await expect(toolPage).toBeFocused();
  await expect(tools.getByTestId("ward-stats-drawer-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toolPage).toHaveCount(0);
  await expect(figures).toBeFocused();
  await page.keyboard.press("Escape");
  // Josh, 13 Dec 2026 (FLOW-23, D-436): Tools opens from its row in the bar's Menu, which closes as
  // the drawer opens, so focus returns to the bar's Menu button.
  await expect(page.getByTestId(PHONE_MENU[0])).toBeFocused();

  // One Alerts queue (D-61): the bed coordinator's dock carries Alerts (Q177), which opens the Alerts
  // drawer on a phone as on the desktop (Josh, 4 Nov 2026), and the drawer's Open Alerts goes on to
  // the screen. Every queue row there must still be reachable on a short phone.
  await page.getByTestId("ward-phone-menu-tasks").click();
  const drawer = page.getByRole("dialog", { name: "Alerts" });
  await expect(drawer).toBeVisible();
  await drawer.getByTestId("ward-tasks-open-alerts").click();
  await expect(page).toHaveURL(/\/bedchart\/alerts(?:[?#]|$)/u);
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the queue is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
  const rows = page.locator("[data-alert-id]:not([data-snoozed])");
  await expect(rows.first()).toBeVisible();
  const lastRow = rows.last();
  await lastRow.scrollIntoViewIfNeeded();
  await expect(lastRow).toBeInViewport();
  const open = lastRow.getByTestId("ward-alerts-open");
  await expect(open).toBeInViewport();
  // The row still works there: its open control brings up that alert's sheet.
  const title = (await open.innerText()).trim();
  await open.click();
  await expect(page.getByRole("dialog").filter({ hasText: title })).toBeVisible();
});

test("@mockup compact Referrals opens from New and retains a draft across sections", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 568 });
  await gotoWardChrome(page, "/bedchart/waiting");
  // Navigation tidy (D-359): Tools on a phone no longer repeats New referral; the New sheet starts it.
  const newTrigger = page.getByTestId("ward-phone-create");
  await newTrigger.click();
  await page.getByTestId("ward-phone-create-sheet").getByTestId("ward-phone-create-referral").click();
  const referral = page.getByRole("dialog", { name: "New referral", exact: true });
  await expect(page.getByRole("dialog")).toHaveCount(1);
  const sections = referral.getByRole("group", { name: "Referral sections" });
  // v10 phone (11 Oct 2026): each step opens as a sheet over the step list; closing it returns to
  // the list, where the next step is chosen. The draft must survive the round trip.
  const closeStep = referral.getByRole("button", { name: "Close step", exact: true });
  // U62 (30 Nov 2026): the phone sheet opens on step 1, so close it to reach the step list.
  await closeStep.click();
  await sections.getByRole("button", { name: "Referral", exact: true }).click();
  await referral.locator("#refDocInput").fill("Synthetic draft clinician");
  await closeStep.click();
  await sections.getByRole("button", { name: "Wards", exact: true }).click();
  await expect(referral.getByRole("list", { name: "Destinations" })).toBeVisible();
  await closeStep.click();
  await sections.getByRole("button", { name: "Referral", exact: true }).click();
  await expect(referral.locator("#refDocInput")).toHaveValue("Synthetic draft clinician");
  await closeStep.click();
  await sections.getByRole("button", { name: "Wards", exact: true }).click();
  await page.keyboard.press("/");
  await expect(sections.getByRole("button", { name: "Patient", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(referral.getByRole("combobox", { name: "Find a patient" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(referral).toBeVisible();
  // The typed reason makes this an unsent draft, so Escape asks before discarding it (8 Oct 2026)
  // rather than closing straight away. Discard then closes the slide-out.
  await page.keyboard.press("Escape");
  // RF6 (3 Nov 2026): the close pop-up asks one question.
  const guard = page.getByRole("alertdialog", { name: "Keep this referral as a draft?" });
  await expect(guard).toBeVisible();
  await expect(referral).toBeVisible();
  await guard.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(referral).toHaveCount(0);
  await expect(newTrigger).toBeFocused();
});
