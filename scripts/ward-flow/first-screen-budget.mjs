#!/usr/bin/env node
/**
 * First-screen budget (item 30, 18 Dec 2026). For each main screen, at 1280x720 and 390x844, measures:
 *   - top:      distance in px from the top of the page to the top of the first patient row;
 *   - controls: how many visible controls (buttons, links, inputs, tabs) sit above that row.
 * A review-time check, not a CI gate: the top of a page cannot quietly get more crowded.
 *
 *   node scripts/ward-flow/first-screen-budget.mjs --url http://127.0.0.1:<port>
 *   node scripts/ward-flow/first-screen-budget.mjs --url <base> --update-baseline   record today's values as the budget
 *
 * "FIRST PATIENT ROW" is the first visible element in the page matching ROW_SELECTORS below, in document
 * order. A screen with no such row at that size is reported as `none` and is not budgeted.
 * "CONTROLS ABOVE" counts every visible control whose top edge is above the row's top edge, the rail,
 * header and tabs included, because that is what the person scrolls past. Hidden, zero-size and
 * aria-hidden controls are not counted.
 *
 * Budget: scripts/ward-flow/first-screen-budget.json holds `top` and `controls` per route and viewport.
 * A value above its budget fails (exit 1); a lower one is printed so the budget can be tightened. A route
 * with no budget yet is printed as NO BUDGET. The file starts empty: run --update-baseline once to record
 * the current values, then commit it.
 *
 * Synthetic data only. Run against the offline build the journeys use (see shots.mjs).
 * NOT RUN IN CI. Selectors were written from the source without a browser; the first run may need
 * ROW_SELECTORS adjusted.
 */
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const budgetPath = join(here, "first-screen-budget.json");
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const base = opt("--url", process.env.WARD_FLOW_URL ?? process.env.PLAYWRIGHT_BASE_URL);
if (!base) {
  console.log("Usage: first-screen-budget.mjs --url <http://127.0.0.1:port> [--update-baseline]");
  process.exit(2);
}

const ROUTES = [
  "/bedchart",
  "/bedchart/alerts",
  "/bedchart/waiting",
  "/bedchart/movements",
  "/bedchart/referrals",
  "/bedchart/capacity",
  "/bedchart/discharges",
  "/bedchart/leave",
  "/bedchart/ed",
  "/bedchart/handover",
  "/bedchart/legal-forms",
  "/bedchart/search",
  "/bedchart/transport",
  "/bedchart/statistics",
];
const VIEWPORTS = { desktop: { width: 1280, height: 720 }, phone: { width: 390, height: 844 } };
const ROW_SELECTORS = [
  'main a[href*="/bedchart/people/"]',
  'main a[href*="/bedchart/movements/"]',
  'main [data-testid*="row"]',
  "main tbody tr",
  'main li[role="listitem"]',
  'main [role="row"]:not([aria-rowindex="1"])',
].join(",");
const CONTROL_SELECTORS =
  'a[href], button, input, select, textarea, [role="button"], [role="tab"], [role="switch"], [role="checkbox"]';

async function measure(page) {
  return page.evaluate(
    ({ rowSel, ctlSel }) => {
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          s.visibility !== "hidden" &&
          s.display !== "none" &&
          !el.closest("[aria-hidden='true'], [hidden], [inert]")
        );
      };
      const row = [...document.querySelectorAll(rowSel)].find(visible);
      if (!row) return null;
      const rowTop = row.getBoundingClientRect().top + window.scrollY;
      const controls = [...document.querySelectorAll(ctlSel)].filter(
        (el) => visible(el) && el.getBoundingClientRect().top + window.scrollY < rowTop && !row.contains(el),
      );
      return { top: Math.round(rowTop), controls: controls.length };
    },
    { rowSel: ROW_SELECTORS, ctlSel: CONTROL_SELECTORS },
  );
}

const budget = existsSync(budgetPath) ? JSON.parse(readFileSync(budgetPath, "utf8")) : { screens: {} };
const found = {};
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
    : {},
);
try {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({
      viewport,
      hasTouch: name === "phone",
      isMobile: name === "phone",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    for (const route of ROUTES) {
      try {
        await page.goto(`${base}${route}`, { waitUntil: "networkidle", timeout: 60_000 });
        await page.waitForTimeout(300);
        found[`${route}|${name}`] = await measure(page);
      } catch (error) {
        found[`${route}|${name}`] = { error: String(error.message).split("\n")[0].slice(0, 100) };
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}

if (args.includes("--update-baseline")) {
  const next = { ...budget, screens: {} };
  for (const [key, value] of Object.entries(found)) {
    if (!value || value.error) continue;
    const [route, name] = key.split("|");
    next.screens[route] = { ...(next.screens[route] ?? {}), [name]: value };
  }
  writeFileSync(budgetPath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`[first-screen] budget written to ${budgetPath}`);
}

let failed = false;
for (const [key, value] of Object.entries(found)) {
  const [route, name] = key.split("|");
  const max = budget.screens?.[route]?.[name];
  const label = `${route} (${name})`;
  if (value === null) console.log(`none     ${label}: no patient row found`);
  else if (value.error) console.log(`NOT RUN  ${label}: ${value.error}`);
  else if (!max) console.log(`NO BUDGET ${label}: top ${value.top}px, ${value.controls} controls`);
  else if (value.top > max.top || value.controls > max.controls) {
    failed = true;
    console.log(
      `OVER     ${label}: top ${value.top}px (budget ${max.top}), controls ${value.controls} (budget ${max.controls})`,
    );
  } else
    console.log(
      `ok       ${label}: top ${value.top}px (budget ${max.top}), controls ${value.controls} (budget ${max.controls})`,
    );
}
process.exit(failed ? 1 : 0);
