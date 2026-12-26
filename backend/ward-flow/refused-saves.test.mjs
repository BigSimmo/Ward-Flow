// @ts-check
// R2-15-04: a refused save keeps its patient, action and the app's own reason with its audit row.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { LATEST_MIGRATION } from "./migrations.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import { answerMembershipRead, isMembershipRead } from "./viewer.test-support.mjs";

const AT = new Date("2026-11-04T12:00:00Z");
const ACTOR = "11111111-1111-4111-8111-111111111111";
const MEMBERSHIP = "22222222-2222-4222-8222-222222222222";
const world = engine.seedWorld(AT);
const stay = world.state.admissions.find((row) => row.state === "occupied" && row.patientId && row.leftAt === null);
assert.ok(stay);
const otherWard = world.state.units.find((unit) => unit.id !== stay.unitId)?.id;
assert.ok(otherWard);

async function refuse(unitId, event) {
  const access = { role: "ward", scope: { kind: "ward", unitIds: [unitId] } };
  const expires = new Date(AT.getTime() + 3_600_000);
  const audits = [];
  const query = async (sql, values = []) => {
    if (isMembershipRead(sql)) return answerMembershipRead(query, sql, values);
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("INSERT INTO ward_flow.commands")) {
      audits.push({ action: values[9], outcome: values[10], changes: values[13] });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("FROM ward_flow.workspaces"))
      return {
        rows: [{ data_mode: "prototype", revision: 1, payload: structuredClone(world), cache_updated_at: AT }],
        rowCount: 1,
      };
    if (sql.startsWith("SELECT id, role, scope"))
      return { rows: [{ id: MEMBERSHIP, ...access, kind: "role", last_used_at: AT, expires_at: expires }] };
    if (sql.includes("FROM ward_flow.archived_records")) return { rows: [{ archived: 0 }] };
    return { rows: [], rowCount: 0 };
  };
  const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
    workspaceId: "33333333-3333-4333-8333-333333333333",
    engine,
    clock: () => new Date(AT),
    warmAfterSave: false,
  });
  const answer = await store.command(ACTOR, crypto.randomUUID(), 1, event, {
    view: /** @type {any} */ ({
      status: "ok",
      actorId: ACTOR,
      membershipId: MEMBERSHIP,
      access,
      ownAccess: access,
      version: LATEST_MIGRATION,
      grants: [],
      accessUntil: expires.getTime(),
    }),
  });
  assert.equal(answer.status, 422);
  assert.equal(audits.length, 1);
  return { error: answer.body.error, audit: audits[0] };
}

const move = (extra) => ({ type: "UPDATE_EXPECTED_DISCHARGE", role: "ward", admissionId: stay.id, ...extra });

test("a refused save is stored with its patient, desk and reason, whoever refused it", async () => {
  // The engine's own refusal, then one from the desk's place.
  for (const [ward, event] of [
    [stay.unitId, move({ actingUnitId: stay.unitId, expectedDischargeAt: -10_000_000 })],
    [otherWard, move({ actingUnitId: otherWard, expectedDischargeAt: 1 })],
  ]) {
    const { error, audit } = await refuse(ward, event);
    const { refusal } = audit.changes;
    assert.equal(audit.outcome, "denied");
    assert.equal(refusal.action, "UPDATE_EXPECTED_DISCHARGE");
    assert.equal(refusal.actor.role, "ward");
    assert.equal(refusal.subject.patientId, stay.patientId);
    assert.deepEqual(refusal.details.line.facts, [{ t: "refused", words: error }]);
  }
});

test("typed words are never stored with a refusal (D-222)", () => {
  const line = engine.refusedSave(
    world,
    move({ note: "Synthetic typed words" }),
    "Synthetic typed words cannot be saved.",
    "denied",
    null,
    AT,
  );
  assert.ok(line);
  assert.equal(JSON.stringify(line).includes("Synthetic"), false);
});
