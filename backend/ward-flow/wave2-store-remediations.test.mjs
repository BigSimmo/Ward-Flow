// @ts-check
// Wave 2 backend-store remediations ([M5], [M7], [M8-store], [H4-engine]):
// offline synthetic SQL/engine boundary tests with zero network or live DB dependency.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { LATEST_MIGRATION } from "./migrations.mjs";
import { createWorkspaceStore, NOT_APPLIED_FINGERPRINT } from "./postgres.mjs";
import { answerMembershipRead, isMembershipRead } from "./viewer.test-support.mjs";

const BASE_AT = new Date("2026-11-04T12:00:00Z");
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333";
const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const MEMBERSHIP_ID = "22222222-2222-4222-8222-222222222222";

function makeBootstrapView(version = LATEST_MIGRATION) {
  return {
    status: "ok",
    actorId: ACTOR_ID,
    membershipId: null,
    access: engine.STATEWIDE,
    ownAccess: engine.STATEWIDE,
    version,
    grants: [],
    accessUntil: Infinity,
  };
}

function makeMemberView(access, expiry, version = LATEST_MIGRATION) {
  return {
    status: "ok",
    actorId: ACTOR_ID,
    membershipId: MEMBERSHIP_ID,
    access,
    ownAccess: access,
    version,
    grants: [],
    accessUntil: expiry.getTime(),
  };
}

// ---------------------------------------------------------------------------
// [M5] Bootstrap coordinator expiry enforced in lock(), read(), and poll()
// ---------------------------------------------------------------------------
test("M5: lock(), read(), and poll() enforce bootstrapCoordinatorIds expiry when guarded by bootstrapView(view)", async (t) => {
  const world = engine.seedWorld(BASE_AT);
  const expiry = BASE_AT.getTime() + 60_000;
  let now = BASE_AT.getTime();
  let advanceOnWorkspaceRead = false;
  let mutations = 0;

  const query = async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      if (advanceOnWorkspaceRead) now = expiry;
      return {
        rows: [
          {
            data_mode: "prototype",
            revision: 1,
            payload: structuredClone(world),
            updated_at: BASE_AT,
            cache_updated_at: BASE_AT,
            day_zero: world.dayZero,
            clock_offset: world.state.clockOffsetMinutes,
          },
        ],
      };
    }
    if (sql.includes("FROM ward_flow.archived_records")) return { rows: [{ archived: 0 }] };
    if (sql.includes("FROM ward_flow.break_glass")) return { rows: [] };
    if (sql.includes("FROM ward_flow.commands")) return { rows: [] };
    if (sql.startsWith("UPDATE ") || sql.startsWith("INSERT ") || sql.startsWith("WITH ")) {
      mutations += 1;
      return { rows: [], rowCount: 1 };
    }
    assert.fail(`Unexpected SQL in M5 test: ${sql.slice(0, 100)}`);
  };

  const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
    workspaceId: WORKSPACE_ID,
    engine,
    clock: () => new Date(now),
    bootstrapCoordinatorIds: (atMs) => (atMs < expiry ? [ACTOR_ID] : []),
  });
  const bootstrap = makeBootstrapView();

  await t.test("active bootstrap coordinator can read and poll", async () => {
    const snap = await store.read(ACTOR_ID, bootstrap);
    assert.equal(snap.revision, 1);
    const polled = await store.poll(ACTOR_ID, 1, bootstrap);
    assert.equal(polled.notModified, true);
  });

  await t.test("internal callers omitting view keep working even after expiry", async () => {
    now = expiry + 5_000;
    const snap = await store.read(ACTOR_ID);
    assert.equal(snap.revision, 1);
    const polled = await store.poll(ACTOR_ID, 1);
    assert.equal(polled.notModified, true);
  });

  await t.test("expired bootstrap coordinator is refused by read(), poll(), and command() lock()", async () => {
    now = expiry;
    await assert.rejects(store.read(ACTOR_ID, bootstrap), /role-ended/);
    await assert.rejects(store.poll(ACTOR_ID, 1, bootstrap), /role-ended/);
    await assert.rejects(
      store.command(
        ACTOR_ID,
        "44444444-4444-4444-8444-444444444444",
        1,
        { type: "REQUEST_CAPACITY_REFRESH", role: "coordinator", unitId: world.state.units[0].id },
        { view: bootstrap },
      ),
      /role-ended/,
    );
    assert.equal(mutations, 0, "expired bootstrap command must not mutate the database");
  });

  await t.test("bootstrap coordinator expiring mid-read or mid-poll is refused before returning", async () => {
    now = BASE_AT.getTime();
    advanceOnWorkspaceRead = true;
    await assert.rejects(store.read(ACTOR_ID, bootstrap), /role-ended/);
    now = BASE_AT.getTime();
    await assert.rejects(store.poll(ACTOR_ID, 1, bootstrap), /role-ended/);
    advanceOnWorkspaceRead = false;
  });
});

