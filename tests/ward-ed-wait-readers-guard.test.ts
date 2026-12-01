import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stripSourceComments } from "./helpers/strip-source-comments";

/**
 * ITEM 2c (D-296, sheet three, 1 Dec 2026): EVERY ED WAIT IS READ THROUGH THE SHARED HELPERS.
 *
 * A request raised at an ED with no arrival time recorded carries `edArrivalNotRecorded`, and its
 * `openedAt` is the raise time, not an arrival. `edWaitStart`, `minutesInEd`, `minutesInEdUntil`,
 * `edWaitPast`, `inEdWaitText` and `longestInEd` (`ward-shared-figures.ts`) read the flag; a bare
 * `now - movement.openedAt` does not, so one screen would print "0 min in ED" or "over 24 h" while
 * another prints "ED arrival time not recorded" for the same person (M1 again).
 *
 * So the guard is on the source: a subtraction of an `openedAt` from another time fails unless it is
 * a plain sort comparator (`a.openedAt - b.openedAt`) or its file is named below with the number of
 * such subtractions it keeps and why none of them is an ED wait.
 */
const KEEPS_OPENED_AT_ARITHMETIC = new Map<string, { count: number; reason: string }>([
  [
    "src/components/ward-management/ward-demo-stage-times.ts",
    {
      count: 2,
      reason:
        "Demo seed arithmetic: spaces synthetic referral and acceptance times between opening and the next step. Not an ED wait.",
    },
  ],
  [
    "src/components/ward-management/ward-derivations-records.ts",
    {
      count: 2,
      reason: "Time to acceptance, a journey's time-to-decision measure from opening. Not a wait in the ED.",
    },
  ],
  [
    "src/components/ward-management/ward-referral-intake-seed.ts",
    {
      count: 1,
      reason: "Synthetic dossier seed: medical clearance minutes after opening. Not an ED wait.",
    },
  ],
]);

const ROOTS = ["src/components", "src/app", "src/lib"];
const SUBTRACTION = /([\w.?!)\]]+)\s*-\s*\(?\s*([\w.?!]+)\.openedAt\b/gu;

function sourceFiles(dir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/u.test(entry) ? [path] : [];
  });
}

function openedAtSubtractions(path: string): string[] {
  const code = stripSourceComments(readFileSync(path, "utf8"));
  return [...code.matchAll(SUBTRACTION)]
    .filter((match) => !/\.openedAt!?$/u.test(match[1]!))
    .map((match) => match[0]);
}

describe("item 2c: ED waits are read through the shared helpers", () => {
  const found = new Map(
    ROOTS.flatMap(sourceFiles)
      .map((path) => [path.replaceAll("\\", "/"), openedAtSubtractions(path)] as const)
      .filter(([, hits]) => hits.length > 0),
  );

  it("no file subtracts an openedAt unless it is named with its reason", () => {
    const unexplained = [...found].filter(([path]) => !KEEPS_OPENED_AT_ARITHMETIC.has(path));
    expect(unexplained, "Use edWaitStart / minutesInEd / edWaitPast / inEdWaitText, or name the file here").toEqual(
      [],
    );
  });

  it("each named file keeps exactly its counted subtractions", () => {
    const drift = [...KEEPS_OPENED_AT_ARITHMETIC]
      .map(([path, { count }]) => ({ path, expected: count, actual: found.get(path)?.length ?? 0 }))
      .filter(({ expected, actual }) => expected !== actual);
    expect(drift).toEqual([]);
  });

  it("every reason says something", () => {
    for (const { reason } of KEEPS_OPENED_AT_ARITHMETIC.values()) expect(reason.length).toBeGreaterThan(30);
  });
});
