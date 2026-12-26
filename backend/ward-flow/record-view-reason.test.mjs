// @ts-check
// REG-35: a coordinator's reason is kept with its opening, from the fixed list only.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as engine from "./dist/engine.mjs";
import { recordViewsStore } from "./workspace-record-views.mjs";

const AT = new Date("2026-11-04T12:00:00Z");
const ACTOR = "11111111-1111-4111-8111-111111111111";
const world = engine.seedWorld(AT);
const patientId = world.state.patients[0].id;
const view = {
  actorId: ACTOR,
  membershipId: null,
  version: 99,
  grants: [],
  access: { role: "coordinator", scope: { kind: "statewide" } },
};

function storeWith() {
  const audit = [];
  const query = async (sql, values = []) => {
    if (sql.includes("INSERT INTO ward_flow.audit")) {
      audit.push({ action: values[2], changes: values[4] });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("INSERT INTO ward_flow.record_access")) return { rows: [{ id: "7" }], rowCount: 1 };
    if (sql.includes("AS repeated")) return { rows: [{ repeated: false, limited: false }] };
    if (sql.includes("changes->>'view'"))
      return { rows: audit.map(({ changes }) => ({ view: changes.view, reason: changes.reason })) };
    if (sql.includes("FROM ward_flow.record_access r"))
      return {
        rows: [
          { id: "7", actor_role: "coordinator", viewed_at: AT },
          { id: "6", actor_role: "ward", viewed_at: AT },
        ],
      };
    return { rows: [], rowCount: 0 };
  };
  const store = recordViewsStore(
    /** @type {any} */ ({
      pool: { query },
      workspaceId: "33333333-3333-4333-8333-333333333333",
      engine,
      clock: () => new Date(AT),
      forgetVersionOnMissing: () => {},
      currentRecordRead: (current, send) => send({ query }, new Date(AT), current, { payload: world, revision: 4 }),
    }),
  );
  return { store, audit };
}

test("the reason is saved with the opening and read back beside it", async () => {
  const { store, audit } = storeWith();
  const answer = await store.logView(view, patientId, "patient", "bed-flow");
  assert.equal(answer.body.logged, true);
  assert.deepEqual(audit, [{ action: "RECORD_VIEW_REASON", changes: { view: "7", reason: "bed-flow" } }]);
  const [own, other] = await store.recordViews(view);
  assert.equal(own.on_behalf_reason, "bed-flow");
  assert.equal("on_behalf_reason" in other, false);
});

test("only a listed reason is taken, and only a coordinator's is kept", async () => {
  const { store, audit } = storeWith();
  assert.equal(store.viewReason("bed-flow"), true);
  assert.equal(store.viewReason("typed words"), false);
  await store.logView(
    { ...view, access: { role: "admin", scope: { kind: "statewide" } } },
    patientId,
    "patient",
    "bed-flow",
  );
  assert.deepEqual(audit, []);
});
