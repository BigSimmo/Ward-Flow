// @ts-check
// D-332 item 2: discharged stays leave the live board for the archive 30 days after departure
// (7 days under size pressure), with the referral, movement and finished bed release only they kept
// alive. Synthetic data only.
import assert from "node:assert/strict";
import { test } from "node:test";

const start = new Date("2026-10-25T00:00:00Z");
const DAY = 24 * 60;
const PER_DAY = 6;

/** The seed plus `PER_DAY` synthetic departures a day for a year, archived once a day. */
async function year(afterMinutes, withAdmissions = true) {
  const engine = await import("./dist/engine.mjs");
  const world = engine.seedWorld(start);
  const base = engine.worldNow(world, start);
  const state = structuredClone(world.state);
  const movement = state.movements.find((row) => row.closure);
  // One consistent stay: AD-LEFT-01 came from referral RF-010 (the state check wants them to agree).
  const departed = state.admissions.find((row) => row.id === "AD-LEFT-01");
  const referral = state.referrals.find((row) => row.id === departed.referralId);
  const release = state.bedReleases.find((row) => row.state === "discharged") ?? state.bedReleases[0];
  const seedAdmissions = state.admissions.length;
  let archivedAdmissions = 0;
  let peak = 0;
  let current = state;
  for (let day = 0; day < 365; day++) {
    const now = base + day * DAY;
    const fresh = Array.from({ length: PER_DAY }, (_, copy) => `${day}-${copy}`);
    current = {
      ...current,
      movements: [
        ...current.movements,
        ...fresh.map((id) => ({
          ...structuredClone(movement),
          id: `SYN-MV-${id}`,
          referralId: `SYN-RF-${id}`,
          patientId: referral.patientId,
          closure: { ...movement.closure, at: now - 10 },
        })),
      ],
      referrals: [...current.referrals, ...fresh.map((id) => ({ ...structuredClone(referral), id: `SYN-RF-${id}` }))],
      admissions: [
        ...current.admissions,
        ...fresh.map((id) => ({
          ...structuredClone(departed),
          id: `SYN-AD-${id}`,
          referralId: `SYN-RF-${id}`,
          leftAt: now - 10,
        })),
      ],
      bedReleases: [
        ...current.bedReleases,
        ...fresh.map((id) => ({
          ...structuredClone(release),
          id: `SYN-BR-${id}`,
          admissionId: `SYN-AD-${id}`,
          state: "discharged",
        })),
      ],
    };
    const result = engine.archiveClosedState(current, now, afterMinutes, withAdmissions);
    current = result.state;
    archivedAdmissions += result.archived.filter((row) => row.collection === "admissions").length;
    peak = Math.max(peak, current.admissions.length);
  }
  const bytes = (/** @type {unknown} */ value) => Buffer.byteLength(JSON.stringify(value), "utf8");
  const perAdmission = bytes(departed) + bytes(referral) + bytes(movement) + bytes({ ...release, state: "discharged" });
  return {
    engine,
    current,
    peak,
    seedAdmissions,
    archivedAdmissions,
    perAdmission,
    seedBytes: bytes(state),
    liveBytes: bytes(current),
  };
}

test("D-332: a year of departures keeps the live board bounded (30 days)", async () => {
  const r = await year(30 * DAY);
  console.log(
    `archive-admissions: ~${r.perAdmission} bytes per departed stay (admission + referral + movement + release); ` +
      `seed board ${r.seedBytes} bytes, after a year of ${PER_DAY}/day ${r.liveBytes} bytes, peak live admissions ${r.peak}`,
  );
  // Seed stays + the last ~30 days of departures (plus a day's slack), never the year's 2,190.
  assert.ok(r.peak <= r.seedAdmissions + PER_DAY * 31, `peak ${r.peak}`);
  assert.ok(r.current.admissions.length <= r.seedAdmissions + PER_DAY * 31);
  assert.ok(r.archivedAdmissions >= PER_DAY * 330);
  // Their referrals, movements and releases left too, so nothing of the year piles up.
  assert.ok(r.current.referrals.filter((row) => row.id.startsWith("SYN-RF-")).length <= PER_DAY * 31);
  assert.ok(r.current.movements.filter((row) => row.id.startsWith("SYN-MV-")).length <= PER_DAY * 31);
  assert.ok(r.current.bedReleases.filter((row) => row.id.startsWith("SYN-BR-")).length <= PER_DAY * 31);
  assert.ok(r.liveBytes < r.seedBytes + r.perAdmission * PER_DAY * 31);
});

test("D-332: under size pressure (7 days) the live board is smaller still", async () => {
  const r = await year(7 * DAY);
  assert.ok(r.current.admissions.length <= r.seedAdmissions + PER_DAY * 8);
});

test("D-332: with admissions off (database before migration 20) none are archived", async () => {
  const r = await year(30 * DAY, false);
  assert.equal(r.archivedAdmissions, 0);
  assert.ok(r.current.admissions.some((row) => row.id.startsWith("SYN-AD-")));
});

test("D-332: a departed stay a live record still names stays live; a present stay is never archived", async () => {
  const engine = await import("./dist/engine.mjs");
  const world = engine.seedWorld(start);
  const now = engine.worldNow(world, start) + 400 * DAY;
  const live = world.state.admissions.filter((row) => row.state !== "departed").map((row) => row.id);
  const { state, archived } = engine.archiveClosedState(world.state, now);
  for (const id of live)
    assert.ok(
      state.admissions.some((row) => row.id === id),
      id,
    );
  assert.ok(archived.some((row) => row.collection === "admissions"));
  assert.ok(archived.every((row) => row.collection !== "admissions" || typeof row.closedAt === "number"));
});

test("D-332: a departed stay named only by an object key (as carerCallbacks does) stays live", async () => {
  const engine = await import("./dist/engine.mjs");
  const world = engine.seedWorld(start);
  const now = engine.worldNow(world, start) + 400 * DAY;
  const first = engine.archiveClosedState(world.state, now);
  const id = /** @type {{ id: string }} */ (first.archived.find((row) => row.collection === "admissions")).id;
  const named = { ...world.state, carerCallbacks: { ...(world.state.carerCallbacks ?? {}), [id]: [] } };
  const second = engine.archiveClosedState(named, now);
  assert.ok(second.state.admissions.some((row) => row.id === id));
  assert.ok(!second.archived.some((row) => row.id === id));
});
