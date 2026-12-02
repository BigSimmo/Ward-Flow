// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createWorkspaceStore } from "./postgres.mjs";
import { LATEST_MIGRATION } from "./migrations.mjs";
import { RECORD_DETAIL_FIELDS, recordDetailOf, withoutRecordDetail } from "./record-detail.mjs";
import { recordViewsStore } from "./workspace-record-views.mjs";

// H-0731 (Josh, 27 Oct 2026): no desk's board carries the detail no list shows; the server sends
// it for one record only with an opening it has logged.

test("a board is sent without the record detail, and the world it came from is unchanged", () => {
  const world = {
    version: 1,
    state: {
      patients: [
        { id: "PT-SYN-1", givenName: "Ada", address: "No. 7, Ashfield", interpreterLanguage: "Greek" },
        { id: "PT-SYN-2", givenName: "Bo" },
      ],
    },
  };
  const sent = withoutRecordDetail(world);
  assert.deepEqual(sent.state.patients, [
    { id: "PT-SYN-1", givenName: "Ada" },
    { id: "PT-SYN-2", givenName: "Bo" },
  ]);
  assert.equal(sent.state.patients[1], world.state.patients[1], "a patient with no detail is shared, not copied");
  assert.equal(world.state.patients[0].address, "No. 7, Ashfield");
  const bare = { state: { patients: [{ id: "PT-SYN-2" }] } };
  assert.equal(withoutRecordDetail(bare), bare);
});

test("the detail of one patient names only the detail fields it holds", () => {
  assert.deepEqual(recordDetailOf({ id: "PT-SYN-1", address: "No. 7", givenName: "Ada" }), { address: "No. 7" });
  assert.deepEqual(recordDetailOf(undefined), {});
  // The app refuses a detail with a field over 500 characters, so the server leaves that field out.
  assert.deepEqual(recordDetailOf({ address: "x".repeat(501), interpreterLanguage: "Greek" }), {
    interpreterLanguage: "Greek",
  });
  assert.deepEqual(
    [...RECORD_DETAIL_FIELDS],
    [
      "address",
      "interpreterLanguage",
      "mobilePhone",
      "otherPhone",
      "email",
      "postcode",
      "nextOfKinName",
      "nextOfKinRelationship",
      "nextOfKinPhone",
      "supportPersonRole",
      "supportPersonName",
      "supportPersonPhone",
      "medicareNumber",
      "medicareReference",
      "medicareExpiry",
      "dvaFileNumber",
      "healthFund",
      "concessionCard",
      "gpPhone",
      "countryOfBirth",
      "interpreterRequired",
      "maritalStatus",
      "advanceHealthDirective",
      "enduringGuardian",
    ],
  );
});

const url = process.env.WARD_TEST_DATABASE_URL;
if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Database tests require an isolated loopback PostgreSQL server");

/**
 * In-memory `ward_flow.record_access` harness enforcing migration 011's NOT NULL / length check
 * so `logView` canonicalization, deduplication, and detail-withholding rules run offline too.
 */
