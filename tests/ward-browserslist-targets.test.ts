import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * P147: the build targets are written down in the repo, not left to Next's default.
 * The wards use Safari, Edge and Chrome only (Josh, 27 Oct 2026), so the list names
 * exactly those browsers (Safari on Mac and iPhone). D-371 (5 Dec 2026) replaced
 * "last 2 versions" with the 2023 floor Next 16 and Tailwind 4 need: Chrome and Edge 111,
 * Safari and iPhone Safari 16.4.
 */
const pkg = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as { browserslist?: unknown };
const list = ((pkg.browserslist as string[] | undefined) ?? []).map((query) => query.toLowerCase());

describe("browser targets (P147, D-371)", () => {
  it("package.json declares an explicit browserslist", () => {
    expect(Array.isArray(pkg.browserslist)).toBe(true);
    expect(list.length).toBeGreaterThan(0);
  });

  it("targets exactly the ward browsers: Safari (Mac and iPhone), Edge and Chrome", () => {
    const families = new Set(list.map((query) => /^(\w+)\s*>=/u.exec(query)?.[1] ?? query));
    expect([...families].sort()).toEqual(["chrome", "edge", "ios_saf", "safari"]);
  });

  it("holds the 2023 floor (D-371)", () => {
    expect(list).toEqual(expect.arrayContaining(["chrome >= 111", "edge >= 111", "safari >= 16.4", "ios_saf >= 16.4"]));
  });
});