// ---------------------------------------------------------------------------
// [M7] heldArchive cache invalidation, revision pinning, and non-blocking refresh
// ---------------------------------------------------------------------------
test("M7: heldArchive decouples followers from FOR SHARE, pins to (generation, revision), and discards stale held on mid-query restore", async () => {
  const world = engine.seedWorld(BASE_AT);
  const closed = world.state.movements.find((movement) => movement.closure);
  assert.ok(closed, "seed has a closed movement");
  const generation = world.state.worldGeneration;

  let currentRevision = 10;
  let currentUpdatedAt = new Date(BASE_AT);
  let activeShareTxs = 0;
  let maxConcurrentShareTxs = 0;
  let archiveQueries = 0;
  let lastArchiveUpperBound = null;
  let pauseFirstArchive = false;
  let firstArchiveStarted = () => {};
  const firstArchiveSignal = new Promise((resolve) => {
    firstArchiveStarted = () => resolve(undefined);
  });
  let releaseFirstArchive = () => {};
  const firstArchiveHold = new Promise((resolve) => {
    releaseFirstArchive = () => resolve(undefined);
  });

  let archiveRows = [
    {
      collection: "movements",
      record_id: `${closed.id}-ARCH-1`,
      closed_at: 400,
      body: { ...closed, id: `${closed.id}-ARCH-1` },
      archived_revision: 7,
    },
    {
      collection: "movements",
      record_id: `${closed.id}-ARCH-FUTURE`,
      closed_at: 410,
      body: { ...closed, id: `${closed.id}-ARCH-FUTURE` },
      archived_revision: 12,
    },
  ];

  const makeClient = () => {
    let inTx = false;
    return {
      async query(sql, values = []) {
        if (sql === "BEGIN") {
          inTx = true;
          activeShareTxs += 1;
          maxConcurrentShareTxs = Math.max(maxConcurrentShareTxs, activeShareTxs);
          return { rows: [] };
        }
        if (sql === "COMMIT" || sql === "ROLLBACK") {
          if (inTx) activeShareTxs -= 1;
          inTx = false;
          return { rows: [] };
        }
        if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
        if (sql.includes("FROM ward_flow.workspaces")) {
          return {
            rows: [
              {
                data_mode: "prototype",
                revision: currentRevision,
                payload: structuredClone(world),
                cache_updated_at: currentUpdatedAt,
              },
            ],
          };
        }
        if (sql.startsWith("SELECT collection, record_id, closed_at, body, archived_revision,")) {
          archiveQueries += 1;
          const through = Number(values[2]);
          const upperRevision = Number(values[4]);
          lastArchiveUpperBound = upperRevision;
          if (pauseFirstArchive) {
            pauseFirstArchive = false;
            firstArchiveStarted();
            await firstArchiveHold;
          }
          const matched = archiveRows.filter(
            (row) => row.archived_revision > through && row.archived_revision <= upperRevision,
          );
          const maxThrough = matched.reduce((acc, row) => Math.max(acc, row.archived_revision), 0);
          return {
            rows: matched.map((row) => ({
              ...row,
              archived: matched.length,
              through: maxThrough,
            })),
          };
        }
        if (sql.includes("FROM ward_flow.workspace_records")) return { rows: [] };
        if (sql.includes("FROM ward_flow.break_glass")) return { rows: [] };
        assert.fail(`Unexpected SQL in M7 test: ${sql.slice(0, 100)}`);
      },
      release() {},
    };
  };

  const pool = {
    query: async (sql, values) => makeClient().query(sql, values),
    connect: async () => makeClient(),
  };
  const store = createWorkspaceStore(/** @type {any} */ (pool), {
    workspaceId: WORKSPACE_ID,
    engine,
    clock: () => new Date(BASE_AT),
  });
  const view = makeBootstrapView();

  // 1. Concurrent follower waits outside FOR SHARE, and revision upper bound excludes future archived_revision=12.
  pauseFirstArchive = true;
  const leader = store.archive(view);
  await firstArchiveSignal;
  const follower = store.archive(view);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(activeShareTxs, 1, "follower waiting on archiveRefresh must not hold a second FOR SHARE lock");
  assert.equal(maxConcurrentShareTxs, 1);
  releaseFirstArchive();
  const [r1, r2] = await Promise.all([leader, follower]);
  assert.equal(lastArchiveUpperBound, 10, "archive refresh pins upper bound to locked workspace revision");
  assert.equal(archiveQueries, 1, "follower hits populated (generation, revision) cache without re-querying");
  assert.equal(r1.archived, 1, "future archived_revision=12 is excluded at revision 10");
  assert.deepEqual(
    r1.records.map((r) => r.body.id),
    [`${closed.id}-ARCH-1`],
  );
  assert.deepEqual(r2.records, r1.records);

  // 2. Advancing workspace revision to 12 reads only incremental rows in (7, 12].
  currentRevision = 12;
  currentUpdatedAt = new Date(BASE_AT.getTime() + 5_000);
  const r3 = await store.archive(view);
  assert.equal(archiveQueries, 2);
  assert.equal(r3.archived, 2);
  assert.equal(r3.records.length, 2);

  // 3. Database restore backward to revision 8 resets archiveHeld and re-queries from 0..8 (no stale revision-12 rows!).
  currentRevision = 8;
  currentUpdatedAt = new Date(BASE_AT.getTime() + 10_000);
  archiveRows = [
    {
      collection: "movements",
      record_id: `${closed.id}-POST-RESTORE`,
      closed_at: 420,
      body: { ...closed, id: `${closed.id}-POST-RESTORE` },
      archived_revision: 6,
    },
  ];
  const r4 = await store.archive(view);
  assert.equal(archiveQueries, 3);
  assert.equal(r4.archived, 1);
  assert.deepEqual(
    r4.records.map((r) => r.body.id),
    [`${closed.id}-POST-RESTORE`],
  );
  assert.equal(generation, world.state.worldGeneration);
});