function createInMemoryRecordViewsHarness(world, engine, initialAt = new Date("2026-10-20T10:00:00Z")) {
  const workspaceId = randomUUID();
  let now = new Date(initialAt);
  /** @type {Array<{ workspace_id: string, actor_id: string, membership_id: string | null, actor_role: string, actor_scope: unknown, patient_id: string, surface: string, viewed_at: Date }>} */
  const rows = [];
  const query = async (sql, params = []) => {
    if (sql.startsWith("INSERT INTO ward_flow.record_access")) {
      const [wsId, actorId, membershipId, role, scope, patientId, surface, viewedAt, repeatSince, limit] = params;
      if (typeof patientId !== "string" || patientId.length < 1 || patientId.length > 100)
        throw new Error(
          `null or invalid value in column "patient_id" violates not-null/check constraint: ${patientId}`,
        );
      const repeated = rows.some(
        (r) =>
          r.workspace_id === wsId &&
          r.actor_id === actorId &&
          r.membership_id === membershipId &&
          r.patient_id === patientId &&
          r.surface === surface &&
          r.viewed_at > repeatSince,
      );
      const count = rows.filter(
        (r) => r.workspace_id === wsId && r.actor_id === actorId && r.viewed_at > repeatSince,
      ).length;
      if (repeated || count >= limit) return { rowCount: 0, rows: [] };
      rows.push({
        workspace_id: wsId,
        actor_id: actorId,
        membership_id: membershipId,
        actor_role: role,
        actor_scope: scope,
        patient_id: patientId,
        surface,
        viewed_at: new Date(viewedAt),
      });
      return { rowCount: 1, rows: [] };
    }
    if (sql.includes("AS repeated") && sql.includes("AS limited")) {
      const hasPatientFilter = sql.includes("AND patient_id=$3");
      if (hasPatientFilter) {
        const [wsId, actorId, patientId, surface, since, limit, membershipId] = params;
        const repeated = rows.some(
          (r) =>
            r.workspace_id === wsId &&
            r.actor_id === actorId &&
            r.membership_id === membershipId &&
            r.patient_id === patientId &&
            r.surface === surface &&
            r.viewed_at > since,
        );
        const limited =
          rows.filter((r) => r.workspace_id === wsId && r.actor_id === actorId && r.viewed_at > since).length >= limit;
        return { rows: [{ repeated, limited }] };
      }
      const [wsId, actorId, surface, since, limit, membershipId] = params;
      const repeated = rows.some(
        (r) =>
          r.workspace_id === wsId &&
          r.actor_id === actorId &&
          r.membership_id === membershipId &&
          r.surface === surface &&
          r.viewed_at > since,
      );
      const limited =
        rows.filter((r) => r.workspace_id === wsId && r.actor_id === actorId && r.viewed_at > since).length >= limit;
      return { rows: [{ repeated, limited }] };
    }
    if (sql.startsWith("SELECT 1 FROM ward_flow.record_access")) {
      const [wsId, actorId, patientId, surface, since, membershipId] = params;
      const found = rows.some(
        (r) =>
          r.workspace_id === wsId &&
          r.actor_id === actorId &&
          r.membership_id === membershipId &&
          r.patient_id === patientId &&
          r.surface === surface &&
          r.viewed_at > since,
      );
      return { rows: found ? [{ "?column?": 1 }] : [] };
    }
    throw new Error(`Unexpected query in recordViews harness: ${sql}`);
  };
  const client = { query };
  const store = recordViewsStore({
    pool: client,
    workspaceId,
    engine,
    clock: () => new Date(now),
    forgetVersionOnMissing: () => {},
    transaction: async (run) => run(client, new Date(now)),
    read: async () => ({ payload: world }),
    readWorld: async () => ({ payload: world }),
    currentRecordRead: async (view, send) => send(client, new Date(now), view, { payload: world }),
    recordsInPlace: async () => null,
  });
  return { workspaceId, rows, store, setNow: (next) => (now = new Date(next)) };
}

