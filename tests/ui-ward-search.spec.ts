import { expect, test, type Locator, type Page } from "playwright/test";

/**
 * FIRST BROWSER COVERAGE OF THE WARD FLOW PATIENT SEARCH (`/bedchart/search`).
 *
 * Until this file, `PatientTypeahead` and `PatientSearchPage` had only jsdom coverage
 * (`tests/ward-patient-typeahead.dom.test.tsx`, `tests/ward-patient-search.dom.test.tsx`). jsdom
 * computes NO layout and loads NO CSS Modules stylesheet, so every assertion below is checking a
 * class of defect no existing test could ever have seen: a column escaping its scroll container,
 * a popup row scrolled out of its own clipped box, a hit target shorter than its container, two
 * visual states that read as one because two selectors were merged. None of that is expressible
 * without a real rendered box.
 *
 * WHY THE FIXTURE MATTERS: the seeded patient list (`ward-patients-seed.ts`) deliberately carries
 * three near-spelling pairs — Halloway/Hallowin, Marrowby/Marrowbee, O'Quinn/Oquinn — that cannot
 * be told apart by name alone. The two facts that DO tell them apart, record number (`umrn`) and
 * date of birth, are exactly what test 2 below proves stays on screen for both rows of a matching
 * pair at the narrowest supported width. Wrong-patient selection on this screen is the harm this
 * whole component was built to prevent (see `patient-typeahead.tsx`'s own doc comment), and that
 * harm lives entirely in geometry a unit test cannot see.
 *
 * FIXTURE ARITHMETIC: "marrowb" matches EXACTLY Ines Marrowby (UM100003, on a ward) and Devan
 * Marrowbee (UM100004, waiting in ED once the worked examples are on) in the census and nobody
 * else; "a" fills the census with rows.
 *
 * 9 Oct 2026 (PR #194): the Patients census replaced the caseload and the typeahead's popup on
 * this page. Rows are read from the painted `ward-patient-search-results-console` only, because a
 * visually hidden legacy block still carries the old testids for jsdom tests.
 */

async function gotoSearch(page: Page): Promise<void> {
  await page.goto("/bedchart/search", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  // The same streamed-content guard every other Ward Flow spec in this repo uses (see
  // ui-ward-discharges.spec.ts, ui-ward-roles.spec.ts): React's streaming leaves a hidden staging
  // copy of the whole screen in the document for a moment, duplicating every testid and making
  // geometry measured against it meaningless even where it does not throw outright.
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the whole screen is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("ward-patient-search")).toBeVisible({ timeout: 15_000 });
}

/**
 * A16-14 / D-197 item 14 (13 Nov 2026): worked examples are off until a presenter switches them on
 * in Tools, Demo. Switches them on the way a user does, on the page already open, so no reload
 * reseeds the board: Tools, the footer's Board time pill (Open demo controls), the toggle, then the
 * confirm dialog. Done at a desktop width, where Tools is in the bar; the caller resizes after.
 */
async function showWorkedExamples(page: Page): Promise<void> {
  await page.getByTestId("ward-bar-tools-trigger").click();
  const sheet = page.getByTestId("ward-bar-tools-sheet");
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: /Open demo controls$/u }).click();
  const toggle = sheet
    .getByRole("region", { name: "Demo controls", exact: true })
    .getByTestId("ward-tools-demo-worked-examples-toggle");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  const confirm = page.getByRole("dialog", { name: "Show worked examples?" });
  await confirm.getByRole("button", { name: "Show worked examples", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  // The open sheet covers its own trigger, so it is closed by its Close button (as
  // `ui-ward-roles.spec.ts`'s `ensureToolsClosed` does), and its backdrop must be gone before typing.
  await page.getByRole("dialog", { name: "Tools" }).getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).toBeHidden();
}

function typeaheadInput(page: Page): Locator {
  return page.getByTestId("ward-patient-typeahead-input");
}

/** The painted census rows (table rows on desktop, card rows on the phone), never the hidden legacy block. */
function censusRows(page: Page): Locator {
  return page
    .getByTestId("ward-patient-search-results-console")
    .locator('[data-testid^="ward-patient-search-case-"], [data-testid^="ward-patient-search-row-"]');
}

