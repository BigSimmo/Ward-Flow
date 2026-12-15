import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  budgetsOverCeiling,
  CEILING_FILE,
  judgeRaiseCap,
  parseCeilings,
  pickJudgeBase,
  raisedCeilings,
  raisesOverCap,
  RAISE_CAP_KB,
} from "../scripts/ward-ci-public/budget-raise-cap.mjs";

// D-82 (a PR may raise a phone size limit by up to 5 KB per screen without asking), enforced by the
// guard D-121 item 5 adds. The script compares the PR's script-budget.json with the PR base; above
// the cap it needs the PR's own docs/script-budget-history/ file to record Josh's yes.

const root = path.resolve(import.meta.dirname, "..");
const base = { "/bedchart": 560.0, "/bedchart/ed": 520.0 };

describe("phone limit raise cap (D-82, D-121 item 5)", () => {
  it("allows a raise up to 5 KB per screen, and any lowering", () => {
    expect(RAISE_CAP_KB).toBe(5);
    expect(raisesOverCap(base, { "/bedchart": 565.0, "/bedchart/ed": 500.0 })).toEqual([]);
    // The allowance is per screen: two screens each raised by the full 5 KB still pass.
    expect(raisesOverCap(base, { "/bedchart": 565.0, "/bedchart/ed": 525.0 })).toEqual([]);
  });

  it("compares the exact raise, so a fraction above 5 KB fails", () => {
    expect(raisesOverCap(base, { "/bedchart": 565.04 })).toEqual([
      { route: "/bedchart", from: 560.0, to: 565.04, raise: 5.04 },
    ]);
  });

  it("flags a screen raised by more than 5 KB, and ignores a new screen", () => {
    expect(raisesOverCap(base, { "/bedchart": 565.1, "/bedchart/new": 900 })).toEqual([
      { route: "/bedchart", from: 560.0, to: 565.1, raise: 5.1 },
    ]);
  });

  it("passes a raise above the cap only when the PR's history file records Josh's approval", () => {
    const headBudgets = { "/bedchart": 567.0 };
    expect(judgeRaiseCap({ baseBudgets: base, headBudgets, historyTexts: [] }).ok).toBe(false);
    expect(
      judgeRaiseCap({ baseBudgets: base, headBudgets, historyTexts: ["Raised the board 560.0 to 567.0. Trims tried."] })
        .ok,
    ).toBe(false);
    expect(
      judgeRaiseCap({
        baseBudgets: base,
        headBudgets,
        historyTexts: ["The 7 KB raise is above the 5 KB a PR may add; Josh approved it (decision card, 9 Nov 2026)."],
      }).ok,
    ).toBe(true);
  });

  it.each([
    "Approved by Josh, 9 Nov 2026.",
    "Josh has approved the 7 KB raise.",
    "Recorded with Josh's explicit yes on 9 Nov 2026.",
    "Josh’s yes came on the decision card.",
  ])("accepts the affirmative approval form %j", (text) => {
    expect(judgeRaiseCap({ baseBudgets: base, headBudgets: { "/bedchart": 567.0 }, historyTexts: [text] }).ok).toBe(
      true,
    );
  });

  it.each([
    "Josh has not approved this raise.",
    "Josh approval pending.",
    "Awaiting Josh's yes before merge.",
    "This needs Josh's explicit yes.",
    "Not approved by Josh yet.",
    "Josh approved is still pending for this raise.",
  ])("rejects the negative or pending text %j", (text) => {
    expect(judgeRaiseCap({ baseBudgets: base, headBudgets: { "/bedchart": 567.0 }, historyTexts: [text] }).ok).toBe(
      false,
    );
  });

  it("runs in the main Ward Flow workflow against the PR base", () => {
    const workflow = readFileSync(path.join(root, ".github/workflows/ward-flow.yml"), "utf8");
    expect(workflow).toMatch(
      /- name: Check the 5 KB phone limit raise cap\n\s+env:\n\s+WARD_BASE_SHA: \$\{\{ github\.event\.pull_request\.base\.sha \|\| github\.event\.merge_group\.base_sha \}\}\n\s+run: node scripts\/ward-ci-public\/budget-raise-cap\.mjs/u,
    );
  });

  it("judges a PR's test merge against main as it is now, not the PR's old base (A5-02)", () => {
    const mergeBase = (from: string) => `merge-base-of-${from}`;
    // GitHub's test merge: first parent is current main, which descends from the event's base.
    expect(pickJudgeBase({ base: "old", parents: ["main-now", "pr-tip"], isAncestor: () => true, mergeBase })).toBe(
      "main-now",
    );
    // A plain commit, or a merge whose first parent is not newer main, keeps the merge base.
    expect(pickJudgeBase({ base: "old", parents: ["pr-tip"], isAncestor: () => true, mergeBase })).toBe(
      "merge-base-of-old",
    );
    expect(pickJudgeBase({ base: "old", parents: ["branch", "main"], isAncestor: () => false, mergeBase })).toBe(
      "merge-base-of-old",
    );
  });
});

describe("phone limit hard ceilings (audit M4)", () => {
  const ceilings = { "/bedchart": 565.0, "/bedchart/ed": 520.0 };

  it("passes limits at or below their ceiling", () => {
    expect(budgetsOverCeiling({ "/bedchart": 565.0, "/bedchart/ed": 510.0 }, ceilings)).toEqual([]);
  });

  it("fails a limit above its ceiling, however small the excess", () => {
    expect(budgetsOverCeiling({ "/bedchart": 565.01 }, ceilings)).toEqual([
      { route: "/bedchart", limit: 565.01, ceiling: 565.0 },
    ]);
  });

  it("fails a budgeted screen with no ceiling, so a new or renamed screen cannot slip past", () => {
    expect(budgetsOverCeiling({ "/bedchart/new": 400 }, ceilings)).toEqual([
      { route: "/bedchart/new", limit: 400, ceiling: null },
    ]);
  });

  it("has no approval override: a recorded yes lets the 5 KB cap pass but not the ceiling", () => {
    const headBudgets = { "/bedchart": 567.0 };
    const historyTexts = ["Josh approved the 7 KB raise (decision card, 9 Nov 2026)."];
    expect(judgeRaiseCap({ baseBudgets: base, headBudgets, historyTexts }).ok).toBe(true);
    expect(budgetsOverCeiling(headBudgets, ceilings)).toHaveLength(1);
  });

  it("reads ceilings fail-closed and drops non-numeric entries", () => {
    expect(parseCeilings(JSON.stringify({ ceilings: { "/a": 1.5, "/b": "2", "/c": null } }))).toEqual({ "/a": 1.5 });
    expect(() => parseCeilings(JSON.stringify({ budgets: {} }))).toThrow(/no ceilings object/u);
    expect(() => parseCeilings("not json")).toThrow();
  });

  it("names each ceiling a PR raised or added, and ignores a lowered one", () => {
    expect(raisedCeilings(ceilings, { "/bedchart": 570.0, "/bedchart/ed": 515.0, "/bedchart/new": 400 })).toEqual([
      { route: "/bedchart", from: 565.0, to: 570.0 },
      { route: "/bedchart/new", from: null, to: 400 },
    ]);
  });

  it("covers every budgeted screen on this branch, with the limits within their ceilings", () => {
    const budgets = JSON.parse(readFileSync(path.join(root, "script-budget.json"), "utf8")).budgets;
    const onDisk = parseCeilings(readFileSync(path.join(root, CEILING_FILE), "utf8"));
    expect(budgetsOverCeiling(budgets, onDisk)).toEqual([]);
  });
});
