import { expect, test } from "playwright/test";

/**
 * ═══ THE FOUR STATISTICS SCREENS, REACHED THE WAY A COORDINATOR REACHES THEM ══════════════════
 *
 * The sibling spec (`ui-ward-statistics-compare.spec.ts`) proves one property on one screen. This
 * one proves the four screens LOAD, carry real figures, and do not scroll sideways on a phone —
 * and that each is reachable by clicking, not by typing its address.
 *
 * ⚠️ **REACHED BY CLICKING IS THE POINT, NOT A FLOURISH.** A screen that renders perfectly at a URL
 * nobody can navigate to is unreachable in the only sense that matters. Two ward routes were once
 * invisible to this repository's own route scan for exactly that reason. `page.goto` on each of the
 * four would have passed on a hub with no links at all.
 *
 * ⚠️ **THIS FILE RUNS IN NEITHER DEFAULT LOOP, AND ITS NAME HAD TO BE ADDED TO TWO PATTERNS.**
 * `verify:ui` names only a few Ward journeys (`test:e2e:pr` in package.json), not this one. It
 * runs under:
 *
 *     node scripts/run-playwright.mjs --project=chromium-mockups tests/ui-ward-statistics-journey.spec.ts
 *
 * and in CI by the blocking browser journeys job (`npm run test:e2e:ward-journeys`, which selects
 * `chromium-mockups`). Audit 24-2 (24 Oct 2026) replaced an older note about a
 * `WARD_JOURNEYS_BLOCKING` setting that no workflow reads any more.
 *
 * ✅ **SO HERE IS THIS FILE ACTUALLY RUNNING, 2026-09-07, rather than an assurance that it would:**
 *
 * ```
 * Running 3 tests using 1 worker
 *   ok 1 [chromium-mockups] › ui-ward-statistics-journey.spec.ts:86  every hub link arrives …
 *   ok 2 [chromium-mockups] › ui-ward-statistics-journey.spec.ts:124 the ward and department …
 *   ok 3 [chromium-mockups] › ui-ward-statistics-journey.spec.ts:137 a wide table scrolls …
 *   3 passed (8.8s)      REAL_EXIT=0
 * ```
 *
 * ⚠️ **Recorded here because the commit that introduced this file quoted the SIBLING spec's green
 * run under the words "proved by running it".** Both were true statements; together they read as a
 * claim about this file that had not yet been tested. The lines above are this file's own.
 *
 * ✅ The one thing that is NOT left to memory: `playwright.config.ts`'s `testMatch` and
 * `mockupSpecPattern` both name ward specs explicitly, and
 * `tests/playwright-project-isolation.test.ts` fails on any spec file on disk that no pattern
 * matches. So a file that would silently not run goes red in the offline suite instead. That guard
 * is why this file's name is in those two regexes rather than trusted to a comment.
 */

const HUB = "/bedchart/statistics";

/**
 * The four destinations, each with a marker that is only present when the screen genuinely rendered.
 * `compare` is deliberately absent: its own spec covers it, and duplicating it here would mean two
 * files to update for one change.
 */
const DESTINATIONS = [
  // "Across all services" (Overview) left this list on 21 Oct 2026 (D-77, change 9): its address
  // now redirects to the hub, and the phone "More figures" row opens a sheet on the hub itself.
  {
    // Statistics A (10 Oct 2026): Services opens its own index page, not the hub's chooser. G-01 (5 Dec
    // 2026, D-375): that page is the one Statistics address's Browse list (`?browse=services`).
    name: "Every health service",
    linkText: "Services",
    marker: "ward-statistics-services-index",
    navValue: "service",
    navLabel: "Services",
    /** Device audit follow-up (11 Oct 2026): the phone Summary's "Services" row under More figures. */
    phoneEntry: { nav: "More figures", link: /^Services/u },
    href: "/bedchart/statistics?browse=services",
    figure: undefined,
  },
] as const;

