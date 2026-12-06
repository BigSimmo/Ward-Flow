import { expect, test, type Page } from "playwright/test";

import { LEAVING_DESTINATIONS } from "@/components/ward-management/ward-admissions";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

import { bedReleases } from "@/components/ward-management/ward-movements";

import {
  capacityBeingMadeReady,
  capacityReady,
  openBedBeingMadeReady,
  openWardList,
} from "./helpers/ward-release-gate";

/**
 * Task 8 (Phase 5). One journey: a ward flags a bed coming free, confirms it, blocks it with a
 * reason from the fixed list, then releases it — and the coordinator's capacity board reflects
 * each of those changes on the very next render, with no `page.goto()` anywhere after the first
 * navigation. Modelled on `tests/ui-ward-roles.spec.ts`'s "a ward confirming zero allocatable
 * beds updates its own screen, then the coordinator" journey — the same discipline applies here
 * for the same reason: a `goto` is a full page load that re-mounts `WardFlowProvider` and resets
 * every unit and bed release back to the seed fixture, which would make every assertion below
 * pass whether or not a ward's own bed-release action actually reaches the coordinator's board.
 *
 * ⚠️ **RETARGETED 2026-09-06.** This journey used to read six per-unit bed-state spans off the
 * old `CapacityView` (`ward-management-modes.tsx`, `data-testid="ward-capacity-view"`), reached
 * by clicking the rail's "Capacity" link. MERGE 02 (owner-approved 2026-09-05) repointed that
 * same link at a real route, `/bedchart/capacity` → `CapacityScreen`
 * (`capacity-screen.tsx`, `data-testid="ward-capacity-screen"`) — confirmed nothing routes
 * `mode === "capacity"` into `ModeBody` any more (`ward-management-modes.tsx`; only `network` and
 * `governance` still reach `WardModeWorkspace`), so `CapacityView` and its old testid are
 * unreachable by any URL a user can open.
 *
 * `CapacityScreen` does not carry that old Ready/Held/Confirmed/Expected/Blocked/Occupied
 * breakdown — its "Every ward in the network" table reads a different, coarser pair of live
 * per-unit figures instead (`capacity-derivations.ts`'s `networkWardRows`):
 * `ward-capacity-network-ready` (`lockedBedsFree(unit) + openBedsFree(unit)`, which reduces to
 * exactly `unit.allocatable.value` — the same figure `unitCapacity().available` reads on the
 * ward's own screen, and the one that only moves once a bed is truly, physically released) and
 * `ward-capacity-network-freeing` (every one of this unit's bed releases still due today and not
 * yet discharged, confirmed or expected alike — it rises the moment a release is flagged for
 * today, holds through confirm/block/unblock, and falls the moment the release is discharged).
 * Those two are what this journey now checks on the board; the release's own stage and blocked
 * flag are checked where they always were, on `releaseRow` a few lines below each board check.
 *
 * The round trip between the ward screen and the capacity board uses the icon rail's own
 * `<Link>`s (`ClinicalRail` in `ward-management-navigation.tsx`, sourced from `ward-nav.ts`),
 * which are mounted on every Ward Flow route rather than only the coordinator's — "Capacity" is
 * one of the six listed `WARD_VIEWS`, and "Ward — Dabakarn" is `WARD_NAV`'s one named,
 * always-present entry point back into this unit's own screen (`exampleOnly: true`). Neither is
 * the `WardRoleSwitcher` this file's model test uses, because that control's own "Ward" menu
 * group is driven by `focusMovementId` (a selected coordinator movement) and stays disabled with
 * no movement selected — this journey never selects one, so the rail's static links are the real
 * way back, not a substitute for one. `CapacityScreen` reads the same `useWardFlow()` state, so
 * the client-side navigation this helper drives does not remount it or reset anything.
 */

const UNIT_ID = "rph-adult-secure";
const UNIT_NAME = seedWardFlowState().units.find((unit) => unit.id === UNIT_ID)?.name ?? UNIT_ID;

