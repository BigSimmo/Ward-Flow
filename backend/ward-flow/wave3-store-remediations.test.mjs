// @ts-check
// Wave 3 backend-store remediations ([M6], [L7], [L8], [L10a], [L10b-store]):
// offline unit & SQL boundary tests with zero network or live DB dependency.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { LATEST_MIGRATION } from "./migrations.mjs";
import { createWorkspaceStore, WorkspaceTooLargeError } from "./postgres.mjs";
import { conflictingCollection, isRecordSizeConstraintError, MAX_RECORD_BYTES, planSave } from "./records.mjs";
import { answerMembershipRead, isMembershipRead } from "./viewer.test-support.mjs";
import { canonical } from "./workspace-shared.mjs";

const BASE_AT = new Date("2026-11-04T12:00:00Z");
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333";
const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const MEMBERSHIP_ID = "22222222-2222-4222-8222-222222222222";

function rowsFromPlan(plan) {
  return plan.upserts.map(({ recordId, ...part }) => ({ ...part, record_id: recordId }));
}

// ---------------------------------------------------------------------------
// [M6] Handover retry fingerprint stability across ward-cover changes
// ---------------------------------------------------------------------------
test("M6: omitted-unitId handover sign-off fingerprints pre-injection so retries survive cover changes and legacy injected receipts still match", async () => {
  const baseWorld = engine.seedWorld(BASE_AT);
  const unitA = baseWorld.state.units[0].id;
  const unitB = baseWorld.state.units[1].id;
  const expiry = new Date(BASE_AT.getTime() + 60 * 60_000);
  let activeUnits = [unitA];
  let world = structuredClone(baseWorld);
  let revision = 1;
  const receipts = new Map();

  const query = async (sql, values = []) => {
    if (isMembershipRead(sql)) return answerMembershipRead(query, sql, values);
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      return {
        rows: [
          {
            data_mode: "prototype",
            revision,
            payload: structuredClone(world),
            cache_updated_at: BASE_AT,
          },
        ],
      };
    }
    if (sql.startsWith("SELECT id, role, scope")) {
      return {
        rows: [
          {
            id: MEMBERSHIP_ID,
            role: "ward",
            scope: { kind: "ward", unitIds: [...activeUnits] },
            kind: "role",
            last_used_at: BASE_AT,
            expires_at: expiry,
          },
        ],
      };
    }
    if (sql.startsWith("SELECT patient_id, opened_at, until")) return { rows: [] };
    if (sql.startsWith("SELECT fingerprint, status, result FROM ward_flow.commands")) {
      const row = receipts.get(String(values[2]));
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (sql.includes("INSERT INTO ward_flow.commands")) {
      receipts.set(String(values[2]), {
        fingerprint: values[3],
        status: values[4],
        result: structuredClone(values[5]),
      });
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith("UPDATE ward_flow.workspaces")) {
      revision = Number(values[1]);
      world = structuredClone(values[2]);
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("FROM ward_flow.archived_records")) return { rows: [{ archived: 0 }] };
    if (sql.includes("FROM ward_flow.break_glass")) return { rows: [] };
    if (sql.includes("FROM ward_flow.workspace_records")) return { rows: [] };
    assert.fail(`Unexpected SQL in M6 test: ${sql.slice(0, 100)}`);
  };

  const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
    workspaceId: WORKSPACE_ID,
    engine,
    clock: () => new Date(BASE_AT),
    // This test's scripted database answers only the save's own queries, so no background board warm-up.
    warmAfterSave: false,
  });
  const viewFor = (unitIds) => ({
    status: "ok",
    actorId: ACTOR_ID,
    membershipId: MEMBERSHIP_ID,
    access: { role: "ward", scope: { kind: "ward", unitIds } },
    ownAccess: { role: "ward", scope: { kind: "ward", unitIds } },
    version: LATEST_MIGRATION,
    grants: [],
    accessUntil: expiry.getTime(),
  });
  const commandId = "66666666-6666-4666-8666-666666666666";
  const clientPayload = { type: "RECORD_HANDOVER_SIGN_OFF", role: "ward" };

  // 1. Initial save as 1-ward desk injects unitA for execution, but fingerprints pre-injection payload.
  const first = await store.command(ACTOR_ID, commandId, 1, clientPayload, { view: viewFor([unitA]) });
  assert.equal(first.status, 200);
  assert.equal(
    world.state.handoverSignOffs.some((row) => row.unitId === unitA),
    true,
  );

  // 2. Ward cover adds unitB before retry; retrying the same commandId must replay (NOT 422 fingerprint mismatch).
  activeUnits = [unitA, unitB];
  const retry = await store.command(ACTOR_ID, commandId, 1, clientPayload, { view: viewFor([unitA, unitB]) });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.replayed, true);

  // 3. Reusing the same commandId with a genuinely different payload still returns 422.
  const mismatch = await store.command(
    ACTOR_ID,
    commandId,
    1,
    { type: "RECORD_HANDOVER_SIGN_OFF", role: "ward", unitId: unitB },
    { view: viewFor([unitA, unitB]) },
  );
  assert.equal(mismatch.status, 422);
  assert.match(mismatch.body.error, /already used for a different change/);

  // 4. In-flight legacy receipt fingerprinted with server-injected unitId still matches on 1-ward retry.
  activeUnits = [unitA];
  const legacyCommandId = "77777777-7777-4777-8777-777777777777";
  const injectedHash = createHash("sha256")
    .update(
      JSON.stringify(
        canonical({
          expectedRevision: 1,
          event: { type: "RECORD_HANDOVER_SIGN_OFF", role: "ward", unitId: unitA },
        }),
      ),
    )
    .digest("hex");
  receipts.set(legacyCommandId, {
    fingerprint: injectedHash,
    status: 200,
    result: { outcome: "accepted", commandRevision: 2, receiptAccessContext: null },
  });
  const legacyRetry = await store.command(ACTOR_ID, legacyCommandId, 1, clientPayload, { view: viewFor([unitA]) });
  assert.equal(legacyRetry.status, 200);
  assert.equal(legacyRetry.body.replayed, true);
});