function tableRows(page: Page): Locator {
  return page.getByTestId("ward-patient-search-results-console").locator("tbody tr[data-id]");
}

/**
 * Types one letter so the composer renders its Clear button, and waits until it has. The input is
 * controlled by React state, so a fill that lands before hydration can be reset to the empty state
 * and never mount Clear (seen once under full-suite load, 19 Oct 2026). Each attempt refills and
 * waits for both the value and the button; the page has no stored or URL query to carry over.
 */
async function typeUntilClearShows(page: Page): Promise<void> {
  const input = typeaheadInput(page);
  const clear = page.locator('form[role="search"]').getByRole("button", { name: "Clear" });
  await expect(async () => {
    await input.fill("a");
    await expect(input).toHaveValue("a", { timeout: 1_000 });
    await expect(clear).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

/**
 * Where a tap 23.5px from a control's centre lands, so a 48px tap area passes whatever the control's
 * painted size (an invisible pseudo-element counts, as it is part of the control). Returns the
 * directions that missed; `vertical` checks only above and below.
 */
async function tapAreaMisses(control: Locator, axes: "both" | "vertical"): Promise<string[]> {
  return control.evaluate((element, checkSides) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const reach = 23.5;
    const probes: Array<[number, number, string]> = [
      [x, y, "at its centre"],
      [x, y - reach, "23.5px above its centre"],
      [x, y + reach, "23.5px below its centre"],
    ];
    if (checkSides)
      probes.push([x - reach, y, "23.5px left of its centre"], [x + reach, y, "23.5px right of its centre"]);
    return probes
      .filter(([px, py]) => {
        const hit = document.elementFromPoint(px, py);
        return !(hit && (hit === element || element.contains(hit)));
      })
      .map(([, , where]) => where);
  }, axes === "both");
}

test.describe("@mockup Ward patient search", () => {
  test.describe.configure({ timeout: 60_000 });

  /**
   * THE CONTROL. Confirms the harness, the dev server and the route itself all work before any of
   * the real geometric assertions below are trusted — method note from the task brief: an
   * assertion that has never been seen to pass against a healthy page is not evidence either way
   * about a red result from a broken one.
   */
  test("CONTROL: the search screen renders its composer and its results panel", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await gotoSearch(page);
    await expect(typeaheadInput(page)).toBeVisible();
    // r10: the hidden legacy results panel is gone; the census console is the one results panel.
    await expect(page.getByTestId("ward-patient-search-results-console")).toBeVisible();
  });

  /**
   * 1. WIDTH SWEEP. Seven widths: 375, 641, 700 and 743 (phone; the 641 to 743 band moved onto the
   * one phone breakpoint on 2 Nov 2026), 744 (where the layout hands over from the phone census to
   * the table), 760 and 820.
   *
   * Two properties, both geometric and both impossible in jsdom:
   *   - every column of the census table lies within its scroll wrapper's own SCROLLABLE extent, so
   *     a reader can reach it. Sideways scrolling to see a column is expected on a table pinned
   *     wider than its box and is not a defect; a column no scroll can reach is. At 375px the phone
   *     census has no table, so there every row card must sit inside the viewport instead;
   *   - the page's own `<html>` never gains horizontal scroll at any of the five widths.
   *
   * Guard the property, never the layout that happens to satisfy it today (the owner's 2026-09-05
   * standing rule). This test was retargeted twice: from the 22 Sept caseload cards, and on 9 Oct
   * to the Patients census (PR #194). The second property once caught a live defect: a `.sr-only`
   * header label with no positioned ancestor put 324px of horizontal scroll on `<html>`.
   */
  test("no column of the census table escapes its scroll container, and the page never scrolls sideways, at 375/641/700/743/744/760/820px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await gotoSearch(page);

    // A search that matches a handful of people in more than one group, so the census renders rows
    // to measure rather than its empty state. A broad one like "a" paints hundreds of rows, and the
    // trace snapshot of each step then outlasts the test's own time limit.
    await typeaheadInput(page).fill("pallow");

    const console_ = page.getByTestId("ward-patient-search-results-console");
    for (const width of [375, 641, 700, 743, 744, 760, 820]) {
      await page.setViewportSize({ width, height: 900 });
      const phone = width <= 743;
      if (phone) {
        await expect(console_.locator("table"), `${width}px should show the phone census`).toHaveCount(0);
        const rows = censusRows(page);
        await expect(rows.first()).toBeVisible();
        const outside = await rows.evaluateAll((els, vw) => {
          return els
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.left < -0.5 || r.right > vw + 0.5);
            })
            .map((el) => `${el.dataset.testid} (${Math.round(el.getBoundingClientRect().right)}px)`);
        }, width);
        expect(outside, `phone census row(s) past the ${width}px viewport`).toEqual([]);
      } else {
        const table = console_.locator("table");
        await expect(table, `${width}px should show the census table`).toBeVisible();
        const measured = await table.evaluate((tableEl) => {
          const scroll = tableEl.parentElement!;
          const box = scroll.getBoundingClientRect();
          const reachableLeft = box.left - 1;
          const reachableRight = box.left + scroll.scrollWidth + 1;
          const cells = [...tableEl.querySelectorAll<HTMLElement>("thead th")];
          return {
            cells: cells.length,
            scrollWidth: Math.round(scroll.scrollWidth),
            clientWidth: Math.round(scroll.clientWidth),
            unreachable: cells
              .filter((cell) => {
                const r = cell.getBoundingClientRect();
                return r.left < reachableLeft || r.right > reachableRight;
              })
              .map(
                (cell) =>
                  `${(cell.textContent ?? "").trim()} (right edge ${Math.round(cell.getBoundingClientRect().right)} vs reachable ${Math.round(reachableRight)})`,
              ),
          };
        });
        expect(measured.cells, `${width}px: the census table rendered no columns to measure`).toBeGreaterThan(0);
        expect(
          measured.unreachable,
          `column(s) of the census table at ${width}px sit outside the scroll container's own scrollable ` +
            `extent (scrollWidth ${measured.scrollWidth}, clientWidth ${measured.clientWidth}), so no amount ` +
            `of scrolling reaches them`,
        ).toEqual([]);
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(
        overflow,
        `the page itself scrolls horizontally at ${width}px (overflow ${overflow}px)`,
      ).toBeLessThanOrEqual(2);
    }
  });

  /**
   * 2. THE NEAR-SPELLING PAIR AT THE NARROWEST WIDTH. Ines Marrowby is on a ward and Devan
   * Marrowbee waits in ED, so the phone census, which shows one group at a time, once showed only
   * one of them for "marrowb". A search now lists every match across groups, and each matching row
   * carries the two facts that tell the pair apart: UMRN and date of birth.
   *
   * Devan Marrowbee's ED wait (WF-RD11) is a worked example (A16-14 / D-197 item 14), off by default,
   * when he lists only as a person with no open record. So this switches the worked examples on in
   * Tools first, keeping the pair split across groups as this test intends.
   */
  test("both Marrowby/Marrowbee rows and their identifying details stay on screen at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoSearch(page);
    await showWorkedExamples(page);
    await page.setViewportSize({ width: 375, height: 800 });

    await typeaheadInput(page).fill("marrowb");

    const rows = censusRows(page);
    await expect(rows, "exactly the two Marrow* patients, nobody else").toHaveCount(2);
    // The census names people surname first (formal name), as the rest of Ward Flow lists do.
    const row1 = rows.filter({ hasText: "Marrowby, Ines" });
    const row2 = rows.filter({ hasText: "Marrowbee, Devan" });
    await expect(row1).toBeVisible();
    await expect(row2).toBeVisible();

    const viewportWidth = 375;
    for (const [row, label] of [
      [row1, "Ines Marrowby's row"],
      [row2, "Devan Marrowbee's row"],
    ] as const) {
      const box = await row.boundingBox();
      expect(box, `${label} has no measurable box`).not.toBeNull();
      expect(box!.x, `${label} starts left of the viewport`).toBeGreaterThanOrEqual(0);
      expect(
        box!.x + box!.width,
        `${label} extends to ${box!.x + box!.width}px, past the ${viewportWidth}px viewport`,
      ).toBeLessThanOrEqual(viewportWidth + 1);
    }

    await expect(row1.getByText("UM100003", { exact: true })).toBeVisible();
    await expect(row1.getByText(/21\/07\/1995/)).toBeVisible();
    await expect(row2.getByText("UM100004", { exact: true })).toBeVisible();
    await expect(row2.getByText(/09\/01\/1974/)).toBeVisible();
  });

  /**
   * 3. KEYBOARD AND POINTER STATES READ APART. The census replaced the typeahead popup on this page
   * (its suggestions are off; the popup's own keyboard model stays covered in
   * `ward-patient-typeahead.dom.test.tsx`). The same harm applies to census rows: if the row the
   * keyboard chose looks like the row the pointer merely rests on, a coordinator opens the wrong
   * person. Hover must never select, and the keyboard-chosen row must render differently.
   */
  test("the keyboard-chosen census row reads as visually distinct from a merely-hovered one", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoSearch(page);

    const rows = tableRows(page);
    await expect(rows.nth(2), "needs at least three census rows").toBeAttached();
    const hoveredRow = rows.nth(0);
    const activeRow = rows.nth(2);

    await hoveredRow.hover();
    await rows.nth(1).focus();
    await page.keyboard.press("Tab");
    await expect(activeRow, "Tab from the second row must land on the third").toBeFocused();
    await page.keyboard.press("Enter");

    await expect(activeRow, "Enter must choose the focused row").toHaveAttribute("aria-selected", "true");
    await expect(hoveredRow, "hovering a row must never itself select it").toHaveAttribute("aria-selected", "false");

    const readStyle = (el: HTMLElement) => {
      const row = getComputedStyle(el);
      const cell = getComputedStyle(el.querySelector("td")!);
      return {
        outline: `${row.outlineStyle} ${row.outlineColor}`,
        background: cell.backgroundColor,
        edge: cell.boxShadow,
      };
    };
    const [hoveredStyle, activeStyle] = await Promise.all([
      hoveredRow.evaluate(readStyle),
      activeRow.evaluate(readStyle),
    ]);

    const propertiesDiffer =
      hoveredStyle.outline !== activeStyle.outline ||
      hoveredStyle.background !== activeStyle.background ||
      hoveredStyle.edge !== activeStyle.edge;
    expect(
      propertiesDiffer,
      `the hovered row and the keyboard-chosen row render identically: ${JSON.stringify({ hoveredStyle, activeStyle })}`,
    ).toBe(true);
  });

  /**
   * 4. THE END OF THE LIST STAYS IN REACH. The popup test this replaces proved the active option at
   * the list's end was scrolled into the popup's own visible box. On the census the equivalent harm
   * is choosing the last row by keyboard and having either the row or its details land off screen:
   * the details drawer must stay in view over a row chosen far down the page.
   */
  test("choosing the last census row by keyboard keeps the row and its details panel on screen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoSearch(page);

    const rows = tableRows(page);
    await expect(rows.nth(8), "too few rows for the last one to sit far down the page").toBeAttached();
    const lastRow = rows.last();
    await rows.nth((await rows.count()) - 2).focus();
    await page.keyboard.press("Tab");
    await expect(lastRow).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(lastRow).toHaveAttribute("aria-selected", "true");

    const name = (await lastRow.locator("td").nth(1).locator("b").first().innerText()).split("\n")[0]!.trim();
    // Drawer review (6 Nov 2026): the details open in the kit right drawer at every width.
    const panel = page.getByTestId("ward-patient-search-details");
    await expect(panel).toContainText(name);

    const viewportHeight = 900;
    for (const [locator, label] of [
      [lastRow, "the chosen row"],
      [panel, "the details panel"],
    ] as const) {
      const box = await locator.boundingBox();
      expect(box, `${label} has no measurable box`).not.toBeNull();
      expect(box!.y, `${label}'s top (${Math.round(box!.y)}) is above the viewport`).toBeGreaterThanOrEqual(-1);
      expect(
        box!.y + box!.height,
        `${label}'s bottom (${Math.round(box!.y + box!.height)}) is below the ${viewportHeight}px viewport`,
      ).toBeLessThanOrEqual(viewportHeight + 1);
    }
  });

  /**
   * 5. THE 48PX TAP FLOOR AT 375PX. Every control a coordinator taps in the phone composer and the
   * census header: the search input, DOB, Clear, the six-option state switch (PS1), the highlight chips. The
   * old filter selects are gone from the screen (they sit in a visually hidden block), so the
   * census's own controls are what this now measures. Written against the 9 Oct census, it failed
   * first on a real defect: the phone input was 18px tall and Clear 36px.
   *
   * Josh (31 Oct 2026): a control keeps its look (the kit's 44px phone field, 34px highlight chips,
   * a 24px Clear) and takes taps across an invisible 48px area. So this measures where a tap lands,
   * not the painted box: a tap 23.5px above, below, left and right of the control's centre (a 47px
   * cross inside the 48px square) must land on the control itself.
   */
  test("every interactive control in the search composer and census header meets the 48px tap-target floor at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await gotoSearch(page);

    const input = typeaheadInput(page);
    await typeUntilClearShows(page); // brings the Clear button into the DOM

    const form = page.locator('form[role="search"]');
    const console_ = page.getByTestId("ward-patient-search-results-console");
    const controls: Array<readonly [Locator, string]> = [
      [input, "the search input"],
      // Audit three #62 (r10): the date of birth is typed into the same box, so the DOB switch is gone.
      [form.getByRole("button", { name: "Clear" }), "the Clear button"],
      // Audit four #107 (r10): on a phone the highlight chips became one Highlight menu button, so
      // that button is measured. PS1 (3 Nov 2026): the History tab left the header; Closed today
      // opens from a row at the foot of the list.
      [console_.getByRole("button", { name: /^Highlight/u }), "the Highlight menu button"],
    ];
    // PS1 (3 Nov 2026): the six group pills became the register's state switch (Everyone and
    // five states), so each of its options is measured instead. Page tops (Josh, 9 Nov 2026): the
    // switch is the page's folder tabs under the hero, outside the results console.
    const groups = page
      .getByTestId("ward-patient-states")
      .getByRole("radiogroup", { name: "Where people are now" })
      .getByRole("radio");
    await expect(groups, "the phone census shows the six-option state switch").toHaveCount(6);
    for (let i = 0; i < 6; i += 1) controls.push([groups.nth(i), `state option ${i + 1}`]);

    const failures: string[] = [];
    for (const [control, label] of controls) {
      await expect(control, `${label} is not visible`).toBeVisible();
      // A chip in the sliding row can sit past its edge; a coordinator slides it into view first.
      await control.scrollIntoViewIfNeeded();
      const misses = await tapAreaMisses(control, "both");
      if (misses.length > 0) failures.push(`${label}: a tap ${misses.join(", ")} misses it`);
    }

    expect(failures, "control(s) whose tap area is under the 48px production floor at 375px").toEqual([]);
  });

  /**
   * 6. THE 48PX HIT AREA ON DESKTOP. The compact desktop controls keep their look (the DOB switch at
   * the kit's 36px field height, the kit's 24px Clear), but an invisible pseudo-element grows each
   * hit area to 48px tall. A click 23.5px above or below the control's centre must still land on the
   * control (the visible box alone would miss it). This used to probe 8px past the painted edge,
   * which matched the old 28px pills (44px) but asks a 36px control for 52px; measuring from the
   * centre asks every control for the same 48px. The same rule covers the record's 28px Watch and
   * flow pills, which share the stylesheet block.
   */
  test("the compact desktop Clear control keeps a 48px-tall hit area at 1440px", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoSearch(page);
    await typeUntilClearShows(page);

    const form = page.locator('form[role="search"]');
    // Audit three #62 (r10): the DOB switch left the composer (the date is typed into the box), so
    // Clear is the one compact control left beside the field.
    const controls: Array<readonly [Locator, string]> = [
      [form.getByRole("button", { name: "Clear" }), "the Clear button"],
    ];
    const failures: string[] = [];
    for (const [control, label] of controls) {
      await expect(control, `${label} is not visible`).toBeVisible();
      // Width is left alone on a desk so neighbouring controls never overlap; only height grows.
      const misses = await tapAreaMisses(control, "vertical");
      if (misses.length > 0) failures.push(`${label}: a click ${misses.join(", ")} misses it`);
    }
    expect(failures, "desktop control(s) whose hit area is under 48px tall").toEqual([]);
  });
});