test("H6: movement logView stores canonical PT-* ID, deduplicates repeats, keeps WF-* off patient surface, and handles unidentified movements", async () => {
  const engine = await import("./dist/engine.mjs");
  const at = new Date("2026-10-20T10:00:00Z");
  const baseWorld = engine.seedWorld(at);
  const identifiedMovement = baseWorld.state.movements.find(
    (movement) =>
      typeof movement.patientId === "string" &&
      baseWorld.state.patients.some(
        (patient) => patient.id === movement.patientId && typeof patient.address === "string",
      ),
  );
  assert.ok(identifiedMovement, "seeded workspace includes an identified movement whose patient has detail");
  const unidentifiedId = "WF-SYN-UNIDENTIFIED-H6";
  const unidentifiedBase = { ...identifiedMovement };
  delete unidentifiedBase.patientId;
  delete unidentifiedBase.referralId;
  const world = {
    ...baseWorld,
    state: {
      ...baseWorld.state,
      movements: [
        ...baseWorld.state.movements,
        {
          ...unidentifiedBase,
          id: unidentifiedId,
        },
      ],
    },
  };
  assert.equal(engine.validWorld(world), true, "test world with unidentified movement stays valid");
  const harness = createInMemoryRecordViewsHarness(world, engine, at);
  const view = {
    version: LATEST_MIGRATION,
    actorId: randomUUID(),
    membershipId: null,
    access: { role: "coordinator", scope: { kind: "statewide" } },
    grants: [],
  };

  // Opening a movement by WF-* stores the canonical PT-* patient ID in record_access.
  const first = await harness.store.logView(view, identifiedMovement.id, "movement");
  assert.equal(first.status, 200);
  assert.equal(first.body.logged, true);
  assert.equal(first.body.opened, identifiedMovement.patientId);
  assert.equal(typeof first.body.detail?.address, "string");
  assert.equal(harness.rows.length, 1);
  assert.equal(harness.rows[0].patient_id, identifiedMovement.patientId);
  assert.equal(harness.rows[0].surface, "movement");

  // Re-opening by WF-* or by canonical PT-* on the movement surface deduplicates against the stored PT-* row.
  const repeatByMovement = await harness.store.logView(view, identifiedMovement.id, "movement");
  assert.equal(repeatByMovement.status, 200);
  assert.equal(repeatByMovement.body.logged, false);
  assert.equal(repeatByMovement.body.opened, identifiedMovement.patientId);
  assert.deepEqual(repeatByMovement.body.detail, first.body.detail);

  const repeatByPatient = await harness.store.logView(view, identifiedMovement.patientId, "movement");
  assert.equal(repeatByPatient.status, 200);
  assert.equal(repeatByPatient.body.logged, false);
  assert.equal(repeatByPatient.body.opened, identifiedMovement.patientId);
  assert.equal(harness.rows.length, 1);

  // Even when the actor is at the 60/min rate limit, repeating an already-logged WF-* movement still recognises the canonical PT-* repeat.
  for (let i = 0; i < 59; i++) {
    harness.rows.push({
      workspace_id: harness.workspaceId,
      actor_id: view.actorId,
      membership_id: null,
      actor_role: "coordinator",
      actor_scope: view.access.scope,
      patient_id: `PT-SYN-RATE-${i}`,
      surface: "patient",
      viewed_at: at,
    });
  }
  const limitedRepeat = await harness.store.logView(view, identifiedMovement.id, "movement");
  assert.equal(limitedRepeat.status, 200);
  assert.equal(limitedRepeat.body.logged, false);
  assert.equal(limitedRepeat.body.opened, identifiedMovement.patientId);
  assert.deepEqual(limitedRepeat.body.detail, first.body.detail);

  // WF-* remains rejected on the patient surface (use a non-rate-limited actor so pre-check does not short-circuit).
  const freshView = { ...view, actorId: randomUUID() };
  const wrongSurface = await harness.store.logView(freshView, identifiedMovement.id, "patient");
  assert.equal(wrongSurface.status, 404);
  assert.equal(Object.hasOwn(wrongSurface.body, "detail"), false);

  // Unidentified movements (patientId === undefined) fall back to the movement ID without writing null/undefined.
  const unidentified = await harness.store.logView(freshView, unidentifiedId, "movement");
  assert.equal(unidentified.status, 200);
  assert.deepEqual(unidentified.body, { logged: true });
  const unidentifiedRows = harness.rows.filter((r) => r.actor_id === freshView.actorId);
  assert.equal(unidentifiedRows.length, 1);
  assert.equal(unidentifiedRows[0].patient_id, unidentifiedId);
  assert.equal(unidentifiedRows[0].surface, "movement");
});