// ---------------------------------------------------------------------------
// [L7] Absence on its own is insufficient; an unknown id keeps the engine's own 422 refusal.
// ---------------------------------------------------------------------------
test("L7: an absent record reference at an older revision keeps the engine 422 refusal (no stale 409 without proof it existed)", async () => {
  const base = engine.seedWorld(BASE_AT);
  const movement = base.state.movements.find((row) => row.closure === undefined);
  assert.ok(movement, "seed has an open movement");

  // Simulate another desk archiving/deleting the movement at revision 2 (keeping worldGeneration at rev 1).
  const initial = planSave([], base, 1);
  const initialRows = rowsFromPlan(initial);
  const withoutMovement = structuredClone(base);
  withoutMovement.state.movements = withoutMovement.state.movements.filter((row) => row.id !== movement.id);
  const plan = planSave(initialRows, withoutMovement, 2, initial.core);
  const byKey = new Map(initialRows.map((row) => [`${row.collection}/${row.record_id}`, row]));
  for (const gone of plan.deletes) byKey.delete(`${gone.collection}/${gone.recordId}`);
  for (const row of rowsFromPlan(plan)) byKey.set(`${row.collection}/${row.record_id}`, row);
  const stored = [...byKey.values()];
  const event = {
    type: "CHANGE_URGENCY",
    role: "coordinator",
    movementId: movement.id,
    urgency: 2,
    reason: "reassessed",
  };

  // Denied against an older revision, the record is absent: no proof it ever existed, so no clash.
  assert.equal(
    conflictingCollection({
      stored,
      core: plan.core,
      before: withoutMovement,
      after: withoutMovement,
      event,
      expectedRevision: 1,
      priorRevision: 2,
    }),
    null,
  );

  // Same missing record at latest revision -> returns null (genuine 422).
  assert.equal(
    conflictingCollection({
      stored,
      core: plan.core,
      before: withoutMovement,
      after: withoutMovement,
      event,
      expectedRevision: 2,
      priorRevision: 2,
    }),
    null,
  );

  // Denied command on an EXISTING unchanged movement at older revision -> returns null (workflow 422 preserved).
  const existingMovement = withoutMovement.state.movements[0];
  const unchangedPlan = planSave([], withoutMovement, 1);
  const unchangedRows = rowsFromPlan(unchangedPlan);
  assert.equal(
    conflictingCollection({
      stored: unchangedRows,
      core: unchangedPlan.core,
      before: withoutMovement,
      after: withoutMovement,
      event: {
        type: "CHANGE_URGENCY",
        role: "coordinator",
        movementId: existingMovement.id,
        urgency: 2,
        reason: "reassessed",
      },
      expectedRevision: 1,
      priorRevision: 2,
    }),
    null,
  );

  // End-to-end store.command() keeps the engine's 422 refusal when the movement is absent at an older revision.
  const receipts = new Map();
  const query = async (sql, values = []) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      return {
        rows: [
          {
            data_mode: "prototype",
            revision: 2,
            payload: structuredClone(plan.core),
            cache_updated_at: BASE_AT,
          },
        ],
      };
    }
    if (sql.includes("FROM ward_flow.workspace_records")) {
      return {
        rows: stored.map((row) => ({ ...row, fresh: true })),
      };
    }
    if (sql.startsWith("SELECT fingerprint, status, result FROM ward_flow.commands")) {
      const row = receipts.get(String(values[2]));
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (sql.includes("INSERT INTO ward_flow.commands")) {
      receipts.set(String(values[2]), {
        fingerprint: values[3],
        status: values[4],
        result: structuredClone(values[5]),
      });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("FROM ward_flow.archived_records")) return { rows: [{ archived: 0 }] };
    if (sql.includes("FROM ward_flow.break_glass")) return { rows: [] };
    if (sql.startsWith("WITH recent AS MATERIALIZED") || sql.includes("JOIN ward_flow.archived_records r"))
      return { rows: [] };
    assert.fail(`Unexpected SQL in L7 store test: ${sql.slice(0, 100)}`);
  };

  const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
    workspaceId: WORKSPACE_ID,
    engine,
    clock: () => new Date(BASE_AT),
  });
  const answer = await store.command(ACTOR_ID, "88888888-8888-4888-8888-888888888888", 1, event);
  assert.equal(answer.status, 422);
  assert.equal(answer.body.outcome, "denied");
});

