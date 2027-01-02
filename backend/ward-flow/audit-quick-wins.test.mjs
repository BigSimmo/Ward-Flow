// @ts-check
// Offline unit tests for the 2027-01-02 Batch 1 backend audit fixes (WF-AUD-05, WF-AUD-22, WF-AUD-29).
// Uses in-memory doubles only; zero database or network calls; synthetic data only.
import assert from "node:assert/strict";
import { request } from "node:http";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import { listen, sweep } from "./server.mjs";
import { loggableRoute } from "./shared-http.mjs";
import { answerMembershipRead, isMembershipRead } from "./viewer.test-support.mjs";

const workspaceId = "00000000-0000-4000-8000-000000000101";
const actorId = "00000000-0000-4000-8000-000000000102";
const membershipId = "00000000-0000-4000-8000-000000000103";

test("WF-AUD-29: canonical access comparison ignores key order while still rejecting real scope changes", async () => {
  const at = new Date("2027-01-02T04:00:00Z");
  let membershipScope = { unitIds: ["fre-adult-open"], kind: "ward" };
  let role = "ward";
  const query = async (sql, values = []) => {
    if (isMembershipRead(sql)) return answerMembershipRead(query, sql, values);
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: 20 }] };
    if (sql.includes("FROM ward_flow.workspaces") && sql.includes("FOR ")) {
      return {
        rows: [
          {
            data_mode: "prototype",
            revision: 1,
            payload: engine.seedWorld(at),
            cache_updated_at: at,
          },
        ],
      };
    }
    if (sql.startsWith("SELECT id, role, scope")) {
      return {
        rows: [
          {
            id: membershipId,
            role,
            scope: membershipScope,
            kind: "role",
            last_used_at: at,
            expires_at: new Date(at.getTime() + 86_400_000),
          },
        ],
      };
    }
    if (sql.includes("INSERT INTO ward_flow.record_access")) return { rowCount: 1, rows: [] };
    if (sql.startsWith("SELECT")) return { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 0 };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  const store = createWorkspaceStore(/** @type {any} */ (pool), {
    workspaceId,
    engine,
    clock: () => at,
    log: () => {},
  });
  const view = {
    actorId,
    membershipId,
    version: 20,
    access: { scope: { kind: "ward", unitIds: ["fre-adult-open"] }, role: "ward" },
    grants: [],
  };

  // Different object key order must NOT throw role-ended.
  const sameScope = await store.logExport(view, "print", 1);
  assert.equal(sameScope, true);

  // Real scope change MUST still throw role-ended.
  membershipScope = { unitIds: ["rph-adult-secure"], kind: "ward" };
  await assert.rejects(() => store.logExport(view, "print", 1), /role-ended/);
});

test("WF-AUD-22: logList checks snapshot_revision IS NULL for archive reads", async () => {
  const queries = [];
  const pool = {
    connect: () => Promise.reject(new Error("no transaction")),
    query: async (sql) => {
      queries.push(sql);
      return [{ rowCount: 1 }, { rowCount: 1 }];
    },
  };
  const store = createWorkspaceStore(/** @type {any} */ (pool), {
    workspaceId,
    engine,
    clock: () => new Date("2027-01-02T04:00:00Z"),
  });
  const added = await store.logList(
    {
      actorId,
      membershipId,
      version: 20,
      access: { role: "coordinator", scope: { kind: "statewide" } },
      grants: [],
    },
    "list",
  );
  assert.equal(added, true);
  assert.match(queries[0], /AND snapshot_revision IS NULL\)/);
});

test("WF-AUD-22: coversGiven filters by scope before applying the 200-row cap", async () => {
  const now = new Date("2027-01-02T04:00:00Z");
  const given = new Date(now.getTime() - 10 * 60_000);
  const until = new Date(now.getTime() + 60 * 60_000);
  const world = engine.seedWorld(now);
  const service = "East Metro";
  const inScopeUnit = "rph-adult-secure";
  const otherUnit = "scgh-adult-open";
  assert.ok(engine.scopeWithin(world, { kind: "ward", unitIds: [inScopeUnit] }, { kind: "service", service }));
  assert.ok(!engine.scopeWithin(world, { kind: "ward", unitIds: [otherUnit] }, { kind: "service", service }));

  /** @type {any[]} */
  const fakeRows = Array.from({ length: 205 }, (_, i) => ({
    id: String(1000 - i),
    actor_role: "coordinator",
    actor_scope: { kind: "service", service: "North Metro" },
    committed_at: given,
    changes: {
      role: "ward",
      scope: { kind: "ward", unitIds: [otherUnit] },
      expiresAt: until.toISOString(),
      reason: "staff-away",
    },
  }));
  fakeRows.push({
    id: "1",
    actor_role: "ward",
    actor_scope: { kind: "ward", unitIds: [inScopeUnit] },
    committed_at: given,
    changes: {
      role: "ward",
      scope: { kind: "ward", unitIds: [inScopeUnit] },
      expiresAt: until.toISOString(),
      reason: "night-weekend",
    },
  });

  const queries = [];
  const pool = {
    connect: () => Promise.reject(new Error("no transaction")),
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes("FROM ward_flow.workspaces")) {
        return { rows: [{ data_mode: "prototype", revision: 1, payload: world, cache_updated_at: now }] };
      }
      return { rows: fakeRows };
    },
  };
  const store = createWorkspaceStore(/** @type {any} */ (pool), {
    workspaceId,
    engine,
    clock: () => now,
  });
  const rows = await store.coversGiven({
    actorId,
    membershipId: null,
    version: 20,
    access: { role: "coordinator", scope: { kind: "service", service } },
    grants: [],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "1");
  const auditQuery = queries.find((q) => q.includes("action='ACCESS_COVER'"));
  assert.ok(auditQuery);
  assert.doesNotMatch(auditQuery, /LIMIT 200/);
});

test("WF-AUD-05: sweep skips overlapping runs on the same store and resumes afterwards", async () => {
  let calls = 0;
  /** @type {() => void} */
  let release = () => {};
  const store = {
    pushEnabled: false,
    sweepLateNotices: () =>
      new Promise((resolve) => {
        calls += 1;
        release = () => resolve(undefined);
      }),
  };
  const first = sweep(store, () => {});
  const second = sweep(store, () => {});
  assert.equal(await second, false);
  assert.equal(calls, 1);
  release();
  assert.equal(await first, true);
  const third = sweep(store, () => {});
  assert.equal(calls, 2);
  release();
  assert.equal(await third, true);
});

test("WF-AUD-05: loggableRoute maps fixed paths to closed names and logs route on unhandled failures", async (t) => {
  assert.equal(loggableRoute("/v1/workspace/commands?foo=bar"), "workspace_commands");
  assert.equal(loggableRoute("/healthz"), "healthz");
  assert.equal(loggableRoute("/unknown/PT-12345"), "other");

  const lines = [];
  t.mock.method(console, "error", (line) => lines.push(String(line)));
  const server = listen(
    async () => {
      throw new Error("boom");
    },
    { port: 0, host: "127.0.0.1" },
  );
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
    const status = await new Promise((resolve, reject) => {
      const req = request({ port, host: "127.0.0.1", method: "GET", path: "/v1/workspace?x=1" }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      });
      req.on("error", reject);
      req.end();
    });
    assert.equal(status, 500);
    const line = lines.find((entry) => entry.includes("ward_backend_unhandled_failure"));
    assert.ok(line);
    const parsed = JSON.parse(line);
    assert.equal(parsed.route, "workspace");
    assert.equal(parsed.method, "GET");
    assert.ok(!line.includes("/v1/workspace"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
