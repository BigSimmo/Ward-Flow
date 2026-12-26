// @ts-check
// D-688 and D-690: the ward details update, and telling an ended role from none. The plan and the
// command line run offline; the saves need an isolated loopback WARD_TEST_DATABASE_URL. Synthetic only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Pool } from "pg";
import * as engine from "./dist/engine.mjs";
import { migrate } from "./migrate.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import {
  APPLY_CONFIRMATION,
  describeWardDetails,
  parseWardDetailsArguments,
  runWardDetails,
} from "./update-ward-details.mjs";

const url = process.env.WARD_TEST_DATABASE_URL;
if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Ward details tests require isolated loopback PostgreSQL");

const start = new Date("2026-10-27T04:00:00Z");
const world = engine.seedWorld(start);
const now = engine.worldNow(world, start);
const current = (state, unitId) =>
  state.admissions.filter((stay) => stay.unitId === unitId && ["pulled", "occupied"].includes(stay.state));
/** The app's own wards with one ward changed, as a new release would carry them. */
const release = (unitId, change) =>
  world.state.units.map((unit) => (unit.id === unitId ? { ...structuredClone(unit), ...change } : unit));
/** @returns {any} */
const plan = (wards, state = world.state) => engine.planWardDetails(state, now, wards);
const addedWard = {
  ...structuredClone(world.state.units[0]),
  id: "rph-adult-new",
  name: "RPH Adult New",
  referenceUnitId: undefined,
  beds: 6,
  lockedBeds: 0,
};
/** A ward with patients, and an open ward, both from the seed. */
const busy = world.state.units.find((unit) => current(world.state, unit.id).length > 0 && unit.lockedBeds === 0);

test("a workspace already up to date needs no change", () => {
  const before = structuredClone(world.state);
  const same = engine.planWardDetails(world.state, now);
  assert.deepEqual(
    { ...same, notUpdated: [] },
    { state: null, changes: [], added: [], removed: [], refusals: [], notUpdated: [] },
  );
  assert.deepEqual(world.state, before);
});

test("a rename and extra beds reach the ward, every record stays, and no new bed is offered", () => {
  const { state, changes, refusals } = plan(release(busy.id, { name: "Renamed ward", beds: busy.beds + 3 }));
  assert.deepEqual(refusals, []);
  assert.deepEqual(changes, [
    { unitId: busy.id, field: "name", from: busy.name, to: "Renamed ward" },
    { unitId: busy.id, field: "beds", from: busy.beds, to: busy.beds + 3 },
  ]);
  const ward = state.units.find((unit) => unit.id === busy.id);
  assert.equal(ward.empty.value, busy.empty.value + 3);
  assert.ok(ward.allocatable.value <= busy.allocatable.value);
  assert.equal(ward.allocatable.confirmedAt, busy.allocatable.confirmedAt);
  assert.equal(ward.allocatable.revision, (busy.allocatable.revision ?? 0) + 1);
  for (const key of Object.keys(world.state)) if (key !== "units") assert.equal(state[key], world.state[key], key);
  // Idempotent: the result compared with the same release has nothing left to do.
  assert.equal(plan(release(busy.id, { name: "Renamed ward", beds: busy.beds + 3 }), state).state, null);
});

test("an added ward starts empty with nothing ready", () => {
  const { state, added, refusals } = plan([...world.state.units, addedWard]);
  assert.deepEqual(refusals, []);
  assert.deepEqual(added, [{ unitId: "rph-adult-new", name: "RPH Adult New", beds: 6, lockedBeds: 0 }]);
  const ward = state.units.at(-1);
  assert.equal(ward.empty.value, 6);
  assert.equal(ward.allocatable.value, 0);
  assert.deepEqual(ward.sexMix, { Female: 0, Male: 0 });
  assert.ok(now - ward.allocatable.confirmedAt > ward.allocatable.staleAfterMinutes, "reads as not up to date");
});

