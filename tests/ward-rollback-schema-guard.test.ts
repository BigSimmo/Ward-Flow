// Audit L3-1 (Josh's yes, 1 Dec 2026): the guarded rollback refuses to move `live` to a build that
// knows fewer database migrations than live does, because an older backend refuses a newer database
// and shared mode goes down. Runs the workflow's own script against a fake `gh`; no network.
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/rollback-live.yml", "utf8");
const script = workflow
  .split("run: |\n")[1]!
  .split("\n")
  .map((line) => line.replace(/^ {10}/u, ""))
  .join("\n");
const migrations = readFileSync("backend/ward-flow/migrations.mjs", "utf8");
const dir = mkdtempSync(join(tmpdir(), "wf-rollback-"));
const OLD = "a".repeat(40);
writeFileSync(join(dir, "old.mjs"), migrations.replace(/version: (18|19),/gu, "version: 17,"));
writeFileSync(join(dir, "new.mjs"), migrations);
writeFileSync(join(dir, "run.sh"), script);
writeFileSync(
  join(dir, "gh"),
  `#!/bin/bash
case "$*" in
  *commits/live-old*) echo ${OLD};;
  *commits/live-same*) echo ${"b".repeat(40)};;
  *git/ref/heads/live*) echo ${"c".repeat(40)};;
  *ref=${OLD}*) cat "${dir}/old.mjs";;
  *ref=*) cat "${dir}/new.mjs";;
  *PATCH*) echo MOVED;;
esac
`,
);
chmodSync(join(dir, "gh"), 0o755);

function rollback(tag: string, override = ""): { ok: boolean; out: string } {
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
      },
    });
    return { ok: true, out };
  } catch (error) {
    const failed = error as { stdout?: string; stderr?: string };
    return { ok: false, out: `${failed.stdout ?? ""}${failed.stderr ?? ""}` };
  }
}

afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

// Needs bash, as the workflow runner has (Linux CI; Git Bash on Windows).
describe("rollback refuses a build older than the database", () => {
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
