import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Item 65 (18 Dec 2026): the shared print style covers Waiting and Referrals with no new button.
 * Reads the stylesheet as text on purpose (listed in source-text-tests.json): jsdom applies no
 * print media rules, so the print block can only be checked as text, like the other ward-print tests.
 */
const css = readFileSync("src/app/ward-flow-print.css", "utf8");
const block = css.slice(css.indexOf("Waiting and Referrals lists (item 65"));

describe("print style for Waiting and Referrals", () => {
  it("prints the Referrals queue as its table, not the phone cards", () => {
    expect(block).toMatch(/ward-referral-board-queued-table"\]\s*\{[^}]*display: block !important/u);
    expect(block).toMatch(/ward-referral-board-queued-cards"\]\s*\{[^}]*display: none !important/u);
  });

  it("repeats headings, keeps rows whole and unpins sticky headings", () => {
    expect(block).toContain("display: table-header-group");
    expect(block).toContain("break-inside: avoid");
    expect(block).toMatch(/position: static !important/u);
  });

  it("adds no button or print control", () => {
    expect(block).not.toMatch(/window\.print|<button/u);
  });

  // P-338, P-339, R2-10-21: a name that is a button prints in the flow, never over the UMRN line.
  it("prints names that are buttons as text in the page's flow", () => {
    const names = css.slice(css.indexOf("Names that are buttons, on lists printed"));
    for (const selector of [
      "button[data-movement-name]",
      'button[data-testid^="ward-officer-select-"]',
      'button[data-testid^="ward-referral-board-select-"]',
    ])
      expect(names).toContain(selector);
    expect(names).toMatch(/display: block !important;\s*position: static !important/u);
  });
});