async function gotoWard(page: Page) {
  await page.goto(`/bedchart/ward/${UNIT_ID}`, { waitUntil: "load" });
  await page.waitForLoadState("networkidle");
  // The same streamed-content guard the containment test below already uses, and that
  // `tests/ui-ward-referrals.spec.ts` uses twice, applied here for the identical reason: React's
  // streaming leaves a hidden staging copy of the whole screen in the document for a moment, so
  // `ward-unit-screen` resolves to two elements and a strict-mode locator throws. This helper was
  // left behind when the containment test got the wait, so the journey below failed on its very
  // first navigation. Waiting the staging subtree out is the fix rather than relaxing the locator
  // to `.first()`, which would leave the journey asserting against whichever copy came first —
  // possibly the inert server-rendered one, which no click ever reaches.
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the whole screen is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
  await openBedRecordsTab(page);
}

/**
 * Every control this journey drives on the ward screen — the "Flag a bed coming free" form and
 * each release card's confirm/block/unblock/release buttons — lives on the ward screen's
 * Decisions tab (3ac951fcd1, 22 Sept, split the screen into five tabs; an inactive tab panel is
 * `display: none`). 53105ca6ea (25 Sept) removed the old "Update ward figures and bed records"
 * `<details>` wrapper, so there is no disclosure to open any more. The screen opens on Home every
 * time it (re)mounts — after the first `gotoWard` and after every `goBackToWard` — so both call
 * this rather than selecting the tab once at the top.
 */
async function openBedRecordsTab(page: Page) {
  // Ward Hub (9 Oct 2026): the Discharges tab now opens from the Home tab's Ward flow card.
  // Wave 4 (D-191): All discharges opens from the Coming and going card, with no Discharges switch.
  await openWardList(page, "Discharges");
}

async function goToCapacityBoard(page: Page) {
  /*
   * 🔴 **ANCHORED, NOT EXACT — 2026-09-11, WHEN THE RAIL CHANGED OWNER.** This was
   * `{ name: "Capacity", exact: true }` against `ClinicalRail`, which is no longer mounted
   * anywhere in `src/`. The third-edition rail (`shell/ward-rail.tsx`) composes each link's
   * accessible name through `wardNavCountLabel`, which appends the count AND THE NOUN THAT SAYS
   * WHAT IT COUNTS ("Capacity, 27 beds available") — deliberately, so a screen-reader user hears
   * the meaning rather than a digit adrift from its label (`ward-nav-counts.ts`'s own header).
   * An exact match therefore finds nothing and times out, which is how this journey failed.
   *
   * ⚠️ **`/^Capacity\b/`, NOT `/Capacity/`.** The `^` and the word boundary keep this from
   * matching a future rung whose name merely CONTAINS the word — the same discipline
   * `ui-ward-referrals.spec.ts` already applies to its own rail lookups. Relaxing to a bare
   * substring would make the selector silently ambiguous the first time a second Capacity-ish
   * destination is added.
   *
   * B1 (20 Oct 2026) briefly called this rail item "Beds"; Josh put the page's own name back on
   * 21 Oct 2026, so the anchored name is `/^Capacity\b/`.
   */
  await page.getByRole("link", { name: /^Capacity\b/u }).click();
  // MERGE 02 (`bf563af9f`, 2026-09-05) renamed the Capacity screen's root from `ward-capacity-view`
  // to `ward-capacity-screen`. The screen and this journey are both intact and reachable — only the
  // handle moved — so this is a re-point, not a retirement.
  //
  // ⚠️ The old name still appears once in `src/`, inside a COMMENT in `capacity-derivations.ts`
  // naming the test file `ward-capacity-view.dom.test.tsx`. A grep for the old handle therefore
  // finds a live-looking hit that renders nothing; the render is at `capacity-screen.tsx:87`.
  await expect(page.getByTestId("ward-capacity-screen")).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  // Capacity redesign (31 Oct 2026): the per-ward network table is gone. Every ward is a card on
  // the bed map, and its panel (opened from the card) holds its discharge records, so the figures
  // below are read from there, as a coordinator would.
  await expect(page.locator("#capacity-bed-map")).toBeVisible({ timeout: 15_000 });
}

/**
 * B1 (Josh, 19 Oct 2026): the rail shows the desk's own short menu and keeps every other page under
 * More, so a rail link is clicked where it is on screen, opening More first when it is not inline.
 */
async function clickRailLink(page: Page, href: string) {
  const link = page.locator(`[data-testid="ward-rail-link"][href="${href}"]:visible`).first();
  if (!(await link.isVisible())) await page.getByTestId("ward-rail-more").click();
  await link.click();
}

