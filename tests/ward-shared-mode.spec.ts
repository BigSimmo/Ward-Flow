import type { SharedSnapshot } from "@/components/ward-management/ward-shared-client-types";
import { expect, test, type Locator, type Page } from "playwright/test";
import {
  accounts,
  roleAccounts,
  openDesk,
  READY,
  POLL,
  MOVEMENT,
  type Desk,
  sharedStatus,
  placement,
  queueRow,
  revealRow,
  selectMovement,
  openUrgencyForm,
  shownTier,
  chooseOtherTier,
  anotherMovement,
  nextCommand,
  placementInert,
  plantSentinel,
  expectNoReloadSince,
} from "./helpers/ward-shared-desk";
import { personPath } from "./helpers/ward-record-url";
/**
 * Shared mode end to end (audit F-16): two coordinator desks, each signed in in its own browser
 * context, working on one shared workspace through the real local backend and PostgreSQL.
 *
 * Run it with `tests/support/ward-shared-mode-run.mjs`, which starts that stack and passes the
 * synthetic accounts and the fake sign-in service's address in the environment. The project
 * `ward-shared-mode` exists only inside that runner (playwright.config.ts).
 *
 * The workspace is one database for the whole run and these tests change it, so each test reads
 * the state it starts from instead of assuming the seed (`--repeat-each` must pass too). Synthetic
 * data only.
 */

/** The revision a desk holds, as its next background poll names it (`since`). */
async function heldRevision(page: Page): Promise<number> {
  const poll = await page.waitForRequest(
    (request) =>
      request.method() === "GET" &&
      new URL(request.url()).pathname.endsWith("/v1/workspace") &&
      new URL(request.url()).searchParams.has("since"),
    { timeout: 15_000 },
  );
  return Number(new URL(poll.url()).searchParams.get("since"));
}

test.describe.configure({ mode: "serial" });

let one: Desk;
let two: Desk;

test.beforeAll(async ({ browser }) => {
  expect(accounts, "run this spec through tests/support/ward-shared-mode-run.mjs").toHaveLength(2);
  one = await openDesk(browser, accounts[0]!);
  two = await openDesk(browser, accounts[1]!, true);
});

test.afterAll(async () => {
  await one?.context.close();
  await two?.context.close();
});

test("two signed-in desks share one workspace: a save on one reaches the other on its next poll", async () => {
  // Both desks are signed in as different coordinators and read the same queue.
  for (const desk of [one, two]) await revealRow(desk.page);

  const tier = await openUrgencyForm(one.page);
  const chosen = await chooseOtherTier(one.page, tier);
  await placement(one.page).getByRole("button", { name: "Record urgency change" }).click();
  await expect(sharedStatus(one.page)).toHaveText(new RegExp(`^${READY}`, "u"));
  await expect(queueRow(one.page)).toContainText(chosen);

  // Desk two did nothing: only its own poll can bring desk one's change.
  await expect(queueRow(two.page)).toContainText(chosen, POLL);
  await expect(sharedStatus(two.page)).toHaveText(new RegExp(`^${READY}`, "u"));
  // A new page load must read the saved record from the backend, rather than reducer state.
  await one.page.reload({ waitUntil: "domcontentloaded" });
  await expect(sharedStatus(one.page)).toHaveText(new RegExp(`^${READY}`, "u"));
  await expect(await revealRow(one.page)).toContainText(chosen);
});

test("a clash: two desks change the same record from the same revision, and the second is refused", async () => {
  // Both desks open the same form on the same revision.
  const tierOne = await openUrgencyForm(one.page);
  const tierTwo = await openUrgencyForm(two.page);
  await expect.poll(() => shownTier(two.page)).toBe(await shownTier(one.page));
  // Desk two stops polling (its clock is held) once nothing is in flight, so it keeps the revision
  // it has while desk one saves.
  await two.page.waitForLoadState("networkidle");
  await two.page.clock.pauseAt(Date.now() + 1_000);

  const first = await chooseOtherTier(one.page, tierOne);
  await placement(one.page).getByRole("button", { name: "Record urgency change" }).click();
  await expect(sharedStatus(one.page)).toHaveText(new RegExp(`^${READY}`, "u"));
  await expect(queueRow(two.page)).not.toContainText(first);

  await chooseOtherTier(two.page, tierTwo, first);
  await placement(two.page).getByRole("button", { name: "Record urgency change" }).click();
  await expect(sharedStatus(two.page)).toContainText(
    /changed this movement (?:at \d{1,2}:\d{2} [ap]m: .+|while you were looking)\. Your action was not (?:saved: .+|applied)\. Check the latest details, then try again\./u,
  );
  // The refusal carried the latest board, so desk two now shows desk one's change, not its own.
  await expect(queueRow(two.page)).toContainText(first);
  await two.page.clock.resume();
});