// ---------------------------------------------------------------------------
// [L8] Per-row 1 MiB check & PG 23514 constraint -> WorkspaceTooLargeError (413)
// ---------------------------------------------------------------------------
test("L8: per-row >1 MiB record and PG 23514 workspace_records check throw WorkspaceTooLargeError", async () => {
  assert.equal(MAX_RECORD_BYTES, 1_048_576);
  const world = engine.seedWorld(BASE_AT);
  const unitId = world.state.units[0].id;
  const plan = planSave([], world, 1);
  const stored = rowsFromPlan(plan);
  let writeAttempted = false;

  // 1. Pre-DB per-row check catches >1 MiB body before executing SQL write.
  const oversizeWorld = structuredClone(world);
  oversizeWorld.state.movements[0] = {
    ...oversizeWorld.state.movements[0],
    oversizeNote: "x".repeat(MAX_RECORD_BYTES + 128),
  };
  const customEngine = {
    ...engine,
    applyCommand: () => ({
      world: oversizeWorld,
      outcome: "accepted",
      completion: {},
      changes: {},
      reason: null,
      partly: null,
    }),
  };
  const queryPreCheck = async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      return {
        rows: [{ data_mode: "prototype", revision: 1, payload: structuredClone(plan.core), cache_updated_at: BASE_AT }],
      };
    }
    if (sql.includes("FROM ward_flow.workspace_records")) {
      return { rows: stored.map((row) => ({ ...row, fresh: true })) };
    }
    if (sql.startsWith("SELECT fingerprint, status, result FROM ward_flow.commands")) return { rows: [], rowCount: 0 };
    if (sql.includes("INSERT INTO ward_flow.workspace_records") || sql.startsWith("WITH step0")) {
      writeAttempted = true;
      return { rows: [], rowCount: 1 };
    }
    assert.fail(`Unexpected SQL in L8 pre-check test: ${sql.slice(0, 100)}`);
  };
  const preCheckStore = createWorkspaceStore(
    /** @type {any} */ ({ query: queryPreCheck, connect: async () => ({ query: queryPreCheck, release() {} }) }),
    { workspaceId: WORKSPACE_ID, engine: customEngine, clock: () => new Date(BASE_AT) },
  );
  await assert.rejects(
    preCheckStore.command(ACTOR_ID, "99999999-9999-4999-8999-999999999999", 1, {
      type: "REQUEST_CAPACITY_REFRESH",
      role: "coordinator",
      unitId,
    }),
    (err) => err instanceof WorkspaceTooLargeError,
  );
  assert.equal(writeAttempted, false, "pre-DB per-row check must reject before executing writeRecords SQL");

  // 2. Defense-in-depth: PG SQLSTATE 23514 on workspace_records body check also maps to WorkspaceTooLargeError.
  const queryPgCheck = async (sql) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      return {
        rows: [{ data_mode: "prototype", revision: 1, payload: structuredClone(plan.core), cache_updated_at: BASE_AT }],
      };
    }
    if (sql.includes("FROM ward_flow.workspace_records")) {
      return { rows: stored.map((row) => ({ ...row, fresh: true })) };
    }
    if (sql.startsWith("SELECT fingerprint, status, result FROM ward_flow.commands")) return { rows: [], rowCount: 0 };
    if (sql.includes("INSERT INTO ward_flow.workspace_records") || sql.startsWith("WITH step0")) {
      const pgError = Object.assign(new Error("new row violates check constraint"), {
        code: "23514",
        table: "workspace_records",
        constraint: "workspace_records_body_check",
      });
      throw pgError;
    }
    assert.fail(`Unexpected SQL in L8 PG-23514 test: ${sql.slice(0, 100)}`);
  };
  const pgCheckStore = createWorkspaceStore(
    /** @type {any} */ ({ query: queryPgCheck, connect: async () => ({ query: queryPgCheck, release() {} }) }),
    { workspaceId: WORKSPACE_ID, engine, clock: () => new Date(BASE_AT) },
  );
  await assert.rejects(
    pgCheckStore.command(ACTOR_ID, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", 1, {
      type: "REQUEST_CAPACITY_REFRESH",
      role: "coordinator",
      unitId,
    }),
    (err) => err instanceof WorkspaceTooLargeError,
  );
});