test("H7: logView withholds all 24 record detail fields for datesOnlyAdmission-only catchment views while permitting full-access, concurrent-referral/admission, and break-glass views", async () => {
  const engine = await import("./dist/engine.mjs");
  assert.equal(typeof engine.hasFullPatientAccess, "function", "engine re-exports hasFullPatientAccess");
  const at = new Date("2026-10-20T10:00:00Z");
  const baseWorld = engine.seedWorld(at);
  const teamName = "Midland Community Mental Health";
  const communityAccess = engine.parseAccess("community", { kind: "team", teamName });
  assert.ok(communityAccess, "community team access parses");

  // Pick a seeded admitted patient who has no referral/movement involving this community team.
  const seededScope = engine.scopeWorld(baseWorld, communityAccess, at).state;
  const alreadyVisible = new Set([
    ...seededScope.referrals.map((r) => r.patientId),
    ...seededScope.movements.map((m) => m.patientId),
  ]);
  const targetAdmission = baseWorld.state.admissions.find(
    (admission) =>
      typeof admission.patientId === "string" &&
      !alreadyVisible.has(admission.patientId) &&
      baseWorld.state.patients.some((patient) => patient.id === admission.patientId),
  );
  assert.ok(
    targetAdmission && typeof targetAdmission.patientId === "string",
    "seeded workspace has an admitted patient outside the community team",
  );
  const targetPatientId = targetAdmission.patientId;

  // Populate all 24 RECORD_DETAIL_FIELDS on the target patient and mark them as a catchment client only.
  const allDetailFields = Object.fromEntries(RECORD_DETAIL_FIELDS.map((field) => [field, `syn-${field}`]));
  const catchmentWorld = {
    ...baseWorld,
    state: {
      ...baseWorld.state,
      patients: baseWorld.state.patients.map((patient) =>
        patient.id === targetPatientId ? { ...patient, ...allDetailFields, catchmentCommunityTeam: teamName } : patient,
      ),
    },
  };
  assert.equal(engine.validWorld(catchmentWorld), true, "catchment-only test world is valid");

  // Confirm the patient is visible to the community desk via datesOnlyAdmission alone.
  const scopedCheck = engine.scopeWorldForRecordAccess(catchmentWorld, communityAccess, at, []);
  assert.equal(
    scopedCheck.state.patients.some((patient) => patient.id === targetPatientId),
    true,
    "datesOnlyAdmission patient stays in state.patients for WardRecordViewLog",
  );
  assert.equal(scopedCheck.hasFullPatientAccess(targetPatientId), false);

  const harness = createInMemoryRecordViewsHarness(catchmentWorld, engine, at);
  const communityView = {
    version: LATEST_MIGRATION,
    actorId: randomUUID(),
    membershipId: null,
    access: communityAccess,
    grants: [],
  };

  // 1. Catchment datesOnlyAdmission-only: returns 200 { logged: true, opened } (NEVER 404) and withholds all 24 detail fields.
  const datesOnlyFirst = await harness.store.logView(communityView, targetPatientId, "patient");
  assert.equal(datesOnlyFirst.status, 200);
  assert.deepEqual(datesOnlyFirst.body, { logged: true, opened: targetPatientId });
  assert.equal(Object.hasOwn(datesOnlyFirst.body, "detail"), false);
  assert.equal(Object.hasOwn(datesOnlyFirst.body, "generation"), false);
  assert.equal(harness.rows.length, 1);
  assert.equal(harness.rows[0].patient_id, targetPatientId);

  // Repeat within the minute still returns 200 { logged: false, opened } without leaking detail.
  const datesOnlyRepeat = await harness.store.logView(communityView, targetPatientId, "patient");
  assert.equal(datesOnlyRepeat.status, 200);
  assert.deepEqual(datesOnlyRepeat.body, { logged: false, opened: targetPatientId });
  assert.equal(Object.hasOwn(datesOnlyRepeat.body, "detail"), false);

  // 2. Expired break-glass grant still withholds detail.
  const expiredGrantView = {
    ...communityView,
    actorId: randomUUID(),
    grants: [{ patientId: targetPatientId, until: new Date(at.getTime() - 1_000) }],
  };
  const expiredAnswer = await harness.store.logView(expiredGrantView, targetPatientId, "patient");
  assert.equal(expiredAnswer.status, 200);
  assert.deepEqual(expiredAnswer.body, { logged: true, opened: targetPatientId });
  assert.equal(Object.hasOwn(expiredAnswer.body, "detail"), false);

  // 3. Active break-glass grant on that same catchment patient unlocks all 24 detail fields.
  const breakGlassView = {
    ...communityView,
    actorId: randomUUID(),
    grants: [{ patientId: targetPatientId, until: new Date(at.getTime() + 15 * 60_000) }],
  };
  const breakGlassAnswer = await harness.store.logView(breakGlassView, targetPatientId, "patient");
  assert.equal(breakGlassAnswer.status, 200);
  assert.equal(breakGlassAnswer.body.logged, true);
  assert.equal(breakGlassAnswer.body.opened, targetPatientId);
  assert.deepEqual(breakGlassAnswer.body.detail, allDetailFields);
  assert.equal(breakGlassAnswer.body.generation, catchmentWorld.state.worldGeneration);

  // 4. Full-access desk (ward desk owning the admission's unit) receives all 24 detail fields.
  const wardAccess = engine.parseAccess("ward", { kind: "ward", unitIds: [targetAdmission.unitId] });
  assert.ok(wardAccess);
  const wardView = {
    version: LATEST_MIGRATION,
    actorId: randomUUID(),
    membershipId: null,
    access: wardAccess,
    grants: [],
  };
  const wardAnswer = await harness.store.logView(wardView, targetPatientId, "patient");
  assert.equal(wardAnswer.status, 200);
  assert.equal(wardAnswer.body.logged, true);
  assert.equal(wardAnswer.body.opened, targetPatientId);
  assert.deepEqual(wardAnswer.body.detail, allDetailFields);

  // 5. Concurrent datesOnlyAdmission + visible referral to the community team is NOT blocked.
  const templateReferral =
    baseWorld.state.referrals.find((r) => r.destinations.some((d) => d.destination.kind === "community_team")) ??
    baseWorld.state.referrals[0];
  assert.ok(templateReferral, "seeded workspace has a template referral");
  const concurrentReferralWorld = {
    ...catchmentWorld,
    state: {
      ...catchmentWorld.state,
      referrals: [
        ...catchmentWorld.state.referrals,
        {
          ...templateReferral,
          id: "RF-SYN-H7-CONCURRENT",
          patientId: targetPatientId,
          destinations: [
            {
              destination: { kind: "community_team", teamName },
              state: "queued",
              referredAt: templateReferral.raisedAt,
            },
          ],
        },
      ],
    },
  };
  assert.equal(engine.validWorld(concurrentReferralWorld), true, "concurrent referral test world is valid");
  const concurrentHarness = createInMemoryRecordViewsHarness(concurrentReferralWorld, engine, at);
  const concurrentAnswer = await concurrentHarness.store.logView(
    { ...communityView, actorId: randomUUID() },
    targetPatientId,
    "patient",
  );
  assert.equal(concurrentAnswer.status, 200);
  assert.equal(concurrentAnswer.body.logged, true);
  assert.equal(concurrentAnswer.body.opened, targetPatientId);
  assert.deepEqual(concurrentAnswer.body.detail, allDetailFields);

  // 6. Direct helper check: concurrent datesOnlyAdmission + full admission (with no movement or referral) still grants full access.
  assert.equal(
    engine.hasFullPatientAccess(
      {
        patients: [{ id: targetPatientId }],
        movements: [],
        referrals: [],
        admissions: [
          { id: "ADM-DATES-ONLY", patientId: targetPatientId },
          { id: "ADM-FULL", patientId: targetPatientId },
        ],
        datesOnlyAdmissionIds: new Set(["ADM-DATES-ONLY"]),
        breakGlassPatientIds: new Set(),
      },
      targetPatientId,
    ),
    true,
  );
  assert.equal(
    engine.hasFullPatientAccess(
      {
        patients: [{ id: targetPatientId }],
        movements: [],
        referrals: [],
        admissions: [{ id: "ADM-DATES-ONLY", patientId: targetPatientId }],
        datesOnlyAdmissionIds: new Set(["ADM-DATES-ONLY"]),
        breakGlassPatientIds: new Set(),
      },
      targetPatientId,
    ),
    false,
  );
});

