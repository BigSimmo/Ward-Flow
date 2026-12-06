/** Friction S6: Ctrl+P keeps each Hero figure's label (paper only). Synthetic; reads the stylesheet. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/ward-flow-print.css", "utf8");
const block = css.slice(css.indexOf("Ctrl+P on a page with no print sheet"));

describe("print stylesheet, Hero figures", () => {
  it("prints the count buttons and their full labels, inside a print media block", () => {
    expect(block).toContain("@media print");
    expect(block).toMatch(/\[data-wf-hero\] \[class\*="statToggle"\][^}]*display: revert !important/u);
    expect(block).toMatch(/\[data-wf-hero\] \[class\*="__label"\][^}]*white-space: normal !important/u);
    expect(block).toMatch(/\[data-wf-hero\] \[class\*="__label"\][^}]*overflow: visible !important/u);
  });
});