test("a workflow refusal from the server's engine reaches the screen as the engine's own reason", async () => {
  // The movement is accepted with transport booked. Override is not stage-gated on screen, so
  // Record override reaches the server, whose engine refuses REFER_TO_UNITS at this stage.
  const panel = await selectMovement(one.page);
  const findAnother = panel.getByTestId("ward-shortlist-find-another-bed");
  if ((await findAnother.count()) > 0) await findAnother.click();
  const candidates = panel.getByTestId("ward-shortlist-candidates-toggle");
  if ((await candidates.getAttribute("aria-expanded")) !== "true") await candidates.click();
  await panel.locator('[data-testid^="ward-shortlist-candidate-"][data-eligible="true"]').first().click();
  await panel.getByTestId("ward-shortlist-override-toggle").click();
  await panel.getByLabel(/Reason for overriding/u).selectOption("The bed information is known to be out of date");
  await panel.getByRole("button", { name: "Record override" }).click();

  // The reducer's reason for this refusal, then the shared board's "Nothing was changed.", rather
  // than the old fixed "The action was not applied. Review the workflow requirements."
  await expect(sharedStatus(one.page)).toContainText(
    /[Cc]annot refer a movement at its current stage \([^)]+\)\. Nothing was changed\./u,
  );
  await expect(sharedStatus(one.page)).not.toContainText("Review the workflow requirements");
  await expect(panel).not.toContainText("Overridden by a human coordinator");
});

test("keyboard focus: after a shared save the activated control still has focus", async () => {
  const { page } = one;
  // Capacity redesign (31 Oct 2026): the old ward detail and its "Request ward update" are gone.
  // The "This shift" card's "Ask <ward> to confirm its beds" is the same shared save
  // (REQUEST_CAPACITY_REFRESH). REG-117: a ward already asked is not asked again, so the same place
  // then offers "Open" for that ward, and focus must land there, never on the page body.
  // (The ward panel's "Ask the ward" is disabled once asked, so it cannot hold focus.) The sign-in
  // lives in this tab's session storage, so a full navigation keeps it.
  await page.goto("/bedchart/capacity", { waitUntil: "domcontentloaded" });
  await expect(sharedStatus(page)).toContainText(READY, { timeout: 30_000 });
  const shift = page.getByTestId("ward-capacity-screen").getByRole("region", { name: "Bed counts confirmed" });
  const request = shift.getByRole("button", { name: /^Ask .+ to confirm its beds$/u });
  await expect(request, "fixture assumption: at least one ward has not confirmed its beds this shift").toBeVisible();
  const asked = ((await request.getAttribute("aria-label")) ?? "").replace(/^Ask (.+) to confirm its beds$/u, "$1");
  await request.focus();
  // Note whether the part of the board holding the control goes inert while the save is out, as it
  // must (audit F-09); inert is what drops focus, so without it this test would prove nothing.
  await request.evaluate((control) => {
    const flag = window as unknown as { wardControlWentInert?: boolean };
    flag.wardControlWentInert = false;
    new MutationObserver((changes) => {
      if (changes.some((change) => (change.target as Element).hasAttribute("inert") && change.target.contains(control)))
        flag.wardControlWentInert = true;
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["inert"] });
  });
  await page.keyboard.press("Enter");

  await expect(page.getByText(`Asked ${asked} to confirm its beds.`, { exact: true }).first()).toBeVisible();
  await expect(sharedStatus(page)).toHaveText(new RegExp(`^${READY}`, "u"));
  expect(
    await page.evaluate(() => (window as unknown as { wardControlWentInert?: boolean }).wardControlWentInert),
  ).toBe(true);
  await expect(request).toHaveCount(0);
  await expect(shift.getByRole("button", { name: "Open", exact: true })).toBeFocused();

  // Leave the desk where the other tests expect it (--repeat-each runs them again).
  await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
  await expect(sharedStatus(page)).toContainText(READY, { timeout: 30_000 });
});

