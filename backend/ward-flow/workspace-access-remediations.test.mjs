// @ts-check
// Wave 3 remediations for workspace-access.mjs: [L13] accessUntil clamping and [L10a] readWorld
// payload reuse in listAccess / listCovers. Synthetic data only.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessStore, createViewer } from "./workspace-access.mjs";

const actorId = "11111111-1111-4111-8111-111111111111";
const membershipId = "22222222-2222-4222-8222-222222222222";
const coverId = "33333333-3333-4333-8333-333333333333";
const workspaceId = "44444444-4444-4444-8444-444444444444";

const DAY_MS = 24 * 60 * 60_000;
const MIN_MS = 60_000;

const fakeEngine = {
  STATEWIDE: { role: "coordinator", scope: { kind: "statewide" } },
  ACCESS_MAX_TERM_MINUTES: 365 * 24 * 60,
  ACCESS_UNUSED_MINUTES: 90 * 24 * 60,
  parseAccess: (role, scope) => (role && scope ? { role, scope } : null),
  accessNeedsService: () => false,
  withCover: (access, coverScopes) => ({ ...access, coverScopes }),
  managesAccess: (access) => access.role === "admin",
  scopeWithin: () => true,
  PUSH_ROLES: ["coordinator", "ward"],
};

test("L13: resolveViewer clamps accessUntil to granted_at + MAX_TERM and effective last_used_at + ACCESS_UNUSED_MINUTES", async () => {
  const now = new Date("2026-12-02T00:00:00.000Z");
  /** @type {Array<Record<string, unknown>>} */
  let memberships = [];
  const updates = [];
  const pool = {
    query: async (sql) => {
      if (sql.startsWith("UPDATE ward_flow.memberships")) {
        updates.push(sql);
        return { rows: [] };
      }
      return { rows: [{ memberships, revision: 1, updated_at: now }] };
    },
  };
  const { resolveViewer } = createViewer({
    pool,
    workspaceId,
    engine: fakeEngine,
    clock: () => now,
    schemaVersion: async () => 19,
    forgetVersionOnMissing: () => {},
    unusedBefore: (at) => new Date(at.getTime() - fakeEngine.ACCESS_UNUSED_MINUTES * MIN_MS),
    MAX_TERM: `interval '${fakeEngine.ACCESS_MAX_TERM_MINUTES} minutes'`,
  });

  // 1. Legacy role with expires_at far beyond granted_at + MAX_TERM: clamped to granted_at + MAX_TERM.
  const grantedOld = new Date(now.getTime() - 360 * DAY_MS);
  const farExpires = new Date(now.getTime() + 500 * DAY_MS);
  memberships = [
    {
      id: membershipId,
      role: "ward",
      scope: { kind: "ward", unitIds: ["unit-a"] },
      kind: "role",
      granted_at: grantedOld.toISOString(),
      last_used_at: new Date(now.getTime() - 10 * MIN_MS).toISOString(),
      expires_at: farExpires.toISOString(),
      grants: [],
    },
  ];
  const termClamped = await resolveViewer(actorId, {}, pool, now, 19);
  assert.equal(termClamped.status, "ok");
  assert.equal(termClamped.accessUntil, grantedOld.getTime() + 365 * DAY_MS);
  assert.equal(updates.length, 0, "recently used role does not write last_used_at");

  // 2. Role with long expires_at and recent last_used_at (within 1h, no touch): clamped to last_used_at + 90d.
  const grantedRecent = new Date(now.getTime() - 10 * DAY_MS);
  const lastUsedRecent = new Date(now.getTime() - 30 * MIN_MS);
  memberships = [
    {
      id: membershipId,
      role: "ward",
      scope: { kind: "ward", unitIds: ["unit-a"] },
      kind: "role",
      granted_at: grantedRecent.toISOString(),
      last_used_at: lastUsedRecent.toISOString(),
      expires_at: new Date(now.getTime() + 300 * DAY_MS).toISOString(),
      grants: [],
    },
  ];
  const unusedClamped = await resolveViewer(actorId, {}, pool, now, 19);
  assert.equal(unusedClamped.accessUntil, lastUsedRecent.getTime() + 90 * DAY_MS);

  // 3. Stale last_used_at (80d ago): with touch: false it stays clamped to old last_used_at + 90d;
  // with touch: true it updates last_used_at = now so unused ceiling advances to now + 90d.
  const lastUsedStale = new Date(now.getTime() - 80 * DAY_MS);
  memberships[0].last_used_at = lastUsedStale.toISOString();
  const untouched = await resolveViewer(actorId, { touch: false }, pool, now, 19);
  assert.equal(untouched.accessUntil, lastUsedStale.getTime() + 90 * DAY_MS);
  assert.equal(updates.length, 0);
  const touched = await resolveViewer(actorId, { touch: true }, pool, now, 19);
  assert.equal(touched.accessUntil, now.getTime() + 90 * DAY_MS);
  assert.equal(updates.length, 1);

  // 4. Cover membership is not subject to unused clamping, only expires_at and granted_at + MAX_TERM.
  const coverExpires = new Date(now.getTime() + 100 * DAY_MS);
  memberships = [
    {
      id: coverId,
      role: "ed",
      scope: { kind: "ed", edIds: ["ed-a"] },
      kind: "cover",
      granted_at: grantedRecent.toISOString(),
      last_used_at: lastUsedStale.toISOString(),
      expires_at: coverExpires.toISOString(),
      grants: [],
    },
  ];
  const coverView = await resolveViewer(actorId, { touch: false }, pool, now, 19);
  assert.equal(coverView.accessUntil, coverExpires.getTime());
});

