// @ts-check
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createWorkspaceStore } from "./postgres.mjs";
import { planSave } from "./records.mjs";
import { drillDatabaseUrl, drillFixture } from "./ward-audit-drill.test-support.mjs";

async function deskFixture(t) {
  const fixture = await drillFixture(t, { actors: 3 });
  const { actors, at, engine, workspaceId } = fixture;
  const [actor, grantedBy, approvedBy] = actors;
  const pool = fixture.pool();
  const store = createWorkspaceStore(pool, { workspaceId, engine, clock: () => at });
  await store.read(grantedBy, null);
  const membership = randomUUID();
  const scope = { kind: "service", service: "East Metro" };
  const expires = new Date(at.getTime() + 60 * 60_000);
  await pool.query(
    "INSERT INTO ward_flow.memberships(id, workspace_id, actor_id, role, scope, granted_by, granted_at, expires_at, approved_by, approved_at) VALUES ($1,$2,$3,'coordinator',$4,$5,$6,$7,$8,$6)",
    [membership, workspaceId, actor, scope, grantedBy, at, expires, approvedBy],
  );
  const view = await store.viewer(actor, { workingAs: membership });
  assert.equal(view.status, "ok");
  assert.deepEqual(view.access, { role: "coordinator", scope });
  return { ...fixture, actor, grantedBy, expires, membership, pool, store, scope, view };
}

test(
  "PostgreSQL: stale removals use committed audit or archive evidence within the requesting desk's scope",
  { skip: !drillDatabaseUrl },
  async (t) => {
    const { actor, at, engine, grantedBy, pool, store, view, workspaceId } = await deskFixture(t);
    const before = engine.seedWorld(at);
    const eventFor = (movementId) => ({
      type: "CHANGE_URGENCY",
      role: "coordinator",
      movementId,
      urgency: 2,
      reason: "reassessed",
    });
    const permitted = (movement) => !engine.commandRefusal(before, view.access, eventFor(movement.id), at);
    const eligible = before.state.movements.filter(permitted);
    const deleted = eligible.find((movement) => !movement.closure);
    const archived = eligible.find((movement) => movement.closure);
    const [hiddenRemoved, hiddenLive] = before.state.movements.filter((movement) => !permitted(movement));
    assert.ok(deleted && archived && hiddenRemoved && hiddenLive);

    const missing = [deleted, archived, hiddenRemoved].map(({ id }) => id);
    const after = {
      ...before,
      state: { ...before.state, movements: before.state.movements.filter(({ id }) => !missing.includes(id)) },
    };
    const plan = planSave([], before, 1);
    const changed = planSave(
      plan.upserts.map(({ recordId, ...part }) => ({ ...part, record_id: recordId })),
      after,
      2,
      plan.core,
    );
    await pool.query("UPDATE ward_flow.workspaces SET revision=2, payload=$2 WHERE id=$1", [workspaceId, changed.core]);
    await pool.query(
      "DELETE FROM ward_flow.workspace_records WHERE workspace_id=$1 AND collection='movements' AND record_id=ANY($2::text[])",
      [workspaceId, missing],
    );
    // This is the shape the engine writes for removed rows. A later edit containing the same ID
    // on both sides would not count as evidence of removal.
    await pool.query(
      "INSERT INTO ward_flow.audit(workspace_id, actor_id, action, outcome, prior_revision, revision, changes) VALUES ($1,$2,'SYNTHETIC_TEST_REMOVAL','accepted',1,2,$3)",
      [
        workspaceId,
        grantedBy,
        { facts: { movements: { before: [deleted, hiddenRemoved, hiddenLive], after: [hiddenLive] } } },
      ],
    );
    await pool.query(
      "INSERT INTO ward_flow.archived_records(workspace_id, world_generation, collection, record_id, closed_at, body, archived_revision) VALUES ($1,$2,'movements',$3,1,$4,2)",
      [workspaceId, before.state.worldGeneration, archived.id, archived],
    );
    const send = (id, revision = 1) => store.command(actor, randomUUID(), revision, eventFor(id), { view });
    for (const record of [deleted, archived]) {
      const response = await send(record.id);
      assert.equal(response.status, 409);
      assert.equal(response.body.recordType, "movement");
      assert.equal(response.body.error.includes(record.id), false);
    }
    const unknown = await send("SYN-UNKNOWN-MOVEMENT");
    assert.equal(unknown.status, 422);
    for (const record of [hiddenRemoved, hiddenLive]) {
      const response = await send(record.id);
      assert.equal(response.status, unknown.status);
      assert.equal(response.body.code, unknown.body.code);
      assert.equal(response.body.error, unknown.body.error);
    }
    assert.equal((await send(deleted.id, 2)).status, 422);

    const reset = { ...after, state: { ...after.state, worldGeneration: after.state.worldGeneration + 1 } };
    const resetPlan = planSave([], reset, 3);
    await pool.query("UPDATE ward_flow.workspaces SET revision=3, payload=$2 WHERE id=$1", [
      workspaceId,
      resetPlan.core,
    ]);
    assert.equal((await send(deleted.id)).status, 422, "earlier-generation audit facts cannot supply stale evidence");
  },
);
