import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Audit H2 (15 December 2026): the guard files are named in .github/CODEOWNERS so they stay the
// owner's when a second owner is added for other paths. Inert until "Require review from Code Owners"
// is on for main, which is the owner's setting.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const owners = read(".github/CODEOWNERS");
const rules = owners
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(/\s+/u));

describe("CODEOWNERS guard files (audit H2)", () => {
  it("keeps the catch-all first, so the named guard lines after it win", () => {
    expect(rules[0]).toEqual(["*", "@BigSimmo"]);
    expect(rules.every((rule) => rule.length === 2 && rule[1] === "@BigSimmo")).toBe(true);
  });

  it("names CI, the budget files and the protected-test machinery", () => {
    const paths = rules.map(([path]) => path);
    for (const path of [
      "/.github/",
      "/scripts/ward-ci-public/",
      "/script-budget.json",
      "/script-budget-ceiling.json",
      "/scripts/ward-flow/check-protected-safety-tests.mjs",
      "/scripts/ward-flow/protected-safety-tests.json",
    ])
      expect(paths).toContain(path);
  });

  it("names every protected safety test, so the list and this file cannot drift", () => {
    const list = JSON.parse(read("scripts/ward-flow/protected-safety-tests.json")) as { files: { path: string }[] };
    const paths = new Set(rules.map(([path]) => path));
    expect(list.files.length).toBeGreaterThan(0);
    expect(list.files.map(({ path }) => `/${path}`).filter((path) => !paths.has(path))).toEqual([]);
  });
});
