import { expect, test, type Page } from "playwright/test";

import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";
import { movementPath } from "./helpers/ward-record-url";

const routes = [
  ["ED overview", "/ed"],
  ["ED workspace", "/ed/rph-ed"],
  ["Movement workspace", `/movements/${encodeRecordAddress("WF-001")}`],
  ["On-call directory", "/on-call"],
  ["Referral intake", "/referrals/new"],
  ["Ward statistics", "/statistics/ward/rph-adult-secure"],
  ["Service statistics", "/statistics/service/East%20Metro"],
] as const;

// Phone (48rem and under) scrolls the work column, not the window, so iOS Safari's toolbar never
// collapses under the fixed dock (12 Oct 2026). These read and move that column.
async function scrollColumn(page: Page, top: number) {
  await page.evaluate((y) => {
    document.querySelector<HTMLElement>("[data-wf-scroller]")!.scrollTop = y;
  }, top);
}

function columnScrollTop(page: Page) {
  return page.evaluate(() => document.querySelector<HTMLElement>("[data-wf-scroller]")!.scrollTop);
}

async function assertKeyboardTableScroll(page: Page) {
  const regions = page.getByRole("region", { name: /scrollable table/ });
  for (const region of await regions.all()) {
    if (!(await region.evaluate((element) => element.scrollWidth > element.clientWidth + 1))) continue;
    await expect(region).toHaveAttribute("tabindex", "0");
    await region.focus();
    await expect(region).toBeFocused();
    await region.press("ArrowRight");
    await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    const position = await region.boundingBox();
    expect(position).not.toBeNull();
    expect(position!.x + position!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  }
}

test.describe("@mockup Ward phone scrolling", () => {
  test.use({ colorScheme: "light", hasTouch: true });

  for (const width of [320, 390]) {
    test(`phone referral shows the full all-declined status at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/bedchart/referrals");

      const status = page.getByTestId(/^ward-referral-board-card-all-declined-/).first();
      await expect(status).toBeVisible();
      await expect(status).toHaveText(/^(All \d+ asked wards|The asked ward) declined$/);
      await page.evaluate(() => document.fonts.ready);

      // The words were present in the DOM even when the route painted an ellipsis.
      await expect
        .poll(() =>
          status.evaluate((label) => {
            const route = label.parentElement!;
            const bounds = route.getBoundingClientRect();
            const words = document.createRange();
            words.selectNodeContents(label);
            return [...words.getClientRects()].every(
              (rect) => rect.right <= bounds.right + 1 && rect.bottom <= bounds.bottom + 1,
            );
          }),
        )
        .toBe(true);
    });
  }

  test("manual Reduce motion includes the portaled phone menu and preserves normal and OS motion choices", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.setItem("ward-flow-reduced-motion", "true"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "");
    const trigger = page.getByTestId("ward-bar-phone-menu");
    await trigger.click();
    const menu = page.getByTestId("ward-phone-menu");
    await expect(menu).toBeVisible();
    expect(await menu.evaluate((element) => !!element.closest("[data-overlay-layer]"))).toBe(true);
    await expect.poll(() => menu.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
    expect(await menu.evaluate((element) => getComputedStyle(element).transitionDuration)).toBe("0s");
    await page.keyboard.press("Escape");
    await expect(menu).not.toBeVisible();
    await expect(trigger).toBeFocused();

    await page.evaluate(() => localStorage.setItem("ward-flow-reduced-motion", "false"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveAttribute("data-reduced-motion");
    await trigger.click();
    await expect(menu).toBeVisible();
    expect(await menu.evaluate((element) => getComputedStyle(element).animationName)).not.toBe("none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => menu.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
    await page.keyboard.press("Escape");
    await expect(menu).not.toBeVisible();
  });

  test("phone header keeps its layout height while scrolling with motion enabled", async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
    const bar = page.getByTestId("ward-bar");
    await expect(page.getByTestId("ward-bar-phone-menu")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await scrollColumn(page, 0);
    await expect(bar).not.toHaveAttribute("data-scrolled", "true");
    const restingHeight = await bar.evaluate((element) => element.getBoundingClientRect().height);

    await scrollColumn(page, 200);
    await expect(bar).toHaveAttribute("data-scrolled", "true");
    // Wait for every frame of the actual transition; a reduced-motion run hid this reflow.
    const heights = await bar.evaluate(async (element) => {
      const samples: number[] = [];
      const end = performance.now() + 350;
      while (performance.now() < end) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        samples.push(element.getBoundingClientRect().height);
      }
      return samples;
    });
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(0.5);
    expect(heights.at(-1)).toBeCloseTo(restingHeight, 0);
    await expect.poll(() => bar.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);

    // Small scroll reversals must not repeatedly swap the scope and live count.
    await scrollColumn(page, 7);
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await expect(bar).toHaveAttribute("data-scrolled", "true");
    await scrollColumn(page, 0);
    await expect(bar).not.toHaveAttribute("data-scrolled", "true");
    // The window itself never scrolls on phone.
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test("phone menu fills the available bottom edge and restores scrolling after viewport changes", async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("ward-bar-phone-menu")).toBeVisible();
    await page.waitForLoadState("networkidle");
    const bar = page.getByTestId("ward-bar");
    await scrollColumn(page, 200);
    await expect(bar).toHaveAttribute("data-scrolled", "true");
    await expect.poll(() => bar.evaluate((element) => element.getBoundingClientRect().top)).toBe(0);
    const before = await columnScrollTop(page);
    // A real touch at the visible button centre avoids Playwright scrolling the sticky bar's
    // ancestors before clicking, which changes the scroll position this assertion measures.
    const trigger = await page.getByTestId("ward-bar-phone-menu").boundingBox();
    expect(trigger).not.toBeNull();
    await page.touchscreen.tap(trigger!.x + trigger!.width / 2, trigger!.y + trigger!.height / 2);
    const menu = page.getByTestId("ward-phone-menu");
    await expect(menu).toBeVisible();
    for (const height of [664, 844, 520, 844]) {
      await page.setViewportSize({ width: 390, height });
      await expect
        .poll(() => menu.evaluate((element) => Math.abs(element.getBoundingClientRect().bottom - innerHeight)))
        .toBeLessThanOrEqual(1);
      await expect(page.getByTestId("ward-phone-dock")).toBeInViewport();
    }
    await menu.getByRole("button", { name: /close/i }).click();
    await expect(menu).not.toBeVisible();
    await expect.poll(() => columnScrollTop(page)).toBeCloseTo(before, 0);
    if (isMobile) {
      // Mobile WebKit has no mouse wheel (tablet-webkit nightly, A6-F04). Check the column is
      // scrollable again, not locked by the closed menu, then move it the way a swipe would.
      await expect
        .poll(() =>
          page.evaluate(() => getComputedStyle(document.querySelector<HTMLElement>("[data-wf-scroller]")!).overflowY),
        )
        .toMatch(/^(?:auto|scroll)$/u);
      await scrollColumn(page, before + 100);
    } else {
      await page.mouse.move(190, 400);
      await page.mouse.wheel(0, 100);
    }
    await expect.poll(() => columnScrollTop(page)).toBeGreaterThan(before);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test("short phone pages fill taller viewports and navigation returns to the top", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("ward-bar-phone-menu")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await scrollColumn(page, 200);
    await expect
      .poll(() => page.getByTestId("ward-bar").evaluate((element) => element.getBoundingClientRect().top))
      .toBe(0);
    const trigger = await page.getByTestId("ward-bar-phone-menu").boundingBox();
    expect(trigger).not.toBeNull();
    await page.touchscreen.tap(trigger!.x + trigger!.width / 2, trigger!.y + trigger!.height / 2);
    await expect.poll(() => columnScrollTop(page)).toBeGreaterThan(0);
    // r10: the menu has no search box; its own On-call row (Reports and reference) is tapped directly.
    await page.getByTestId("ward-phone-menu").getByRole("link", { name: "On-call", exact: true }).click();
    await expect(page).toHaveURL(/\/on-call$/);
    await expect.poll(() => columnScrollTop(page)).toBe(0);
    for (const height of [664, 1100]) {
      await page.setViewportSize({ width: 390, height });
      await expect
        .poll(() =>
          page
            .locator("[data-wf-scroller]")
            .evaluate((element) => element.getBoundingClientRect().bottom - innerHeight),
        )
        .toBeGreaterThanOrEqual(-1);
    }
  });
});

test.describe("@mockup Ward responsive containment", () => {
  test.use({ colorScheme: "light" });
  for (const [label, route] of routes) {
    test(`${label} fits phone and tablet without concealing its local scrolling regions`, async ({
      page,
      browser,
    }, testInfo) => {
      // CI serves a built application. The explicit local proof also permits first-route dev
      // compilation without classifying compilation time as a layout failure.
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/bedchart${route}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      // The server renders the wide layout and the phone layout replaces it on hydration (v10), so
      // measure after the page has settled rather than a table that is about to be swapped out.
      await page.waitForLoadState("networkidle");

      const geometry: { viewport: number; document: number }[] = [];
      for (const width of [320, 390, 743]) {
        await page.setViewportSize({ width, height: 844 });
        // These widths use ServicePhone. Network idle can precede its hydration swap;
        // wait for the actual tree before enumerating its scrollable table regions.
        if (route === "/statistics/service/East%20Metro") {
          await expect(page.getByTestId("ward-statistics-service-phone")).toBeVisible();
        }
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
          .toBeLessThanOrEqual(1);
        await assertKeyboardTableScroll(page);
        geometry.push(
          await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth })),
        );
      }

      if (route === "/statistics/service/East%20Metro") {
        await expect(page.getByTestId("ward-statistics-service-identity")).toContainText("Royal Perth Hospital");
      }

      // One phone evidence image per affected route, kept with the test result, never committed.
      await page.setViewportSize({ width: 390, height: 844 });
      const screenshot = testInfo.outputPath("phone-layout.png");
      await page.screenshot({ path: screenshot });
      await testInfo.attach("phone-layout", { path: screenshot, contentType: "image/png" });
      await testInfo.attach("viewport-evidence", {
        body: JSON.stringify({ route, geometry, browserVersion: browser.version(), colourScheme: "light" }),
        contentType: "application/json",
      });

      // Check the remaining service fix in dark appearance once, without repeating the
      // superseded phone-design screenshot matrix.
      if (route === "/statistics/service/East%20Metro") {
        await page.emulateMedia({ colorScheme: "dark" });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
          .toBeLessThanOrEqual(1);
        const darkScreenshot = testInfo.outputPath("phone-layout-dark.png");
        await page.screenshot({ path: darkScreenshot });
        await testInfo.attach("phone-layout-dark", { path: darkScreenshot, contentType: "image/png" });
      }
    });
  }
});

// The "@mockup approved overdue queue treatment" case went with Home's Flow list: r10 (simplification
// area 2 item 1) folded Flow into Waiting, so no Home queue row carries the overdue tint to measure.

test("@mockup movement status stays inside phone, tablet and desktop viewports", async ({ page }) => {
  test.setTimeout(120_000);
  // D-39: an old raw-id link still works. It is sent on to the coded address, which shows no number.
  await page.goto("/bedchart/movements/WF-001", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(new RegExp(`${movementPath("WF-001")}$`, "u"));
  await expect(page).not.toHaveURL(/WF-001/u);
  // While the page streams in, React can hold a second, hidden copy in a <div hidden> until it
  // swaps it in, so check only the copy on screen.
  // K10 (friction challenge, D-373): the badge shows the stage name only, without "Stage n / 7".
  // L18 (word list): the first stage reads "Referred".
  await expect(page.getByTestId("ward-patient-live-status").filter({ visible: true })).toContainText("Referred");
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1);
  }
});

test.describe("@mockup Ward scroll geometry", () => {
  async function expectFindPeople(page: Page) {
    await expect(page).toHaveURL(/\/bedchart\/hub$/u);
    await expect(page.getByTestId("ward-patient-search")).toBeVisible();
  }

  async function openFindPeople(page: Page) {
    // Start at the canonical People tab. The old Search address replaces itself after hydration.
    await page.goto("/bedchart/hub", { waitUntil: "domcontentloaded" });
    await expectFindPeople(page);
  }

  test.use({ colorScheme: "light", contextOptions: { reducedMotion: "no-preference" } });

  // Movements redesign (1 Nov 2026): on a wide screen the worklist and Transport now stack at full
  // width and the page scrolls as one, so the transport feed no longer scrolls inside its card.
  // Josh's Movements audit item 8 (9 Nov 2026) moved Transport now above the worklist, so at the
  // page end the panel is above the viewport; the bottom-edge check still holds and the inner-scroll
  // check is the one that matters.
  test("the Movements side panel ends on screen at the end of the page, with no inner scroll", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/bedchart/movements", { waitUntil: "networkidle" });
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", /ink|light/);
    // Item 77 (Josh, 19 Dec 2026): the side card is Shape of the day alone.
    const panel = page.getByRole("region", { name: "Shape of the day" });
    for (const width of [1361, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const column = document.querySelector<HTMLElement>("[data-wf-scroller]")!;
            column.scrollTop = column.scrollHeight;
            return column.scrollTop;
          }),
        )
        .toBeGreaterThan(0);
      await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", "light");
      const box = await panel.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(844);
      // The transport feed left this card with item 77, so the card itself must not scroll inside.
      await expect
        .poll(() => panel.evaluate((element) => element.scrollHeight - element.clientHeight))
        .toBeLessThanOrEqual(1);
    }
  });

  test("statistics deep links reserve the header once, with a small section gap", async ({ page }) => {
    test.setTimeout(120_000);
    for (const width of [820, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/bedchart/statistics#journey-stages", { waitUntil: "networkidle" });
      await expect(page.getByTestId("ward-statistics-journey-view")).toBeVisible();
      await expect
        .poll(() =>
          page.locator("#journey-stages").evaluate((element) => {
            const header = document.querySelector('[data-testid="ward-bar"]')!.getBoundingClientRect();
            return Math.round(element.getBoundingClientRect().top - header.bottom);
          }),
        )
        .toBe(16);
    }
  });

  test("Handover presentation selection leaves the background scroll positions unchanged", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 });
    await page.goto("/bedchart/handover", { waitUntil: "networkidle" });
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", /ink|light/);
    // Audit four item 6 (r10): the one-item More menu became the toolbar's own "Open on TV" button.
    // It reads "Close TV view", pressed, once presentation mode is on: the page's record of the mode.
    await page.getByTestId("ward-handover-open-tv").click();
    const exit = page.getByRole("button", { name: "Close TV view", exact: true });
    await expect(exit).toBeVisible();
    await expect(exit).toHaveAttribute("aria-pressed", "true");
    const position = () =>
      page.evaluate(() => ({
        page: document.querySelector<HTMLElement>("[data-wf-scroller]")!.scrollTop,
        table: document.querySelector<HTMLElement>('[aria-label="Handover patients"]')!.scrollTop,
      }));
    await page.evaluate(() => {
      document.querySelector<HTMLElement>("[data-wf-scroller]")!.scrollTop = 320;
      document.querySelector<HTMLElement>('[aria-label="Handover patients"]')!.scrollTop = 400;
    });
    const before = await position();
    await page.keyboard.press("j");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByTestId("ward-handover-flow-panel")).toBeVisible();
    expect(await position()).toEqual(before);
  });

  test("the shared header stays pinned with stable height on phone, tablet and desktop", async ({ page }) => {
    test.setTimeout(120_000);
    await openFindPeople(page);
    await page.waitForLoadState("networkidle");
    const bar = page.getByTestId("ward-bar");
    const column = page.locator("[data-wf-scroller]");
    for (const width of [390, 820, 1000, 1440]) {
      const phone = width <= 743;
      const tablet = !phone && width <= 1000;
      await page.setViewportSize({ width, height: 844 });
      // Tablet and desktop share a header height. Wait for the scroll owner to switch as well.
      await expect(column).toHaveCSS("overflow-y", tablet ? "visible" : "auto");
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: "instant" });
        document.querySelector<HTMLElement>("[data-wf-scroller]")!.scrollTop = 0;
      });
      if (phone) await expect(bar).not.toHaveAttribute("data-scrolled", "true");
      else await expect(bar).toHaveAttribute("data-band", "ink");
      await expect.poll(() => bar.evaluate((element) => element.getBoundingClientRect().height)).toBe(phone ? 56 : 60);
      // Let the reset paint before testing the first small scroll at this width.
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );

      for (const offset of [9, 12, 300, 600]) {
        if (tablet) await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), offset);
        else await scrollColumn(page, offset);
        await expect
          .poll(() => (tablet ? page.evaluate(() => window.scrollY) : columnScrollTop(page)), {
            message: `Scroll owner at ${width}px must reach ${offset}px`,
          })
          .toBe(offset);
        const at = `Header at ${width}px after scrolling ${offset}px`;
        if (phone) await expect(bar, at).toHaveAttribute("data-scrolled", "true");
        else await expect(bar, at).toHaveAttribute("data-band", "light");
        await expect
          .poll(() => bar.evaluate((element) => element.getBoundingClientRect().height))
          .toBe(phone ? 56 : 60);
      }
      const geometry = await bar.evaluate((element) => {
        const shell = element.closest<HTMLElement>("[data-wf-scroller]")!;
        const rect = element.getBoundingClientRect();
        return { top: rect.top, shellTop: shell.getBoundingClientRect().top, page: window.scrollY };
      });
      expect(geometry.top).toBeCloseTo(width <= 1000 ? 0 : geometry.shellTop, 0);
      if (width <= 743 || width > 1000) expect(geometry.page).toBe(0);
    }
  });

  test("keyboard search reveals the last result without moving the page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // The Patients page keeps only its own search box, so the header search is tested on All wards.
    await page.goto("/bedchart/hub?tab=wards", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/bedchart\/hub\?tab=wards$/u);
    await expect(page.getByTestId("ward-index")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await scrollColumn(page, 500);
    const input = page.getByTestId("ward-global-search-input");
    await input.click();
    await input.fill("a");
    const popup = page.getByTestId("ward-global-search-popup");
    await expect(popup).toBeVisible();
    await expect(popup).not.toHaveAttribute("aria-busy", "true");
    await expect(popup.getByRole("listbox", { name: /People/ })).toBeVisible();
    const last = popup.getByRole("option").last();
    await expect(last).toBeAttached();
    const lastId = await last.getAttribute("id");
    expect(lastId).toMatch(/-opt-\d+$/u);
    const before = await columnScrollTop(page);
    expect(before).toBeGreaterThan(0);
    // An automatically suggested Go to row leaves End as a text-editing key. Wait for ArrowDown
    // to activate a new row explicitly before asking End to navigate to the last result.
    const suggested = await input.getAttribute("aria-activedescendant");
    await input.press("ArrowDown");
    if (suggested) await expect(input).not.toHaveAttribute("aria-activedescendant", suggested);
    await expect(input).toHaveAttribute("aria-activedescendant", /-opt-\d+$/u);
    await input.press("End");
    await expect(input).toHaveAttribute("aria-activedescendant", lastId!);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const field = document.querySelector<HTMLInputElement>('[data-testid="ward-global-search-input"]')!;
          const active = document.getElementById(field.getAttribute("aria-activedescendant") ?? "");
          const pane = document.querySelector<HTMLElement>('[class*="listPane"]');
          if (!active || !pane) return false;
          const row = active.getBoundingClientRect();
          const box = pane.getBoundingClientRect();
          return row.top >= box.top - 1 && row.bottom <= box.bottom + 1 && pane.scrollTop > 0;
        }),
      )
      .toBe(true);
    expect(await columnScrollTop(page)).toBe(before);
  });

  test("a sheet follows responsive scroll owners and restores the desktop position", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openFindPeople(page);
    await page.waitForLoadState("networkidle");
    const column = page.locator("[data-wf-scroller]");
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", /ink|light/);
    // Set the desktop column to a position inside its real scroll range.
    const outerTop = await column.evaluate((element) => Math.min(420, element.scrollHeight - element.clientHeight));
    expect(outerTop).toBeGreaterThan(0);
    await column.evaluate((element, top) => {
      element.scrollTop = top;
    }, outerTop);
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", "light");
    await expect.poll(() => column.evaluate((element) => element.scrollTop)).toBe(outerTop);
    // Drawer review (6 Nov 2026): the census rows scroll with the page (one scroll). The row region
    // is no longer a vertical scroll owner; only a table wider than the page scrolls sideways.
    const census = page.getByRole("region", { name: "Patient census rows" });
    expect(await census.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    const innerLeft = await census.evaluate((element) => Math.min(100, element.scrollWidth - element.clientWidth));
    await census.evaluate((element, left) => {
      element.scrollLeft = left;
    }, innerLeft);
    await expect.poll(() => census.evaluate((element) => element.scrollLeft)).toBe(innerLeft);
    // Click at the painted sticky control. Playwright's auto-scroll for Locator.click()
    // moves the header back to its original in-flow position before clicking it.
    const trigger = await page.getByTestId("ward-bar-tasks-trigger").boundingBox();
    expect(trigger).not.toBeNull();
    await page.mouse.click(trigger!.x + trigger!.width / 2, trigger!.y + trigger!.height / 2);
    await expect(page.getByTestId("ward-bar-tasks-sheet")).toBeVisible();
    await expect(column).toHaveCSS("overflow-y", "hidden");
    // Phone scrolls the column like desktop, so it stays locked; tablet scrolls the window.
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(column).toHaveCSS("overflow-y", "hidden");
    await page.setViewportSize({ width: 820, height: 900 });
    await expect(column).toHaveCSS("overflow-y", "visible");
    await expect.poll(() => column.evaluate((element) => element.style.overflowY)).toBe("");
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(column).toHaveCSS("overflow-y", "hidden");
    expect(await column.evaluate((element) => element.scrollTop)).toBe(outerTop);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("ward-bar-tasks-sheet")).toBeHidden();
    await expect(column).toHaveCSS("overflow-y", "auto");
    expect(await column.evaluate((element) => element.scrollTop)).toBe(outerTop);
    // The phone census replaced the desktop table; its previous sideways position must return too.
    await expect.poll(() => census.evaluate((element) => element.scrollLeft)).toBe(innerLeft);
  });

  test("desktop Back returns to the previous position in the patient list", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openFindPeople(page);
    await page.waitForLoadState("networkidle");
    const column = page.locator("[data-wf-scroller]");
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", /ink|light/);
    // Set the desktop column to a position inside its real scroll range.
    const outerTop = await column.evaluate((element) => Math.min(420, element.scrollHeight - element.clientHeight));
    expect(outerTop).toBeGreaterThan(0);
    await column.evaluate((element, top) => {
      element.scrollTop = top;
    }, outerTop);
    await expect(page.getByTestId("ward-bar")).toHaveAttribute("data-band", "light");
    await expect.poll(() => column.evaluate((element) => element.scrollTop)).toBe(outerTop);
    // Drawer review (6 Nov 2026): the census rows scroll with the page (one scroll). The row region
    // is no longer a vertical scroll owner; only a table wider than the page scrolls sideways.
    const census = page.getByRole("region", { name: "Patient census rows" });
    expect(await census.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    const innerLeft = await census.evaluate((element) => Math.min(100, element.scrollWidth - element.clientWidth));
    await census.evaluate((element, left) => {
      element.scrollLeft = left;
    }, innerLeft);
    await expect.poll(() => census.evaluate((element) => element.scrollLeft)).toBe(innerLeft);
    // B1 (19 Oct 2026): Capacity is on the coordinator's own rail menu; Wards is now under More.
    await page.locator('nav a[href="/bedchart/capacity"]').first().click();
    await expect(page).toHaveURL(/\/capacity$/);
    await expect.poll(() => column.evaluate((element) => element.scrollTop)).toBe(0);
    await page.goBack();
    await expectFindPeople(page);
    await page.waitForLoadState("networkidle");
    await expect.poll(() => column.evaluate((element) => element.scrollTop)).toBe(outerTop);
    await expect.poll(() => census.evaluate((element) => element.scrollLeft)).toBe(innerLeft);
  });

  test("phone query changes retire the hidden desktop census position", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openFindPeople(page);
    const census = page.getByRole("region", { name: "Patient census rows" });
    await expect(census).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Drawer review (6 Nov 2026): the census rows scroll with the page, so the page column holds
    // the desktop position the phone layout must retire.
    const column = page.locator("[data-wf-scroller]");
    const top = await column.evaluate((element) => Math.min(300, element.scrollHeight - element.clientHeight));
    expect(top).toBeGreaterThan(0);
    await column.evaluate((element, value) => {
      element.scrollTop = value;
    }, top);
    await expect.poll(() => column.evaluate((element) => element.scrollTop)).toBe(top);
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(census).toHaveCount(0);
    const field = page.getByTestId("ward-patient-typeahead-input");
    await field.fill("zzzxqv");
    await expect(page.getByText(/^No patient matches/u)).toBeVisible();
    await field.fill("");
    await expect(page.getByText(/^No patient matches/u)).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(census).toBeVisible();
    await expect.poll(() => columnScrollTop(page)).toBe(0);
    await expect.poll(() => census.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await census.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  });
});

// These pages formerly positioned their phone controls against different resting and scrolled
// header heights. Cover direct canvas bands and the controls with an 8px painted canvas collar.
// Page tops (9 Nov 2026): each page's phone strip is now its folder tabs (FolderTabs), pinned under
// the header by the class named here.
test.describe("@mockup phone navigation follows the stable header", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  const strips = [
    ["Patients", "/search", "census-top_folder__", 0],
    ["Capacity", "/capacity", "capacity-page_pageTabs__", 0],
    ["Home", "", "home-flow_nav__", 0],
    // Audit four #63 (r10): Catchments opens as Find's Suburbs tab, which has no pane row of its own;
    // its pinned strip is the Find row (pinned and recent places), drawn once a place was opened, so
    // the test opens one first (see below). Matched by its test id rather than a class prefix.
    ["Catchments", "/hub/catchments", '[data-testid="find-suburbs-track"]', 0],
    ["ED", "/ed/rph-ed", "ed-phone-fold_pageTabs__", 0],
    ["Ward statistics", "/statistics/ward/rph-adult-secure", "statistics-phone-body_stickySeg__", 0],
    ["Out-of-area", "/out-of-area", "out-of-area-board_phoneFolder__", 0],
  ] as const;
  for (const [label, route, classPrefix, collar] of strips) {
    test(`${label} keeps its navigation aligned while crossing the scroll threshold`, async ({ page }, testInfo) => {
      test.setTimeout(120_000);
      if (label === "Catchments") {
        // A recently opened ward (a synthetic id, this browser only) makes Find draw its row.
        await page.addInitScript(() => {
          try {
            window.localStorage.setItem("ward-hub-recent", JSON.stringify(["scgh-adult-open"]));
          } catch {
            // Storage blocked: the strip assertion below reports it.
          }
        });
      }
      await page.goto(`/bedchart${route}`, { waitUntil: "networkidle" });
      const bar = page.getByTestId("ward-bar");
      await expect(bar).toHaveAttribute("data-band", /ink|light/);
      // Home flow (Josh, 3 Nov 2026): the "Home lists" nav pins under the header (r10: Needs you and
      // Later today; Flow folded into Waiting), so Home is checked as it opens.
      const strip = page.locator(classPrefix.startsWith("[") ? classPrefix : `[class*="${classPrefix}"]`);
      await expect(strip).toBeVisible();
      for (const offset of [0, 12, 80, 500]) {
        await scrollColumn(page, offset);
        await expect(bar).toHaveCSS("height", "56px");
        // C1 (19 Oct 2026): once a hero scrolls away its one-line summary pins under the header,
        // and the page's own pinned row moves down by the line's height so it is never covered.
        await expect
          .poll(() =>
            strip.evaluate((element, base) => {
              const line = document.querySelector<HTMLElement>('[data-testid="wf-hero-condensed"][data-shown="true"]');
              const expected = `${base + (line?.offsetHeight ?? 0)}px`;
              const top = getComputedStyle(element).top;
              return top === expected ? "aligned" : `${top}, expected ${expected}`;
            }, 56 + collar),
          )
          .toBe("aligned");
      }
      if (collar) await expect(strip).not.toHaveCSS("box-shadow", "none");
      if (route === "/search") {
        await expect(page.getByRole("radiogroup", { name: "Where people are now" })).toBeVisible();
        const bounds = await strip.boundingBox();
        const header = await bar.boundingBox();
        expect(bounds!.y).toBe(header!.y + header!.height);
        const screenshot = testInfo.outputPath("patients-sticky-tabs.png");
        await page.screenshot({ path: screenshot });
        await testInfo.attach("patients-sticky-tabs", { path: screenshot, contentType: "image/png" });
      }
    });
  }
});

test.describe("@mockup Movements timeline fits its rows on a ward desktop monitor (P194)", () => {
  // P194, approved by Josh in chat, 27 Oct 2026, 9:21 PM AWST: "P194: tune for a ward desktop
  // monitor, about 1920 by 1080, shrink the panel to fit its content". The panel used to hold a
  // fixed clamp(24.5rem, 57dvh, 36rem) height, so a short day left empty space under the last row.
  test("a service with few rows gets a panel that ends at its last row at 1920x1080", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/bedchart/movements", { waitUntil: "networkidle" });
    // D-265 (Josh, 18 Nov 2026): a Graph | Table control under "Today’s traffic" replaces the M3
    // Shown/Hidden switch. Graph is the default, but a stored "Table" would hide the chart.
    const graphOption = page
      .getByRole("radiogroup", { name: "Show today’s traffic as" })
      .getByRole("radio", { name: "Graph" });
    // A click before hydration is lost, so retry until Graph reports chosen and the chart has drawn.
    const filter = page.getByRole("combobox", { name: "Filter movement horizon by health service" });
    await expect(async () => {
      if ((await graphOption.getAttribute("aria-checked")) !== "true") await graphOption.click();
      await expect(graphOption).toHaveAttribute("aria-checked", "true", { timeout: 2_000 });
      await expect(filter).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    const options = await filter.locator("option").evaluateAll((nodes) =>
      nodes.map((node) => ({
        value: (node as HTMLOptionElement).value,
        count: Number(/\((\d+)\)\s*$/.exec(node.textContent ?? "")?.[1] ?? "0"),
      })),
    );
    const fewest = options
      .filter((option) => option.value !== "ALL" && option.count > 0)
      .sort((a, b) => a.count - b.count)[0];
    expect(fewest, "a health service with at least one movement lane").toBeDefined();
    await filter.selectOption(fewest!.value);
    const timeline = page.getByRole("region", { name: "Movements timeline" });
    await expect(timeline).toBeVisible();
    const geometry = await timeline.evaluate((wrap) => {
      const split = wrap.closest<HTMLElement>('[id$="-horizonSplit"]')!;
      // The timeline's rows and the scope footer under them are the panel's content.
      const content = wrap.parentElement!;
      const cells = [...content.querySelectorAll<HTMLElement>("*")].filter(
        (cell) =>
          cell.childElementCount === 0 && cell.offsetHeight > 0 && getComputedStyle(cell).position !== "absolute",
      );
      const rowsBottom = Math.max(...cells.map((cell) => cell.getBoundingClientRect().bottom));
      const splitBox = split.getBoundingClientRect();
      const oldFixedHeight = Math.min(Math.max(24.5 * 16, 0.57 * window.innerHeight), 36 * 16);
      return { height: splitBox.height, oldFixedHeight, empty: splitBox.bottom - rowsBottom };
    });
    expect(geometry.height).toBeLessThan(geometry.oldFixedHeight - 16);
    expect(geometry.empty).toBeLessThanOrEqual(24);
  });
});
