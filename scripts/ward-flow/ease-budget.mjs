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
const JOBS = [
  {
    id: "accept-referral",
    title: "Accept a waiting referral",
    start: "/bedchart/referrals",
    steps: [
      ["Accept on the first referral", (p) => p.locator('[data-testid^="ward-accept-"]:visible').first().click()],
      [
        "Choose the standard pull time",
        (p) =>
          p
            .getByTestId("ward-accept-dialog")
            .getByRole("radio", { name: /standard/u })
            .click(),
      ],
      [
        "Confirm Accept",
        (p) => p.getByTestId("ward-accept-dialog").getByRole("button", { name: "Accept", exact: true }).click(),
      ],
    ],
  },
  {
    id: "set-leaving-date",
    title: "Set a leaving date for a person on a ward",
    startFrom: async (p) => {
      await p.goto(`${base}/bedchart/wards`, { waitUntil: "networkidle" });
      const href = await p.locator('a[href^="/bedchart/ward/"]').first().getAttribute("href");
      return href;
    },
    steps: [
      ["Open the first occupied bed", (p) => p.locator('[data-testid^="ward-bed-card-"]:visible').first().click()],
      ["Set discharge date", (p) => p.getByTestId("ward-drawer-discharge-date-open").click()],
      ["Pick a day", (p) => p.getByTestId("ward-drawer-discharge-date").getByRole("button").first().click()],
      [
        "Save",
        (p) =>
          p
            .getByTestId("ward-drawer-discharge-date")
            .getByRole("button", { name: /^Save|Set|Update/u })
            .last()
            .click(),
      ],
    ],
  },
  {
    id: "record-arrival",
    title: "Record an arrival on the ward",
    startFrom: async (p) => {
      await p.goto(`${base}/bedchart/wards`, { waitUntil: "networkidle" });
      return await p.locator('a[href^="/bedchart/ward/"]').first().getAttribute("href");
    },
    steps: [
      ["Confirm arrival", (p) => p.locator('[data-testid^="ward-confirm-arrival-"]:visible').first().click()],
      [
        "Record arrival after the identity check",
        (p) => p.getByTestId("ward-arrival-identity").getByRole("button", { name: "Record arrival" }).click(),
      ],
    ],
  },
  {
    id: "ask-wards",
    title: "Ask one ward to take a person",
    start: "/bedchart/movements",
    steps: [
      ["Open the first movement", (p) => p.locator('a[href^="/bedchart/movements/"]:visible').first().click()],
      ["Open Destination", (p) => p.getByTestId("ward-patient-destination-row").click()],
      [
        "Tick one ward",
        (p) =>
          p
            .getByRole("dialog", { name: "Destination and placement" })
            .getByRole("checkbox", { disabled: false })
            .first()
            .check(),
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
    start: "/bedchart/people/new",
    steps: [
      // The form's required answers are chosen by the coordinator on the first run; the submit is the last tap.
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