test("a bed or ward with a patient or record is never removed, and one refusal stops everything", () => {
  const few = plan([...release(busy.id, { beds: 1 }), addedWard]);
  assert.equal(few.state, null);
  assert.ok(few.refusals.length > 0);

  // Bed numbers, not only the count: an empty ward's last bed goes, unless someone is in that bed.
  const target = world.state.units.find(
    (unit) => unit.empty.value >= 1 && unit.lockedBeds === 0 && current(world.state, unit.id).length > 0,
  );
  const stay = current(world.state, target.id)[0];
  const inLastBed = {
    ...world.state,
    admissions: world.state.admissions.map((row) => (row === stay ? { ...row, bedNumber: target.beds } : row)),
  };
  const lastBed = plan(release(target.id, { beds: target.beds - 1 }), inLastBed);
  assert.equal(lastBed.state, null);
  assert.ok(lastBed.refusals.some((line) => line.includes(`bed ${target.beds} has a patient`)));
  assert.ok(!JSON.stringify(lastBed.refusals).includes(stay.patientId), "no person is named");

  const closed = {
    ...world.state,
    units: world.state.units.map((unit) =>
      unit.id === target.id ? { ...unit, closedBeds: [{ bedNumber: unit.beds, at: now - 10, by: "ward" }] } : unit,
    ),
  };
  assert.ok(
    plan(release(target.id, { beds: target.beds - 1 }), closed).refusals.some((line) => line.includes("closure")),
  );

  const gone = plan(world.state.units.filter((unit) => unit.id !== busy.id));
  assert.equal(gone.state, null);
  assert.ok(gone.refusals.some((line) => line.includes("records still name this ward")));
});

test("an unused ward or bed may go, and a patient's bed never changes between locked and open", () => {
  const withNew = plan([...world.state.units, addedWard]).state;
  const fewer = plan([...world.state.units, { ...addedWard, beds: 4 }], withNew);
  assert.deepEqual(fewer.refusals, []);
  assert.equal(fewer.state.units.at(-1).empty.value, 4);
  const removed = plan(world.state.units, withNew);
  assert.deepEqual(removed.refusals, []);
  assert.equal(removed.state.units.length, world.state.units.length);

  const locked = plan(release(busy.id, { lockedBeds: busy.beds }));
  assert.equal(locked.state, null);
  assert.ok(locked.refusals.some((line) => line.includes("between locked and open")));
});

test("fields that decide who a ward may take are listed and left alone", () => {
  const { state, changes, notUpdated } = plan(
    release(busy.id, { sexDesignation: "Female only", authorised: !busy.authorised }),
  );
  assert.equal(state, null);
  assert.deepEqual(changes, []);
  assert.deepEqual(
    notUpdated.map(({ field }) => field),
    ["sexDesignation", "authorised"],
  );
});

const ids = { workspace: randomUUID(), actor: randomUUID() };
const named = [`--workspace=${ids.workspace}`, `--actor=${ids.actor}`];
test("the command is a dry run unless every confirmation is typed", async () => {
  assert.equal(parseWardDetailsArguments(named).apply, false);
  const full = [...named, "--apply", "--expected-revision=7", `--confirm=${APPLY_CONFIRMATION}`];
  assert.deepEqual(parseWardDetailsArguments(full), {
    workspaceId: ids.workspace,
    actorId: ids.actor,
    apply: true,
    expectedRevision: 7,
  });
  for (const bad of [
    [],
    [named[0]],
    [...named, "--apply"],
    [...named, "--apply", "--expected-revision=7"],
    [...named, "--apply", "--expected-revision=7", "--confirm=yes"],
    [...named, "--apply", `--confirm=${APPLY_CONFIRMATION}`],
    [...named, `--confirm=${APPLY_CONFIRMATION}`],
    [...named, "--force"],
    [...named, named[0]],
  ])
    assert.throws(() => parseWardDetailsArguments(bad), /Usage/u, bad.join(" "));

  const calls = [];
  const sharedStore = {
    viewer: async (...args) => (calls.push(args), { status: "ok" }),
    updateWardDetails: async (_view, options) => ({ status: 200, body: { applied: options.apply } }),
  };
  const config = { shared: true, workspaceId: ids.workspace, coordinatorIds: [ids.actor] };
  const options = parseWardDetailsArguments(named);
  assert.equal((await runWardDetails(options, { config, sharedStore })).body.applied, false);
  assert.equal(calls[0][1].bootstrap, true);
  await assert.rejects(
    runWardDetails(options, { config: { ...config, workspaceId: randomUUID() }, sharedStore }),
    /not the one/u,
  );
  await assert.rejects(runWardDetails(options, { config: { ...config, shared: false }, sharedStore }), /not switched/u);
  assert.equal(calls.length, 1);
  assert.deepEqual(
    describeWardDetails({
      status: 200,
      body: { applied: false, revision: 3, changes: [{ unitId: "a", field: "beds", from: 1, to: 2 }] },
    }),
    ["Change: a beds: 1 to 2", "Workspace revision: 3", "Dry run. Nothing was saved."],
  );
});