test("L10a: listAccess and listCovers use readWorld(pool, 'payload', { copy: false }) instead of full read()", async () => {
  const readCalls = [];
  const readWorldCalls = [];
  const pool = {
    query: async () => ({ rows: [] }),
  };
  const store = accessStore({
    pool,
    workspaceId,
    engine: fakeEngine,
    clock: () => new Date("2026-12-02T00:00:00.000Z"),
    schemaVersion: async () => 19,
    forgetVersionOnMissing: () => {},
    transaction: async () => {
      throw new Error("unexpected transaction");
    },
    lock: async () => {
      throw new Error("unexpected lock");
    },
    audit: async () => {},
    read: async (actor) => {
      readCalls.push(actor);
      return { payload: { state: { units: [] } } };
    },
    readWorld: async (_conn, columns, options) => {
      readWorldCalls.push({ columns, options });
      return { payload: { state: { units: [] } } };
    },
    snapshot: () => ({}),
    prepareReviewAuthority: async () => {},
    unusedBefore: (at) => new Date(at.getTime() - fakeEngine.ACCESS_UNUSED_MINUTES * MIN_MS),
    MAX_TERM: `interval '${fakeEngine.ACCESS_MAX_TERM_MINUTES} minutes'`,
  });

  const adminView = {
    actorId,
    version: 19,
    access: { role: "admin", scope: { kind: "statewide" } },
  };
  const listed = await store.listAccess(adminView);
  assert.equal(listed.status, 200);
  assert.equal(readCalls.length, 0, "listAccess must not call full read()");
  assert.deepEqual(readWorldCalls, [{ columns: "payload", options: { copy: false } }]);

  const coordinatorView = {
    actorId,
    version: 19,
    access: { role: "coordinator", scope: { kind: "statewide" } },
  };
  const covers = await store.listCovers(coordinatorView);
  assert.equal(covers.status, 200);
  assert.equal(readCalls.length, 0, "listCovers must not call full read()");
  assert.equal(readWorldCalls.length, 2);

  // Non-coordinator listCovers only lists own/given covers and needs no world read at all.
  const wardView = {
    actorId,
    version: 19,
    access: { role: "ward", scope: { kind: "ward", unitIds: ["unit-a"] } },
  };
  const wardCovers = await store.listCovers(wardView);
  assert.equal(wardCovers.status, 200);
  assert.equal(readCalls.length, 0);
  assert.equal(readWorldCalls.length, 2);
});
