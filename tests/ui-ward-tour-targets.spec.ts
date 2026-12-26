import { expect, test, type Page } from "playwright/test";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { homeHrefFor, type WardAccess } from "@/components/ward-management/ward-role-access";

/**
 * HF-04 (help and tour audit, 26 Oct 2026): every desk's tour, walked on its real home screen,
 * lights the controls it talks about. Four coordinator steps lost their spotlight when Home's labels
 * changed and no check noticed (HF-03), so this walks each desk on a desktop and a phone and fails
 * when a step that should point at a control shows only a card in the middle of the screen.
 *
 * Each desk is signed in the way `?flags=role-access:on` signs one in locally: its role and place
 * ids in session storage. The config marks every tour seen, so none starts by itself; the test opens
 * it the way Help's Take the tour does. Steps whose control only shows with data (an empty list) are
 * left out of the lists below, as the tour allows. The "more-" steps (`ward-tour-more-steps.ts`,
 * 2 Nov 2026) light the header, Help and the menu entries for the desk's other screens.
 */

type Desk = { role: string; scope: Record<string, unknown> };

const DESKS: Record<string, Desk> = {
  coordinator: { role: "coordinator", scope: { kind: "statewide" } },
  ward: { role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } },
  ed: { role: "ed", scope: { kind: "ed", edId: "fsh-ed" } },
  community: { role: "community", scope: { kind: "team", teamName: "Albany" } },
  officer: { role: "officer", scope: { kind: "jobs" } },
  bed_manager: { role: "bed_manager", scope: { kind: "site", siteCode: "FSH" } },
  executive: { role: "executive", scope: { kind: "statewide" } },
  admin: { role: "admin", scope: { kind: "statewide" } },
};

/**
 * The steps that must light a control on the desk's home, by device. A desk's welcome opens centred
 * since the desk banner shows only in a preview (Josh, 27 Oct 2026), so only the coordinator's lights one.
 */
const LIT: Record<"desk" | "phone", Record<string, readonly string[]>> = {
  desk: {
    coordinator: [
      "welcome",
      "shift",
      "menu",
      "pressure",
      "eds",
      "shortlist",
      "new-referral",
      "search",
      "tasks",
      "tools",
      ...["more-capacity", "more-waiting", "more-activity", "more-learn"],
    ],
    ward: [
      // No "raise": off the phone the ward raises a referral from a bed's More menu (D-159), so that step is centred.
      ...["you", "hero", "checking", "confirm", "beds", "answer", "decisions", "brief", "pin"],
      ...["more-coming", "more-search", "more-alerts", "more-learn"],
    ],
    ed: [
      "you",
      "card",
      "row",
      "form",
      "next",
      "raise",
      "find-bed",
      "more-referrals",
      "more-search",
      "more-alerts",
      "more-learn",
    ],
    community: [
      "you",
      "hero",
      "actions",
      "contact",
      "raise",
      "menu",
      "more-referrals",
      "more-search",
      "more-alerts",
      "more-learn",
    ],
    officer: [
      ...["you", "summary", "jobs", "next", "stepper", "history", "copy", "alerts"],
      ...["more-on-call", "more-activity", "more-learn"],
    ],
    bed_manager: [
      "menu",
      "hero",
      "mismatch",
      "meeting",
      "held-up",
      "map",
      "help",
      "more-movements",
      "more-waiting",
      "more-discharges",
      "more-learn",
    ],
    executive: [
      "menu",
      "service",
      "hero",
      "tabs",
      "export",
      "trends",
      "more-capacity",
      "more-board-time",
      "more-learn",
    ],
    admin: ["review", "record-review", "more-settings", "more-board-time", "more-learn"],
  },
  phone: {
    coordinator: [
      "welcome",
      "chips",
      "eds",
      "queue",
      "create",
      "dock",
      "search",
      "menu",
      "help",
      "more-service",
      "more-learn",
    ],
    ward: [
      "hero",
      "confirm",
      "tabs",
      "answer",
      "create",
      "dock",
      "pin",
      "help",
      "more-coming",
      "more-search",
      "more-learn",
    ],
    // ce1975388 (31 Oct 2026): the ED hero's Raise referral is gone, so the phone tour leaves a new
    // referral to its Create step and has no raise step of its own.
    ed: ["card", "row", "create", "dock", "find-bed", "help", "more-referrals", "more-search", "more-learn"],
    // Albany has no patients, so its phone page shows one empty card in place of the lists' tabs (F57).
    community: ["hero", "chips", "create", "dock", "help", "more-referrals", "more-search", "more-learn"],
    officer: ["hero", "next", "jobs", "dock", "help", "more-on-call", "more-learn"],
    bed_manager: ["hero", "tabs", "mismatch", "dock", "help", "more-waiting", "more-search", "more-learn"],
    executive: ["hero", "tabs", "trends", "dock", "help", "more-capacity", "more-learn"],
    admin: ["review", "dock", "help", "more-settings", "more-learn"],
  },
};

