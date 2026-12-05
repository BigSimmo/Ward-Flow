// @ts-check
// Shared forecast history (proposal 013, migration 16). Counts and closed-list values only, kept
// per desk and per world generation. Synthetic data only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { forecastHistoryInput, forecastHistoryStore, forecastScopeKey } from "./forecast-history.mjs";
import { migrate } from "./migrate.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import { createSharedHandler } from "./shared-http.mjs";
import { STATEWIDE_VIEW } from "./viewer.test-support.mjs";
import { dropTestDatabase } from "./drop-test-database.test-support.mjs";

const url = process.env.WARD_TEST_DATABASE_URL;
if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Database tests require an isolated loopback PostgreSQL server");

const snapshot = { day: 3, at: 3 * 1440 + 480, nowGap: -2, tomorrow: { low: -4, likely: -1, high: 2 } };
const reason = { day: 3, reason: "discharge_postponed", by: "coordinator", at: 3 * 1440 + 600 };

test("S9: a snapshot whose own numbers cannot be true is refused", () => {
  assert.equal(
    forecastHistoryInput({ generation: 0, snapshot: { ...snapshot, day: 9 } }),
    null,
    "day must match its time",
  );
  assert.equal(forecastHistoryInput({ generation: 0, snapshot: { ...snapshot, at: -5, day: -1 } }), null);
  assert.equal(forecastHistoryInput({ generation: 0, snapshot: { ...snapshot, nowGap: 1_000_000 } }), null);
  assert.equal(
    forecastHistoryInput({ generation: 0, snapshot: { ...snapshot, tomorrow: { low: 0, likely: 1, high: 90_000 } } }),
    null,
  );
});

test("a forecast history body is checked: whole numbers, an ordered range and the closed lists", () => {
  assert.deepEqual(forecastHistoryInput({ generation: 0, snapshot }), { generation: 0, snapshot });
  assert.deepEqual(forecastHistoryInput({ generation: 2, reason, expectedVersion: null }), {
    generation: 2,
    reason,
    expectedVersion: null,
  });
  // A browser from before versioned reasons sends no basis: read as none, so a first reason only.
  assert.deepEqual(forecastHistoryInput({ generation: 2, reason }), { generation: 2, reason, expectedVersion: null });
  // Extra fields are dropped, never stored.
  assert.deepEqual(
    forecastHistoryInput({ generation: 1, reason: { ...reason, note: "typed text" }, expectedVersion: null }),
    {
      generation: 1,
      reason,
      expectedVersion: null,
    },
  );
  for (const body of [
    null,
    {},
    { generation: 1 },
    { generation: -1, snapshot },
    { generation: "1", snapshot },
    { generation: 1, snapshot: { ...snapshot, nowGap: 1.5 } },
    { generation: 1, snapshot: { ...snapshot, tomorrow: { low: 3, likely: 2, high: 4 } } },
    { generation: 1, snapshot: { ...snapshot, day: 2 ** 31 } },
    { generation: 1, reason: { ...reason, reason: "free text" } },
    { generation: 1, reason: { ...reason, by: "admin" } },
  ])
    assert.equal(forecastHistoryInput(body), null, JSON.stringify(body));
});

test("each desk's history is its own: the key is its role and place", () => {
  const statewide = forecastScopeKey(STATEWIDE_VIEW);
  const ward = forecastScopeKey({ access: { role: "ward", scope: { kind: "ward", unitIds: ["a"] } } });
  const otherWard = forecastScopeKey({ access: { role: "ward", scope: { kind: "ward", unitIds: ["b"] } } });
  assert.match(statewide, /^[0-9a-f]{64}$/);
  assert.notEqual(statewide, ward);
  assert.notEqual(ward, otherWard);
  assert.equal(forecastScopeKey({ ...STATEWIDE_VIEW, actorId: randomUUID() }), statewide, "not the person");
});

test("before migration 16 the store says the history is not shared, and touches no table", async () => {
  const queries = [];
  const store = forecastHistoryStore({
    pool: { query: async (sql) => (queries.push(sql), { rows: [] }) },
    workspaceId: randomUUID(),
    schemaVersion: async () => 15,
    worldGeneration: async () => 0,
    forgetVersionOnMissing: () => {},
  });
  assert.deepEqual(await store.forecastHistory(STATEWIDE_VIEW), { shared: false });
  assert.deepEqual(await store.recordForecast(STATEWIDE_VIEW, { generation: 0, snapshot }), {
    status: 200,
    body: { shared: false },
  });
  assert.deepEqual(queries, []);
});

