#!/usr/bin/env node
/**
 * Ease budget (item 29, 18 Dec 2026). A REVIEW-TIME check, not a CI gate: it counts the taps five
 * everyday jobs take, so a job cannot quietly get longer between reviews.
 *
 *   node scripts/ward-flow/ease-budget.mjs --url http://127.0.0.1:<port> [--phone] [--job <id>]
 *   node scripts/ward-flow/ease-budget.mjs --url <base> --update-baseline   write today's counts as the budget
 *
 * HOW IT COUNTS. A page script listens for trusted `pointerdown` events (a real tap or click; a
 * script-made click is not trusted, a keyboard press is not a pointerdown). Each job's steps use plain
 * Playwright locators, so a step that cannot find its control stops that job and says which step, rather
 * than reporting a short count. Typing is not a tap: text and date entry are listed as `entries`.
 * Navigation to the job's start page is free (the job starts where a person starts it).
 *
 * THE FIVE JOBS (from docs/ward-flow and the release-gate journeys; selectors from tests/release-gate-*.spec.ts):
 *   accept-referral   Accept a waiting referral, choose the standard pull time, confirm.
 *   set-leaving-date  Open a bed on a ward, set its discharge date.
 *   record-arrival    Confirm an arrival and record it after the name and UMRN check.
 *   ask-wards         Open a person's placement, tick one ward, ask it.
 *   add-patient       Register a person with the fewest answers the form needs.
 *
 * Budget: scripts/ward-flow/ease-budget.json holds `maxTaps` per job and viewport. A count above it
 * fails (exit 1). A count below it is reported so the budget can be lowered. A job that cannot run is
 * reported NOT RUN and does not fail the check, so a moved control is a review note, not a red build.
 *
 * Synthetic data only. Run against the offline build the journeys use (see shots.mjs for how).
 * NOT RUN IN CI. The first run may need a selector corrected: the steps below were written from the
 * journey specs without a browser.
 */
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const budgetPath = join(here, "ease-budget.json");
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const base = opt("--url", process.env.WARD_FLOW_URL ?? process.env.PLAYWRIGHT_BASE_URL);
if (!base) {
  console.log("Usage: ease-budget.mjs --url <http://127.0.0.1:port> [--phone] [--job <id>] [--update-baseline]");
  process.exit(2);
}
const phone = args.includes("--phone");
const viewportName = phone ? "phone" : "desktop";
const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };

/** Each step is [label, async (page) => void]. A step that taps must do so with a real click. */
const WARD_DESK = { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } };
const ED_DESK = { role: "ed", scope: { kind: "ed", edId: "peel-ed" } };
const JOBS = [
  {
    id: "accept-referral",
    title: "Accept a waiting referral",
    // The ward desk's referral list: Answer opens the offer, Accept answers it (the answer opens no pull-time step).
    access: WARD_DESK,
    start: "/bedchart/referrals",
    steps: [
      ["Answer the offered referral", (p) => p.locator('[data-testid^="ward-offer-answer-"]:visible').first().click()],
      ["Accept", (p) => p.locator('[data-testid^="ward-accept-"]:visible').first().click()],
    ],
  },
  {
    id: "set-leaving-date",
    title: "Set a leaving date for a person on a ward",
    access: WARD_DESK,
    start: "/bedchart/ward/rph-adult-secure",
    steps: [
      [
        "Open the first occupied bed",
        (p) =>
          p
            .locator("main button")
            .filter({ hasText: /\d+d\b/u })
            .first()
            .click(),
      ],
      [
        "Phone only: Update this bed",
        async (p) => {
          const update = p.getByRole("button", { name: "Update this bed" });
          if (await update.count()) await update.click();
        },
      ],
      [
        "Leaving tab (wide screens)",
        async (p) => {
          const tab = p.getByRole("tab", { name: "Leaving" });
          if (await tab.count()) await tab.first().click();
        },
      ],
      [
        "Set discharge date",
        (p) => p.locator('[data-testid="ward-drawer-discharge-date-open"]:visible').first().click(),
      ],
      [
        "Pick a day (quick pick when there is one, else the day stepper)",
        async (p) => {
          const form = p.locator('[data-testid="ward-drawer-discharge-date"]:visible').first();
          const quick = form.getByRole("button", { name: "Tomorrow", exact: true });
          if (await quick.count()) await quick.click();
          else
            await form
              .getByRole("button", { name: /^(Next day|Later day|Add a day|\+)/u })
              .first()
              .click();
        },
      ],
      ["Save date", (p) => p.getByRole("button", { name: "Save date" }).first().click()],
    ],
  },
  {
    id: "record-arrival",
    title: "Record an arrival on the ward",
    access: WARD_DESK,
    start: "/bedchart/ward/rph-adult-secure",
    steps: [
      // The last arrival listed is the one whose bed is already pulled; the first needs a bed pulled first.
      [
        "Record arrival on the last listed arrival",
        (p) =>
          p
            .locator("main")
            .getByRole("button", { name: /^Record arrival /u })
            .last()
            .click(),
      ],
      [
        "Record arrival after the identity check",
        (p) => p.getByTestId("ward-arrival-identity").getByRole("button", { name: "Record arrival" }).click(),
      ],
    ],
  },
  {
    id: "ask-wards",
    title: "Ask one ward to take a person",
    // Starts on the first listed movement's own page (opening it from the list is a navigation, not counted here:
    // a tap on the list link did not reach the page in the first run).
    startFrom: async (p) => {
      await p.goto(`${base}/bedchart/movements`, { waitUntil: "networkidle" });
      return await p.locator('a[href^="/bedchart/movements/"]').first().getAttribute("href");
    },
    steps: [
      ["Open Destination", (p) => p.getByTestId("ward-patient-destination-row").click()],
      [
        "Tick one ward",
        (p) =>
          p
            .getByRole("dialog", { name: "Destination and placement" })
            .getByRole("checkbox", { disabled: false })
            .first()
            .click(),
      ],
      [
        "Ask the ward",
        (p) =>
          p
            .getByRole("dialog", { name: "Destination and placement" })
            .getByRole("button", { name: /^Ask 1 ward/u })
            .click(),
      ],
    ],
  },
  {
    id: "add-patient",
    title: "Add a patient",
    access: ED_DESK,
    start: "/bedchart/people/new",
    steps: [
      // Fewest answers the form needs: family name, given name, date of birth, UMRN "add it later". Each field is tapped into.
      [
        "Family name",
        async (p) => {
          const f = p.getByTestId("ward-add-patient-family-name");
          await f.click();
          await f.fill("Testfamily");
        },
      ],
      [
        "Given name",
        async (p) => {
          const f = p.getByTestId("ward-add-patient-given-name");
          await f.click();
          await f.fill("Testgiven");
        },
      ],
      [
        "Date of birth",
        async (p) => {
          const f = p.getByTestId("ward-add-patient-date-of-birth");
          await f.click();
          await f.fill("01/01/1980");
        },
      ],
      ["UMRN add it later", (p) => p.getByTestId("ward-add-patient-umrn-later").click()],
      ["Add patient", (p) => p.getByTestId("ward-add-patient-submit").click()],
    ],
  },
];

