// @ts-check
// Item 90 (18 Dec 2026): an account with no role reads its own open request, or with none open the
// newest answer to its own request: role, place, decision and time only, never who answered and
// never another account's rows. Synthetic ids only.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessStore } from "./workspace-access.mjs";

const workspaceId = "44444444-4444-4444-8444-444444444444";
const actorId = "11111111-1111-4111-8111-111111111111";
const adminId = "55555555-5555-4555-8555-555555555555";
const now = new Date("2026-12-18T02:00:00.000Z");

function storeWith(rows) {
  /** @type {Array<{ sql: string, params: unknown[] }>} */
  const queries = [];
  const pool = {
    query: async (/** @type {string} */ sql, /** @type {unknown[]} */ params) => {
      queries.push({ sql, params });
      const mine = rows.filter((row) => row.workspace_id === params[0] && row.actor_id === params[1]);
      if (sql.includes("decision IS NULL")) return { rows: mine.filter((row) => row.decision === null).slice(0, 1) };
      if (sql.includes("decision IS NOT NULL"))
        return {
          rows: mine
            .filter((row) => row.decision !== null)
            .sort((a, b) => b.decided_at.getTime() - a.decided_at.getTime())
            .slice(0, 1)
            .map(({ role, scope, decision, decided_at }) => ({ role, scope, decision, decided_at })),
        };
      throw new Error(`unexpected query ${sql}`);
    },
  };
  const store = accessStore(
    /** @type {any} */ ({ pool, workspaceId, engine: {}, clock: () => now, schemaVersion: async () => 19 }),
  );
  return { store, queries };
}

const row = (fields) => ({
  id: crypto.randomUUID(),
  workspace_id: workspaceId,
  actor_id: actorId,
  role: "ward",
  scope: { kind: "ward", unitIds: ["unit-a"] },
  requested_at: new Date(now.getTime() - 60 * 60_000),
  decision: null,
  decided_by: null,
  decided_at: null,
  ...fields,
});

test("an open request is said as waiting, with no answer", async () => {
  const { store } = storeWith([row({})]);
  const { body } = await store.ownRequest(actorId);
  assert.equal(body.request.decision, null);
  assert.equal(body.answered, undefined);
});

test("with none open, the newest own answer is said, without who answered", async () => {
  const { store, queries } = storeWith([
    row({ decision: "approved", decided_by: adminId, decided_at: new Date(now.getTime() - 3 * 60 * 60_000) }),
    row({ decision: "declined", decided_by: adminId, decided_at: new Date(now.getTime() - 30 * 60_000) }),
    row({ actor_id: adminId, decision: "approved", decided_by: actorId, decided_at: now }),
  ]);
  const { status, body } = await store.ownRequest(actorId);
  assert.equal(status, 200);
  assert.equal(body.request, null);
  assert.deepEqual(body.answered, {
    role: "ward",
    scope: { kind: "ward", unitIds: ["unit-a"] },
    decision: "declined",
    decidedAt: new Date(now.getTime() - 30 * 60_000).toISOString(),
  });
  assert.ok(!JSON.stringify(body).includes(adminId), "never names who answered");
  // Every read is bound to this workspace and this account only.
  for (const query of queries) assert.deepEqual(query.params, [workspaceId, actorId]);
  assert.ok(queries.every((query) => !/decided_by/.test(query.sql.split("FROM")[0] ?? "")));
});

test("an account that never asked reads nothing", async () => {
  const { store } = storeWith([]);
  assert.deepEqual((await store.ownRequest(actorId)).body, { request: null });
});