/** Navigation tidy (D-359): All wards left More; Find holds the wards as its Wards tab. */
async function openWardsViaFind(page: Page) {
  await clickRailLink(page, "/bedchart/hub");
  await page.locator('a[href="/bedchart/hub?tab=wards"]:visible').first().click();
}

async function goBackToWard(page: Page) {
  // ⚠️ **RETARGETED.** The rail's own fixed "Ward — Dabakarn" example-unit link is gone
  // from the owner-requested grouped rail (`shell/ward-rail.tsx`'s `RAIL_GROUPS`, 2026-09-13) —
  // its "Service Hubs" group carries only the wards INDEX ("Ward Hub" -> `/wards`), not a direct
  // link to any one unit. Reaching this specific ward from the rail is therefore two real clicks
  // now, through the index `ward-index.tsx` already provides for exactly this purpose
  // (`data-testid="ward-index-link-${unit.id}"`, one per ward).
  await openWardsViaFind(page);
  await expect(page.getByTestId("ward-index")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId(`ward-index-link-${UNIT_ID}`).click();
  await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
  await openBedRecordsTab(page);
}

/**
 * 🔴 **RE-POINTED 2026-09-06 AFTER THIS JOURNEY FOUND A REAL GAP, NOT A STALE SELECTOR.**
 *
 * It used to read six `<span>`s from `ward-capacity-bed-states-${UNIT_ID}` — Ready, Held, Confirmed,
 * Expected, Blocked, Occupied — rendered by `CapacityView`. **MERGE 02 (`bf563af9f`) replaced that
 * screen and cut the board to Ward · Bed kinds · Ready · Locked · Freeing.** Measured the same day:
 * `ward-capacity-bed-states-*` existed nowhere in `src/`, and neither did
 * `ward-capacity-headline-blocked-releases` — **so a release's stage stopped reaching the
 * coordinator at all, per-ward AND in the headline.** It reached the ward screen and stopped there.
 *
 * **Owner ruling 2026-09-06, put to him as a question rather than assumed:** _"Yes the coordinator
 * should still see confirmed and blocked releases."_ Two columns were added back to the network
 * table for exactly those two figures.
 *
 * ⚠️ **EXPECTED WAS NOT RESTORED AND ITS ASSERTIONS ARE DELIBERATELY GONE, NOT SILENTLY DROPPED.**
 * He ruled on confirmed and blocked; nobody asked him about Expected, Held or Occupied, and a test
 * is not the place to decide a fourth figure belongs on a clinical screen. The `Freeing` column
 * already answers a nearby question ("how many free up today") and is not the same figure.
 */
/*
 * ⚠️ **RETARGETED, 31 Oct 2026 (Capacity redesign).** The network table and its per-ward Ready and
 * Confirmed cells are gone. The coordinator's board now shows this ward as a bed map card ("<ward>
 * <N> ready"), and the card opens the ward's panel, whose Discharges view holds each discharge
 * record with its status. So Ready is read off the card, and "the release reached the coordinator
 * as confirmed" is read off this release's own record in that panel: Expected, then Confirmed once
 * the ward confirms it, then Left ward (no longer confirmed) once the person leaves. That is the same
 * proof the Confirmed count gave, made on the one record this journey moves rather than on a total.
 */

/** D-80 item 17: the coordinator says why before a ward's discharge record opens. */
async function giveOnBehalfReason(page: Page) {
  const form = page.getByTestId("ward-on-behalf-reason");
  await form.getByRole("radio", { name: "The ward asked for help" }).check();
  await form.getByRole("button", { name: "Open record" }).click();
}

/** Ready beds for this ward, off its card on the coordinator's bed map. */
async function boardReady(page: Page): Promise<number> {
  return capacityReady(page, UNIT_ID, UNIT_NAME);
}

/** This release's status on the coordinator's board: the ward's panel, Discharges, its record. */
async function boardReleaseStatus(page: Page, admissionId: string): Promise<string> {
  // Reading Ready first opens any folded service, so the ward's card is drawn before it is pressed.
  await boardReady(page);
  await page.locator(`#capacity-bed-map button[aria-haspopup="dialog"][data-unit-id="${UNIT_ID}"]`).first().click();
  const panel = page.getByTestId("ward-capacity-ward-drawer");
  await expect(panel).toBeVisible();
  await panel.getByRole("tab", { name: /^Discharges/u }).click();
  await panel.locator(`[id="capacity-discharge-discharge-${admissionId}"]`).click();
  // D-80 item 17: the coordinator opens a ward's record only after giving a reason.
  await giveOnBehalfReason(page);
  const status = panel.locator("dt", { hasText: /^Status$/u }).locator("xpath=following-sibling::dd[1]");
  await expect(status).toBeVisible();
  const text = ((await status.textContent()) ?? "").trim();
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(panel).toHaveCount(0);
  return text;
}

test.describe("@mockup Ward discharges — a bed release's whole lifecycle reaches the coordinator live", () => {
  test.describe.configure({ timeout: 60_000 });

  // 🔴 REWRITTEN 25 September 2026 for the bed-release model (a release names the stay it belongs to,
  // and it completes when that person leaves). Two things made the old version impossible: the seed
  // now derives its releases from admissions (the hand-written WR-001 and its fixed board counts are
  // gone), and flagging from the ward screen is refused until the patient picker exists (Josh chose
  // "Refuse"). So this journey takes a seeded expected release, reads every board figure BEFORE each
  // step and asserts the change, and completes the release the way the model now does: recording
  // that the person has left, on the ward board. The ward screen's old "Release" button path is
  // refused while the person is still in the bed; replacing or removing that button is Remove
  // invented data's plan 5b, so it is deliberately not driven here.
  test("a seeded expected release is confirmed and completed by the person leaving, and the coordinator's capacity board reflects each step", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });

    // The earliest-due expected release at this ward with nothing blocking it: due now or overdue,
    // so it counts on the board's "freeing today" figures. Chosen from the seed, never by position.
    const release = bedReleases
      .filter(
        (candidate) => candidate.unitId === UNIT_ID && candidate.state === "expected" && candidate.blocker === null,
      )
      .sort((a, b) => a.expectedAt - b.expectedAt || a.id.localeCompare(b.id))[0];
    expect(release, `fixture assumption: ${UNIT_ID} seeds an unblocked expected release`).toBeDefined();
    const releaseId = release.id;

    await gotoWard(page);
    const releaseRow = page.getByTestId(`ward-today-release-${releaseId}`);
    const releaseState = page.getByTestId(`ward-today-release-state-${releaseId}`);
    await expect(releaseState).toHaveText("Expected");

    // --- Baseline on the coordinator's capacity board. ---
    await goToCapacityBoard(page);
    expect(await boardReleaseStatus(page, release.admissionId)).toBe("Expected");
    const readyBefore = await boardReady(page);
    const makingReadyBefore = await capacityBeingMadeReady(page, UNIT_ID, UNIT_NAME);
    // So the one bed the ward finds being made ready below is the bed this person leaves.
    expect(makingReadyBefore, `fixture assumption: no bed at ${UNIT_ID} is being made ready yet`).toBe(0);

    // --- Step 1: the ward confirms the release from the Discharges list. ---
    await goBackToWard(page);
    await page.getByTestId(`ward-today-release-confirm-${releaseId}`).click();
    await expect(releaseState).toHaveText("Confirmed");
    await goToCapacityBoard(page);
    await expect.poll(() => boardReleaseStatus(page, release.admissionId)).toBe("Confirmed");
    // Confirming is a record about a future bed, not the bed becoming free.
    await expect.poll(() => boardReady(page)).toBe(readyBefore);

    // --- Step 2: the person leaves, recorded on the ward board. Leaving completes this person's
    // release and is the one step here that frees a real bed. ---
    await goBackToWard(page);
    // The ward page no longer links to the bed board, so open it the way a coordinator does and the
    // release gate does: the ward's profile on the Wards index, then its "Stays and discharges" link.
    // Both are the app's own links, so the provider and this journey's bed releases stay mounted.
    // This used to click a plain anchor planted in the page, which is a full page load: the board
    // drew the seed, then restored step 1's save a moment later and redrew every screen (CS3-17),
    // closing the bed record this step had just opened. It failed that way every time in a cloud
    // rerun on 27 Oct 2026.
    const unitName = seedWardFlowState().units.find((unit) => unit.id === UNIT_ID)?.name;
    expect(unitName, `fixture assumption: ${UNIT_ID} is a seeded unit`).toBeDefined();
    await openWardsViaFind(page);
    await expect(page.getByTestId("ward-index")).toBeVisible({ timeout: 15_000 });
    // The ward card's name opens its side panel. Simplification 26 Nov 2026 folded the Bed board into
    // the Ward page as its Grid view of Every bed (`/bedchart/board/<unit>` now redirects there), so
    // the panel's "Open <ward>" link leads to the board, and Grid shows it.
    const shortName = unitName!.split(" — ")[0];
    await page.getByRole("button", { name: shortName, exact: true }).first().click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: `Open ${shortName}`, exact: true })
      .click();
    await page.waitForURL((url) => url.pathname === `/bedchart/ward/${UNIT_ID}`);
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-unit-screen")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("radiogroup", { name: "Bed view" }).getByRole("radio", { name: "Grid", exact: true }).click();
    // While the page streams in, the board can briefly exist twice (the streamed copy and the
    // swapped-in one); wait for it to settle on one before the strict lookup.
    await expect(page.getByTestId("ward-board")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("ward-board")).toBeVisible({ timeout: 15_000 });
    const tile = page.locator(`#ward-board-tile-${release.admissionId}`);
    // In the Ward page the board's tile opens that person's bed record; its main step records leaving.
    const bedDrawer = page.getByTestId("bed-telemetry-drawer");
    const leavingSubmit = bedDrawer.getByRole("button", { name: "Record discharge", exact: true });
    // The board settles its layout just after it first paints, which can drop a click made in that
    // moment; retry until the record's own button is on screen. An open record is not pressed again.
    await expect(async () => {
      if (!(await bedDrawer.isVisible())) await tile.click({ timeout: 2_000 });
      await expect(leavingSubmit).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await leavingSubmit.click();
    const departureDialog = page.getByRole("dialog", { name: "Record discharge" });
    await expect(departureDialog).toBeVisible();
    // Audit CS3-07: where they went starts blank and must be chosen.
    await departureDialog
      .getByRole("group", { name: "Where are they going?" })
      .getByRole("button", { name: "Discharged to the community", exact: true })
      .click();
    await departureDialog.getByRole("button", { name: "Record discharge", exact: true }).click();
    await expect(departureDialog).toHaveCount(0);

    await goBackToWard(page);
    // A completed release is terminal and drops off the ward's pending list (spec D10).
    await expect(releaseRow).toHaveCount(0);
    await goToCapacityBoard(page);
    // D-179 item 8: the vacated bed is being made ready (A4-24), which is not Ready on any screen, so
    // Ready holds and the ward's card notes one more bed being made ready. The completed release no
    // longer counts as confirmed.
    await expect.poll(() => capacityBeingMadeReady(page, UNIT_ID, UNIT_NAME)).toBe(makingReadyBefore + 1);
    expect(await boardReady(page)).toBe(readyBefore);
    await expect.poll(() => boardReleaseStatus(page, release.admissionId)).toBe("Left ward");

    // --- Step 3: the ward marks the bed Ready from the bed's own panel, which offers it again. ---
    await goBackToWard(page);
    const bedPanel = await openBedBeingMadeReady(page, UNIT_NAME);
    const markReady = bedPanel.getByRole("button", { name: "Ready", exact: true });
    await markReady.click();
    await expect(page.getByText("Bed marked Ready. It is offered again.").first()).toBeVisible();
    await expect(markReady).toHaveCount(0);
    await bedPanel.getByRole("button", { name: "Close bed drawer" }).click();
    await expect(bedPanel).toHaveCount(0);
    await goToCapacityBoard(page);
    // Only now does Ready rise, by exactly one, with no bed left being made ready.
    await expect.poll(() => boardReady(page)).toBe(readyBefore + 1);
    expect(await capacityBeingMadeReady(page, UNIT_ID, UNIT_NAME)).toBe(makingReadyBefore);
  });

  /**
   * Phase 8, Task 10 fix round (F4). The discharges board's table, across every width it is
   * narrower at than it wants to be.
   *
   * ⚠️ **RETARGETED, 2026-09-17.** The board this test originally covered rendered up to four
   * SEPARATE per-group `<table>`s (`ward-discharge-table-${groupKey}`, one column set for
   * `blocked` with a `Blocker` column, a narrower one for the other three). It has since been
   * rebuilt around ONE unified "Bed release worklist" `<table>` with three columns (`Ward /
   * service`, `Timing`, `Stage / blocker` — blocker folded into the third column for every group
   * rather than broken out as its own), and grouped `<tbody data-testid="ward-discharge-group-
   * ${key}">` sections inside it rather than four independent scrollers. The geometric property
   * this test exists for — no column reachable only by scrolling sideways inside the table — is
   * unchanged and still worth protecting; only the shape of what it measures has moved.
   *
   * Real data rows carry `data-selected` (set on every release row, `true` or `false`); the
   * group-header row (`colSpan={3}`, a heading only) and the "None" empty-group row do not, so
   * `tbody tr[data-selected] td` reaches every real row's cells without the header rows'
   * `<th colSpan>` cells reporting a false-negative escape (a full-width cell whose right edge
   * always sits inside the scroller, whatever the real columns are doing).
   */
  test("no column of the discharges board's table is off the screen at any width the table is used at", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 744, height: 900 });
    await page.goto("/bedchart/discharges", { waitUntil: "load" });
    await page.waitForLoadState("networkidle");
    // The streamed-content guard `tests/ui-ward-referrals.spec.ts` uses, and for the same reason:
    // React's streaming leaves a hidden staging copy of the whole screen in the document for a
    // moment, so every testid on this page resolves to two elements and a strict-mode locator
    // throws. Measuring geometry against a staged duplicate would be meaningless even if it did
    // not throw, so this waits for the staging subtree to go rather than retrying through it.
    await expect(
      page.locator('div[hidden][id^="S:"]'),
      "React's streamed content is still staged, so the whole screen is duplicated in the document",
    ).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("ward-discharge-board")).toBeVisible({ timeout: 15_000 });

    const scrollers = page.getByRole("region", { name: "Discharge worklist" });
    const scrollerCount = await scrollers.count();
    expect(
      scrollerCount,
      "the discharges board renders no 'Discharge worklist' region, so the containment assertion below would pass having measured nothing",
    ).toBeGreaterThan(0);

    /*
     * PRESENCE BEFORE CONTAINMENT — whole-branch review, W1.
     *
     * The geometric loop below measures whether a column ESCAPES its scroller. It says nothing
     * about whether the column is there at all, and two ways of removing one pass it silently:
     * delete the `th`/`td` pair and there is simply less to measure, or set `display: none` on it
     * and the cell keeps a zero-sized rect whose `right` is 0, which can never exceed the
     * scroller's. The `cells > 0` floor in the loop below does not close either. `toHaveText` with
     * an array pins the count, the order and the spelling in one assertion; it does NOT close the
     * hiding case (Playwright compares `textContent` regardless of `display`), which is what the
     * per-header `toBeVisible` loop is for.
     *
     * ⚠️ **ONE HEADER NOW, NOT FOUR.** The four independently-evolving per-group column sets this
     * comment used to describe (`Blocker` present only on the blocked table since Ward Lead ruling
     * E16) are gone with the four separate tables: the rebuilt worklist renders one `<thead>` for
     * every group, three columns wide, blocker folded into the third column instead of broken out
     * on its own.
     */
    // DC2 (3 Nov 2026): Stage is gone; a held-up row shows its stage under the hold-up.
    const DISCHARGE_COLUMNS = ["Person", "Expected out", "Held up by"];
    const table = page.getByRole("table");
    await expect(table, "the discharges board renders no table, so its column contract went unchecked").toBeVisible();
    const headers = table.locator("thead th");
    await expect(headers, "the worklist no longer carries exactly these columns, in this order").toHaveText([
      ...DISCHARGE_COLUMNS,
      "Next",
    ]);
    for (const [index, column] of DISCHARGE_COLUMNS.entries()) {
      await expect(
        headers.nth(index),
        `the worklist's \`${column}\` column is in the document but not on the screen`,
      ).toBeVisible();
    }

    for (const width of [744, 760, 820, 1000]) {
      await page.setViewportSize({ width, height: 900 });
      const measured = await scrollers.evaluateAll((nodes) =>
        nodes.map((scroll) => {
          const right = scroll.getBoundingClientRect().right;
          // `tr[data-selected]` reaches every real release row (the attribute every row in
          // `discharge-board.tsx` carries) while excluding the group-header row (a heading-only
          // `<th colSpan={3}>`, whose full-width cell can never register as clipped, and would
          // silently satisfy the `cells > 0` floor without measuring a single real column) and the
          // "None" empty-group placeholder row.
          const cells = [...scroll.querySelectorAll("thead th, tbody tr[data-selected] td")];
          return {
            id: scroll.getAttribute("aria-label") ?? "(no aria-label)",
            cells: cells.length,
            clipped: cells
              .filter((cell) => cell.getBoundingClientRect().right > right + 1)
              .map(
                (cell) =>
                  `${(cell.textContent ?? "").trim()} (right edge ${Math.round(cell.getBoundingClientRect().right)} vs scroller ${Math.round(right)})`,
              ),
          };
        }),
      );
      for (const region of measured) {
        expect(region.cells, `${region.id} at ${width}px renders no cells to measure`).toBeGreaterThan(0);
        expect(
          region.clipped,
          `column(s) of ${region.id} are off the screen at ${width}px, reachable only by scrolling sideways inside the table`,
        ).toEqual([]);
      }
    }
  });
});