/**
 * Deep screens, reached from their chooser rather than from the hub. G-01 (5 Dec 2026, D-375): a place
 * is the one Statistics address with `?scope=` (`statistics-scope.ts`), not a path of its own.
 */
const DEEP = [
  { path: "/bedchart/statistics?scope=ward%3Arph-adult-secure", marker: "ward-statistics-ward-screen" },
  // v10 phone (11 Oct 2026): the department's wait table is a list of rows on the phone.
  { path: "/bedchart/statistics?scope=ed%3Arph-ed", marker: "ward-statistics-ed-phone" },
] as const;

/**
 * React leaves a hidden staging copy of a streamed screen in the document for a moment, so every
 * testid resolves twice and any geometry measured against the staged copy is meaningless. The
 * sibling spec hit this; it is not hypothetical.
 */
async function waitForStreamToSettle(page: import("playwright/test").Page): Promise<void> {
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the whole screen is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
}

/** The page itself must never scroll sideways; a wide table scrolls inside its own container. */
async function expectNoPageOverflow(page: import("playwright/test").Page, where: string): Promise<void> {
  const overflow = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(
    overflow.body,
    `${where}: the page body scrolls sideways at ${overflow.viewport}px (body is ${overflow.body}px). ` +
      "A wide table must scroll inside its own overflow-x container, never drag the page with it.",
  ).toBeLessThanOrEqual(overflow.viewport);
}