test("different records at once: two desks change different records from the same revision, and both saves land on both desks", async () => {
  // The preceding capacity save advances revision without changing urgency labels.
  // Reload both boards before forms so this case begins from the same accepted save base.
  await Promise.all([
    one.page.reload({ waitUntil: "domcontentloaded" }),
    two.page.reload({ waitUntil: "domcontentloaded" }),
  ]);
  for (const desk of [one, two]) await expect(sharedStatus(desk.page)).toHaveText(new RegExp(`^${READY}`, "u"), POLL);
  const other = await anotherMovement(two.page);
  for (const desk of [one, two]) for (const movement of [MOVEMENT, other]) await revealRow(desk.page, movement);
  // Both desks read both tiers alike on Waiting, before each opens its own movement's Placement
  // (r10: Placement opens over Home from Waiting, so a desk sees only its own movement there).
  for (const movement of [MOVEMENT, other])
    await expect.poll(() => shownTier(two.page, movement)).toBe(await shownTier(one.page, movement));
  // Desk one changes the movement, desk two a different one, both from the board they hold now.
  const tierOne = await openUrgencyForm(one.page);
  const tierTwo = await openUrgencyForm(two.page, other);
  // Matching tiers do not prove matching revisions: an earlier save elsewhere may not have reached
  // one desk yet. Wait until both desks' polls name the same revision before holding desk two.
  await expect
    .poll(async () => {
      const [held1, held2] = await Promise.all([heldRevision(one.page), heldRevision(two.page)]);
      return held1 === held2;
    }, POLL)
    .toBe(true);
  // Desk two holds its revision (its poll cannot fire) so it cannot pick up desk one's save first.
  await two.page.waitForLoadState("networkidle");
  await two.page.clock.pauseAt(Date.now() + 1_000);
  const first = await chooseOtherTier(one.page, tierOne);
  const second = await chooseOtherTier(two.page, tierTwo, undefined, other);

  // Both desks save at the same moment.
  const [sentOne, sentTwo] = await Promise.all([
    nextCommand(one.page),
    nextCommand(two.page),
    placement(one.page).getByRole("button", { name: "Record urgency change" }).click(),
    placement(two.page).getByRole("button", { name: "Record urgency change" }).click(),
  ]);
  // Both were sent against the same revision, so whichever landed second was checked as stale.
  expect(sentOne.postDataJSON().expectedRevision).toBe(sentTwo.postDataJSON().expectedRevision);
  expect((await sentOne.response())?.status()).toBe(200);
  expect((await sentTwo.response())?.status()).toBe(200);
  await two.page.clock.resume();

  // Neither desk was told its record changed under it, and both show both changes.
  for (const desk of [one, two]) {
    await expect(sharedStatus(desk.page)).toHaveText(new RegExp(`^${READY}`, "u"), POLL);
    // Each desk's Placement shows one movement, so both are read from Waiting.
    await expect(await revealRow(desk.page)).toContainText(first, POLL);
    await expect(await revealRow(desk.page, other)).toContainText(second, POLL);
  }
  // And a new page load reads both from the backend.
  await one.page.reload({ waitUntil: "domcontentloaded" });
  await expect(sharedStatus(one.page)).toHaveText(new RegExp(`^${READY}`, "u"), { timeout: 30_000 });
  await expect(await revealRow(one.page)).toContainText(first);
  await expect(await revealRow(one.page, other)).toContainText(second);
});