const budget = existsSync(budgetPath) ? JSON.parse(readFileSync(budgetPath, "utf8")) : { jobs: {} };
const only = opt("--job");
const results = [];
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
    : {},
);
try {
  for (const job of JOBS.filter((j) => !only || j.id === only)) {
    const context = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, reducedMotion: "reduce" });
    await context.addInitScript(
      ([access]) => {
        try {
          if (access) {
            sessionStorage.setItem("wardflow:access-desk-v1", JSON.stringify(access));
            localStorage.setItem("ward_flow_feature_flags", JSON.stringify({ "role-access": true }));
          }
          localStorage.setItem("ward_flow_choice_tour_auto_done", "yes");
          localStorage.setItem("ward_flow_choice_help_tips_off", "yes");
          localStorage.setItem("ward_flow_choice_whats_new_seen", "yes");
        } catch {
          // storage blocked: the job runs without the quiet-start marks
        }
      },
      [job.access ?? null],
    );
    await context.addInitScript(() => {
      window.__taps = 0;
      window.addEventListener(
        "pointerdown",
        (event) => {
          if (event.isTrusted) window.__taps += 1;
        },
        true,
      );
    });
    const page = await context.newPage();
    const taps = () => page.evaluate(() => window.__taps ?? 0).catch(() => 0);
    let counted = 0;
    let stopped = null;
    try {
      const start = job.startFrom ? await job.startFrom(page) : job.start;
      await page.goto(`${base}${start}`, { waitUntil: "networkidle", timeout: 60_000 });
      await page.evaluate(() => {
        window.__taps = 0;
      });
      for (const [label, step] of job.steps) {
        try {
          await step(page);
          counted = await taps();
          await page.waitForTimeout(150);
        } catch (error) {
          stopped = `${label}: ${String(error.message).split("\n")[0].slice(0, 120)}`;
          break;
        }
      }
    } catch (error) {
      stopped = `start: ${String(error.message).split("\n")[0].slice(0, 120)}`;
    }
    results.push({ id: job.id, title: job.title, taps: stopped ? null : counted, stopped });
    await context.close();
  }
} finally {
  await browser.close();
}

if (args.includes("--update-baseline")) {
  const next = { ...budget, jobs: { ...budget.jobs } };
  for (const r of results) {
    if (r.taps === null) continue;
    next.jobs[r.id] = { ...(next.jobs[r.id] ?? {}), [viewportName]: r.taps };
  }
  writeFileSync(budgetPath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`[ease-budget] ${viewportName} budget written to ${budgetPath}`);
}

let failed = false;
for (const r of results) {
  const max = budget.jobs?.[r.id]?.[viewportName];
  if (r.taps === null) console.log(`NOT RUN  ${r.id}  (${r.stopped})`);
  else if (max === undefined) console.log(`NO BUDGET  ${r.id}  ${r.taps} taps (${viewportName})`);
  else if (r.taps > max) {
    failed = true;
    console.log(`OVER  ${r.id}  ${r.taps} taps, budget ${max} (${viewportName})`);
  } else
    console.log(
      `ok  ${r.id}  ${r.taps} taps, budget ${max}${r.taps < max ? " (could be lowered)" : ""} (${viewportName})`,
    );
}
process.exit(failed ? 1 : 0);