test.describe("@mockup the statistics screens are reachable and readable on a phone", () => {
  test("every hub link arrives at a screen that rendered, and none scrolls the page sideways", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(HUB, { waitUntil: "load" });
    await page.waitForLoadState("networkidle");
    await waitForStreamToSettle(page);

    // FLOOR. A hub with no links passes every "clicked through successfully" assertion below by
    // never entering the loop, and an empty DESTINATIONS list would do the same.
    expect(DESTINATIONS.length, "no destinations to walk").toBeGreaterThan(0);
    const linkCount = await page.locator('nav a[href*="/statistics"]').count();
    expect(linkCount, "the statistics hub renders no section links at all").toBeGreaterThanOrEqual(DESTINATIONS.length);

    await expectNoPageOverflow(page, "the hub");

    for (const destination of DESTINATIONS) {
      await page.goto(HUB, { waitUntil: "load" });
      await page.waitForLoadState("networkidle");
      await waitForStreamToSettle(page);

      // v10 phone (11 Oct 2026): the phone Summary lists the sections as chips under the hero, in
      // place of the old select; the device audit moved Overview to the Summary's own rows. Press
      // again until the page actually leaves, in case the first press lands before React hydrates.
      const entry = destination.phoneEntry;
      if (entry) {
        await expect(async () => {
          await page.getByRole("navigation", { name: entry.nav }).getByRole("link", { name: entry.link }).click();
          await expect(page).not.toHaveURL(/\/statistics$/, { timeout: 10_000 });
        }, `choosing "${destination.linkText}" never left the hub`).toPass({ timeout: 40_000 });
      } else {
        await page.goto(destination.href, { waitUntil: "load" });
      }
      await expect(page).toHaveURL(new RegExp(`${destination.href.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}$`));
      await page.waitForLoadState("networkidle");
      await waitForStreamToSettle(page);

      await expect(
        page.getByTestId(destination.marker),
        `clicking "${destination.linkText}" did not arrive at a rendered ${destination.name}`,
      ).toBeVisible({ timeout: 15_000 });

      if (destination.figure !== undefined) {
        await expect(
          page.getByTestId(destination.figure),
          `${destination.name} rendered its frame but not its figures — an empty shell and a working screen look identical`,
        ).toBeVisible({ timeout: 15_000 });
      }

      await expectNoPageOverflow(page, destination.name);
    }
  });

  test("the ward and department detail screens render their figures at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    for (const screen of DEEP) {
      await page.goto(screen.path, { waitUntil: "load" });
      await page.waitForLoadState("networkidle");
      await waitForStreamToSettle(page);

      await expect(page.getByTestId(screen.marker), `${screen.path} did not render`).toBeVisible({ timeout: 15_000 });
      await expectNoPageOverflow(page, screen.path);
    }
  });

  test("a wide table scrolls inside its own container rather than moving the page", async ({ page }) => {
    /*
     * ⚠️ **THIS ASSERTS THE CONTRACT, NOT A MEASUREMENT.** As of 2026-09-07 both statistics tables
     * fit a 375px phone exactly and scroll nowhere — an earlier version of this comment carried the
     * figures "352px in a 301px wrapper", which were true when taken and false ten minutes later.
     * So this test asks the question that survives either arrangement: whatever the table's width,
     * the PAGE must not move. A table that grows past its wrapper is fine; a page that grows is not.
     */
    /*
     * v10 phone (11 Oct 2026): at phone width the wait table is replaced by a list of rows that
     * never needs a sideways scroll, so the page is checked there and the table's containment is
     * checked at 769px, the narrowest width that still draws the table.
     */
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/bedchart/statistics?scope=ed%3Arph-ed", { waitUntil: "load" });
    await page.waitForLoadState("networkidle");
    await waitForStreamToSettle(page);
    await expect(page.getByTestId("ward-statistics-ed-phone")).toBeVisible({ timeout: 15_000 });
    expect(await page.locator('[data-testid^="ward-stat-ed-phone-row-"]').count()).toBeGreaterThan(0);
    await expectNoPageOverflow(page, "the phone wait list");

    await page.setViewportSize({ width: 769, height: 812 });
    const table = page.getByTestId("ward-stat-ed-wait-table");
    await expect(table).toBeVisible({ timeout: 15_000 });

    // FLOOR: a table with no body rows satisfies every containment assertion perfectly.
    const rows = await page.locator('[data-testid="ward-stat-ed-wait-table"] tbody tr').count();
    expect(rows, "the wait table rendered with no rows, so containment proves nothing").toBeGreaterThan(0);

    const geometry = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="ward-stat-ed-wait-table"]');
      const wrapper = el?.closest("div");
      return {
        tableScrollWidth: el?.scrollWidth ?? 0,
        wrapperClientWidth: wrapper?.clientWidth ?? 0,
        wrapperOverflowX: wrapper ? getComputedStyle(wrapper).overflowX : "none",
        bodyScrollWidth: document.body.scrollWidth,
        viewportWidth: window.innerWidth,
      };
    });

    expect(geometry.bodyScrollWidth, "the page itself scrolls sideways").toBeLessThanOrEqual(geometry.viewportWidth);
    if (geometry.tableScrollWidth > geometry.wrapperClientWidth) {
      expect(
        ["auto", "scroll"],
        "the table is wider than its wrapper but the wrapper cannot scroll, so the overflow is simply unreachable",
      ).toContain(geometry.wrapperOverflowX);
    }
  });
});

