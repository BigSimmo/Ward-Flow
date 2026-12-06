// @ts-check
// D-339 item 1 (RP7): a coordinator learns which desks have no phone listening, as booleans only.
// Synthetic data. A mock pool stands in for the database; no provider is called.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createPushDelivery } from "./workspace-push.mjs";
import { LATEST_MIGRATION } from "./migrations.mjs";

const WARD_5 = { kind: "ward", unitIds: ["unit-ward-5"] };
const ED_NORTH = { kind: "ed", edId: "rph-ed" };
const OTHER_WARD = { kind: "ward", unitIds: ["unit-elsewhere"] };

/** @param {{ rows?: any[], coverRows?: any[], push?: any, version?: number, world?: any }} [options] */
function delivery({ rows = [], coverRows = [], push = {}, version = LATEST_MIGRATION, world = {} } = {}) {
  /** @type {{ sql: string, values: any[] }[]} */
  const queries = [];
  const pool = {
    query: async (/** @type {string} */ sql, /** @type {any[]} */ values = []) => {
      queries.push({ sql, values });
      // The cover lookup `deskAccesses` makes is told apart from the desk list by its columns.
      return { rows: sql.startsWith("SELECT actor_id, role, scope") ? coverRows : rows };
    },
  };
  const engine = {
    PUSH_ROLES: ["coordinator", "bed_manager", "ward", "ed"],
    parseAccess: (/** @type {string} */ role, /** @type {any} */ scope) => ({ role, scope }),
    // Statewide holds every place; a ward-scoped viewer holds only its own units.
    scopeWithin: (/** @type {any} */ _world, /** @type {any} */ inner, /** @type {any} */ outer) =>
      outer.kind === "statewide" ||
      JSON.stringify(inner) === JSON.stringify(outer) ||
      (inner.kind === "ward" &&
        outer.kind === "ward" &&
        inner.unitIds.every((/** @type {string} */ id) => outer.unitIds.includes(id))),
    withCover: (/** @type {any} */ access, /** @type {any[]} */ extra) => ({
      ...access,
      scope: { kind: "ward", unitIds: [...access.scope.unitIds, ...extra.flatMap((scope) => scope.unitIds)] },
    }),
  };
  const { deskListening } = createPushDelivery(
    /** @type {any} */ ({
      pool,
      workspaceId: "ws-synthetic",
      engine,
      clock: () => new Date("2026-12-05T01:00:00Z"),
      push,
      log() {},
      schemaVersion: async () => version,
      readWorld: async () => ({ payload: world }),
      unusedBefore: (/** @type {Date} */ at) => new Date(at.getTime() - 60_000),
      MAX_TERM: "interval '525600 minutes'",
    }),
  );
  return { deskListening, queries };
}
const coordinator = { access: { role: "coordinator", scope: { kind: "statewide" } } };

test("reports one boolean per desk and nothing else about a phone", async () => {
  const { deskListening, queries } = delivery({
    rows: [
      { role: "ward", scope: WARD_5, listening: false },
      { role: "ed", scope: ED_NORTH, listening: true },
    ],
  });
  const result = await deskListening(coordinator);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.desks, [
    { role: "ward", scope: WARD_5, listening: false },
    { role: "ed", scope: ED_NORTH, listening: true },
  ]);
  // Only the desk's role, place and the boolean leave: no endpoint, key, account or device count.
  for (const desk of result.body.desks) assert.deepEqual(Object.keys(desk).sort(), ["listening", "role", "scope"]);
  assert.match(queries[0].sql, /EXISTS \(SELECT 1 FROM ward_flow.push_subscriptions s/);
  assert.match(queries[0].sql, /s.revoked_at IS NULL/);
  assert.doesNotMatch(queries[0].sql, /endpoint|p256dh|auth/);
});

test("a desk with two members listens when either has a phone on", async () => {
  const { deskListening } = delivery({
    rows: [
      { role: "ward", scope: WARD_5, listening: false },
      { role: "ward", scope: WARD_5, listening: true },
    ],
  });
  const { body } = await deskListening(coordinator);
  assert.deepEqual(body.desks, [{ role: "ward", scope: WARD_5, listening: true }]);
});

test("leaves out desks outside the coordinator's own place", async () => {
  const { deskListening } = delivery({
    rows: [
      { role: "ward", scope: WARD_5, listening: false },
      { role: "ward", scope: OTHER_WARD, listening: false },
    ],
  });
  const { body } = await deskListening({ access: { role: "coordinator", scope: WARD_5 } });
  assert.deepEqual(body.desks, [{ role: "ward", scope: WARD_5, listening: false }]);
});

test("refuses anyone who is not a coordinator", async () => {
  const { deskListening, queries } = delivery({ rows: [{ role: "ward", scope: WARD_5, listening: false }] });
  for (const role of ["ward", "ed", "executive", "bed_manager"]) {
    const result = await deskListening({ access: { role, scope: WARD_5 } });
    assert.equal(result.status, 403, role);
  }
  assert.equal(queries.length, 0, "no read happens for a refused viewer");
});

test("reports no desks when phone alerts are not set up, or before desks hold phones", async () => {
  const rows = [{ role: "ward", scope: WARD_5, listening: false }];
  assert.deepEqual((await delivery({ rows, push: null }).deskListening(coordinator)).body.desks, []);
  assert.deepEqual((await delivery({ rows, version: 1 }).deskListening(coordinator)).body.desks, []);
});

test("a cover desk listens when the same account's own ward phone is on, as delivery widens it", async () => {
  const nurse = "00000000-0000-4000-8000-000000000001";
  const { deskListening } = delivery({
    rows: [
      { id: "m-own", actor_id: nurse, kind: "role", role: "ward", scope: WARD_5, listening: true },
      { id: "m-cover", actor_id: nurse, kind: "cover", role: "ward", scope: OTHER_WARD, listening: false },
    ],
    coverRows: [{ actor_id: nurse, role: "ward", scope: OTHER_WARD }],
  });
  const { body } = await deskListening(coordinator);
  assert.deepEqual(body.desks, [
    { role: "ward", scope: WARD_5, listening: true },
    { role: "ward", scope: OTHER_WARD, listening: true },
  ]);
});

test("a cover desk stays silent when another account's phone is on, or no phone is", async () => {
  const nurse = "00000000-0000-4000-8000-000000000001";
  const other = "00000000-0000-4000-8000-000000000002";
  const { deskListening } = delivery({
    rows: [
      { id: "m-own", actor_id: other, kind: "role", role: "ward", scope: WARD_5, listening: true },
      { id: "m-cover", actor_id: nurse, kind: "cover", role: "ward", scope: OTHER_WARD, listening: false },
    ],
    coverRows: [{ actor_id: nurse, role: "ward", scope: OTHER_WARD }],
  });
  const { body } = await deskListening(coordinator);
  assert.deepEqual(body.desks, [
    { role: "ward", scope: WARD_5, listening: true },
    { role: "ward", scope: OTHER_WARD, listening: false },
  ]);
});
