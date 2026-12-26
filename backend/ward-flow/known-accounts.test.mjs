// @ts-check
// REG-286: a role goes only to an account the server already knows.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { LATEST_MIGRATION } from "./migrations.mjs";
import { createWorkspaceStore } from "./postgres.mjs";

const AT = new Date("2026-11-04T12:00:00Z");
const ADMIN = "11111111-1111-4111-8111-111111111111";
const PERSON = "22222222-2222-4222-8222-222222222222";
const ELSEWHERE = "44444444-4444-4444-8444-444444444444";
const world = engine.seedWorld(AT);
const scope = { kind: "ward", unitIds: [world.state.units[0].id] };

const elsewhere = world.state.units.find((unit) => unit.siteCode !== world.state.units[0].siteCode);
assert.ok(elsewhere);

function storeKnowing(known) {
  const inserted = [];
  const query = async (sql, values = []) => {
    if (sql.startsWith("SELECT max(version)")) return { rows: [{ version: LATEST_MIGRATION }] };
    if (sql.includes("AS known")) return { rows: [{ known: known.includes(values[1]) }] };
    if (sql.startsWith("SELECT DISTINCT ON (actor_id)"))
      return {
        rows: [
          { actor_id: PERSON, role: "ward", scope },
          { actor_id: ELSEWHERE, role: "ward", scope: { kind: "ward", unitIds: [elsewhere.id] } },
        ],
      };
    if (sql.startsWith("INSERT INTO ward_flow.memberships")) {
      inserted.push(values[2]);
      const [id, , actor_id, role, place, granted_by, granted_at, expires_at] = values;
      return { rows: [{ id, actor_id, role, scope: place, granted_by, granted_at, expires_at, kind: "role" }] };
    }
    if (sql.includes("FROM ward_flow.workspaces"))
      return {
        rows: [{ data_mode: "prototype", revision: 1, payload: structuredClone(world), cache_updated_at: AT }],
        rowCount: 1,
      };
    return { rows: [], rowCount: 0 };
  };
  const store = createWorkspaceStore(/** @type {any} */ ({ query, connect: async () => ({ query, release() {} }) }), {
    workspaceId: "33333333-3333-4333-8333-333333333333",
    engine,
    clock: () => new Date(AT),
    warmAfterSave: false,
  });
  return { store, inserted };
}
const view = /** @type {any} */ ({
  status: "ok",
  actorId: ADMIN,
  membershipId: null,
  access: { role: "coordinator", scope: { kind: "statewide" } },
  version: LATEST_MIGRATION,
  grants: [],
});
const request = {
  actorId: PERSON,
  role: "ward",
  scope,
  expiresAt: new Date(AT.getTime() + 3_600_000),
  knownOnly: true,
};

test("an unknown account code is refused and writes nothing; a known one is given the role", async () => {
  const unknown = storeKnowing([]);
  const refused = await unknown.store.grantAccess(view, request);
  assert.equal(refused.status, 422);
  assert.match(refused.body.error, /not known here/);
  assert.deepEqual(unknown.inserted, []);

  const known = storeKnowing([PERSON]);
  assert.equal((await known.store.grantAccess(view, request)).status, 200);
  assert.deepEqual(known.inserted, [PERSON]);
});

test("the list sends known accounts inside the admin's place, as ids only", async () => {
  const { store } = storeKnowing([PERSON]);
  const answer = await store.listAccess({
    ...view,
    access: { role: "admin", scope: { kind: "site", siteCode: world.state.units[0].siteCode } },
  });
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body.accounts, [{ actorId: PERSON, role: "ward", scope }]);
});
