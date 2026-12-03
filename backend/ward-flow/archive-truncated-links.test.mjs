// @ts-check
// A cut-short archive read (newest ARCHIVE_READ_LIMIT rows) can hold a departed stay without its
// older referral or movement. The executive report drops those instead of staying unavailable.
// Synthetic data only.
import assert from "node:assert/strict";
import { test } from "node:test";

import * as engine from "./dist/engine.mjs";
import { ARCHIVE_READ_LIMIT } from "./postgres.mjs";

const start = new Date("2026-10-25T00:00:00Z");

test("dropDanglingArchived keeps a cut archive valid and the executive report buildable", () => {
  const world = engine.seedWorld(start);
  const base = engine.worldNow(world, start);
  const movement = world.state.movements.find((row) => row.closure);
  const departed = world.state.admissions.find((row) => row.id === "AD-LEFT-01");
  const referral = world.state.referrals.find((row) => row.id === departed.referralId);
  const release = world.state.bedReleases.find((row) => row.state === "discharged") ?? world.state.bedReleases[0];
  const stays = Math.ceil(ARCHIVE_READ_LIMIT / 4) + 20;
  const fresh = Array.from({ length: stays }, (_, index) => index);
  const now = base + 400 * 24 * 60;
  const state = {
    ...world.state,
    movements: [
      ...world.state.movements,
      ...fresh.map((i) => ({
        ...structuredClone(movement),
        id: `SYN-MV-${i}`,
        referralId: `SYN-RF-${i}`,
        patientId: referral.patientId,
        closure: { ...movement.closure, at: now - 100 - i * 3 },
      })),
    ],
    referrals: [...world.state.referrals, ...fresh.map((i) => ({ ...structuredClone(referral), id: `SYN-RF-${i}` }))],
    admissions: [
      ...world.state.admissions,
      ...fresh.map((i) => ({
        ...structuredClone(departed),
        id: `SYN-AD-${i}`,
        referralId: `SYN-RF-${i}`,
        leftAt: now - 90 - i * 3,
      })),
    ],
    bedReleases: [
      ...world.state.bedReleases,
      ...fresh.map((i) => ({
        ...structuredClone(release),
        id: `SYN-BR-${i}`,
        admissionId: `SYN-AD-${i}`,
        state: "discharged",
      })),
    ],
  };
  const archived = engine.archiveClosedState(state, now + 3 * 24 * 60, 24 * 60, true);
  const all = archived.archived.sort((a, b) => b.closedAt - a.closedAt || (a.id < b.id ? -1 : 1));
  assert.ok(all.length > ARCHIVE_READ_LIMIT, "more archived rows than one read returns");
  const rows = all.slice(0, ARCHIVE_READ_LIMIT).map((row) => ({ collection: row.collection, body: row.body }));
  const merge = (loaded) => {
    const next = { ...archived.state };
    for (const collection of engine.ARCHIVED_COLLECTIONS)
      next[collection] = [
        ...archived.state[collection],
        ...loaded.filter((r) => r.collection === collection).map((r) => r.body),
      ];
    return { ...world, state: next };
  };
  assert.equal(engine.validWorld(structuredClone(merge(rows))), false, "the cut alone splits a stay from its referral");
  const kept = engine.dropDanglingArchived(archived.state, rows);
  assert.ok(kept.length < rows.length && kept.length > 0);
  const merged = merge(kept);
  assert.equal(engine.validWorld(structuredClone(merged)), true);
  assert.ok(engine.executiveReport(merged, { role: "executive", scope: { kind: "statewide" } }, start));
  assert.deepEqual(engine.dropDanglingArchived(archived.state, all).length, all.length, "a whole read drops nothing");
});
