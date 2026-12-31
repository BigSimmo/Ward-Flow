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
    "src/components/ward-management/delays/delays-board-rows.tsx",
    {
      count: 1,
      reason:
        "N-08: a journey line for someone with no ED arrival recorded is drawn from when the request was raised. A drawing length only, never printed as a wait.",
    },
  ],
  [
    "src/components/ward-management/ward-two-clocks.ts",
    {
      count: 1,
      reason:
        'N-09 (26 Dec 2026): a ward transfer or community request has no ED clock, so with no referral time its wait is named "since the request". Never used for an ED journey.',
    },
  ],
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
  return [...code.matchAll(SUBTRACTION)].filter((match) => !/\.openedAt!?$/u.test(match[1]!)).map((match) => match[0]);
}

/**
 * The subtraction above is one way to time from `openedAt`; `minutesUntil(x, y.openedAt)` and
 * `elapsedOpenMinutes(..)` are the others (audit L2-1, 1 Dec 2026: the bed meeting's "Longest ED waits"
 * list timed a person with no ED arrival recorded from the raise, and the subtraction guard missed it).
 * Each file that keeps such a "time since the request" reader is named with its count and why it is
 * not an ED-arrival wait. An ED-arrival wait reads `edArrivalElapsedMinutes` / `edWaitStart` instead.
 */
const KEEPS_TIME_SINCE_REQUEST = new Map<string, { count: number; reason: string }>([
  [
    "src/components/ward-management/ed/ed-home-derivations.ts",
    {
      count: 3,
      reason:
        "Defines elapsedOpenMinutes (its name and its minutesUntil body) and wraps it in edArrivalElapsedMinutes, which reads the not-recorded flag.",
    },
  ],
  [
    "src/components/ward-management/capacity/bed-meeting-derivations.ts",
    {
      count: 1,
      reason: "The Delays people and causes: time since the request opened, by design. Not the ED waits list.",
    },
  ],
  [
    "src/components/ward-management/bed-meeting/tv-derivations.ts",
    {
      count: 1,
      reason:
        "Ward TV journey rows say time since the journey opened (20 Oct review); kept by owner ruling 1 Dec 2026. The ED TV list reads edArrivalElapsedMinutes (item 2c).",
    },
  ],
  [
    "src/components/ward-management/search/search-filters.ts",
    {
      count: 1,
      reason: "Search's waitedHours covers transfers too: time since the request, kept by owner ruling 1 Dec 2026.",
    },
  ],
  [
    "src/components/ward-management/ward-derivations.ts",
    {
      count: 1,
      reason: "elapsedLabel: a queue row's time since the movement opened, formatted as elapsed, not an ED wait.",
    },
  ],
]);

const TIME_SINCE_REQUEST = /\belapsedOpenMinutes\s*\(|\bminutesUntil\s*\([^,()]+,\s*[\w.?!]+\.openedAt\b/gu;

function timeSinceRequestReaders(path: string): string[] {
  return [...stripSourceComments(readFileSync(path, "utf8")).matchAll(TIME_SINCE_REQUEST)].map((match) => match[0]);
}

describe("audit L2-1: every time-since-request reader is named", () => {
  const found = new Map(
    ROOTS.flatMap(sourceFiles)
      .map((path) => [path.replaceAll("\\", "/"), timeSinceRequestReaders(path)] as const)
      .filter(([, hits]) => hits.length > 0),
  );

  it("no file times from openedAt through elapsedOpenMinutes or minutesUntil unless it is named", () => {
    const unexplained = [...found].filter(([path]) => !KEEPS_TIME_SINCE_REQUEST.has(path)).map(([path]) => path);
    expect(unexplained, "Use edArrivalElapsedMinutes / edWaitStart for an ED wait, or name the file here").toEqual([]);
  });

  it("each named file keeps exactly its counted readers", () => {
    const drift = [...KEEPS_TIME_SINCE_REQUEST]
      .map(([path, { count }]) => ({ path, expected: count, actual: found.get(path)?.length ?? 0 }))
      .filter(({ expected, actual }) => expected !== actual);
    expect(drift).toEqual([]);
  });

  it("the guard would catch the reader it was written for", () => {
    const sample = "waitMinutes: elapsedOpenMinutes(movement, now), b: minutesUntil(now, movement.openedAt)";
    expect([...sample.matchAll(TIME_SINCE_REQUEST)]).toHaveLength(2);
  });
});

describe("item 2c: ED waits are read through the shared helpers", () => {
  const found = new Map(
    ROOTS.flatMap(sourceFiles)
      .map((path) => [path.replaceAll("\\", "/"), openedAtSubtractions(path)] as const)
      .filter(([, hits]) => hits.length > 0),
  );

  it("no file subtracts an openedAt unless it is named with its reason", () => {
    const unexplained = [...found].filter(([path]) => !KEEPS_OPENED_AT_ARITHMETIC.has(path));
    expect(unexplained, "Use edWaitStart / minutesInEd / edWaitPast / inEdWaitText, or name the file here").toEqual([]);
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