test("a desk that loses its network says it is not connected, then catches up without a reload when it returns", async () => {
  for (const desk of [one, two]) {
    await expect(sharedStatus(desk.page)).toHaveText(new RegExp(`^${READY}`, "u"), POLL);
    // Home v7 (Josh, 22 Oct 2026): Placement opens only once a patient is chosen, so each desk
    // chooses the movement before the network drops.
    await selectMovement(desk.page);
  }
  await plantSentinel(one.page);

  // Desk one loses its network: its next poll fails, it says so and stops taking changes.
  await one.context.setOffline(true);
  await expect(sharedStatus(one.page)).toContainText("Connection unavailable", POLL);
  await expect(sharedStatus(one.page).getByRole("button", { name: "Retry" })).toBeVisible();
  // PR #675: while its access is still current, an outage keeps the board readable and its dated
  // reports printable, so the page is not inert. It still takes no changes: a save is refused in
  // the browser and nothing is sent.
  expect(await placementInert(one.page)).toBe(false);
  const sentWhileOffline: string[] = [];
  one.page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/v1/workspace/commands"))
      sentWhileOffline.push(request.url());
  });
  const offlineTier = await openUrgencyForm(one.page);
  await chooseOtherTier(one.page, offlineTier);
  await placement(one.page).getByRole("button", { name: "Record urgency change" }).click();

  // Meanwhile desk two saves a change.
  const tier = await openUrgencyForm(two.page);
  const chosen = await chooseOtherTier(two.page, tier);
  await placement(two.page).getByRole("button", { name: "Record urgency change" }).click();
  await expect(sharedStatus(two.page)).toHaveText(new RegExp(`^${READY}`, "u"));
  await expect(queueRow(two.page)).toContainText(chosen);
  await expect(queueRow(one.page)).not.toContainText(chosen);
  await expect(sharedStatus(one.page)).toContainText("Connection unavailable");
  // Desk one's refused save never left the browser.
  expect(sentWhileOffline).toEqual([]);

  // The network returns. Without Retry or a reload, desk one's own poll reconnects and catches up.
  await one.context.setOffline(false);
  await expect(sharedStatus(one.page)).toHaveText(new RegExp(`^${READY}`, "u"), POLL);
  await expect(queueRow(one.page)).toContainText(chosen, POLL);
  expect(await placementInert(one.page)).toBe(false);
  await expectNoReloadSince(one.page, "the network dropping and returning");
});

async function openSharedBoard(page: Page, path: string) {
  await page.goto(path);
  await expect(sharedStatus(page)).toHaveText(new RegExp(`^${READY}`, "u"), POLL);
}

/** Audit 2 (#1565): intercept the synthetic workspace poll, not the gesture, to control its timing. */
async function pressThroughSharedUpdate(
  page: Page,
  control: Locator,
  rowSelector: string,
  reorder: (state: SharedSnapshot["payload"]["state"]) => void,
  verifyOpening: () => Promise<void>,
) {
  await control.click({ trial: true });
  // Let scroll-into-view and browser scroll anchoring settle before measuring the pointer point.
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  const box = await control.boundingBox();
  expect(box).not.toBeNull();
  const point = { x: box!.x + Math.min(6, box!.width / 2), y: box!.y + box!.height / 2 };
  const original = await control.evaluate((node, selector) => {
    const row = node.closest(selector);
    return row?.id || row?.getAttribute("data-release-id") || row?.getAttribute("data-testid");
  }, rowSelector);
  expect(original).toBeDefined();
  const atPointer = () =>
    page.evaluate(
      ({ x, y, selector }) => {
        const row = document.elementFromPoint(x, y)?.closest(selector);
        return row?.id || row?.getAttribute("data-release-id") || row?.getAttribute("data-testid") || null;
      },
      { ...point, selector: rowSelector },
    );
  expect(await atPointer()).toBe(original);
  expect(await control.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), point)).toBe(true);
  await page.mouse.move(point.x, point.y);
  const workspace = (url: URL) => url.pathname === "/v1/workspace";
  await page.mouse.down();
  let pressed = true;
  try {
    await expect(control).toBeFocused();
    await page.route(workspace, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const url = new URL(route.request().url());
      const latest = Number(url.searchParams.get("since"));
      url.searchParams.delete("since");
      url.searchParams.delete("context");
      const response = await route.fetch({ url: url.href });
      expect(response.ok()).toBe(true);
      const body = (await response.json()) as { snapshot: SharedSnapshot };
      expect(body.snapshot).toBeDefined();
      reorder(body.snapshot.payload.state);
      body.snapshot.revision = Math.max(latest, body.snapshot.revision + 1);
      await route.fulfill({ response, json: body });
    });
    // The old coordinates now hit another real row, while the intended control still exists.
    await expect
      .poll(async () => {
        const hit = await atPointer();
        return hit !== null && hit !== original;
      }, POLL)
      .toBe(true);
    await expect(control).toBeVisible();
    await page.mouse.up();
    pressed = false;
    await verifyOpening();
  } finally {
    if (pressed) await page.mouse.up();
    await page.unroute(workspace);
  }
}