test("real PostgreSQL: dry run, apply, repeat, conflict and refusal", { skip: !url }, async () => {
  const pool = new Pool({ connectionString: url, max: 4 });
  const workspaceId = randomUUID();
  const actor = randomUUID();
  const make = () => createWorkspaceStore(pool, { workspaceId, engine, clock: () => new Date(start) });
  const store = make();
  const running = make();
  const audits = async () =>
    (
      await pool.query(
        "SELECT actor_id, prior_revision::int AS prior, revision::int AS revision, changes FROM ward_flow.audit WHERE workspace_id=$1 AND action='UPDATE_WARD_DETAILS'",
        [workspaceId],
      )
    ).rows;
  try {
    await migrate(pool);
    const view = await store.viewer(actor, { bootstrap: true });
    // It never makes a workspace.
    assert.equal((await store.updateWardDetails(view, { apply: true, expectedRevision: 1 })).status, 404);
    assert.equal((await store.updateWardDetails({ status: "none" })).status, 403);
    const seeded = await running.read(actor);
    assert.equal(seeded.revision, 1);
    const wards = [...release(busy.id, { name: "Renamed ward", beds: busy.beds + 2 }), addedWard];

    const dry = await store.updateWardDetails(view, { wards });
    assert.equal(dry.body.applied, false);
    assert.equal(dry.body.changes.length, 2);
    assert.equal((await running.read(actor)).revision, 1);
    assert.deepEqual(await audits(), []);

    // Someone saves after the dry run: the old plan is refused, not merged.
    const saved = await running.command(actor, randomUUID(), 1, {
      type: "REQUEST_CAPACITY_REFRESH",
      role: "coordinator",
      unitId: busy.id,
    });
    assert.equal(saved.status, 200);
    const stale = await store.updateWardDetails(view, { apply: true, expectedRevision: 1, wards });
    assert.equal(stale.status, 409);
    assert.deepEqual(await audits(), []);

    const before = await running.read(actor);
    const applied = await store.updateWardDetails(view, { apply: true, expectedRevision: 2, wards });
    assert.equal(applied.status, 200);
    assert.deepEqual([applied.body.applied, applied.body.revision], [true, 3]);
    // A backend already running, and one started later, both read the change; every record is kept.
    for (const reader of [running, make()]) {
      const after = await reader.read(actor);
      assert.equal(after.revision, 3);
      assert.equal(after.payload.state.units.find((unit) => unit.id === busy.id).name, "Renamed ward");
      assert.equal(after.payload.state.units.at(-1).id, "rph-adult-new");
      for (const key of ["patients", "admissions", "movements", "referrals", "bedReleases", "refreshRequests"])
        assert.deepEqual(after.payload.state[key], before.payload.state[key], key);
    }
    const [row, ...more] = await audits();
    assert.deepEqual(more, []);
    assert.deepEqual([row.actor_id, row.prior, row.revision, row.changes.changed.length], [actor, 2, 3, 2]);

    // Again, even with the old revision: nothing to do, nothing written.
    const again = await store.updateWardDetails(view, { apply: true, expectedRevision: 2, wards });
    assert.deepEqual([again.status, again.body.applied, again.body.revision], [200, false, 3]);

    // A role in force, or an archived record, keeps an otherwise unused ward.
    const without = wards.filter((unit) => unit.id !== "rph-adult-new");
    const role = randomUUID();
    await pool.query(
      "INSERT INTO ward_flow.memberships(id, workspace_id, actor_id, role, scope, granted_by, granted_at, expires_at) VALUES ($1,$2,$3,'ward',$4,$5,$6,$7)",
      [
        role,
        workspaceId,
        randomUUID(),
        { kind: "ward", unitIds: ["rph-adult-new"] },
        actor,
        start,
        new Date(start.getTime() + 86_400_000),
      ],
    );
    const held = await store.updateWardDetails(view, { apply: true, expectedRevision: 3, wards: without });
    assert.equal(held.status, 422);
    assert.match(held.body.refusals.join(), /holds a role/u);
    await pool.query("UPDATE ward_flow.memberships SET revoked_at=$2, revoked_by=$3 WHERE id=$1", [role, start, actor]);
    await pool.query(
      "INSERT INTO ward_flow.archived_records(workspace_id, world_generation, collection, record_id, closed_at, body, archived_revision, archived_at) VALUES ($1,0,'movements','MV-OLD',1,$2,3,$3)",
      [workspaceId, { id: "MV-OLD", acceptedUnitId: "rph-adult-new" }, start],
    );
    const archived = await store.updateWardDetails(view, { wards: without });
    assert.match(archived.body.refusals.join(), /archived records/u);
    const busyGone = await store.updateWardDetails(view, {
      apply: true,
      expectedRevision: 3,
      wards: wards.filter((unit) => unit.id !== busy.id),
    });
    assert.equal(busyGone.status, 422);
    assert.equal((await running.read(actor)).revision, 3);
    assert.equal((await audits()).length, 1);
  } finally {
    await pool.end();
  }
});

