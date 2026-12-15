import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  exemptReason,
  judgeSize,
  LARGE_PR_LABEL,
  MAX_CODE_FILES,
  MAX_CODE_LINES,
  measure,
  parseLabels,
} from "../scripts/ward-ci-public/pr-size.mjs";

// Audit M5 (15 December 2026): a PR too big to review fails "Ward Flow PR size" unless labelled
// large-pr. The check is not required; making it required is the owner's branch protection setting.

const code = (filename: string, additions: number, deletions = 0) => ({ filename, additions, deletions });

describe("PR size check (audit M5)", () => {
  it("starts at 1,500 code lines or 50 code files, with large-pr as the label", () => {
    expect(MAX_CODE_LINES).toBe(1500);
    expect(MAX_CODE_FILES).toBe(50);
    expect(LARGE_PR_LABEL).toBe("large-pr");
  });

  it.each([
    ["docs/ward-flow/decisions.md", "documentation"],
    ["README.md", "documentation"],
    ["src/components/notes.mdx", "documentation"],
    ["docs/ward-flow/journey/actions.json", "documentation"],
    ["docs/ward-flow/journey/ward-journey-explorer.html", "documentation"],
    ["package-lock.json", "lockfile"],
    ["backend/ward-flow/package-lock.json", "lockfile"],
    ["scripts/ward-flow/unit-durations.json", "generated"],
    ["knip-baseline.json", "generated"],
    ["tests/__snapshots__/board.test.ts.snap", "snapshot"],
    ["tests/visual-baselines/visual-phone/home.png", "snapshot"],
    ["tests/ward-home.spec.ts-snapshots/home-chromium.png", "snapshot"],
  ])("does not count %s (%s)", (file, reason) => {
    expect(exemptReason(file)).toBe(reason);
  });

  it.each([
    "src/components/ward-management/ward/ward-screen.tsx",
    "tests/ward-home.test.ts",
    "scripts/ward-ci-public/plan.mjs",
    ".github/workflows/ward-flow.yml",
    "docs/ward-flow/journey/verify.mjs",
    "package.json",
    "script-budget.json",
  ])("counts %s as code", (file) => {
    expect(exemptReason(file)).toBeNull();
  });

  it("adds additions and deletions of counted files only", () => {
    expect(measure([code("src/a.ts", 10, 5), code("docs/x.md", 900), code("package-lock.json", 4000)])).toEqual({
      lines: 15,
      files: 1,
      exempt: { documentation: 1, lockfile: 1, generated: 0, snapshot: 0 },
    });
  });

  it("passes at the limits and fails one past either", () => {
    expect(judgeSize({ entries: [code("src/a.ts", 1500)] }).ok).toBe(true);
    const lines = judgeSize({ entries: [code("src/a.ts", 1000, 501)] });
    expect(lines.ok).toBe(false);
    expect(lines.reasons).toEqual(["1501 changed code lines (limit 1500)"]);
    const fifty = Array.from({ length: 50 }, (_, index) => code(`src/f${index}.ts`, 1));
    expect(judgeSize({ entries: fifty }).ok).toBe(true);
    const files = judgeSize({ entries: [...fifty, code("src/one-more.ts", 1)] });
    expect(files.ok).toBe(false);
    expect(files.reasons).toEqual(["51 changed code files (limit 50)"]);
  });

  it("lets a big documentation or lockfile change through without a label", () => {
    expect(judgeSize({ entries: [code("docs/ward-flow/plan.md", 9000), code("package-lock.json", 20000)] }).ok).toBe(
      true,
    );
  });

  it("passes an oversize PR only with the large-pr label, and still reports it", () => {
    const entries = [code("src/a.ts", 2000)];
    expect(judgeSize({ entries, labels: ["hold"] }).ok).toBe(false);
    const labelled = judgeSize({ entries, labels: [LARGE_PR_LABEL] });
    expect(labelled).toMatchObject({ ok: true, oversize: true, labelled: true });
  });

  it("treats a file list GitHub truncated as oversize", () => {
    expect(judgeSize({ entries: [code("src/a.ts", 1)], truncated: true }).ok).toBe(false);
  });

  it("reads the workflow's label list and ignores anything malformed", () => {
    expect(parseLabels('["large-pr","hold"]')).toEqual(["large-pr", "hold"]);
    expect(parseLabels("not json")).toEqual([]);
    expect(parseLabels('{"large-pr":true}')).toEqual([]);
    expect(parseLabels(undefined)).toEqual([]);
  });
});

describe("PR size workflow (audit M5)", () => {
  const workflow = readFileSync(new URL("../.github/workflows/pr-size.yml", import.meta.url), "utf8");
  const active = workflow
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");

  it("re-runs when a label changes, on pull_request (not pull_request_target)", () => {
    expect(active).toMatch(
      /^on:\n {2}pull_request:\n {4}types: \[opened, synchronize, reopened, labeled, unlabeled, ready_for_review\]\n {4}branches: \[main\]$/mu,
    );
    expect(active).not.toMatch(/pull_request_target|merge_group/u);
  });

  it("reads only, and runs main's copy of the script from the base commit", () => {
    expect(active).toMatch(/^permissions:\n {2}contents: read\n {2}pull-requests: read\n\n/mu);
    expect(active).not.toMatch(/: write\b|write-all|secrets\./u);
    const refs = [...active.matchAll(/^\s+ref:\s*(.+)$/gmu)].map((match) => match[1]!.trim());
    expect(refs).toEqual(["${{ github.event.pull_request.base.sha }}"]);
    expect(active).not.toMatch(/pull_request\.head|github\.head_ref|refs\/pull\/|merge_commit_sha/u);
    expect(active).not.toMatch(/npm (?:ci|install)|npx |pnpm|yarn/u);
  });

  it("names the check the owner would make required, and is not part of Ward Flow CI's required job", () => {
    expect(active).toMatch(/^ {4}name: Ward Flow PR size$/mu);
    const wardCi = readFileSync(new URL("../.github/workflows/ward-flow.yml", import.meta.url), "utf8");
    expect(wardCi).not.toMatch(/pr-size/u);
  });
});