test("live re-sort keeps a real pointer press on its intended person across four boards", async () => {
  const { page } = one;
  await test.step("ED", async () => {
    await openSharedBoard(page, "/bedchart/ed/fsh-ed");
    const target = "WF-029";
    await pressThroughSharedUpdate(
      page,
      page.getByTestId(`ward-ed-row-name-${target}`),
      "tr[data-origin-ed]",
      (state) => {
        // A person still waiting: since Q13 (26 Dec 2026) people who left sit at the foot, so a copy of a
        // departed journey (WF-306) no longer lands above the intended row.
        const template = state.movements.find((item) => item.id === "WF-322")!;
        const oldest = Math.min(...state.movements.map((item) => item.openedAt));
        state.movements = [{ ...template, id: "WF-SYN-LIVE-ED", openedAt: oldest - 30 }, ...state.movements];
      },
      () =>
        expect(page.locator("tr[data-origin-ed][data-selected=true]")).toHaveAttribute(
          "data-testid",
          `ward-ed-patient-${target}`,
        ),
    );
  });
  await test.step("Referrals", async () => {
    await openSharedBoard(page, "/bedchart/referrals");
    const target = "RF-005";
    await pressThroughSharedUpdate(
      page,
      page.getByTestId(`ward-referral-board-select-${target}`),
      "tr[data-referral-id]",
      (state) => {
        const template = state.referrals.find((item) => item.id === "RF-015")!;
        const oldest = Math.min(...state.referrals.map((item) => item.raisedAt));
        state.referrals = [{ ...template, id: "RF-SYN-LIVE", urgency: 1, raisedAt: oldest - 30 }, ...state.referrals];
      },
      () =>
        expect(
          page.getByTestId("ward-referral-detail").getByTestId(`ward-referral-inspector-priority-${target}`),
        ).toBeVisible(),
    );
  });
  await test.step("Ward", async () => {
    await openSharedBoard(page, "/bedchart/board/rph-adult-secure");
    const targetId = "AD-RPHS-11";
    const target = page.locator("#ward-board-tile-" + targetId);
    const bedRecord = page.getByTestId("bed-telemetry-drawer");
    await expect(bedRecord).toBeHidden();
    await pressThroughSharedUpdate(
      page,
      target,
      "[data-testid=ward-board-beds] button[id]",
      (state) => {
        const intended = state.admissions.find((item) => item.id === targetId)!;
        const oldest = Math.min(
          ...state.admissions
            .filter((item) => item.unitId === intended.unitId)
            .map((item) => item.arrivedAt ?? Infinity),
        );
        // Move the same stay to the front without duplicating an occupied numbered bed.
        intended.arrivedAt = oldest - 2 * 24 * 60;
      },
      async () => {
        // The old board URL redirects to Ward's Grid view, where a tile opens the ward bed record.
        await expect(bedRecord).toBeVisible();
        await expect(bedRecord.getByRole("link", { name: "Patient page", exact: true })).toHaveAttribute(
          "href",
          personPath("PT-036"),
        );
      },
    );
  });
  await test.step("Discharges", async () => {
    await openSharedBoard(page, "/bedchart/discharges");
    const target = page.getByTestId("ward-discharge-group-expected").locator("tr[data-release-id]").nth(1);
    await expect(target).toBeVisible();
    const id = await target.getAttribute("data-release-id");
    const original = page.locator(`tr[data-release-id="${id}"]`);
    await pressThroughSharedUpdate(
      page,
      original.getByRole("button").first(),
      "tr[data-release-id]",
      (state) => {
        const expected = state.bedReleases.filter((item) => item.state === "expected");
        const oldest = Math.min(...expected.map((item) => item.expectedAt));
        // Reschedule an existing release without adding a second release for its admission.
        expected[0]!.expectedAt = oldest - 60;
      },
      async () => {
        await expect(page.getByTestId("ward-discharge-detail")).toBeVisible();
        await expect(page.locator("tr[data-release-id][data-selected=true]")).toHaveAttribute("data-release-id", id!);
      },
    );
  });
});