test("real PostgreSQL: a role that ended is told from never having one (D-688)", { skip: !url }, async () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const workspaceId = randomUUID();
  let at = new Date(start);
  const store = createWorkspaceStore(pool, { workspaceId, engine, clock: () => new Date(at) });
  const day = 86_400_000;
  const grant = async (actorId, days, kind = "role") => {
    const id = randomUUID();
    await pool.query(
      "INSERT INTO ward_flow.memberships(id, workspace_id, actor_id, role, scope, kind, granted_by, granted_at, expires_at) VALUES ($1,$2,$3,'ward',$4,$5,$6,$7,$8)",
      [
        id,
        workspaceId,
        actorId,
        { kind: "ward", unitIds: [busy.id] },
        kind,
        randomUUID(),
        start,
        new Date(start.getTime() + days * day),
      ],
    );
    return id;
  };
  try {
    await migrate(pool);
    await store.read(randomUUID());
    const [brandNew, removed, expired, unused, holder] = Array.from({ length: 5 }, () => randomUUID());
    const removedRole = await grant(removed, 300);
    await grant(expired, 1);
    await grant(unused, 360);
    assert.equal(await store.roleEnded(removed), false, "still in force");
    await pool.query("UPDATE ward_flow.memberships SET revoked_at=$2, revoked_by=$3 WHERE id=$1", [
      removedRole,
      start,
      randomUUID(),
    ]);
    assert.equal(await store.roleEnded(removed), true);
    assert.equal(await store.roleEnded(brandNew), false);
    assert.equal(await store.roleEnded(expired), false);
    at = new Date(start.getTime() + 2 * day);
    assert.equal(await store.roleEnded(expired), true);
    assert.equal(await store.roleEnded(unused), false);
    // Not worked as for the set time: `viewer` stops the role, and this agrees.
    at = new Date(start.getTime() + (engine.ACCESS_UNUSED_MINUTES + 1) * 60_000);
    assert.equal((await store.viewer(unused)).status, "none");
    assert.equal(await store.roleEnded(unused), true);
    // One ended and one in force: not ended.
    await grant(holder, 1);
    await grant(holder, 200, "role");
    at = new Date(start.getTime() + 2 * day);
    assert.equal(await store.roleEnded(holder), false);
  } finally {
    await pool.end();
  }
});