test("M7: mid-query archiveHeld invalidation discards stale pre-restore held and re-queries fresh rows", async () => {
  const world = engine.seedWorld(BASE_AT);
  const closed = world.state.movements.find((movement) => movement.closure);
  assert.ok(closed);

  let revision = 10;
  let updatedAt = new Date(BASE_AT);
  let invalidatedOnce = false;
  let archiveCalls = 0;
  let archivedRows = [
    {
      collection: "movements",
      record_id: `${closed.id}-BEFORE`,
      closed_at: 400,
      body: { ...closed, id: `${closed.id}-BEFORE` },
      archived_revision: 7,
    },
  ];

  const query = async (sql, values = []) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      return {
        rows: [
          {
            data_mode: "prototype",
            revision,
            payload: structuredClone(world),
            cache_updated_at: updatedAt,
          },
        ],
      };
    }
    if (sql.startsWith("SELECT collection, record_id, closed_at, body, archived_revision,")) {
      archiveCalls += 1;
      const through = Number(values[2]);
      const upperRevision = Number(values[4]);
      if (archiveCalls === 2 && !invalidatedOnce) {
        invalidatedOnce = true;
        // Simulate a restore detected via another request while this incremental query is in flight:
        // switching archivedRows and forcing a schema-rollback error or backward revision clears archiveHeld.
        archivedRows = [
          {
            collection: "movements",
            record_id: `${closed.id}-AFTER-RESTORE`,
            closed_at: 450,
            body: { ...closed, id: `${closed.id}-AFTER-RESTORE` },
            archived_revision: 5,
          },
        ];
        // Trigger `forgetVersionOnMissing` -> clears `archiveHeld` mid-flight while this query was at through=7!
        await store.read(ACTOR_ID).catch(() => {});
        // Return 0 rows from the stale incremental query (through=7 found nothing in the restored DB).
        return { rows: [] };
      }
      const matched = archivedRows.filter(
        (row) => row.archived_revision > through && row.archived_revision <= upperRevision,
      );
      const maxThrough = matched.reduce((acc, row) => Math.max(acc, row.archived_revision), 0);
      return {
        rows: matched.map((row) => ({ ...row, archived: matched.length, through: maxThrough })),
      };
    }
    if (sql.includes("FROM ward_flow.archived_records")) return { rows: [{ archived: archivedRows.length }] };
    if (sql.includes("FROM ward_flow.break_glass")) return { rows: [] };
    if (sql.includes("FROM ward_flow.workspace_records")) return { rows: [] };
    assert.fail(`Unexpected SQL: ${sql.slice(0, 100)}`);
  };

  // Use a separate read path that drops revision to 9 to trigger cachedState invalidation mid-query.
  let forceRestoreOnNextRead = false;
  const wrappedQuery = async (sql, values = []) => {
    if (forceRestoreOnNextRead && sql.includes("FROM ward_flow.workspaces")) {
      forceRestoreOnNextRead = false;
      return {
        rows: [
          {
            data_mode: "prototype",
            revision: 9,
            payload: structuredClone(world),
            cache_updated_at: new Date(BASE_AT.getTime() + 99_000),
          },
        ],
      };
    }
    if (sql.startsWith("SELECT collection, record_id, closed_at, body, archived_revision,") && archiveCalls === 1) {
      forceRestoreOnNextRead = true;
    }
    return query(sql, values);
  };

  const store = createWorkspaceStore(
    /** @type {any} */ ({ query: wrappedQuery, connect: async () => ({ query: wrappedQuery, release() {} }) }),
    { workspaceId: WORKSPACE_ID, engine, clock: () => new Date(BASE_AT) },
  );
  const view = makeBootstrapView();

  // Warm cache at revision 10 (`through=7`, record BEFORE).
  const first = await store.archive(view);
  assert.deepEqual(
    first.records.map((r) => r.body.id),
    [`${closed.id}-BEFORE`],
  );

  // Advance to revision 11: query #2 runs incremental (through=7), during which a restore resets cache!
  // Without M7 fix, line 949 returned stale `BEFORE`. With M7 fix, it discards stale `held` and re-queries `AFTER-RESTORE`.
  revision = 11;
  updatedAt = new Date(BASE_AT.getTime() + 5_000);
  // Seed `confirmed` via read so cachedState sees revision 9 < 11 during the mid-query restore.
  const second = await store.archive(view);
  assert.equal(archiveCalls >= 3, true, "stale mid-query refresh must re-query after archiveHeld invalidation");
  assert.deepEqual(
    second.records.map((r) => r.body.id),
    [`${closed.id}-AFTER-RESTORE`],
  );
});

