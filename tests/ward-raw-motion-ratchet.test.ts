import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Item 40 (18 Dec 2026): motion is set by role in src/app/ward-flow-v9-tokens.css (--wf-t-*, --wf-ease-*).
 * This keeps the raw-motion ratchet running in CI, so no screen stylesheet can gain a hand-typed
 * duration or easing. Existing ones are baselined, not rewritten.
 */
const SCRIPT = join(process.cwd(), "scripts/ward-flow/check-raw-motion.mjs");

describe("the raw-motion ratchet", () => {
  it("runs and finds no screen stylesheet with more hand-typed durations or easings than its baseline", () => {
    let status = 0;
    let output = "";
    try {
      output = execFileSync(process.execPath, [SCRIPT], { encoding: "utf8" });
    } catch (error) {
      const failure = error as { status?: number; stdout?: string; stderr?: string };
      status = failure.status ?? -1;
      output = `${failure.stdout ?? ""}${failure.stderr ?? ""}`;
    }
    expect(status, output).toBe(0);
    expect(output).toContain("Not risen in any file");
  });
});