test("real PostgreSQL: the detail is sent only with a logged record opening", { skip: !url }, async (t) => {
  const engine = await import("./dist/engine.mjs");
  const pool = new Pool({ connectionString: url, max: 4 });
  const workspaceId = randomUUID();
  const at = new Date("2026-10-20T10:00:00Z");
  const store = createWorkspaceStore(pool, { workspaceId, engine, clock: () => new Date(at) });
  const view = {
    version: LATEST_MIGRATION,
    actorId: randomUUID(),
    membershipId: null,
    access: { role: "coordinator", scope: { kind: "statewide" } },
    grants: [],
  };
  try {
    await migrate(pool);
    await store.ready();
    const board = await store.read(view.actorId, view);
    const patients = board.payload.state.patients;
    /** @type {{ id: string, detail: Record<string, string> } | undefined} */
    let stored;
    for (const field of RECORD_DETAIL_FIELDS)
      assert.ok(
        patients.every((patient) => !(field in patient)),
        `no patient on the board carries ${field}`,
      );
    await t.test("an opening is logged and sends that patient's detail", async () => {
      for (const patient of patients) {
        const answer = await store.logView(view, patient.id, "patient");
        assert.equal(answer.status, 200);
        assert.equal(answer.body.logged, true);
        assert.equal(answer.body.opened, patient.id);
        if (typeof answer.body.detail.address !== "string") continue;
        stored = { id: patient.id, detail: answer.body.detail };
        break;
      }
      assert.ok(stored, "the seeded workspace records an address");
    });
    await t.test("a repeat within the minute is not logged again but still sends it", async () => {
      if (!stored) return;
      const answer = await store.logView(view, stored.id, "patient");
      assert.equal(answer.body.logged, false);
      assert.deepEqual(answer.body.detail, stored.detail);
    });
    await t.test("a movement page sends its patient's detail and records the canonical PT-* patient ID", async () => {
      const movement =
        board.payload.state.movements.find((candidate) => candidate.patientId === stored?.id) ??
        board.payload.state.movements.find((candidate) => typeof candidate.patientId === "string");
      assert.ok(movement && typeof movement.patientId === "string", "the seeded workspace has an identified movement");
      const answer = await store.logView(view, movement.id, "movement");
      assert.equal(answer.status, 200);
      assert.equal(answer.body.logged, true);
      assert.equal(answer.body.opened, movement.patientId);
      if (movement.patientId === stored?.id) assert.deepEqual(answer.body.detail, stored?.detail);
      const { rows } = await pool.query(
        "SELECT patient_id, surface FROM ward_flow.record_access WHERE workspace_id=$1 AND actor_id=$2 AND surface='movement'",
        [workspaceId, view.actorId],
      );
      assert.deepEqual(rows, [{ patient_id: movement.patientId, surface: "movement" }]);
      const repeat = await store.logView(view, movement.patientId, "movement");
      assert.equal(repeat.status, 200);
      assert.equal(repeat.body.logged, false);
      assert.equal(repeat.body.opened, movement.patientId);
      const wrongSurface = await store.logView(view, movement.id, "patient");
      assert.equal(wrongSurface.status, 404);
    });
    await t.test("an account at its limit is sent nothing for a new record", async () => {
      view.actorId = randomUUID();
      await pool.query(
        "INSERT INTO ward_flow.record_access(workspace_id, actor_id, actor_role, actor_scope, patient_id, surface, viewed_at) SELECT $1,$2,'coordinator',$3,'PT-SYN-LIMIT-' || n,'patient',$4 FROM generate_series(1,60) AS n",
        [workspaceId, view.actorId, view.access.scope, at],
      );
      const answer = await store.logView(view, patients[0].id, "patient");
      assert.deepEqual(answer.body, { logged: false });
    });
  } finally {
    await pool.end();
  }
});
