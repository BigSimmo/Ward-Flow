// @ts-check
// D-772: a sign-in for the ward TV. A TV account is role "ward" held for a "tv" place: it reads its
// own ward's TV board and nothing else, stays on past a person's 12 hours and idle time, and opens
// nothing unless WARD_TV_SIGN_IN is on. Synthetic data only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { readConfig } from "./config.mjs";
import { migrate } from "./migrate.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import { createSharedHandler } from "./shared-http.mjs";
import { APPROVED_SUPABASE_PROJECT, APPROVED_SUPABASE_URL } from "./supabase-config.mjs";

const url = process.env.WARD_TEST_DATABASE_URL;
if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Database tests require an isolated loopback PostgreSQL server");

const HOUR = 60 * 60_000;
const UNIT = "rph-adult-secure";
const OTHER = "fsh-adult-secure";
const TV = Object.freeze({ role: "ward", scope: { kind: "tv", unitId: UNIT } });
const WARD = Object.freeze({ role: "ward", scope: { kind: "ward", unitIds: [UNIT] } });

/** Every shared path the server answers, read from its own list so a new one is covered too. */
async function sharedPaths() {
  const source = await readFile(new URL("./shared-http.mjs", import.meta.url), "utf8");
  const block = source.slice(source.indexOf("const ROUTES = new Map(["), source.indexOf("const VIEW_SURFACES"));
  const paths = [...block.matchAll(/\["(\/v1\/workspace[^"]*)",/g)].map((match) => match[1]);
  assert.ok(paths.length > 20);
  return paths;
}

/**
 * A handler over `store`, with the time each sign-in began chosen by the test.
 * @param {any} store
 * @param {{ actor: string, startedAt?: number, now?: () => number, bootstrap?: string[], sessionId?: string }} who
 */
function client(store, who) {
  const logs = [];
  const handler = createSharedHandler({
    config: { origin: "https://ward.example", coordinatorIds: who.bootstrap ?? [], push: { publicKey: "k" } },
    store,
    /** @param {string} _token @param {any} context */
    authenticate: async (_token, { session }) => {
      session.signedInAt = session.startedAt = who.startedAt ?? Date.now();
      session.sessionId = who.sessionId ?? who.actor;
      return who.actor;
    },
    readBody: (request) => request.json(),
    verifierUnavailable: class extends Error {},
    ...(who.now ? { now: who.now } : {}),
    log: (event) => logs.push(event),
    report: () => {},
  });
  /** @param {string} path @param {{ method?: string, body?: unknown, screen?: string }} [options] */
  const call = async (path, { method = "GET", body, screen } = {}) => {
    const response = await handler(
      new Request(`http://localhost${path}`, {
        method,
        headers: {
          authorization: "Bearer x",
          "content-type": "application/json",
          ...(screen ? { "x-ward-screen": screen } : {}),
        },
        ...(method === "POST" ? { body: JSON.stringify(body ?? {}) } : {}),
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  return { call, logs };
}

/** A store that records every method the handler reaches. */
function fakeStore(access, { tvSignIn = true } = {}) {
  const reached = [];
  const viewerOptions = [];
  const answers = {
    tvSignIn,
    sessionLimitMinutes: 720,
    idleMinutes: 15,
    stepUpMinutes: 10,
    pushEnabled: true,
    viewer: async (_actor, options) => {
      viewerOptions.push(options);
      return access
        ? {
            status: "ok",
            version: 19,
            membershipId: "66666666-6666-4666-8666-666666666666",
            access,
            accessUntil: Date.now() + 1_000 * HOUR,
            grants: [],
          }
        : { status: "none", tvHeld: true };
    },
    read: async () => ({ revision: 1, dataMode: "prototype" }),
    signOutSession: async () => true,
    signOutCheckDue: () => false,
    unsubscribe: async () => "unsubscribed",
  };
  const store = new Proxy(answers, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "sessionSignedOut" || key === "poll" || key === "receipt" || key === "logList") return undefined;
      return async () => {
        reached.push(key);
        return { status: 200, body: {} };
      };
    },
  });
  return { store, reached, viewerOptions };
}

test("WARD_TV_SIGN_IN is off unless it says on", () => {
  const config = (value) =>
    readConfig(
      {
        WARD_COORDINATOR_USER_IDS: "22222222-2222-4222-8222-222222222222",
        WARD_SUPABASE_PROJECT_REF: APPROVED_SUPABASE_PROJECT,
        WARD_SUPABASE_URL: APPROVED_SUPABASE_URL,
        WARD_SUPABASE_PUBLISHABLE_KEY: ["sb", "publishable", "synthetic_offline_fixture"].join("_"),
        ...(value === undefined ? {} : { WARD_TV_SIGN_IN: value }),
      },
      { log: () => {} },
    ).tvSignIn;
  assert.equal(config(undefined), false);
  for (const value of ["", "true", "1", "off", "ON "]) assert.equal(config(value), false, value);
  assert.equal(config("on"), true);
});

test("a ward TV is refused every shared request but its own board and signing out", async () => {
  const { store, reached } = fakeStore(TV);
  const { call } = client(store, { actor: randomUUID() });
  for (const path of await sharedPaths())
    for (const method of ["GET", "POST"]) {
      if (path === "/v1/workspace/sign-out" || path === "/v1/workspace/push-unsubscribe") continue;
      const { status, body } = await call(path, { method });
      if (path === "/v1/workspace" && method === "GET") assert.equal(status, 200);
      else {
        assert.equal(status, 403, `${method} ${path}`);
        assert.equal(body.error, "A ward TV only shows its ward's board.", `${method} ${path}`);
      }
    }
  assert.deepEqual(reached, [], "no other store method runs for a TV");
  assert.equal((await call("/v1/workspace/sign-out", { method: "POST" })).body.signedOut, true);
});

test("a TV role while TVs are switched off reads nothing and cannot ask for a role", async () => {
  const { store, reached } = fakeStore(null, { tvSignIn: false });
  const { call } = client(store, { actor: randomUUID() });
  const read = await call("/v1/workspace");
  assert.equal(read.status, 403);
  assert.equal(read.body.canRequest, false);
  assert.equal(
    (await call("/v1/workspace/access/request", { method: "POST", body: { role: "ward", scope: WARD.scope } })).status,
    403,
  );
  // D-772: a TV's role has not ended while TVs are switched off, so not even that is looked up.
  assert.deepEqual([...new Set(reached)], []);
});

test("a TV stays on past 12 hours; a person does not, switched on or off", async () => {
  const startedAt = Date.now() - 13 * HOUR;
  const tv = fakeStore(TV);
  const board = await client(tv.store, { actor: randomUUID(), startedAt }).call("/v1/workspace");
  assert.equal(board.status, 200);
  assert.ok(board.body.accessUntil > Date.now() + 12 * HOUR, "only its role's end ends it");
  assert.equal(tv.viewerOptions[0].touch, "tv");
  for (const screen of [undefined, "tv"])
    for (const access of [WARD, { role: "coordinator", scope: { kind: "statewide" } }])
      for (const tvSignIn of [true, false]) {
        const person = fakeStore(access, { tvSignIn });
        const read = await client(person.store, { actor: randomUUID(), startedAt }).call("/v1/workspace", { screen });
        assert.equal(read.status, 401);
        assert.equal(read.body.code, "session-limit");
      }
  // Past the limit a TV still only has its board, and a switched-off server refuses it outright.
  assert.equal(
    (await client(tv.store, { actor: randomUUID(), startedAt }).call("/v1/workspace/archive")).body.code,
    "session-limit",
  );
  const off = fakeStore(TV, { tvSignIn: false });
  assert.equal(
    (await client(off.store, { actor: randomUUID(), startedAt }).call("/v1/workspace")).body.code,
    "session-limit",
  );
});

test("a TV is not signed out as idle; a person is, whatever TVs are set to", async () => {
  for (const [access, tvSignIn, status] of /** @type {Array<[any, boolean, number]>} */ ([
    [TV, true, 200],
    [WARD, true, 401],
    [WARD, false, 401],
  ])) {
    let at = Date.now();
    const { store, viewerOptions } = fakeStore(access, { tvSignIn });
    const { call } = client(store, { actor: randomUUID(), now: () => at });
    assert.equal((await call("/v1/workspace")).status, 200);
    at += 31 * 60_000;
    assert.equal((await call("/v1/workspace")).status, status, JSON.stringify([access.scope.kind, tvSignIn]));
    // A person's refused idle sign-in never counts as using the role: not looked up, or marked for a
    // TV only. A TV's own use is never timed, so it counts as usual.
    assert.equal(viewerOptions[0].touch, undefined);
    assert.equal(viewerOptions[1]?.touch, tvSignIn && access === WARD ? "tv" : undefined);
    assert.equal(viewerOptions.length, tvSignIn ? 2 : 1);
  }
});

test(
  "real PostgreSQL: a ward TV is given, reads one ward, is held apart from people and is cut off",
  { skip: !url },
  async (t) => {
    const engine = await import("./dist/engine.mjs");
    const pool = new Pool({ connectionString: url, max: 4 });
    t.after(() => pool.end());
    await migrate(pool);
    const workspaceId = randomUUID();
    const lead = randomUUID();
    const options = { workspaceId, engine, bootstrapCoordinatorIds: () => [lead] };
    const store = createWorkspaceStore(pool, { ...options, tvSignIn: true });
    const off = createWorkspaceStore(pool, { ...options, tvSignIn: false });
    const leadView = await store.viewer(lead, { bootstrap: true });
    await store.read(lead, leadView);
    const later = () => new Date(Date.now() + 30 * 24 * HOUR);
    const grant = (actorId, access, from = store) =>
      from.grantAccess(leadView, { actorId, role: access.role, scope: access.scope, expiresAt: later() });
    const [tv, nurse, colleague] = [randomUUID(), randomUUID(), randomUUID()];

    await t.test("it is refused while switched off, for no such ward, and for a person's account", async () => {
      assert.equal((await grant(tv, TV, off)).body.error, "Ward TV sign-in is not switched on.");
      assert.equal((await grant(tv, { role: "ward", scope: { kind: "tv", unitId: "no-such-ward" } })).status, 422);
      assert.equal((await grant(nurse, WARD)).status, 200);
      assert.equal((await grant(colleague, WARD)).status, 200);
      assert.match((await grant(nurse, TV)).body.error, /already has a role/);
      assert.equal((await grant(lead, TV)).status, 422);
      for (const role of ["ed", "bed_manager", "coordinator", "officer", "community", "admin", "executive"])
        assert.equal((await grant(tv, { role, scope: TV.scope })).status, 400, role);
    });

    const given = await grant(tv, TV);
    assert.equal(given.status, 200);
    const membershipId = given.body.membership.id;

    await t.test("it can hold nothing else: no role, no second ward, no cover, no phone alerts", async () => {
      assert.match((await grant(tv, WARD)).body.error, /is a ward TV/);
      assert.match(
        (await grant(tv, { role: "ward", scope: { kind: "tv", unitId: OTHER } })).body.error,
        /another ward's TV/,
      );
      const nurseView = await store.viewer(nurse);
      const cover = { minutes: 60, scope: WARD.scope, reason: engine.COVER_REASON_IDS[0] };
      assert.equal((await store.giveCover(nurseView, { ...cover, actorId: tv })).status, 422);
      assert.equal((await store.giveCover(nurseView, { ...cover, actorId: colleague })).status, 200);
      const view = await store.viewer(tv);
      assert.equal(store.pushByRole(view), false);
      assert.equal((await store.giveCover(view, { ...cover, actorId: colleague })).status, 403);
      assert.equal((await store.breakGlass(view, "PT-SYN-001", engine.BREAK_GLASS_REASON_IDS[0])).status, 422);
      const asked = await store.requestAccess(randomUUID(), TV);
      assert.equal(asked.status, 422);
    });

    await t.test("its board is its own ward's, smaller than the ward desk's, with no records count", async () => {
      const { call, logs } = client(store, { actor: tv, startedAt: Date.now() - 20 * HOUR });
      const { status, body } = await call("/v1/workspace");
      assert.equal(status, 200, JSON.stringify([body, logs]));
      assert.deepEqual(body.access, TV);
      const { snapshot } = body;
      assert.deepEqual(
        snapshot.payload.state.units.map((unit) => unit.id),
        [UNIT],
      );
      assert.ok(snapshot.payload.state.patients.length > 0);
      for (const patient of snapshot.payload.state.patients) {
        assert.ok(patient.familyName);
        assert.doesNotMatch(patient.umrn, /\d{3}/);
      }
      assert.ok(!("partialView" in snapshot));
      assert.ok(!("archived" in snapshot));
      assert.equal(snapshot.demoControls, false);
      const poll = await call(`/v1/workspace?since=${snapshot.revision}&context=${snapshot.accessContext}`);
      assert.equal(poll.body.notModified, true);
      // Its read is in the access log as the TV's, whatever header the browser sends.
      const { rows } = await pool.query(
        "SELECT surface FROM ward_flow.record_access WHERE workspace_id=$1 AND actor_id=$2",
        [workspaceId, tv],
      );
      assert.deepEqual([...new Set(rows.map((row) => row.surface))], ["tv"]);
    });

    await t.test("given twice by a race with a person's role, the person's role is the one that opens", async () => {
      const both = randomUUID();
      assert.equal((await grant(both, TV)).status, 200);
      assert.equal((await grant(both, WARD, off)).status, 200);
      assert.deepEqual((await store.viewer(both)).access, WARD);
    });

    await t.test("switched off, it reads nothing, but can still be seen and removed", async () => {
      assert.deepEqual(await off.viewer(tv), { status: "none", tvHeld: true });
      assert.equal((await client(off, { actor: tv }).call("/v1/workspace")).status, 403);
      const { body } = await off.listAccess(leadView);
      assert.ok("memberships" in body && body.memberships.some((row) => row.id === membershipId));
    });

    await t.test("a sign-out past 12 hours holds, and removing the role ends the next read", async () => {
      const screen = client(store, { actor: tv, startedAt: Date.now() - 20 * HOUR });
      const known = (await screen.call("/v1/workspace")).body.snapshot;
      assert.equal((await store.revokeAccess(leadView, membershipId)).status, 200);
      for (const path of ["/v1/workspace", `/v1/workspace?since=${known.revision}&context=${known.accessContext}`])
        assert.notEqual((await screen.call(path)).status, 200, path);
      assert.equal((await grant(tv, TV)).status, 200);
      assert.equal((await screen.call("/v1/workspace")).status, 200);
      assert.equal((await screen.call("/v1/workspace/sign-out", { method: "POST" })).body.signedOut, true);
      assert.equal((await screen.call("/v1/workspace")).body.code, "signed-out");
      const { rows } = await pool.query(
        "SELECT until > now() + interval '300 days' AS long FROM ward_flow.session_sign_outs WHERE actor_id=$1",
        [tv],
      );
      assert.equal(rows[0].long, true);
    });
  },
);
