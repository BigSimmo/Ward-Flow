// @ts-check
// Card 26 (Josh, 26 Dec 2026): what is waiting at each of a person's own desks, the desk a phone
// buzzes for, and the cover a person holds. Synthetic data; a mock pool stands in for the database.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LATEST_MIGRATION } from "./migrations.mjs";
import { pushPayload } from "./push.mjs";
import { createViewer } from "./workspace-access.mjs";
import { pushStore } from "./workspace-push.mjs";

const at = new Date("2026-12-26T01:00:00Z");
const ward = (/** @type {string[]} */ ...unitIds) => ({ kind: "ward", unitIds });
const ED = { kind: "ed", edId: "rph-ed" };
const engine = {
  STATEWIDE: { role: "coordinator", scope: { kind: "statewide" } },
  ACCESS_MAX_TERM_MINUTES: 525_600,
  parseAccess: (/** @type {any} */ role, /** @type {any} */ scope) => (role && scope ? { role, scope } : null),
  accessNeedsService: () => false,
  withCover: (/** @type {any} */ access, /** @type {any[]} */ extra) => ({
    ...access,
    scope: ward(...access.scope.unitIds, ...extra.flatMap((scope) => scope.unitIds)),
  }),
  validWorld: () => true,
  scopedActNowAlerts: (/** @type {any} */ _world, /** @type {any} */ access) =>
    access.role === "officer"
      ? [{ id: "job-1", kind: "job" }]
      : access.role === "community"
        ? [
            { id: "u1", kind: "community" },
            { id: "u2", kind: "community", ended: true },
          ]
        : access.role === "ed"
          ? [{ id: "a", kind: "act-now", site: "RPH" }, { id: "b" }]
          : [],
};
const store = (/** @type {any[]} */ rows, /** @type {any[]} */ asked = []) =>
  pushStore(
    /** @type {any} */ ({
      pool: {
        query: async (/** @type {string} */ sql, /** @type {any[]} */ values) => (
          asked.push({ sql, values }),
          { rows }
        ),
      },
      workspaceId: "ws",
      engine,
      clock: () => at,
      push: {},
      schemaVersion: async () => LATEST_MIGRATION,
      readWorld: async () => ({ payload: {} }),
      unusedBefore: () => at,
      MAX_TERM: "interval '525600 minutes'",
    }),
  );

test("a community team's desk counts its open updates, not its ended ones", async () => {
  const choice = { workingAs: "4", role: "community", scope: { kind: "team", teamName: "T" } };
  assert.deepEqual(await store([]).deskWaiting([choice]), [{ ...choice, waiting: 1 }]);
});

test("each own desk is sent a number and nothing else about what waits there", async () => {
  const choices = [
    { workingAs: "1", role: "ward", scope: ward("w1") },
    { workingAs: "2", role: "ed", scope: ED },
    { workingAs: "3", role: "officer", scope: { kind: "jobs" } },
  ];
  assert.deepEqual(await store([]).deskWaiting(choices), [
    { ...choices[0], waiting: 0 },
    { ...choices[1], waiting: 2 },
    { ...choices[2], waiting: 1 },
  ]);
});

test("the desk a phone buzzes for is read for the signed-in account only", async () => {
  /** @type {any[]} */
  const asked = [];
  const desk = await store([{ membership_id: "m1", role: "ed", scope: ED }], asked).pushDesk("me", "https://push/1");
  assert.deepEqual(desk, { role: "ed", scope: ED });
  assert.match(asked[0].sql, /s\.actor_id=\$2 AND s\.endpoint=\$3/u);
  assert.deepEqual(asked[0].values.slice(1, 3), ["me", "https://push/1"]);
  assert.equal(await store([]).pushDesk("me", "https://push/1"), null);
  // The desk's role has ended: there is no desk to name.
  assert.equal(await store([{ membership_id: "m1", role: null, scope: null }]).pushDesk("me", "x"), null);
});

test("a phone alert opens with the desk it is for", () => {
  const row = { site: "RPH", kind: "act-now" };
  assert.match(pushPayload([row], 1, "Ward 5").body, /^For Ward 5\. RPH\. /u);
  assert.match(pushPayload([{ kind: "pull-now" }], 0, "Ward 5").body, /^For Ward 5\. Open Alerts to answer/u);
  assert.match(pushPayload([row], 1).body, /^RPH\. /u);
});

test("the viewer lists the cover held, joined or its own desk, with when it ends", async () => {
  const row = (/** @type {any} */ more) => ({
    granted_at: at.toISOString(),
    last_used_at: at.toISOString(),
    grants: [],
    ...more,
  });
  const end = "2026-12-26T09:00:00.000Z";
  const memberships = [
    row({ id: "own", role: "ward", scope: ward("w1"), kind: "role", expires_at: "2027-01-26T00:00:00Z" }),
    row({ id: "c1", role: "ward", scope: ward("w2"), kind: "cover", expires_at: end }),
    row({ id: "c2", role: "ed", scope: ED, kind: "cover", expires_at: end }),
  ];
  const { viewer } = createViewer(
    /** @type {any} */ ({
      pool: { query: async () => ({ rows: [{ memberships }], rowCount: 1 }) },
      workspaceId: "ws",
      engine,
      clock: () => at,
      schemaVersion: async () => LATEST_MIGRATION,
      forgetVersionOnMissing() {},
      unusedBefore: () => at,
      MAX_TERM: "interval '525600 minutes'",
    }),
  );
  const view = await viewer("me", { workingAs: "own" });
  const until = new Date(end).getTime();
  assert.deepEqual(view.covers, [
    { id: "c1", role: "ward", scope: ward("w2"), until, joined: true },
    { id: "c2", role: "ed", scope: ED, until, joined: false },
  ]);
});
