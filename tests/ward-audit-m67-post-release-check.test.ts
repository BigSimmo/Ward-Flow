// Audit M67 and M52 (10 November 2026): the post-release check, run offline against local stand-ins
// for the two sites, the backend and Supabase sign-in. The run against live needs Josh's yes.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy, buildSecurityHeaders } from "@/lib/security-headers";
import { removePathSync } from "../scripts/retryable-fs.mjs";
import {
  CSP_PARTS,
  EXPECTED_HEADERS,
  SERVICES,
  buildIdCheck,
  changedPathsSince,
  postReleaseCheck,
  readBuildIds,
  serviceUnchanged,
  waitForDeployments,
} from "../scripts/ward-flow/post-release-check.mjs";

const live = "a".repeat(40);
const older = "b".repeat(40);
const hosted = { isDevelopment: false, isLocalHttpRuntime: false };
const csp = buildContentSecurityPolicy({ ...hosted, nonce: "c3ludGhldGlj" });
const goodHeaders = () =>
  new Headers([
    ...buildSecurityHeaders(hosted).map(({ key, value }) => [key, value] as [string, string]),
    ["content-security-policy", csp],
  ]);
const urls = {
  demoUrl: "http://demo.test",
  sharedUrl: "http://shared.test",
  backendUrl: "http://backend.test",
  supabaseUrl: "http://auth.test",
};
const monitor = {
  email: "monitor@example.test",
  password: "synthetic-password",
  publishableKey: "sb_publishable_synthetic",
};

type Plan = { headers?: Headers; workspace?: number; signIn?: number; backend?: number; calls: string[] };
function stand_in(plan: Plan) {
  return async (input: URL | string, init: RequestInit = {}) => {
    const url = new URL(String(input));
    plan.calls.push(`${init.method ?? "GET"} ${url.host}${url.pathname}`);
    const json = (status: number, body: unknown, headers?: Headers) =>
      new Response(JSON.stringify(body), { status, headers: headers ?? { "content-type": "application/json" } });
    if (url.pathname === "/api/health") return json(200, { status: "ok" });
    if (url.pathname === "/healthz") return json(plan.backend ?? 200, { service: "ward-flow-backend", status: "ok" });
    if (url.host === "shared.test" && url.pathname === "/") return json(200, {}, plan.headers ?? goodHeaders());
    if (url.pathname === "/auth/v1/token")
      return json(plan.signIn ?? 200, plan.signIn && plan.signIn !== 200 ? {} : { access_token: "synthetic-token" });
    if (url.pathname === "/auth/v1/logout") return new Response(null, { status: 204 });
    if (url.pathname === "/v1/workspace")
      return json(plan.workspace ?? 200, { data: { source: "synthetic" }, snapshot: { revision: 1 } });
    return json(404, {});
  };
}
const onLive = async () => Object.fromEntries(SERVICES.map((service) => [service, live]));