/**
 * A tablet (746 to 1000px, 5 Nov 2026) keeps the desktop steps, but its rail sits behind the bar's
 * Menu button. The coordinator's welcome opens centred there, and Placement sits below the fold of
 * the one-column Home, so those two show a centred card. Every other desktop step lights its control.
 */
const TABLET_CENTRED: Record<string, readonly string[]> = { coordinator: ["welcome", "shortlist"] };
const TABLET_LIT: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries(LIT.desk).map(([name, ids]) => [name, ids.filter((id) => !TABLET_CENTRED[name]?.includes(id))]),
);

async function signIn(page: Page, desk: Desk): Promise<void> {
  await page.addInitScript((access) => {
    window.sessionStorage.setItem("wardflow:access-desk-v1", JSON.stringify(access));
  }, desk);
  // Straight to the desk's own home, where the tour walks anyway. A desk whose Home is closed
  // (Executive) is otherwise sent on from /bedchart, and a tour opened during that replace
  // started on the page being left and closed with it, one run in three.
  const home = homeHrefFor(desk as WardAccess, communityTeamSlug);
  await page.goto(`${home}?flags=role-access:on`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
}

/** Opens the tour, lets it reach the desk's home, and returns each step with whether it was lit. */
async function walkTour(page: Page): Promise<Map<string, boolean>> {
  const card = page.getByTestId("ward-tour-card");
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(new CustomEvent("ward-flow-open-help", { detail: { view: "tour" } })),
    );
    await expect(card).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  // The tour goes to the desk's home first. Let that page settle before reading the first step.
  await page.waitForLoadState("networkidle");
  const seen = new Map<string, boolean>();
  for (let index = 0; index < 20; index++) {
    const id = (await card.getAttribute("data-step")) ?? "";
    // Lit means a spotlight round something a person can see: at least 20px each way. The phone
    // "What needs you" step once lit a 16px empty strip of the folded hero (8 Nov 2026).
    const spot = page.locator('[data-testid="ward-tour-spot"]:not([data-held])');
    const lit = await expect
      .poll(
        async () => {
          if ((await spot.count()) !== 1) return false;
          const box = await spot.boundingBox();
          return box !== null && box.width >= 20 && box.height >= 20;
        },
        { timeout: 8_000 },
      )
      .toBe(true)
      .then(
        () => true,
        () => false,
      );
    seen.set(id, lit);
    const next = page.getByTestId("ward-tour-next");
    if ((await next.count()) === 0) break;
    await next.click();
    await expect(card).not.toHaveAttribute("data-step", id);
  }
  return seen;
}

for (const device of ["desk", "tablet", "phone"] as const) {
  test.describe(`tour targets on a ${device} @mockup`, () => {
    if (device === "phone") test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
    else if (device === "tablet") test.use({ viewport: { width: 834, height: 1112 }, hasTouch: true });
    else test.use({ viewport: { width: 1440, height: 1024 } });

    for (const [name, desk] of Object.entries(DESKS)) {
      test(`${name} tour lights each control it names`, async ({ page }) => {
        test.setTimeout(120_000);
        await signIn(page, desk);
        const seen = await walkTour(page);
        expect(seen.get("can-do"), "the tour ends with what the desk can do").toBeDefined();
        const walked = JSON.stringify(Object.fromEntries(seen));
        for (const id of (device === "tablet" ? TABLET_LIT : LIT[device])[name] ?? []) {
          expect(seen.has(id), `${name} ${device}: step ${id} is in the tour ${walked}`).toBe(true);
          expect(seen.get(id), `${name} ${device}: step ${id} lights its control ${walked}`).toBe(true);
        }
      });
    }
  });
}
