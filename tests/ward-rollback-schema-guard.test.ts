// Audit L3-1 (Josh's yes, 1 Dec 2026): the guarded rollback refuses to move `live` to a build that
// knows fewer database migrations than live does, because an older backend refuses a newer database
// and shared mode goes down. Runs the workflow's own script against a fake `gh`; no network.
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { removePathSync } from "../scripts/retryable-fs.mjs";

const workflow = readFileSync(".github/workflows/rollback-live.yml", "utf8");
// The first job's script only: its lines are indented ten spaces (the check-live job follows it).
const scriptLines = workflow.split("run: |\n")[1]!.split("\n");
const scriptEnd = scriptLines.findIndex((line) => line !== "" && !line.startsWith(" ".repeat(10)));
const script = scriptLines
  .slice(0, scriptEnd === -1 ? undefined : scriptEnd)
  .map((line) => line.replace(/^ {10}/u, ""))
  .join("\n");
const migrations = readFileSync("backend/ward-flow/migrations.mjs", "utf8");
const dir = mkdtempSync(join(tmpdir(), "wf-rollback-"));
const OLD = "a".repeat(40);
writeFileSync(join(dir, "old.mjs"), migrations.replace(/version: (18|19|20),/gu, "version: 17,"));
writeFileSync(join(dir, "new.mjs"), migrations);
writeFileSync(join(dir, "run.sh"), script);
writeFileSync(
  join(dir, "gh"),
  `#!/bin/bash
case "$*" in
  *git/ref/tags/live-missing*) exit 1;;
  *git/ref/tags/live-*) echo refs/tags/live;;
  *commits/refs/tags/live-old*) echo ${OLD};;
  *commits/refs/tags/live-same*) echo ${"b".repeat(40)};;
  *git/ref/heads/live*) echo ${"c".repeat(40)};;
  *ref=${OLD}*) cat "${dir}/old.mjs";;
  *ref=*) cat "${dir}/new.mjs";;
  *PATCH*) echo MOVED;;
esac
`,
);
chmodSync(join(dir, "gh"), 0o755);

function rollback(tag: string, override = "", ref = "refs/heads/main"): { ok: boolean; out: string } {
  try {
    const out = execFileSync("bash", [join(dir, "run.sh")], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH ?? ""}`,
        GITHUB_STEP_SUMMARY: join(dir, "summary"),
        REPOSITORY: "BigSimmo/Ward-Flow",
        RELEASE_PAUSED: "true",
        CONFIRM_TEXT: "ROLLBACK_LIVE",
        TAG_NAME: tag,
        DATABASE_ROLLED_BACK: override,
        GITHUB_REF: ref,
      },
    });
    return { ok: true, out };
  } catch (error) {
    const failed = error as { stdout?: string; stderr?: string };
    return { ok: false, out: `${failed.stdout ?? ""}${failed.stderr ?? ""}` };
  }
}

afterAll(() => removePathSync(dir, { recursive: true }));

describe.runIf(process.platform !== "win32")("rollback refuses a build older than the database", () => {
  it("refuses a target that knows fewer migrations than live", () => {
    const result = rollback("live-old");
    expect(result.ok).toBe(false);
    expect(result.out).toContain("Refused: the target build only knows database version 17");
    expect(result.out).not.toContain("MOVED");
  });

  it("moves when the operator confirms the database was rolled back first", () => {
    expect(rollback("live-old", "DATABASE_MATCHES_TARGET").ok).toBe(true);
  });

  it("moves a target on the same migration as live without the override", () => {
    expect(rollback("live-same").ok).toBe(true);
  });
});

// Audit L3-3 (Josh's yes, 1 Dec 2026): only main's workflow may roll back, and only to a release tag.
describe.runIf(process.platform !== "win32")("rollback runs only from main, to a release tag", () => {
  it("refuses a run dispatched from another branch", () => {
    const result = rollback("live-same", "", "refs/heads/some-branch");
    expect(result.ok).toBe(false);
    expect(result.out).toContain("Rollbacks run only from main");
    expect(result.out).not.toContain("MOVED");
  });

  it("refuses a target that is not a release tag", () => {
    const result = rollback("live-missing");
    expect(result.ok).toBe(false);
    expect(result.out).toContain("No release tag named live-missing");
    expect(result.out).not.toContain("MOVED");
  });
});

describe("rollback migration parser ignores comments", () => {
  it("reads the highest real migration version from migrations.mjs even with higher versions in comments", () => {
    const match = /node -e '([^']+)'/.exec(script);
    expect(match).not.toBeNull();
    const withComment = `${migrations}\n// version: 999\n/* version: 888 */\n`;
    const parsed = execFileSync(process.execPath, ["-e", match![1]], {
      input: withComment,
      encoding: "utf8",
    }).trim();
    const real = execFileSync(process.execPath, ["-e", match![1]], {
      input: migrations,
      encoding: "utf8",
    }).trim();
    expect(parsed).toBe(real);
    expect(Number(real)).toBeGreaterThanOrEqual(20);
  });

  it("matches daily-release.yml pause semantics (any value other than empty or false)", () => {
    expect(script).toMatch(/case "\$\{RELEASE_PAUSED:-\}" in\s+"" \| false\)/);
  });
});
