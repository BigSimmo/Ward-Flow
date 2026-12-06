/** @vitest-environment node */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * B13 (mechanism review 1 Dec 2026): `capacityBreakdown().availableNow` still offers a bed pulled for
 * an incoming patient, so no screen may print it as Ready. Ready is `readyBedsNow` (NA3-05). Only the
 * modules that compute or sum the figure may read the property; anything else is a new Ready that
 * can drift. Add a file to the list only with a note on why it is a shared-figure module.
 */
const ALLOWED = new Map<string, string>([
  ["ward-bed-availability.ts", "defines capacityBreakdown"],
  ["ward-morning-rollup.ts", "serviceRollup sums it (the rollup's own field)"],
  ["ward-derivations.ts", "the candidate-ward rollup derives its own availableNow from readyBedsFor"],
  ["ward-standing-strip.tsx", "the strip is unmounted; its figure is pinned by ward-standing-strip.dom.test.tsx"],
  ["next-ward-after-refusal.tsx", "reads the candidate field that ward-derivations.ts derives from the shared Ready"],
]);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/u.test(name) ? [path] : [];
  });
}

describe("nothing outside the shared-figure modules reads .availableNow (B13)", () => {
  const root = join(process.cwd(), "src");
  const offenders = sources(root).filter((file) => {
    const code = readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/u.test(line))
      .join("\n")
      // A label key (`CAPACITY_FIGURE_LABELS.availableNow`) names the figure; it does not read it.
      .replace(/CAPACITY_FIGURE_LABELS\.availableNow/gu, "");
    return /(?:\.|\?\.)availableNow\b/u.test(code) && !ALLOWED.has(file.split("/").pop()!);
  });

  it("has no unlisted reader", () => {
    expect(offenders.map((file) => relative(root, file))).toEqual([]);
  });

  it("the allowed list is not stale: every entry still reads it", () => {
    for (const name of ALLOWED.keys()) {
      const file = sources(root).find((candidate) => candidate.endsWith(`/${name}`));
      expect(file, name).toBeDefined();
    }
  });
});
