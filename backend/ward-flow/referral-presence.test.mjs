// FR-14 (Josh, card 14): which desks have a referral open, by role, held in this process only.
import assert from "node:assert/strict";
import test from "node:test";

import * as engine from "./dist/engine.mjs";
import { OPEN_FOR_MS, createReferralPresence } from "./referral-presence.mjs";
import { createSharedHandler } from "./shared-http.mjs";
import { recordViewsStore } from "./workspace-record-views.mjs";

const ward = (unitId) => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
const DESKS = {
  coord: { role: "coordinator", scope: { kind: "statewide" } },
  wardA: ward("a"),
  wardA2: ward("a"),
  wardB: ward("b"),
};

function setup() {
  let at = Date.parse("2026-12-26T00:00:00Z");
  const checks = [];
  const logs = [];
  const handler = createSharedHandler({
    config: { origin: "https://ward-flow-production.up.railway.app" },
    now: () => at,
    store: {
      sessionLimitMinutes: 720,
      idleMinutes: 15,
      viewer: async (actorId) => ({ status: "ok", actorId, membershipId: `m-${actorId}`, access: DESKS[actorId] }),
      referralInView: async (view, id) => {
        checks.push([view.actorId, id]);
        return id !== "RF-HIDDEN";
      },
    },
    authenticate: async (header, { session }) => {
      const actor = header.replace("Bearer ", "");
      Object.assign(session, { signedInAt: Date.now(), startedAt: Date.now(), sessionId: actor });
      return actor;
    },
    readBody: (request) => request.json(),
    verifierUnavailable: class extends Error {},
    log: (event) => logs.push(event),
  });
  const open = async (actor, id = "RF-001") => {
    const response = await handler(
      new Request("http://localhost/v1/workspace/referral-open", {
        method: "POST",
        headers: { authorization: `Bearer ${actor}`, "content-type": "application/json" },
        body: JSON.stringify({ id }),
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  return { open, checks, logs, pass: (ms) => (at += ms) };
}

test("a coordinator hears every desk; a ward hears the coordinator and its own place only", async () => {
  const { open } = setup();
  assert.deepEqual((await open("wardA")).body.alsoOpen, []);
  // FD-23: another ward asked about the same person is never told of the first.
  assert.deepEqual((await open("wardB")).body.alsoOpen, []);
  assert.deepEqual((await open("coord")).body.alsoOpen, ["ward"]);
  assert.deepEqual((await open("wardB")).body.alsoOpen, ["coordinator"]);
  assert.deepEqual((await open("wardA2")).body.alsoOpen, ["coordinator", "ward"]);
  // Another referral has nobody else in it.
  assert.deepEqual((await open("coord", "RF-002")).body.alsoOpen, []);
});

test("a desk drops out when it goes quiet, and is checked once while it stays", async () => {
  const { open, checks, pass } = setup();
  await open("wardA");
  pass(30_000);
  await open("wardA");
  assert.equal(checks.length, 1);
  pass(OPEN_FOR_MS + 1);
  assert.deepEqual((await open("coord")).body.alsoOpen, []);
});

test("a referral outside the desk's board is refused, and no id or account is logged", async () => {
  const { open, logs } = setup();
  assert.equal((await open("wardA", "RF-HIDDEN")).status, 404);
  assert.equal((await open("wardA", "Jo Citizen")).status, 400);
  assert.doesNotMatch(JSON.stringify(logs), /RF-HIDDEN|Citizen/);
});

test("saying a referral is open does not keep an idle sign-in alive", async () => {
  const { open, pass } = setup();
  let status = 200;
  for (let minute = 0; minute < 40 && status === 200; minute++) {
    ({ status } = await open("wardA"));
    pass(60_000);
  }
  assert.equal(status, 401);
});

test("the list is bounded", () => {
  const presence = createReferralPresence({ now: () => 0 });
  for (let i = 0; i < 60; i++)
    presence.seen("RF-001", { actorId: `a${i}`, membershipId: null, access: DESKS.wardA }, true);
  assert.equal(presence.needsCheck("RF-001", { actorId: "a59", membershipId: null, access: DESKS.wardA }), true);
});

test("the board check follows what each desk may see", async () => {
  const at = new Date("2026-11-04T12:00:00Z");
  const payload = engine.seedWorld(at);
  const store = recordViewsStore({
    pool: {},
    workspaceId: "w",
    engine,
    clock: () => at,
    currentRecordRead: (view, send) => send({}, at, view, { payload }),
  });
  const view = (access) => ({ actorId: "a", membershipId: null, version: 99, grants: [], access });
  const id = payload.state.referrals[0].id;
  assert.equal(await store.referralInView(view(DESKS.coord), id), true);
  assert.equal(await store.referralInView(view(DESKS.coord), "RF-NONE"), false);
  assert.equal(await store.referralInView(view(ward("no-such-ward")), id), false);
  assert.equal(await store.referralInView(view({ role: "executive", scope: { kind: "statewide" } }), id), false);
});