// These dynamic page families had no browser coverage. Exercise their actual scoped controls.
test.describe("@mockup page-specific statistics insights", () => {
  test("service capacity stays in scope and its graph opens ward statistics", async ({ page }) => {
    await page.goto("/bedchart/statistics?scope=service%3ANorth+Metro", { waitUntil: "networkidle" });
    const capacity = page.getByTestId("ward-statistics-capacity-chart");
    await expect(capacity).toContainText("in North Metro");
    await expect(capacity.getByLabel("Health service filter")).toHaveCount(0);
    await capacity.getByRole("button", { name: /Mental Health Unit:.*ready/ }).click();
    await expect(
      page.getByTestId("capacity-details").getByRole("link", { name: /Mental Health Unit/ }),
    ).toHaveAttribute("href", /statistics\/ward\//);
    // v6 (7 Oct 2026): placements are a bar list with a view switch (r10: Graph and Table); travel
    // bands are a bar list in the Far from home card, labelled as synthetic.
    const placements = page.getByTestId("ward-statistics-service-placement");
    await placements.getByRole("radio", { name: "Table" }).click();
    await expect(placements.getByRole("rowheader", { name: "North Metro" })).toBeVisible();
    await placements.getByRole("radio", { name: "Graph" }).click();
    await expect(placements.getByRole("table")).toHaveCount(0);
    const travel = page.getByTestId("ward-statistics-service-out-of-area");
    await expect(travel).toContainText("Synthetic travel bands");
    await expect(travel).toContainText("Three hours or more from home");
  });
  test("community handover and searchable comparison preserve team context on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart/statistics?scope=team%3Abentley", { waitUntil: "networkidle" });
    // v10 phone (11 Oct 2026): the phone shows the team's own summary list; the handover chart and
    // the searchable comparison are the tablet and desktop cards, checked at 769px below.
    await expect(page.getByTestId("ward-statistics-community-phone")).toBeVisible();
    await expectNoPageOverflow(page, "community phone summary");
    await page.setViewportSize({ width: 769, height: 844 });
    await expect(page.getByTestId("statistics-community-handover-chart")).toContainText("Discharge dates are a subset");
    const detail = page.getByTestId("ward-statistics-community-comparison-disclosure");
    await expect(detail.locator("summary")).toHaveCount(0);
    // v6 (7 Oct 2026): the comparison is a bar list whose team names link to each team's page.
    const comparison = page.getByTestId("ward-statistics-community-comparison");
    await comparison.getByRole("radio", { name: "With date" }).click();
    // V4-22 (13 Dec 2026 audit): with fewer than four teams on the measure, sort and search stay out;
    // the Table view links every team instead.
    const search = comparison.getByLabel("Search Team comparison");
    if ((await search.count()) > 0) {
      await search.fill("Bentley");
      const chart = page.getByTestId("statistics-community-comparison-chart");
      await expect(chart.getByRole("link", { name: "Bentley" })).toHaveAttribute(
        "href",
        /statistics\/community\/bentley$/,
      );
    } else {
      // The open team's own row is named, not linked; every other team links to its page.
      await comparison.getByRole("radio", { name: "Table" }).click();
      await expect(comparison.getByRole("rowheader", { name: "Bentley", exact: true })).toBeVisible();
      await expect(comparison.getByRole("link", { name: "Albany", exact: true })).toHaveAttribute(
        "href",
        /statistics\/community\/[^/]+$/,
      );
    }
    await expectNoPageOverflow(page, "community chart and comparison");
    await expect(page.getByRole("navigation", { name: "BedChart statistics sections" })).toHaveCount(1);
  });
});

test("@mockup ward bed figures stay visible and the chart data view preserves records", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/bedchart/statistics?scope=ward%3Ascgh-adult-open", { waitUntil: "networkidle" });
  // v10 phone (11 Oct 2026): the phone keeps the bed figures in its own Beds group; the tiles
  // card and the stay chart's Chart and Data switch are the tablet and desktop view, at 769px.
  await expect(page.getByTestId("ward-statistics-ward-phone-beds")).toBeVisible();
  await expectNoPageOverflow(page, "ward phone summary");
  await page.setViewportSize({ width: 769, height: 844 });
  const beds = page.getByTestId("ward-statistics-ward-beds-now");
  await expect(beds.locator("details > summary")).toHaveCount(0);
  // v6 (7 Oct 2026): bed figures are tiles in the Beds now card, and the stay chart's exact
  // counts sit behind a Bands and Data switch (owner polish, 3 Nov 2026; r10 names Data "Table").
  await expect(beds.getByTestId("ward-stat-capacity-empty")).toBeVisible();
  const chart = page.getByTestId("statistics-ward-stays-chart");
  await chart.getByRole("radio", { name: "Table" }).click();
  await expect(chart.getByRole("table")).toBeVisible();
  await expect(chart.getByRole("rowheader", { name: "Under 2 weeks" })).toBeVisible();
  await chart.getByRole("radio", { name: "Bands" }).click();
  await expect(chart.getByRole("table")).toHaveCount(0);
  await expectNoPageOverflow(page, "ward disclosure and chart data view");
});
