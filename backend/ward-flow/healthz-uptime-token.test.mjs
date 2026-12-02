// @ts-check
// Audit P174 + P177: backend security headers, and /healthz database detail only for the uptime monitor.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { test } from "node:test";
import { createHandler, listen, releaseBuildId, sweep, sweepHeartbeat, uptimeTokenMatches } from "./server.mjs";

const config = /** @type {any} */ ({ origin: "http://localhost:3000", trustedProxyAddresses: [] });
let queries = 0;
const sharedStore = {
  async ready() {
    queries += 1;
  },
};
const make = (/** @type {string | undefined} */ uptimeToken) =>
  createHandler({ config, sharedStore, authenticate: async () => "x", log: () => {}, uptimeToken });
const get = (/** @type {Record<string, string>} */ headers = {}) =>
  new Request("http://localhost/healthz", { headers });

test("P177: /healthz hides the database answer without the right uptime token", async () => {
  queries = 0;
  const handler = make("right-token");
  for (const headers of /** @type {Record<string, string>[]} */ ([
    {},
    { "x-ward-flow-uptime-token": "wrong-token" },
    { "x-ward-flow-uptime-token": "" },
  ])) {
    const reply = await handler(get(headers));
    assert.equal(reply.status, 200);
    const body = await reply.json();
    assert.equal(body.service, "ward-flow-backend");
    assert.equal("database" in body, false);
  }
  assert.equal(queries, 0);
});

test("P177: /healthz shows the database answer to the right uptime token", async () => {
  const reply = await make("right-token")(get({ "x-ward-flow-uptime-token": "right-token" }));
  assert.deepEqual(await reply.json(), {
    service: "ward-flow-backend",
    database: "ok",
    sweep: { lastSweepAt: null, lastSweepOk: null },
  });
});

test("D-330: the sweep heartbeat records the last run and its outcome, for the token holder only", async () => {
  const fixed = Date.UTC(2026, 11, 2, 1, 0, 0);
  await sweep(
    { sweepLateNotices: async () => {}, pushEnabled: false },
    () => {},
    () => fixed,
  );
  assert.deepEqual({ ...sweepHeartbeat }, { lastSweepAt: new Date(fixed).toISOString(), lastSweepOk: true });
  const events = /** @type {any[]} */ ([]);
  await sweep(
    {
      sweepLateNotices: async () => {
        throw new Error("synthetic");
      },
      pushEnabled: false,
    },
    (event) => events.push(event),
    () => fixed + 300_000,
  );
  assert.equal(sweepHeartbeat.lastSweepOk, false);
  assert.equal(events[0].event, "ward_backend_late_notice_sweep_failure");
  const shown = await (await make("t")(get({ "x-ward-flow-uptime-token": "t" }))).json();
  assert.equal(shown.sweep.lastSweepOk, false);
  const hidden = await (await make("t")(get())).json();
  assert.equal("sweep" in hidden, false);
  sweepHeartbeat.lastSweepAt = null;
  sweepHeartbeat.lastSweepOk = null;
});

test("P177: with no token set on the server the database answer is never shown", async () => {
  for (const headers of /** @type {Record<string, string>[]} */ ([
    {},
    { "x-ward-flow-uptime-token": "" },
    { "x-ward-flow-uptime-token": "anything" },
  ])) {
    const body = await (await make(undefined)(get(headers))).json();
    assert.equal("database" in body, false);
  }
  assert.equal(uptimeTokenMatches("", ""), false);
  assert.equal(uptimeTokenMatches("abc", "abcd"), false);
  assert.equal(uptimeTokenMatches("abc", "abc"), true);
});

test("P177: the uptime workflow sends the token and warns, not alarms, when the database is hidden", () => {
  const workflow = readFileSync(new URL("../../.github/workflows/backend-uptime.yml", import.meta.url), "utf8");
  assert.match(workflow, /UPTIME_TOKEN: \$\{\{ secrets\.WARD_FLOW_UPTIME_TOKEN \}\}/);
  assert.match(workflow, /--header "x-ward-flow-uptime-token: \$UPTIME_TOKEN"/);
  // A hidden `database` (missing or wrong token) is unknown with a warning naming the token (#1117).
  assert.match(workflow, /\.database \/\/ "hidden"/);
  assert.match(workflow, /::warning::Database not checked: WARD_FLOW_UPTIME_TOKEN/);
  // Hidden is unknown, not up: it must not close a real open incident.
  assert.match(workflow, /WARD_FLOW_UPTIME_TOKEN is missing[^\n]*\n\s*state=unknown/);
  // An unknown state stops before any issue; a hidden database fails the run only after a
  // sign-in or workspace failure has raised its issue (D-159).
  assert.match(
    workflow,
    /if \[ "\$state" = "unknown" \]; then\n\s*if \[ -n "\$hidden" \]; then echo "\$hidden"; exit 1; fi\n\s*exit 0\n\s*fi/,
  );
  assert.match(workflow, /esac\n\s*fi\n\s*if \[ -n "\$hidden" \]; then echo "\$hidden"; fi\n\s*exit 1/);
  // A failed curl or malformed JSON counts as down, never as hidden.
  assert.doesNotMatch(workflow, /\|\| true\)/);
  assert.doesNotMatch(workflow, /\|\| echo hidden/);
  // Only "ok" counts as a healthy database; "unavailable" still raises the database issue.
  assert.match(workflow, /if \[ "\$database" = "ok" \]; then state=up; break; fi/);
  assert.match(workflow, /state=database/);
  assert.doesNotMatch(workflow, /\.database \/\/ "ok"/);
});

test("P174: every backend reply carries HSTS and a deny-all content policy", async () => {
  const server = listen(async () => Response.json({ ok: true }), { port: 0, host: "127.0.0.1" });
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
    for (const method of ["GET", "DELETE"]) {
      const headers = await new Promise((resolve, reject) => {
        const req = httpRequest({ host: "127.0.0.1", port, path: "/healthz", method }, (res) => {
          res.resume();
          resolve(res.headers);
        });
        req.on("error", reject);
        req.end();
      });
      assert.equal(headers["strict-transport-security"], "max-age=31536000; includeSubDomains", method);
      assert.equal(headers["content-security-policy"], "default-src 'none'; frame-ancestors 'none'", method);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("item 12 (30 Nov 2026 rulings): /healthz reports the build it runs, to everyone, when Railway names one", async () => {
  const build = "a".repeat(40);
  const handler = createHandler({
    config,
    sharedStore,
    authenticate: async () => "x",
    log: () => {},
    uptimeToken: "t",
    buildId: build,
  });
  assert.deepEqual(await (await handler(get())).json(), { service: "ward-flow-backend", status: "ok", build });
  assert.deepEqual(await (await handler(get({ "x-ward-flow-uptime-token": "t" }))).json(), {
    service: "ward-flow-backend",
    database: "ok",
    sweep: { lastSweepAt: null, lastSweepOk: null },
    build,
  });
  assert.equal(releaseBuildId(` ${"B".repeat(40)} `), "b".repeat(40));
  assert.equal(releaseBuildId("not-a-commit"), undefined);
  assert.equal(releaseBuildId(undefined), undefined);
});
