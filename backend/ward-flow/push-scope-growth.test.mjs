// @ts-check
// L17-5: a red row already announced network-wide reaches a desk whose place newly includes it.
// Offline: the engine and the database client are stubs, so this runs with no PostgreSQL.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCESS_COVER_MIGRATION } from "./migrations.mjs";
import { createPushDelivery } from "./workspace-push.mjs";

const at = new Date("2026-12-04T02:00:00Z");
const RED = "legal-MV-1";
const world = (generation, movementUnit) => ({ state: { worldGeneration: generation, movementUnit } });
// The red row is in one ward's place only while the movement is in that ward.
const engine = {
  actNowAlerts: () => [{ id: RED, site: null, kind: "act-now" }],
  scopedActNowAlerts: (w, access) =>
    access.scope.unitIds.includes(w.state.movementUnit) ? [{ id: RED, site: null, kind: "act-now" }] : [],
  parseAccess: (role, scope) => ({ role, scope }),
  // Cover scopes join the desk's own ward, as the real engine does.
  withCover: (access, extra) => ({
    ...access,
    scope: { ...access.scope, unitIds: [...access.scope.unitIds, ...extra.flatMap((scope) => scope.unitIds)] },
  }),
};

function fixture({ baseline, cover = false, quiet = false }) {
  const queued = [];
  const client = {
    async query(sql, params) {
      if (sql.startsWith("WITH stored"))
        return baseline ? { rowCount: 1, rows: [{ item_ids: baseline }] } : { rowCount: 0, rows: [] };
      if (sql.includes("SELECT DISTINCT m.id"))
        return {
          rows: [
            { id: "desk-b", actor_id: "actor-b", role: "ward", scope: { kind: "ward", unitIds: ["B"] }, kind: "role" },
          ],
        };
      if (sql.includes("kind='cover'"))
        return {
          rows:
            !cover || sql.includes("id <> $4")
              ? []
              : [{ actor_id: "actor-b", role: "ward", scope: { kind: "ward", unitIds: ["A"] } }],
        };
      if (sql.includes("unnest($2::uuid[], $3::text[])")) {
        params[1].forEach((desk, i) => queued.push([desk, params[2][i]]));
        return { rowCount: params[1].length };
      }
      return { rowCount: 0, rows: [] };
    },
  };
  const { evaluatePush, queueCoverGrowth } = createPushDelivery({
    pool: {},
    workspaceId: "w",
    engine: quiet ? { ...engine, actNowAlerts: () => [] } : engine,
    clock: () => at,
    push: { coordinatorIds: [] },
    log: () => {},
    retryAfterMs: 1,
    schemaVersion: async () => ACCESS_COVER_MIGRATION,
    readWorld: async () => null,
    transaction: async () => {},
    unusedBefore: () => new Date(0),
    MAX_TERM: "interval '1 year'",
  });
  return { client, queued, evaluatePush, queueCoverGrowth };
}

test("a red row moved into a desk's ward is queued for that desk", async () => {
  const f = fixture({ baseline: [RED] });
  assert.equal(await f.evaluatePush(f.client, world(1, "B"), world(1, "A"), at, null), true);
  assert.deepEqual(f.queued, [["desk-b", RED]]);
});

test("a row that stays out of the desk's ward is not queued", async () => {
  const f = fixture({ baseline: [RED] });
  assert.equal(await f.evaluatePush(f.client, world(1, "A"), world(1, "A"), at, null), false);
  assert.deepEqual(f.queued, []);
});

test("a row already in the desk's ward is not announced again", async () => {
  const f = fixture({ baseline: [RED] });
  assert.equal(await f.evaluatePush(f.client, world(1, "B"), world(1, "B"), at, null), false);
  assert.deepEqual(f.queued, []);
});

test("a reset world and a first evaluation never announce old rows", async () => {
  const reset = fixture({ baseline: [RED] });
  assert.equal(await reset.evaluatePush(reset.client, world(2, "B"), world(1, "A"), at, null), false);
  const first = fixture({ baseline: null });
  assert.equal(await first.evaluatePush(first.client, world(1, "B"), world(1, "B"), at, null), false);
  assert.deepEqual([...reset.queued, ...first.queued], []);
});

test("granting cover queues the covered ward's red row for the covering desk, and only that", async () => {
  const f = fixture({ baseline: [RED], cover: true });
  // The red row is in ward A; desk-b holds ward B and has just been given cover of ward A.
  assert.equal(await f.queueCoverGrowth(f.client, world(1, "A"), "cover-a", "actor-b", at), true);
  assert.deepEqual(f.queued, [["desk-b", RED]]);
});

test("cover of a ward with no red row queues nothing", async () => {
  const f = fixture({ baseline: [RED], cover: true });
  assert.equal(await f.queueCoverGrowth(f.client, world(1, "C"), "cover-a", "actor-b", at), false);
  assert.deepEqual(f.queued, []);
});

test("a row the desk already held before the cover is not queued again", async () => {
  const f = fixture({ baseline: [RED], cover: true });
  assert.equal(await f.queueCoverGrowth(f.client, world(1, "B"), "cover-a", "actor-b", at), false);
  assert.deepEqual(f.queued, []);
});

test("with no red row anywhere the desk pass is not run at all", async () => {
  const f = fixture({ baseline: [], quiet: true });
  const reads = [];
  const query = f.client.query;
  f.client.query = async (sql, params) => {
    if (sql.includes("SELECT DISTINCT m.id")) reads.push(sql);
    return query(sql, params);
  };
  // No act-now row in the world now, so no desk can newly hold one: the paged pass is skipped.
  assert.equal(await f.evaluatePush(f.client, world(1, "B"), world(1, "A"), at, null), false);
  assert.deepEqual(reads, []);
});