// ---------------------------------------------------------------------------
// [M8-store] Locked authority re-check on recordForecast, logExport, receipt(settle)
// ---------------------------------------------------------------------------
test("M8-store: recordForecast, logExport, and receipt(settle) re-verify locked authority before writing", async (t) => {
  const world = engine.seedWorld(BASE_AT);
  const wardAccess = { role: "ward", scope: { kind: "ward", unitIds: [world.state.units[0].id] } };
  const otherScope = { kind: "ward", unitIds: [world.state.units[1].id] };
  const expiry = new Date(BASE_AT.getTime() + 60_000);

  function createM8Fixture({ revoked = false, scopeChanged = false, bootstrapActive = true } = {}) {
    let now = BASE_AT.getTime();
    const writes = [];
    const commands = new Map();
    const query = async (sql, values = []) => {
      if (isMembershipRead(sql)) return answerMembershipRead(query, sql, values);
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
      if (sql.startsWith("SELECT pg_advisory_xact_lock")) return { rows: [] };
      if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
      if (sql.includes("FROM ward_flow.workspaces")) {
        return {
          rows: [
            {
              data_mode: "prototype",
              revision: 1,
              payload: structuredClone(world),
              cache_updated_at: BASE_AT,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.startsWith("SELECT id, role, scope")) {
        if (revoked || new Date(values[2]).getTime() >= expiry.getTime()) return { rows: [] };
        return {
          rows: [
            {
              id: MEMBERSHIP_ID,
              role: wardAccess.role,
              scope: scopeChanged ? otherScope : wardAccess.scope,
              kind: "role",
              last_used_at: BASE_AT,
              expires_at: expiry,
            },
          ],
        };
      }
      if (sql.startsWith("SELECT patient_id, opened_at, until")) return { rows: [] };
      if (sql.startsWith("SELECT status, result FROM ward_flow.commands")) {
        const row = commands.get(String(values[2]));
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (sql.startsWith("INSERT INTO ward_flow.commands")) {
        writes.push("commands");
        const [, , id, fingerprint, status, result] = values;
        commands.set(String(id), { fingerprint, status, result });
        return { rows: [], rowCount: 1 };
      }
      if (sql.startsWith("INSERT INTO ward_flow.forecast_snapshots")) {
        writes.push("forecast_snapshots");
        return { rows: [], rowCount: 1 };
      }
      if (sql.startsWith("INSERT INTO ward_flow.forecast_miss_reasons")) {
        writes.push("forecast_miss_reasons");
        return { rows: [{ version: "2026-11-04T12:00:00.000000Z" }], rowCount: 1 };
      }
      if (sql.includes("FROM ward_flow.forecast_snapshots") || sql.includes("FROM ward_flow.forecast_miss_reasons")) {
        return { rows: [] };
      }
      if (sql.includes("FROM ward_flow.workspace_records")) return { rows: [] };
      if (sql.startsWith("INSERT INTO ward_flow.record_access")) {
        writes.push("record_access");
        return { rows: [], rowCount: 1 };
      }
      assert.fail(`Unexpected SQL in M8 test: ${sql.slice(0, 100)}`);
    };
    const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
      workspaceId: WORKSPACE_ID,
      engine,
      clock: () => new Date(now),
      bootstrapCoordinatorIds: () => (bootstrapActive ? [ACTOR_ID] : []),
    });
    return {
      store,
      writes,
      commands,
      member: makeMemberView(wardAccess, expiry),
      bootstrap: makeBootstrapView(),
      setNow: (nextMs) => {
        now = nextMs;
      },
    };
  }

  const forecastInput = {
    generation: world.state.worldGeneration,
    snapshot: { day: 1, at: 600, nowGap: 0, tomorrow: { low: -1, likely: 0, high: 1 } },
  };
  const cmdId = "55555555-5555-4555-8555-555555555555";

  await t.test(
    "recordForecast blocks revoked member, scope-changed member, and expired bootstrap without writing",
    async () => {
      const active = createM8Fixture();
      assert.equal((await active.store.recordForecast(active.member, forecastInput)).status, 200);
      assert.deepEqual(active.writes, ["forecast_snapshots"]);

      const revoked = createM8Fixture({ revoked: true });
      await assert.rejects(revoked.store.recordForecast(revoked.member, forecastInput), /role-ended/);
      assert.deepEqual(revoked.writes, []);

      const changed = createM8Fixture({ scopeChanged: true });
      await assert.rejects(changed.store.recordForecast(changed.member, forecastInput), /role-ended/);
      assert.deepEqual(changed.writes, []);

      const expiredBootstrap = createM8Fixture({ bootstrapActive: false });
      await assert.rejects(
        expiredBootstrap.store.recordForecast(expiredBootstrap.bootstrap, forecastInput),
        /role-ended/,
      );
      assert.deepEqual(expiredBootstrap.writes, []);
    },
  );

  await t.test(
    "logExport blocks revoked member, scope-changed member, and expired bootstrap without writing",
    async () => {
      const active = createM8Fixture();
      assert.equal(await active.store.logExport(active.member, "print", 1), true);
      assert.deepEqual(active.writes, ["record_access"]);

      const revoked = createM8Fixture({ revoked: true });
      await assert.rejects(revoked.store.logExport(revoked.member, "print", 1), /role-ended/);
      assert.deepEqual(revoked.writes, []);

      const changed = createM8Fixture({ scopeChanged: true });
      await assert.rejects(changed.store.logExport(changed.member, "copy", 1), /role-ended/);
      assert.deepEqual(changed.writes, []);

      const expiredBootstrap = createM8Fixture({ bootstrapActive: false });
      await assert.rejects(expiredBootstrap.store.logExport(expiredBootstrap.bootstrap, "download", 1), /role-ended/);
      assert.deepEqual(expiredBootstrap.writes, []);
    },
  );

  await t.test("receipt(settle) blocks revoked member and expired bootstrap while preserving view=null", async () => {
    const active = createM8Fixture();
    const settled = await active.store.receipt(ACTOR_ID, cmdId, active.member, { settle: true });
    assert.equal(settled?.outcome, "refused");
    assert.equal(active.commands.get(cmdId)?.fingerprint, NOT_APPLIED_FINGERPRINT);

    const revoked = createM8Fixture({ revoked: true });
    await assert.rejects(revoked.store.receipt(ACTOR_ID, cmdId, revoked.member, { settle: true }), /role-ended/);
    assert.deepEqual(revoked.writes, []);

    const expiredBootstrap = createM8Fixture({ bootstrapActive: false });
    await assert.rejects(
      expiredBootstrap.store.receipt(ACTOR_ID, cmdId, expiredBootstrap.bootstrap, { settle: true }),
      /role-ended/,
    );
    assert.deepEqual(expiredBootstrap.writes, []);

    // Preserve view = null compatibility (adversarial-receipt-recovery.test.mjs:51).
    const nullView = createM8Fixture({ revoked: true, bootstrapActive: false });
    const nullSettled = await nullView.store.receipt(ACTOR_ID, cmdId, null, { settle: true });
    assert.equal(nullSettled?.outcome, "refused");
    assert.equal(nullView.commands.get(cmdId)?.fingerprint, NOT_APPLIED_FINGERPRINT);
  });
});

// ---------------------------------------------------------------------------
// [H4-engine] Synchronous governance seed gating in backend/ward-flow/engine.ts
// ---------------------------------------------------------------------------
test("H4-engine: backend engine gates synthetic audit-seed-* entries synchronously with live/shared mode", () => {
  const world = engine.seedWorld(BASE_AT);
  const savedEnv = {
    NEXT_PUBLIC_WARD_SHARED_ENABLED: process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED,
    WARD_SHARED_ENABLED: process.env.WARD_SHARED_ENABLED,
    WARD_DATA_MODE: process.env.WARD_DATA_MODE,
  };
  const restoreEnv = () => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  try {
    delete process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED;
    delete process.env.WARD_SHARED_ENABLED;
    delete process.env.WARD_DATA_MODE;

    // Prototype/demo mode keeps seeded entries active and reviewable.
    assert.equal(engine.governanceSeedEnabled(), true);
    const seeded = engine.syntheticGovernanceAuditEvents(world.state);
    assert.ok(seeded.length > 0, "prototype mode generates synthetic governance audit entries");
    const seededId = seeded[0].id;
    assert.match(seededId, /^audit-seed-/);
    const reviewEvent = {
      type: "REVIEW_AUDIT_EVENT",
      role: "coordinator",
      eventId: seededId,
      expectedGeneration: world.state.worldGeneration,
      expectedReviewCount: 0,
      decision: "reviewed",
    };
    const protoApplied = engine.applyCommand(world, reviewEvent, BASE_AT);
    assert.equal(protoApplied.outcome, "accepted");

    // Each live/shared toggle disables synthetic entries synchronously in engine.ts.
    for (const [key, val] of [
      ["NEXT_PUBLIC_WARD_SHARED_ENABLED", "true"],
      ["WARD_SHARED_ENABLED", "true"],
      ["WARD_DATA_MODE", "live"],
    ]) {
      delete process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED;
      delete process.env.WARD_SHARED_ENABLED;
      delete process.env.WARD_DATA_MODE;
      process.env[key] = val;

      assert.equal(engine.governanceSeedEnabled(), false, `${key}=${val} disables governance seed`);
      assert.deepEqual(engine.syntheticGovernanceAuditEvents(world.state), []);
      const denied = engine.applyCommand(world, reviewEvent, BASE_AT);
      assert.equal(denied.outcome, "denied", `${key}=${val} refuses REVIEW_AUDIT_EVENT on audit-seed-*`);
      const serviceCoord = engine.parseAccess("coordinator", { kind: "service", service: "East Metro" });
      assert.ok(serviceCoord);
      assert.notEqual(
        engine.commandRefusal(world, serviceCoord, reviewEvent, BASE_AT),
        null,
        `${key}=${val} refuses audit-seed-* at commandRefusal too`,
      );
    }
  } finally {
    restoreEnv();
  }
});