/**
 * Audit R18: one signed-in journey per other desk role, on the same shared workspace. Each desk holds one
 * membership the runner granted (tests/support/ward-shared-mode-run.mjs), so the server, not the page,
 * decides its role and place. Each journey proves the desk lands on its own home, shows that home's own
 * screen, and never offers the coordinator's write controls: the Placement drawer's "Record urgency
 * change" on Home and the Capacity screen's "Ask <ward> to confirm its beds".
 */
const ROLE_JOURNEYS = [
  {
    role: "ward",
    title:
      "signed-in ward desk: lands on its own home, sees its own screen and none of the coordinator's write controls",
    label: "Nurse in charge",
    home: /\/bedchart\/ward\/rph-adult-secure$/u,
    screen: "ward-unit-screen",
    capacityOpens: false,
  },
  {
    role: "ed",
    title: "signed-in ed desk: lands on its own home, sees its own screen and none of the coordinator's write controls",
    label: "ED clinician",
    home: /\/bedchart\/ed\/fsh-ed$/u,
    screen: "ward-ed-screen",
    capacityOpens: false,
  },
  {
    role: "bed_manager",
    title:
      "signed-in bed_manager desk: lands on its own home, sees its own screen and none of the coordinator's write controls",
    label: "Site bed manager",
    home: /\/bedchart\/capacity$/u,
    screen: "ward-capacity-screen",
    capacityOpens: true,
  },
  {
    role: "officer",
    title:
      "signed-in officer desk: lands on its own home, sees its own screen and none of the coordinator's write controls",
    label: "Transport officer",
    home: /\/bedchart\/transport\/officer$/u,
    screen: "ward-officer-screen",
    capacityOpens: false,
  },
  {
    role: "executive",
    title:
      "signed-in executive desk: lands on its own home, sees its own screen and none of the coordinator's write controls",
    label: "Executive",
    home: /\/bedchart\/statistics$/u,
    screen: "ward-statistics-screen",
    capacityOpens: true,
  },
] as const;

for (const journey of ROLE_JOURNEYS) {
  test(journey.title, async ({ browser }) => {
    const account = roleAccounts.find((candidate) => candidate.role === journey.role);
    expect(
      account,
      `run this spec through tests/support/ward-shared-mode-run.mjs (no ${journey.role} desk)`,
    ).toBeDefined();
    const ready = new RegExp(`^${journey.label}, .+ · shared synthetic workspace`, "u");
    const desk = await openDesk(browser, account!, false, {}, `${journey.label}, `);
    try {
      const { page } = desk;
      // It lands on its own home, not the coordinator's Home, and says who it works as.
      await expect(page).toHaveURL(journey.home, { timeout: 30_000 });
      await expect(sharedStatus(page)).toHaveText(ready, POLL);
      await expect(page.getByTestId(journey.screen)).toBeVisible();

      // The coordinator's Home is not this desk's: its Placement drawer and write control never show.
      await page.goto("/bedchart", { waitUntil: "domcontentloaded" });
      await expect(sharedStatus(page)).toHaveText(ready, POLL);
      await expect(page.getByTestId("ward-home-placement")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Record urgency change" })).toHaveCount(0);

      // Only the coordinator asks a ward to confirm its beds; this desk may or may not open Capacity.
      await page.goto("/bedchart/capacity", { waitUntil: "domcontentloaded" });
      await expect(sharedStatus(page)).toHaveText(ready, POLL);
      if (journey.capacityOpens)
        await expect(page.getByTestId(/^ward-capacity(-executive)?-screen$/u).first()).toBeVisible();
      else await expect(page.getByTestId("ward-capacity-screen")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Ask .+ to confirm its beds$/u })).toHaveCount(0);
    } finally {
      await desk.context.close();
    }
  });
}