// ---------------------------------------------------------------------------
// [L10a] & [L10b-store] readWorld payload-only & recordAccessReport with one locked authority recheck
// ---------------------------------------------------------------------------
test("L10a/L10b: recordViews uses payload-only readWorld and recordAccessReport rechecks authority once", async () => {
  const world = engine.seedWorld(BASE_AT);
  const expiry = new Date(BASE_AT.getTime() + 60 * 60_000);
  let shareLocks = 0;
  let archivedCountQueries = 0;
  let revoked = false;
  let activeRole = "coordinator";
  let activeScope = { kind: "statewide" };

  const query = async (sql, values = []) => {
    if (isMembershipRead(sql)) return answerMembershipRead(query, sql, values);
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("FROM ward_flow.workspaces")) {
      if (sql.includes("FOR SHARE")) shareLocks += 1;
      return {
        rows: [
          {
            data_mode: "prototype",
            revision: 1,
            payload: structuredClone(world),
            cache_updated_at: BASE_AT,
          },
        ],
      };
    }
    if (sql.includes("FROM ward_flow.archived_records")) {
      archivedCountQueries += 1;
      return { rows: [{ archived: 0 }] };
    }
    if (sql.startsWith("SELECT id, role, scope")) {
      if (revoked) return { rows: [] };
      return {
        rows: [
          {
            id: MEMBERSHIP_ID,
            role: activeRole,
            scope: activeScope,
            kind: "role",
            last_used_at: BASE_AT,
            expires_at: expiry,
          },
        ],
      };
    }
    if (sql.startsWith("SELECT patient_id, opened_at, until")) return { rows: [] };
    if (sql.includes("SELECT DISTINCT actor_role, actor_scope FROM ward_flow.record_access")) {
      return { rows: [{ actor_role: "coordinator", actor_scope: { kind: "service", service: "East Metro" } }] };
    }
    if (sql.includes("FROM ward_flow.record_access r")) {
      return {
        rows: [
          {
            id: "1",
            actor_id: ACTOR_ID,
            actor_role: "coordinator",
            actor_scope: { kind: "service", service: "East Metro" },
            patient_id: "PT-001",
            surface: "patient",
            viewed_at: BASE_AT,
            break_glass_reason: null,
          },
        ],
      };
    }
    if (sql.includes("FROM ward_flow.break_glass b")) {
      return {
        rows: [
          {
            id: "2",
            actor_role: "ward",
            actor_scope: { kind: "ward", unitIds: [world.state.units[0].id] },
            patient_id: "PT-001",
            reason: "clinical-review",
            opened_at: BASE_AT,
            until: expiry,
          },
        ],
      };
    }
    if (sql.includes("FROM ward_flow.audit")) return { rows: [] };
    if (sql.includes("FROM ward_flow.workspace_records")) return { rows: [] };
    assert.fail(`Unexpected SQL in L10 test: ${sql.slice(0, 100)}`);
  };

  const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
    workspaceId: WORKSPACE_ID,
    engine,
    clock: () => new Date(BASE_AT),
  });

  const coordView = {
    status: "ok",
    actorId: ACTOR_ID,
    membershipId: MEMBERSHIP_ID,
    access: { role: "coordinator", scope: { kind: "statewide" } },
    ownAccess: { role: "coordinator", scope: { kind: "statewide" } },
    version: LATEST_MIGRATION,
    grants: [],
    accessUntil: expiry.getTime(),
  };

  // 1. Coordinator report runs all 3 queries behind a SINGLE currentRecordRead (1 FOR SHARE lock, not 3!).
  const report = await store.recordAccessReport(coordView, null);
  assert.equal(shareLocks, 1, "recordAccessReport must acquire only 1 currentRecordRead FOR SHARE lock");
  assert.equal(report.views.length, 1);
  assert.equal(report.openings?.length, 1);
  assert.deepEqual(report.covers, []);

  // 2. With patient filter, openings and covers are empty without querying break_glass/audit.
  shareLocks = 0;
  const filtered = await store.recordAccessReport(coordView, "PT-001");
  assert.equal(shareLocks, 1);
  assert.equal(filtered.views.length, 1);
  assert.deepEqual(filtered.openings, []);
  assert.deepEqual(filtered.covers, []);

  // 3. Non-statewide access admin uses payload-only readWorld (0 archived_records snapshot count queries) and omits openings/covers.
  activeRole = "admin";
  activeScope = { kind: "service", service: "East Metro" };
  shareLocks = 0;
  archivedCountQueries = 0;
  const adminView = {
    ...coordView,
    access: { role: "admin", scope: { kind: "service", service: "East Metro" } },
    ownAccess: { role: "admin", scope: { kind: "service", service: "East Metro" } },
  };
  const adminReport = await store.recordAccessReport(adminView, null);
  assert.equal(shareLocks, 1);
  assert.equal(archivedCountQueries, 0, "recordViews must not invoke full read()/archivedCount()");
  assert.equal(adminReport.views.length, 1);
  assert.equal(Object.hasOwn(adminReport, "openings"), false);
  assert.equal(Object.hasOwn(adminReport, "covers"), false);

  // 4. Revoked member is refused by recordAccessReport's one currentRecordRead authority recheck.
  revoked = true;
  await assert.rejects(store.recordAccessReport(adminView, null), /role-ended/);
});

test("L8: only the workspace_records body size CHECK counts as too large; other CHECKs stay integrity faults", () => {
  const check = (constraint) =>
    Object.assign(new Error("check"), { code: "23514", table: "workspace_records", constraint });
  assert.equal(isRecordSizeConstraintError(check("workspace_records_body_check")), true);
  assert.equal(isRecordSizeConstraintError(check("workspace_records_check")), false);
  assert.equal(isRecordSizeConstraintError(check("workspace_records_kind_check")), false);
  assert.equal(isRecordSizeConstraintError(check(undefined)), false);
  assert.equal(
    isRecordSizeConstraintError(
      Object.assign(new Error("other"), { code: "23505", constraint: "workspace_records_body_check" }),
    ),
    false,
  );
});
