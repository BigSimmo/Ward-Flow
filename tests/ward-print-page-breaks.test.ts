import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Admin audit (1 Dec 2026): printed sheets must not split a row, card or sign-off over two pages.
const css = readFileSync(path.join(process.cwd(), "src/app/ward-flow-print.css"), "utf8");
const printCss = [...css.matchAll(/@media print\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1]).join("\n");

/** The declaration block that follows a selector fragment, across every print block. */
function rulesFor(fragment: string): string[] {
  return [...printCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => selector.includes(fragment))
    .map(([, , body]) => body);
}

describe("print sheets keep rows, cards and sign-off whole", () => {
  const keyParts: [string, string][] = [
    ["triage sign-off", '[data-wf-print-doc="triage"] > section[aria-label="Signature"]'],
    ["triage parts", "[data-wf-print-doc] > section"],
    ["discharge rows", '[data-testid="ward-discharge-board"] table tr'],
    ["downtime pack rows", '[data-testid="ward-downtime-pack"] table tr'],
    ["bed list rows", '[data-testid="ward-bed-list-print"] tr'],
    ["patients list rows", "[data-census-print-group] tr"],
    ["short ED sheet rows", "[data-census-short-row]"],
  ];

  it.each(keyParts)("%s: break-inside and the older page-break-inside", (_name, fragment) => {
    const bodies = rulesFor(fragment);
    expect(bodies.some((body) => /break-inside:\s*avoid/.test(body))).toBe(true);
    expect(bodies.some((body) => /page-break-inside:\s*avoid/.test(body))).toBe(true);
  });

  it("keeps headings with the content that follows", () => {
    expect(rulesFor("[data-wf-print-doc] h3").some((body) => /break-after:\s*avoid/.test(body))).toBe(true);
  });

  it("changes nothing outside print", () => {
    const outside = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media print\s*\{[\s\S]*?\n\}/g, "");
    expect(outside).not.toMatch(/page-break-inside/);
  });
});