describe("M67: post-release check", () => {
  it("passes every check when each service runs live's commit and every answer is right", async () => {
    const plan: Plan = { calls: [] };
    const record = await postReleaseCheck({
      fetcher: stand_in(plan),
      readDeployments: onLive,
      liveSha: live,
      urls,
      monitor,
      now: new Date("2026-11-10T22:30:00Z"),
    });
    expect(record.pass).toBe(true);
    expect(record.checks.map((check: { name: string }) => check.name)).toEqual([
      "railway-runs-live-commit",
      "demo-health",
      "shared-health",
      "backend-health",
      "security-headers",
      "synthetic-sign-in-read",
    ]);
    // Read-only: the only POSTs are the monitor's sign-in and sign-out, never a save.
    expect(plan.calls.filter((call) => call.startsWith("POST"))).toEqual([
      "POST auth.test/auth/v1/token",
      "POST auth.test/auth/v1/logout",
    ]);
    expect(JSON.stringify(record)).not.toMatch(/synthetic-password|synthetic-token/u);
  });

  it("waits for Railway, then names the service still on an older commit", async () => {
    const answers = [
      { "ward-flow": older, "ward-flow-shared": older, "ward-flow-backend": older },
      { "ward-flow": live, "ward-flow-shared": older, "ward-flow-backend": live },
    ];
    const sleeps: number[] = [];
    const behind = await waitForDeployments(async () => (answers.length > 1 ? answers.shift() : answers[0]), live, {
      attempts: 3,
      delayMs: 5,
      sleep: async (ms: number) => void sleeps.push(ms),
    });
    expect(behind).toEqual({
      name: "railway-runs-live-commit",
      pass: false,
      detail: "not on aaaaaaa: ward-flow-shared",
    });
    expect(sleeps).toEqual([5, 5]);
    const caughtUp = await waitForDeployments(onLive, live, { attempts: 1 });
    expect(caughtUp.pass).toBe(true);
  });

  it("counts a Railway read that fails as not deployed, never as a pass", async () => {
    const record = await waitForDeployments(
      async () => {
        throw new Error("synthetic");
      },
      live,
      { attempts: 1 },
    );
    expect(record.pass).toBe(false);
  });

  it("fails the header check when a header the code builds is missing or the policy lost a part (M52)", async () => {
    const headers = goodHeaders();
    headers.delete("x-frame-options");
    headers.set("content-security-policy", csp.replace("frame-ancestors 'none'; ", ""));
    const record = await postReleaseCheck({
      fetcher: stand_in({ headers, calls: [] }),
      readDeployments: onLive,
      liveSha: live,
      urls,
      monitor,
    });
    const check = record.checks.find((item: { name: string }) => item.name === "security-headers");
    expect(record.pass).toBe(false);
    expect(check?.detail).toBe(
      "missing or different: x-frame-options, content-security-policy (frame-ancestors 'none')",
    );
  });

  it("fails the sign-in and read check when the workspace does not load, and still signs out", async () => {
    const plan: Plan = { workspace: 503, calls: [] };
    const record = await postReleaseCheck({
      fetcher: stand_in(plan),
      readDeployments: onLive,
      liveSha: live,
      urls,
      monitor,
    });
    expect(record.checks.at(-1)).toEqual({ name: "synthetic-sign-in-read", pass: false, detail: "workspace HTTP 503" });
    expect(plan.calls).toContain("POST auth.test/auth/v1/logout");
  });

  it("fails rather than skips when the monitor account is not set", async () => {
    const record = await postReleaseCheck({
      fetcher: stand_in({ calls: [] }),
      readDeployments: onLive,
      liveSha: live,
      urls,
      monitor: { email: "", password: "", publishableKey: "" },
    });
    expect(record.checks.at(-1)?.detail).toBe("monitor account not set");
    expect(record.pass).toBe(false);
  });

  it("keeps its header list equal to what the code builds for a hosted runtime", () => {
    expect(EXPECTED_HEADERS).toEqual(
      Object.fromEntries(buildSecurityHeaders(hosted).map(({ key, value }) => [key.toLowerCase(), value])),
    );
    for (const part of CSP_PARTS) expect(csp).toContain(part);
  });

  it("refuses hosted addresses without --yes-live, before any request", () => {
    const script = path.resolve(import.meta.dirname, "../scripts/ward-flow/post-release-check.mjs");
    const run = spawnSync(
      process.execPath,
      [
        script,
        ...["--live-sha", live, "--deployments", "missing.json"],
        ...["--demo-url", "https://example.invalid", "--shared-url", "https://example.invalid"],
        ...["--backend-url", "https://example.invalid", "--supabase-url", "https://example.invalid"],
      ],
      { encoding: "utf8" },
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("needs Josh's yes");
  });
});

// Item 12 (30 Nov 2026 rulings, reliability R1): each service reports its build on its health check,
// and the daily release compares them with live, keyless and read-only.
describe("item 12: the keyless build id check", () => {
  const healthWith =
    (builds: Record<string, string | undefined>, calls: string[] = []) =>
    async (input: URL | string, init: RequestInit = {}) => {
      const url = new URL(String(input));
      calls.push(`${init.method ?? "GET"} ${url.host}${url.pathname}`);
      const build = builds[url.host];
      const body =
        url.pathname === "/healthz" ? { service: "ward-flow-backend", status: "ok", build } : { status: "ok", build };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    };

  it("reads each service's build from its own health check, and leaves out one with none", async () => {
    const found = await readBuildIds(
      healthWith({ "demo.test": live, "shared.test": older, "backend.test": undefined }),
      urls,
    );
    expect(found).toEqual({ "ward-flow": live, "ward-flow-shared": older });
  });

  it("passes when all three report live, and reads only the three health checks", async () => {
    const calls: string[] = [];
    const record = await buildIdCheck({
      fetcher: healthWith({ "demo.test": live, "shared.test": live, "backend.test": live }, calls),
      liveSha: live,
      urls,
      wait: { attempts: 1 },
    });
    expect(record.pass).toBe(true);
    expect(record.checks.map((check: { name: string }) => check.name)).toEqual([
      "railway-runs-live-commit",
      "demo-health",
      "shared-health",
      "backend-health",
    ]);
    expect(calls.every((call) => call.startsWith("GET ") && /\/(api\/health|healthz)$/u.test(call))).toBe(true);
  });

  it("fails and names the service still on an older build", async () => {
    const record = await buildIdCheck({
      fetcher: healthWith({ "demo.test": live, "shared.test": live, "backend.test": older }),
      liveSha: live,
      urls,
      wait: { attempts: 2, sleep: async () => {} },
    });
    expect(record.pass).toBe(false);
    expect(record.checks[0]).toEqual({
      name: "railway-runs-live-commit",
      pass: false,
      detail: "not on aaaaaaa: ward-flow-backend",
    });
  });

  it("runs against hosted HTTPS addresses without --yes-live, and refuses plain HTTP ones", () => {
    const script = path.resolve(import.meta.dirname, "../scripts/ward-flow/post-release-check.mjs");
    const plain = spawnSync(
      process.execPath,
      [
        script,
        ...["--build-ids", "--live-sha", live],
        ...["--demo-url", "http://example.invalid", "--shared-url", "http://example.invalid"],
        ...["--backend-url", "http://example.invalid"],
      ],
      { encoding: "utf8" },
    );
    expect(plain.status).toBe(1);
    expect(plain.stderr).toContain("HTTPS only");
    expect(plain.stderr).not.toContain("needs Josh's yes");
  });

  it("the daily release runs it only after live moved, with no secret", () => {
    const workflow = readFileSync(path.resolve(import.meta.dirname, "../.github/workflows/daily-release.yml"), "utf8");
    const job = workflow.split("\n  check-live:\n")[1]!;
    expect(job).toContain("needs.release.outputs.released != ''");
    expect(job).toContain("post-release-check.mjs --build-ids");
    // A stalled health check must time out before the job does, so the issue step still runs.
    expect(job).toMatch(/Compare each service's build with live\n {8}#[^\n]*\n {8}#[^\n]*\n {8}timeout-minutes: 20\n/u);
    expect(job).not.toMatch(/secrets\.|--yes-live/u);
    expect(job).toMatch(/^ {4}permissions:\n {6}contents: read\n {6}issues: write\n/mu);
  });

  it("uses the rollback workflow commit's verifier to check the rollback target", () => {
    const workflow = readFileSync(path.resolve(import.meta.dirname, "../.github/workflows/rollback-live.yml"), "utf8");
    const job = workflow.split("\n  check-live:\n")[1]!;
    expect(job).toContain("needs.rollback.outputs.target != ''");
    expect(job).toMatch(/^ {10}ref: \$\{\{ github\.sha \}\}$/mu);
    expect(job).toMatch(/^ {10}LIVE_SHA: \$\{\{ needs\.rollback\.outputs\.target \}\}$/mu);
    expect(job).toContain('post-release-check.mjs --build-ids --live-sha "$LIVE_SHA"');
  });
});

describe("audit L3-2: a service Railway rightly skipped is not a blocked release", () => {
  it("passes a service on an older build only when the caller says nothing it watches changed", async () => {
    const deployed = { "ward-flow": live, "ward-flow-shared": live, "ward-flow-backend": older };
    const skipped = await waitForDeployments(async () => deployed, live, {
      attempts: 1,
      unchanged: (service, sha) => service === "ward-flow-backend" && sha === older,
    });
    expect(skipped.pass).toBe(true);
    const changed = await waitForDeployments(async () => deployed, live, { attempts: 1, unchanged: () => false });
    expect(changed).toMatchObject({ pass: false, detail: "not on aaaaaaa: ward-flow-backend" });
    const strict = await waitForDeployments(async () => deployed, live, { attempts: 1 });
    expect(strict.pass).toBe(false);
  });

  it("never passes a service that reported no build at all", async () => {
    const record = await waitForDeployments(async () => ({ "ward-flow": live, "ward-flow-shared": live }), live, {
      attempts: 1,
      unchanged: () => true,
    });
    expect(record.pass).toBe(false);
  });

  it("reads each service's watched files: backend by its contract, the sites skip documentation only", () => {
    expect(serviceUnchanged("ward-flow-backend", ["docs/a.md", "tests/x.test.ts", ".github/workflows/y.yml"])).toBe(
      true,
    );
    expect(serviceUnchanged("ward-flow-backend", ["backend/ward-flow/server.mjs"])).toBe(false);
    // Joined so the CQ-10 source-text heuristic does not mistake a watched-path input for a file read.
    expect(serviceUnchanged("ward-flow-backend", [path.posix.join("src", "lib", "clock.ts")])).toBe(false);
    expect(serviceUnchanged("ward-flow", ["docs/a.md", "README.md"])).toBe(true);
    expect(serviceUnchanged("ward-flow-shared", ["docs/a.md", "tests/x.test.ts"])).toBe(false);
  });

  it("includes both source and destination paths when a watched file is moved into docs", () => {
    const repo = mkdtempSync(path.join(tmpdir(), "wf-release-rename-"));
    const git = (...args: string[]) =>
      execFileSync("git", args, {
        cwd: repo,
        encoding: "utf8",
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: "Synthetic",
          GIT_AUTHOR_EMAIL: "synthetic@example.invalid",
          GIT_COMMITTER_NAME: "Synthetic",
          GIT_COMMITTER_EMAIL: "synthetic@example.invalid",
        },
      }).trim();
    try {
      git("init");
      mkdirSync(path.join(repo, "backend", "ward-flow"), { recursive: true });
      mkdirSync(path.join(repo, "docs"), { recursive: true });
      writeFileSync(path.join(repo, "backend", "ward-flow", "old.mjs"), "export const keep = 1;\n");
      git("add", "backend/ward-flow/old.mjs");
      git("commit", "-m", "add watched backend file");
      const before = git("rev-parse", "HEAD");
      git("mv", "backend/ward-flow/old.mjs", "docs/old.mjs");
      git("commit", "-m", "move watched backend file into docs");
      const after = git("rev-parse", "HEAD");
      const changed = changedPathsSince(before, after, { cwd: repo });
      expect(changed).toEqual(["backend/ward-flow/old.mjs", "docs/old.mjs"]);
      expect(serviceUnchanged("ward-flow-backend", changed!)).toBe(false);
    } finally {
      removePathSync(repo, { recursive: true });
    }
  });

  it("the daily release passes --allow-unchanged with full history", () => {
    const release = readFileSync(".github/workflows/daily-release.yml", "utf8");
    expect(release).toContain("--attempts 30 --allow-unchanged --out check-live.json");
    expect(release).toMatch(/persist-credentials: false\n(?: {10}#[^\n]*\n)+ {10}fetch-depth: 0\n/u);
  });
});