test("the route answers a store without the history as not shared, checks the body, and passes the desk through", async () => {
  const actor = "11111111-1111-4111-8111-111111111111";
  const seen = [];
  const handler = (store) =>
    createSharedHandler({
      config: { coordinatorIds: [actor], workspaceId: "synthetic-workspace" },
      store: {
        viewer: async () => ({ ...STATEWIDE_VIEW, actorId: actor }),
        ...store,
      },
      authenticate: async () => actor,
      readBody: async (incoming) => incoming.json(),
      verifierUnavailable: Error,
      log: () => {},
    });
  const request = (method = "GET", body) =>
    new Request("https://example.test/v1/workspace/forecast-history", {
      method,
      headers: { authorization: "Bearer synthetic", "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const older = handler({});
  assert.deepEqual(await (await older(request())).json(), { shared: false });

  const shared = handler({
    forecastHistory: async (view) => (seen.push(["read", view.access.role]), { shared: true, snapshots: [] }),
    recordForecast: async (view, input) => (seen.push(["record", input]), { status: 200, body: { shared: true } }),
  });
  assert.deepEqual(await (await shared(request())).json(), { shared: true, snapshots: [] });
  assert.equal((await shared(request("POST", { generation: 0, snapshot: { day: 1 } }))).status, 400);
  assert.equal((await shared(request("POST", { generation: 0, snapshot }))).status, 200);
  assert.deepEqual(seen, [
    ["read", "coordinator"],
    ["record", { generation: 0, snapshot }],
  ]);
});

test("a missed-day reason is recorded under the desk's own role, whatever the body says", async () => {
  // Access audit (31 Oct 2026): `by` came from the browser, so any desk could claim to be another.
  const actor = "22222222-2222-4222-8222-222222222222";
  const ward = {
    ...STATEWIDE_VIEW,
    access: { role: "ward", scope: { kind: "ward", unitIds: ["synthetic-ward"] } },
    actorId: actor,
  };
  const admin = { ...STATEWIDE_VIEW, access: { role: "admin", scope: { kind: "statewide" } }, actorId: actor };
  const handler = (view, seen) =>
    createSharedHandler({
      config: { coordinatorIds: [], workspaceId: "synthetic-workspace" },
      store: {
        viewer: async () => view,
        forecastHistory: async () => ({ shared: true }),
        recordForecast: async (_view, input) => (seen.push(input), { status: 200, body: { shared: true } }),
      },
      authenticate: async () => actor,
      readBody: async (incoming) => incoming.json(),
      verifierUnavailable: Error,
      log: () => {},
    });
  const post = (body) =>
    new Request("https://example.test/v1/workspace/forecast-history", {
      method: "POST",
      headers: { authorization: "Bearer synthetic", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const seen = [];
  const claimed = { ...reason, by: "coordinator" };
  assert.equal(
    (await handler(ward, seen)(post({ generation: 0, reason: claimed, expectedVersion: null }))).status,
    200,
  );
  assert.deepEqual(seen, [{ generation: 0, reason: { ...claimed, by: "ward" }, expectedVersion: null }]);
  const adminSeen = [];
  assert.equal((await handler(admin, adminSeen)(post({ generation: 0, reason, expectedVersion: null }))).status, 403);
  assert.deepEqual(adminSeen, [], "the access admin records no reason");
});

test(
  "real PostgreSQL: one shared track record per desk, the first snapshot of a day stands, and another world generation is refused",
  { skip: !url, timeout: 60_000 },
  async () => {
    const engine = await import("./dist/engine.mjs");
    const admin = new Pool({ connectionString: url, max: 1 });
    const database = `wardflow_forecast_${randomUUID().replaceAll("-", "")}`;
    const target = new URL(/** @type {string} */ (url));
    target.pathname = `/${database}`;
    await admin.query(`CREATE DATABASE ${database}`);
    const pool = new Pool({ connectionString: target.href, max: 2 });
    const workspaceId = randomUUID();
    try {
      await migrate(pool);
      const store = createWorkspaceStore(pool, { workspaceId, engine, clock: () => new Date() });
      const actor = randomUUID();
      const world = await store.read(actor);
      const generation = world.payload.state.worldGeneration;
      const coordinator = { ...STATEWIDE_VIEW, actorId: actor };
      // A colleague on another device at the same desk.
      const colleague = { ...STATEWIDE_VIEW, actorId: randomUUID() };
      const ward = {
        ...STATEWIDE_VIEW,
        actorId: randomUUID(),
        access: { role: "ward", scope: { kind: "ward", unitIds: [world.payload.state.units[0].id] } },
      };

      assert.deepEqual(await store.forecastHistory(coordinator), {
        shared: true,
        reasonWriteVersion: 1,
        generation,
        snapshots: [],
        reasons: [],
      });
      const recorded = await store.recordForecast(coordinator, { generation, snapshot });
      assert.equal(recorded.status, 200);
      assert.deepEqual(recorded.body.snapshots, [snapshot]);

      // The colleague's later view the same day changes nothing; their next day adds one.
      const later = { ...snapshot, at: snapshot.at + 60, nowGap: 5, tomorrow: { low: 0, likely: 1, high: 9 } };
      await store.recordForecast(colleague, { generation, snapshot: later });
      const nextDay = { ...snapshot, day: 4, at: 4 * 1440 + 480 };
      await store.recordForecast(colleague, { generation, snapshot: nextDay });
      assert.deepEqual((await store.forecastHistory(coordinator)).snapshots, [snapshot, nextDay]);

      // A colleague can change a reason only from the version they actually read.
      const firstReason = await store.recordForecast(coordinator, { generation, reason, expectedVersion: null });
      const firstVersion = firstReason.body.reasons[0].version;
      const changed = { ...reason, reason: "capacity_changed", by: "bed_manager", at: reason.at + 30 };
      const updated = await store.recordForecast(colleague, {
        generation,
        reason: changed,
        expectedVersion: firstVersion,
      });
      assert.equal(updated.status, 200);
      assert.notEqual(updated.body.reasons[0].version, firstVersion);
      const conflict = await store.recordForecast(coordinator, { generation, reason, expectedVersion: firstVersion });
      assert.equal(conflict.status, 409);
      assert.equal(conflict.body.code, "reason-conflict");
      assert.deepEqual((await store.forecastHistory(coordinator)).reasons, updated.body.reasons);
      // The version is fixed UTC text, whatever the connection's TimeZone or DateStyle.
      assert.match(updated.body.reasons[0].version, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
      // A browser from before versioned reasons sends no basis and cannot replace the reason.
      const legacy = await store.recordForecast(colleague, { generation, reason: { ...reason, by: "bed_manager" } });
      assert.equal(legacy.status, 409);
      assert.equal(legacy.body.code, "reason-conflict");
      assert.deepEqual((await store.forecastHistory(coordinator)).reasons, updated.body.reasons);

      // A ward desk counts only its own records, so it keeps its own history.
      assert.deepEqual((await store.forecastHistory(ward)).snapshots, []);

      // A browser still counting in another world generation is refused, and nothing is written.
      const stale = await store.recordForecast(coordinator, { generation: generation + 1, snapshot: nextDay });
      assert.equal(stale.status, 409);
      assert.equal(stale.body.code, "world-changed");

      // The table refuses a range out of order even if a caller skipped the check.
      await assert.rejects(
        pool.query(
          "INSERT INTO ward_flow.forecast_snapshots(workspace_id, world_generation, scope_key, demo_day, taken_at, ready_gap_now, tomorrow_low, tomorrow_likely, tomorrow_high) VALUES ($1, 0, $2, 9, 0, 0, 3, 2, 4)",
          [workspaceId, forecastScopeKey(coordinator)],
        ),
        /check constraint/,
      );

      // The rollback drops the history, and the same store goes back to the browser's own.
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          await readFile(new URL("./infra/rollback-020-archive-admissions.sql", import.meta.url), "utf8"),
        );
        await client.query(
          await readFile(new URL("./infra/rollback-019-list-revision-and-exports.sql", import.meta.url), "utf8"),
        );
        await client.query(
          await readFile(new URL("./infra/rollback-018-read-path-indexes.sql", import.meta.url), "utf8"),
        );
        await client.query(
          await readFile(new URL("./infra/rollback-017-account-preferences.sql", import.meta.url), "utf8"),
        );
        await client.query(
          await readFile(new URL("./infra/rollback-016-forecast-history.sql", import.meta.url), "utf8"),
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      const afterRollback = createWorkspaceStore(pool, { workspaceId, engine, clock: () => new Date() });
      assert.deepEqual(await afterRollback.forecastHistory(coordinator), { shared: false });
    } finally {
      await pool.end();
      await dropTestDatabase(admin, database);
      await admin.end();
    }
  },
);
