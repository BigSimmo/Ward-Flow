import { expect, test, type BrowserContextOptions, type Page, type TestInfo } from "playwright/test";
import { expectAccessible, isPhoneLayout } from "./helpers/ward-release-gate";
import {
  accounts,
  openDesk,
  READY,
  POLL,
  type Desk,
  sharedStatus,
  placement,
  revealRow,
  openUrgencyForm,
  chooseOtherTier,
  nextCommand,
} from "./helpers/ward-shared-desk";
import { phoneMenuButton } from "./helpers/phone-menu-button";

/** These journeys run through the real local backend, PostgreSQL and synthetic Auth runner. */
let desk: Desk;

function deviceOptions(info: TestInfo): BrowserContextOptions {
  const { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = info.project.use;
  return { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent };
}

async function ready(page: Page) {
  await expect(sharedStatus(page)).toHaveText(new RegExp(`^${READY}`, "u"), { timeout: 30_000 });
}

async function showPhoneBeds(page: Page) {
  const more = page.getByRole("button", { name: /^Show \d+ more beds?$/u });
  if (await more.count()) await more.click();
  return page.getByTestId("ward-phone-round-list");
}

test.beforeEach(async ({ browser }, info) => {
  expect(accounts, "run through tests/support/ward-shared-mode-run.mjs").toHaveLength(2);
  // Install before the first app script creates its freshness and poll timers. Installing after
  // ready would leave those native timers outside fastForward's clock.
  desk = await openDesk(browser, accounts[0]!, true, deviceOptions(info));
});

test.afterEach(async ({}, info) => {
  if (desk?.page && info.status !== info.expectedStatus)
    await info.attach("failure: shared recovery", {
      body: await desk.page.screenshot({ fullPage: true, animations: "disabled" }).catch(() => Buffer.alloc(0)),
      contentType: "image/png",
    });
  await desk?.context.close();
});

test("offline recovery: a save accepted before reload is checked by receipt and is never replayed", async ({}, info) => {
  const { page } = desk;
  const tier = await openUrgencyForm(page);
  const chosen = await chooseOtherTier(page, tier);
  const sent: string[] = [];
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let accepted!: () => void;
  const committed = new Promise<void>((resolve) => {
    accepted = resolve;
  });
  await page.route("**/v1/workspace/commands", async (route) => {
    sent.push(route.request().postDataJSON().commandId);
    // Commit once through the real HTTP handler, then lose only its reply to this desk.
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    accepted();
    await hold;
    await route.fulfill({ response }).catch(() => {});
  });
  try {
    await placement(page).getByRole("button", { name: "Record urgency change" }).click();
    await committed;
    const journal = await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("wardflow:pending-commands-v2") ?? "null"),
    );
    expect(journal).toEqual({ version: 2, entries: [expect.objectContaining({ commandId: sent[0], phase: "sent" })] });
    expect(Object.keys(journal.entries[0]).sort()).toEqual(["commandId", "expiresAt", "phase", "receiptScope"]);
    await expectAccessible(page, info, "accepted reply lost, metadata-only recovery held");
    page.once("dialog", (dialog) => void dialog.accept());
    const receipt = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/v1/workspace/receipt" && response.url().includes(sent[0]!),
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    expect((await receipt).status()).toBe(200);
    await ready(page);
    await expect(
      page.getByText("The previous uncertain save was accepted. Review the refreshed board before acting again.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(await revealRow(page)).toContainText(chosen);
    expect(sent).toHaveLength(1);
    expect(await page.evaluate(() => sessionStorage.getItem("wardflow:pending-commands-v2"))).toBeNull();
    await expectAccessible(page, info, "receipt checked, saved tier visible after reload");
    await page.getByRole("button", { name: "Dismiss", exact: true }).click();
    await expect(page.getByRole("list", { name: "Recovered changes" })).toHaveCount(0);
    await expect(page.getByTestId("ward-shared-recovery-outcome")).toBeFocused();
    await expectAccessible(page, info, "recovery outcomes dismissed with focus retained");
  } finally {
    release();
    await page.unroute("**/v1/workspace/commands");
  }
});

test("stale board: five minutes without a successful refresh shows its time and one keyboard retry", async ({}, info) => {
  const { page } = desk;
  await page.goto("/bedchart/capacity", { waitUntil: "domcontentloaded" });
  await ready(page);
  let mode: "fail" | "hold" = "fail";
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let attempts = 0;
  let fullReads = 0;
  const workspace = (url: URL) => url.pathname === "/v1/workspace";
  await page.route(workspace, async (route) => {
    attempts++;
    if (!new URL(route.request().url()).search) fullReads++;
    if (mode === "fail") return route.abort("connectionfailed");
    await hold;
    await route.continue().catch(() => {});
  });
  try {
    const beforeJump = await page.evaluate(() => Date.now());
    await page.clock.fastForward(4_000);
    await expect(sharedStatus(page)).toContainText("Connection unavailable", POLL);
    await page.clock.fastForward(300_001);
    expect((await page.evaluate(() => Date.now())) - beforeJump).toBeGreaterThanOrEqual(304_001);
    await expect.poll(() => fullReads).toBeGreaterThan(0);
    await expect(sharedStatus(page)).toContainText(/Stale\. Last updated at \d{1,2}:\d{2} [ap]m/u);
    await expectAccessible(page, info, "five-minute stale board with last good refresh time");
    const retry = sharedStatus(page).getByRole("button", { name: "Retry", exact: true });
    await retry.focus();
    // Park the periodic timer so the held request below is the actual keyboard retry.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
    mode = "hold";
    const before = attempts;
    await page.keyboard.press("Enter");
    await expect(sharedStatus(page)).toContainText("Retrying");
    await expect(sharedStatus(page).getByRole("button", { name: "Retry", exact: true })).toHaveCount(0);
    expect(await sharedStatus(page).evaluate((status) => status === document.activeElement)).toBe(true);
    await expect.poll(() => attempts).toBe(before + 1);
    release();
    await page.clock.resume();
    await ready(page);
    await expect(sharedStatus(page)).not.toContainText("Stale");
    await expectAccessible(page, info, "keyboard retry refreshed the existing board");
  } finally {
    release();
    await page.unroute(workspace);
    await page.clock.resume();
  }
});

test("Activity Undo: a desk reviews its own bed closure and waits for the server to confirm the inverse", async ({}, info) => {
  const { page } = desk;
  await page.goto("/bedchart/ward/rph-adult-secure", { waitUntil: "domcontentloaded" });
  await ready(page);
  const phone = isPhoneLayout(page);
  let bedId: string | null = null;
  let phoneReadyName: RegExp | undefined;
  // Follow each device's real bed controls, choosing an actual empty bed in the fixture.
  if (phone) {
    const rows = await showPhoneBeds(page);
    // The row is named by the words it shows, in order ("Bed 07 Ready"), with no aria-label (axe 4.14).
    const bed = rows.getByRole("button", { name: /^Bed \d+ Ready\b/u }).first();
    await expect(bed).toBeVisible();
    const number = /Bed\s*(\d+)/u.exec((await bed.textContent()) ?? "")?.[1];
    expect(number).toBeDefined();
    phoneReadyName = new RegExp(`^Bed ${number} Ready\\b`, "u");
    // An empty bed opens its own panel in one tap; there is nobody in it to review.
    await bed.click();
  } else {
    await page.getByRole("button", { name: "Full bed list", exact: true }).click();
    const bed = page.locator('[data-testid^="ward-bed-card-"][data-state="ready"]').first();
    await expect(bed).toBeVisible();
    bedId = await bed.getAttribute("data-testid");
    await bed.click();
  }
  const request = nextCommand(page);
  await page.getByTestId("ward-drawer-close-bed").click();
  // A14-19, item 189: the press opens the reasons in place; Not given closes it with no reason.
  await page.getByTestId("ward-drawer-close-reason-not-given").click();
  const command = await request;
  expect((await command.response())?.status()).toBe(200);
  const commandId = command.postDataJSON().commandId as string;
  await ready(page);
  if (phone) await expect(page.getByTestId("ward-drawer-reopen-bed")).toBeVisible();
  else await expect(page.getByTestId(bedId!)).toHaveAttribute("data-state", "closed");
  // Item 182 (D-483): under 40rem the bed drawer opens as a page, and its labelled way out is Back.
  if (phone) await page.getByTestId("wf-sheet-page-back").last().click();
  else await page.getByRole("button", { name: "Close bed drawer", exact: true }).click();
  // Josh, 8 Nov 2026: the coordinator's phone dock carries Tools in Activity's place, so a phone
  // opens Activity from the Menu's Activity row. On a ward page Back stands in the Menu's place,
  // and Back follows this shared desk's history from earlier tests, so the phone goes Home from the
  // dock instead (a client-side step, so this desk's own commands stay in memory). Activity is one
  // panel on every page, so the closure still shows there.
  if (phone) {
    const menu = phoneMenuButton(page);
    if (!(await menu.isVisible())) {
      await page.getByTestId("ward-phone-dock-link").filter({ hasText: /^Home/u }).click();
      await expect(page).toHaveURL(/\/bedchart\/?(?:\?.*)?$/u);
      await ready(page);
    }
    await expect(menu).toBeVisible();
    await menu.click();
    await page.getByTestId("ward-phone-menu-activity-row").click();
  } else {
    await page
      .getByRole("button", { name: /^Activity(?:\b|$)/u })
      .filter({ visible: true })
      .first()
      .click();
  }
  const activity = page.getByTestId("ward-bar-activity-sheet");
  await activity.getByRole("tab", { name: /^Recent/u }).click();
  const own = activity.locator(`[data-own-command-id="${commandId}"]`);
  await expect(own).toHaveCount(1);
  await own.getByRole("button", { name: "Review your change", exact: true }).click();
  await expect(own.getByRole("button", { name: "Undo this change", exact: true })).toBeEnabled();
  await expectAccessible(page, info, "own command identified with eligible Undo");
  const inverse = nextCommand(page);
  await own.getByRole("button", { name: "Undo this change", exact: true }).click();
  expect((await (await inverse).response())?.status()).toBe(200);
  await expect(own).toContainText("Undone. The shared board confirmed the change.");
  await expect(own).not.toContainText("A later change replaced this one");
  await expectAccessible(page, info, "Activity reports the confirmed inverse");
  // A phone went Home to reach the Menu, so it loads the ward page afresh rather than reloading Home.
  if (phone) await page.goto("/bedchart/ward/rph-adult-secure", { waitUntil: "domcontentloaded" });
  else await page.reload({ waitUntil: "domcontentloaded" });
  await ready(page);
  if (phone) {
    const rows = await showPhoneBeds(page);
    await expect(rows.getByRole("button", { name: phoneReadyName! })).toBeVisible();
  } else await expect(page.getByTestId(bedId!)).toHaveAttribute("data-state", "ready");
});

test("sign-out return: cancelling preserves a waiting change and confirmed sign-out returns only to the authorised screen", async ({}, info) => {
  const { page } = desk;
  await page.goto("/bedchart/capacity", { waitUntil: "domcontentloaded" });
  await ready(page);
  await page.evaluate(() => history.replaceState(history.state, "", "/bedchart/capacity?display=ignored#ignored"));
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/workspace/commands", async (route) => {
    await hold;
    await route.abort("connectionfailed").catch(() => {});
  });
  try {
    const request = nextCommand(page);
    // REG-117: a ward already asked is not asked again, and earlier tests may have used the page's own
    // "Ask" button, so the change here is the same request from another ward's panel.
    await page.locator('[data-testid^="capacity-map-ward-"]').first().click();
    await page.getByRole("button", { name: "Ask the ward", exact: true }).click();
    await request;
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Ask the ward", exact: true })).toBeHidden();
    const status = page.getByTestId("ward-shared-status-bar");
    // R2-50-03: this desk's downtime pack is not printed, so sign-out asks about that first, then about
    // the waiting change.
    const signOutPastPack = async () => {
      await status.getByRole("button", { name: "Sign out", exact: true }).click();
      const pack = page.getByRole("alertdialog", { name: "Sign out without printing the pack?" });
      await pack.getByRole("button", { name: "Sign out", exact: true }).click();
    };
    await signOutPastPack();
    const confirm = page.getByRole("alertdialog", { name: "Sign out with changes waiting?" });
    await expect(confirm).toContainText("A change already sent may still have been saved");
    // r10 dialog words: the quiet way out is "Cancel" (was "Stay here").
    await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(status).toContainText("Not confirmed yet");
    await expectAccessible(page, info, "voluntary sign-out cancelled, pending command retained");
    await signOutPastPack();
    await confirm.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByLabel("Email")).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("wardflow:pending-commands-v2"))).toBeNull();
    release();
    await page.unroute("**/v1/workspace/commands");
    await page.getByLabel("Email").fill(accounts[0]!.email);
    await page.getByLabel("Password", { exact: true }).fill(accounts[0]!.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await ready(page);
    await expect(page).toHaveURL(/\/bedchart\/capacity$/u);
    await expect(page.getByTestId("ward-capacity-screen")).toBeVisible();
    await expectAccessible(page, info, "signed in on authorised screen without record, query or fragment");
  } finally {
    release();
    await page.unroute("**/v1/workspace/commands");
  }
});