test.describe("@mockup WA disposition pathways", () => {
  const seed = seedWardFlowState();
  const release = seed.bedReleases.find((row) => {
    const admission = seed.admissions.find((stay) => stay.id === row.admissionId);
    const patient = seed.patients.find((person) => person.id === admission?.patientId);
    return row.state === "expected" && row.blocker === null && patient?.legalStatus?.startsWith("Voluntary");
  });
  if (!release) throw new Error("A voluntary linked release is required for disposition journeys");
  const admission = seed.admissions.find((row) => row.id === release.admissionId)!;
  const patient = seed.patients.find((person) => person.id === admission.patientId)!;
  const name = `${patient.familyName}, ${patient.givenName}`;

  for (const destination of LEAVING_DESTINATIONS) {
    test(`records ${destination.id}, retains history and shows the same destination across screens`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 1024 });
      await page.goto(`/bedchart/ward/${release.unitId}?tab=departure-planning`);
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("tab", { name: "Decisions (Ward record)" })).toHaveAttribute("aria-selected", "true");
      // Ward Hub (9 Oct 2026): the full bed list opens from the Home tab's Every bed card.
      await page.locator("#tabBtn-attn").click();
      await page.getByRole("button", { name: "Full bed list", exact: true }).click();
      await page.locator(`[data-admission-id="${admission.id}"]`).click();
      // The destination chips live on the bed drawer's Leaving tab (WH1, Josh 3 Nov 2026).
      const drawer = page.getByTestId("bed-telemetry-drawer");
      await drawer.getByRole("tab", { name: "Leaving" }).click();
      await drawer.getByRole("button", { name: /^Show all \d+$/ }).click();
      const picker = drawer.getByRole("group", { name: "Where are they going?" });
      await expect(picker.getByRole("button")).toHaveCount(LEAVING_DESTINATIONS.length);
      await picker.getByRole("button", { name: destination.label, exact: true }).click();
      // Audit four: the drawer's leaving step is named Record discharge and asks once in its own
      // confirm. Mock-up U7 (30 Nov 2026): with a destination chosen it is the drawer's filled step.
      await drawer.getByRole("button", { name: "Record discharge", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Record discharge" })
        .getByRole("button", { name: "Record discharge", exact: true })
        .click();
      await expect(page.locator(`[data-admission-id="${admission.id}"]`)).toHaveCount(0);
      await clickRailLink(page, "/bedchart/discharges");
      await page.waitForURL((url) => url.pathname === "/bedchart/discharges");
      // Settle navigation and the saved workspace before selecting Recorded (DC4, which replaced
      // History). A click during the screen transition must not leave this journey on the Now view.
      await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0, { timeout: 15_000 });
      await expect(page.getByTestId("ward-discharge-board")).toBeVisible();
      // Page tops (Josh, 9 Nov 2026): Now and Recorded are the page's folder tabs.
      await expect(page.getByRole("tablist", { name: "Now or recorded", exact: true })).toHaveAttribute(
        "aria-busy",
        "false",
      );
      const history = page.getByTestId("ward-discharge-history");
      await history.click();
      await expect(history).toHaveAttribute("aria-selected", "true");
      // DC2 (3 Nov 2026): the filters are menus, so Going to is picked from its own list.
      await page.getByRole("button", { name: /^Going to: / }).click();
      await page.getByRole("menuitemradio", { name: destination.label, exact: true }).click();
      await expect(page.getByRole("button", { name: `Going to: ${destination.label}` })).toBeVisible();
      await page.getByRole("button", { name, exact: true }).click();
      await giveOnBehalfReason(page);
      // Drawer review (6 Nov 2026): the record opens in the kit drawer; its tabs sit in the fixed
      // head, outside the scroll body that carries the region name.
      const dischargeDrawer = page.getByTestId("ward-discharge-detail");
      const detail = page.getByRole("region", { name: "Selected discharge details" });
      await expect(detail).toContainText(destination.label);
      await dischargeDrawer.getByRole("tab", { name: "Record", exact: true }).click();
      if (destination.id === "died-on-the-ward") {
        await expect(detail.getByRole("button", { name: "Record follow-up status" })).toHaveCount(0);
      } else {
        await detail.getByRole("combobox", { name: "Arrangement status" }).selectOption("arranged");
        await detail.getByRole("button", { name: "Record follow-up status" }).click();
        await expect(detail.getByTestId("ward-discharge-follow-up-status")).toContainText("Arranged · Bed coordinator");
      }
    });
  }

  // v10: Plan departure left the hero; departure planning stays on the ward's Decisions tab.
  test("the ward's Decisions tab still holds departure planning", async ({ page }) => {
    await page.goto(`/bedchart/ward/${encodeURIComponent(release.unitId)}?tab=departure-planning`);
    await expect(page.getByRole("tab", { name: "Decisions (Ward record)" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Staffing", exact: true })).toBeVisible();
  });
});

test.describe("@mockup complete care dossier", () => {
  test("records planning, clinician responsibility and an appointment at phone width", async ({ page }) => {
    const seed = seedWardFlowState();
    const a = seed.admissions.find((a) => a.state === "occupied" && a.expectedDischargeAt !== null && a.patientId)!;
    // DC4 (3 Nov 2026): Recorded lists only the last 7 days' discharges, so a current stay's record
    // opens from its Tasks link, as a ward clinician reaches it.
    await page.goto(`/bedchart/discharges?admissionId=${a.id}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("region", { name: "BedChart data mode" })).toHaveCount(0);
    await giveOnBehalfReason(page);
    // Drawer review (6 Nov 2026): the drawer's tabs sit in its fixed head, outside the body region.
    const detail = page.getByRole("region", { name: "Selected discharge details" });
    await page.getByTestId("ward-discharge-detail").getByRole("tab", { name: "Record", exact: true }).click();
    const care = detail.getByRole("region", { name: "Care journey" });
    await care.locator("summary", { hasText: "Planning item" }).click();
    await care.getByRole("combobox", { name: "Planning item", exact: true }).selectOption("crisis_plan");
    await care.getByRole("combobox", { name: "Planning status" }).selectOption("completed");
    await care.getByRole("button", { name: "Record planning item" }).click();
    await expect(care).toContainText("crisis plan: completed");
    await care.locator("summary", { hasText: "Appointment" }).first().click();
    await care.getByRole("combobox", { name: "Responsible clinician" }).selectOption("demo-adult-clinician");
    await care.getByRole("combobox", { name: "Responsible community service" }).selectOption({ index: 1 });
    await care.getByRole("combobox", { name: "Appointment mode" }).selectOption("telephone");
    const when = new Date();
    when.setMinutes(when.getMinutes() + 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    // Typed as DD/MM/YYYY and HH:MM in the kit's date and time boxes, never the browser's picker.
    await care
      .getByLabel("Appointment date and time")
      .fill(`${pad(when.getDate())}/${pad(when.getMonth() + 1)}/${when.getFullYear()}`);
    await care
      .getByRole("textbox", { name: "Appointment time, for example 2:30 pm or 14:30" })
      .fill(`${pad(when.getHours())}:${pad(when.getMinutes())}`);
    await care.getByRole("button", { name: "Record appointment", exact: true }).click();
    await expect(care).toContainText("Dr Alex Taylor");
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await care.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(care.getByRole("alert")).toHaveCount(0);
  });
});
