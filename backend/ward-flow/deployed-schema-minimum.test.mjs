// @ts-check
// Audit L5a: a deployed backend refuses a shared schema below migration 11, where opening a record
// would no longer be logged. Local runs and the store's own tests keep accepting 5 onwards.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { deployedBackend, minimumMigrationFor, readConfig } from "./config.mjs";
import {
  DEPLOYED_MINIMUM_MIGRATION,
  LATEST_MIGRATION,
  MINIMUM_RUNTIME_MIGRATION,
  RECORD_ACCESS_MIGRATION,
} from "./migrations.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import { RUNTIME_SUMMARY } from "./portable-postgres.mjs";
import { createBackend } from "./providers.mjs";
import { verifySupabaseRuntimeRole } from "./supabase-postgres.mjs";
import { APPROVED_SUPABASE_PROJECT, APPROVED_SUPABASE_URL } from "./supabase-config.mjs";
import { syntheticDatabaseUrl } from "./synthetic-database-url.test-support.mjs";

const ledger = (top) => Array.from({ length: top }, (_, index) => index + 1);

function sharedEnvironment(extra = {}) {
  return {
    WARD_SHARED_ENABLED: "true",
    WARD_DATA_MODE: "prototype",
    WARD_WORKSPACE_ID: randomUUID(),
    WARD_COORDINATOR_USER_IDS: randomUUID(),
    WARD_SUPABASE_PROJECT_REF: APPROVED_SUPABASE_PROJECT,
    WARD_SUPABASE_URL: APPROVED_SUPABASE_URL,
    WARD_SUPABASE_PUBLISHABLE_KEY: ["sb", "publishable", "synthetic_offline_fixture"].join("_"),
    WARD_SUPABASE_DATABASE_URL: syntheticDatabaseUrl({
      host: `db.${APPROVED_SUPABASE_PROJECT}.supabase.co`,
      database: "postgres",
    }),
    WARD_ALLOWED_ORIGIN: "http://127.0.0.1:8799",
    ...extra,
  };
}

test("the deployed minimum is the record access migration", () => {
  assert.equal(DEPLOYED_MINIMUM_MIGRATION, RECORD_ACCESS_MIGRATION);
  assert.ok(DEPLOYED_MINIMUM_MIGRATION > MINIMUM_RUNTIME_MIGRATION);
  assert.ok(DEPLOYED_MINIMUM_MIGRATION <= LATEST_MIGRATION);
});

test("a Railway replica or NODE_ENV=production pins the schema floor; local and test runs do not", () => {
  for (const env of [{}, { NODE_ENV: "test" }, { NODE_ENV: "development" }, { RAILWAY_REPLICA_ID: "  " }]) {
    assert.equal(deployedBackend(env), false);
    assert.equal(minimumMigrationFor(env), MINIMUM_RUNTIME_MIGRATION);
  }
  for (const env of [{ RAILWAY_REPLICA_ID: randomUUID() }, { NODE_ENV: "production" }]) {
    assert.equal(deployedBackend(env), true);
    assert.equal(minimumMigrationFor(env), DEPLOYED_MINIMUM_MIGRATION);
  }
  assert.equal(readConfig(sharedEnvironment()).minimumMigration, MINIMUM_RUNTIME_MIGRATION);
  assert.equal(
    readConfig(sharedEnvironment({ RAILWAY_REPLICA_ID: randomUUID() })).minimumMigration,
    DEPLOYED_MINIMUM_MIGRATION,
  );
});

test("startup passes the configured floor to the runtime check and the workspace store", async () => {
  const config = readConfig(sharedEnvironment({ RAILWAY_REPLICA_ID: randomUUID() }));
  const seen = {};
  const pool = { end: async () => {} };
  await createBackend(config, {
    database: {
      supabase: async () => ({
        createPool: async () => pool,
        verifyPool: async (_pool, settings) => {
          seen.verify = settings.minimumMigration;
        },
      }),
    },
    auth: { supabase: async () => async () => async () => config.coordinatorIds[0] },
    workspace: async () => ({
      createWorkspaceStore: (_pool, settings) => {
        seen.store = settings.minimumMigration;
        return {};
      },
    }),
    engine: async () => ({}),
  });
  assert.deepEqual(seen, { verify: DEPLOYED_MINIMUM_MIGRATION, store: DEPLOYED_MINIMUM_MIGRATION });
});

test("the runtime role check refuses a ledger below the deployed floor", async () => {
  // The same safe summary shape as provider-portability.test.mjs, every safeguard true.
  const fields = [
    "safe_flags",
    "no_memberships",
    "no_ownership",
    "schema_grants",
    "foreign_reads_denied",
    "required_grants",
    "restricted_grants",
    "push_grants",
    "access_grants",
    "records_grants",
    "archive_grants",
    "forecast_grants",
    "preferences_grants",
    "audit_append_only",
    "browser_denied",
    "guards_valid",
    "sequence_restricted",
    "rls_valid",
  ];
  const summary = (versions) => ({
    role: "wardflow_backend",
    ...Object.fromEntries(fields.map((field) => [field, true])),
    versions,
  });
  const pool = (versions) => ({
    query: async (sql) => {
      assert.equal(sql, RUNTIME_SUMMARY);
      return { rows: [summary(versions)] };
    },
  });
  const deployed = { pushEnabled: false, minimumMigration: DEPLOYED_MINIMUM_MIGRATION };
  for (const top of [DEPLOYED_MINIMUM_MIGRATION, LATEST_MIGRATION])
    await verifySupabaseRuntimeRole(pool(ledger(top)), deployed);
  for (const top of [MINIMUM_RUNTIME_MIGRATION, DEPLOYED_MINIMUM_MIGRATION - 1])
    await assert.rejects(verifySupabaseRuntimeRole(pool(ledger(top)), deployed), /Unsafe or unprepared/);
  // Left out, the floor stays at 5 as before.
  await verifySupabaseRuntimeRole(pool(ledger(MINIMUM_RUNTIME_MIGRATION)), { pushEnabled: false });
  // A floor below 5 or not a whole number is refused rather than loosening the check.
  for (const minimumMigration of [MINIMUM_RUNTIME_MIGRATION - 1, Number.NaN])
    await assert.rejects(
      verifySupabaseRuntimeRole(pool(ledger(LATEST_MIGRATION)), { pushEnabled: false, minimumMigration }),
      /Unsafe or unprepared/,
    );
});

test("the workspace store refuses a schema below its floor on every version read", async () => {
  let version = DEPLOYED_MINIMUM_MIGRATION - 1;
  const pool = {
    query: async (sql) => {
      assert.match(sql, /max\(version\)/);
      return { rows: [{ version }] };
    },
  };
  const options = { workspaceId: randomUUID(), engine: {} };
  const deployed = createWorkspaceStore(pool, { ...options, minimumMigration: DEPLOYED_MINIMUM_MIGRATION });
  await assert.rejects(deployed.ready(), /Shared schema unavailable/);
  // Locally the same rolled-back schema is still accepted, as the rollback drills need.
  await createWorkspaceStore(pool, options).ready();
  version = DEPLOYED_MINIMUM_MIGRATION;
  await deployed.ready();
  for (const minimumMigration of [MINIMUM_RUNTIME_MIGRATION - 1, LATEST_MIGRATION + 1, 11.5])
    assert.throws(
      () => createWorkspaceStore(pool, { ...options, minimumMigration }),
      /Invalid minimum schema configuration/,
    );
});
