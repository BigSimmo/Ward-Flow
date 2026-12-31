import { previousShiftStartInstant } from "@/components/ward-management/shift-first-look";
import { hashAccountId } from "@/components/ward-management/ward-account-hash";
import { describe, expect, it } from "vitest";

import {
  changesSinceInstant,
  changesSinceLastLook,
  scopedChangesSinceLastLook,
  scopeLastLookWorld,
  hasAnyChange,
  parseLastLookSnapshot,
  takeLastLookSnapshot,
  type LastLookWorld,
} from "@/components/ward-management/coordinator/since-last-look";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
const NOW = NOW_ANCHOR;

function seededWorld(): LastLookWorld {
  const state = seedWardFlowState();
  return {
    scenario: state.scenario,
    referrals: state.referrals,
    movements: state.movements,
    units: state.units,
    bedReleases: state.bedReleases,
    admissions: state.admissions,
  };
}

describe("what changed since you last looked", () => {
  it("reports nothing when the world is unchanged", () => {
    const world = seededWorld();
    const before = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    const after = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    const changes = changesSinceLastLook(before, after, world);
    expect(changes).toBeDefined();
    expect(hasAnyChange(changes!)).toBe(false);
    expect(changes!.since).toBe(NOW);
  });

  it("has nothing to compare on a first look or after a scenario switch", () => {
    const world = seededWorld();
    const now = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(changesSinceLastLook(undefined, now, world)).toBeUndefined();
    expect(changesSinceLastLook({ ...now, scenario: "other" }, now, world)).toBeUndefined();
  });

  it("lists a new referral, a newly ready bed and a new escalation", () => {
    const world = seededWorld();
    const before = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);

    const unit = world.units[0]!;
    const escalated = world.movements.find((movement) => isOpen(movement) && !movement.escalation)!;
    const later: LastLookWorld = {
      ...world,
      referrals: [...world.referrals, { ...world.referrals[0]!, id: "RF-NEW" }],
      units: world.units.map((candidate) =>
        candidate.id === unit.id
          ? {
              ...candidate,
              beds: candidate.beds + 1,
              empty: { ...candidate.empty, value: candidate.empty.value + 1 },
              allocatable: {
                ...candidate.allocatable,
                value: Math.min(candidate.allocatable.value, candidate.empty.value) + 1,
              },
            }
          : candidate,
      ),
      movements: world.movements.map((movement) =>
        movement.id === escalated.id
          ? { ...movement, escalation: { at: NOW + 30, triedUnitIds: [], contact: "" } }
          : movement,
      ),
    };
    const after = takeLastLookSnapshot(later, NOW + 30, DEFAULT_DUE_SOON_THRESHOLDS);
    const changes = changesSinceLastLook(before, after, later)!;

    expect(changes.newReferralIds).toEqual(["RF-NEW"]);
    expect(changes.bedsFreed).toEqual([{ unitId: unit.id, unitName: unit.name, count: 1 }]);
    expect(changes.newEscalationIds).toEqual([escalated.id]);
    expect(hasAnyChange(changes)).toBe(true);
  });

  it("counts a delay as new when a movement enters a delay group it was not in", () => {
    const world = seededWorld();
    const after = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    const [firstKey] = after.delayKeys;
    expect(firstKey).toBeDefined();
    const before = { ...after, delayKeys: after.delayKeys.filter((key) => key !== firstKey) };
    const changes = changesSinceLastLook(before, after, world)!;
    expect(changes.newDelays).toHaveLength(1);
    expect(changes.newDelays[0]!.movementId).toBe(firstKey!.slice(0, firstKey!.lastIndexOf(":")));
    expect(changes.newDelays[0]!.title).not.toBe("Delayed");
  });

  it("does not report fewer ready beds as beds freed", () => {
    const world = seededWorld();
    const after = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    const unitId = Object.keys(after.readyByUnit)[0]!;
    const before = { ...after, readyByUnit: { ...after.readyByUnit, [unitId]: after.readyByUnit[unitId]! + 2 } };
    expect(changesSinceLastLook(before, after, world)!.bedsFreed).toEqual([]);
  });

  it("stores ids, counts and one instant only, and rejects anything malformed", () => {
    const snapshot = takeLastLookSnapshot(seededWorld(), NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(Object.keys(snapshot).sort()).toEqual(
      [
        "acceptanceWithdrawnByMovement",
        "at",
        "delayKeys",
        "dischargeMovesByAdmission",
        "escalatedMovementIds",
        "movementIds",
        "readyBasis",
        "readyByUnit",
        "referralIds",
        "scenario",
        "version",
        "worldGeneration",
        "viewer",
      ].sort(),
    );
    expect(parseLastLookSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
    expect(parseLastLookSnapshot(null)).toBeUndefined();
    expect(parseLastLookSnapshot("not json")).toBeUndefined();
    expect(parseLastLookSnapshot(JSON.stringify({ ...snapshot, version: 1 }))).toBeUndefined();
    expect(parseLastLookSnapshot(JSON.stringify({ ...snapshot, referralIds: [1] }))).toBeUndefined();
    // A stored time that JSON overflows to Infinity would render as NaN:NaN.
    expect(
      parseLastLookSnapshot(JSON.stringify({ ...snapshot, at: 0 }).replace('"at":0', '"at":1e400')),
    ).toBeUndefined();
    // Malformed stored ready counts must not surface as fractional, negative or infinite beds freed.
    for (const bad of [-1, 1.5, "1e400"]) {
      const raw = JSON.stringify({ ...snapshot, readyByUnit: { u1: 0 } }).replace('"u1":0', `"u1":${bad}`);
      expect(parseLastLookSnapshot(raw), `ready count ${bad}`).toBeUndefined();
    }
    // An array (even an empty one) is not a map of ready counts by unit.
    expect(parseLastLookSnapshot(JSON.stringify({ ...snapshot, readyByUnit: [] }))).toBeUndefined();
    // Closing-the-loop (package E): the two new maps are counts by record id too.
    expect(Object.values(snapshot.acceptanceWithdrawnByMovement!).every(Number.isSafeInteger)).toBe(true);
    expect(
      parseLastLookSnapshot(JSON.stringify({ ...snapshot, dischargeMovesByAdmission: { a: -1 } })),
    ).toBeUndefined();
    expect(parseLastLookSnapshot(JSON.stringify({ ...snapshot, acceptanceWithdrawnByMovement: [] }))).toBeUndefined();
  });
});

describe("closing-the-loop additions: acceptance withdrawn and discharge date moved", () => {
  it("reports an acceptance withdrawn and a discharge date moved since the last look, by record", () => {
    const world = seededWorld();
    const before = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    const movement = world.movements.find((m) => isOpen(m) && m.unwinds.length === 0)!;
    const admission = world.admissions!.find((a) => a.state !== "departed")!;
    const unit = world.units.find((u) => u.id === admission.unitId)!;
    const later: LastLookWorld = {
      ...world,
      movements: world.movements.map((m) =>
        m.id === movement.id
          ? {
              ...m,
              unwinds: [
                {
                  at: NOW + 10,
                  kind: "acceptance_withdrawn",
                  by: "coordinator",
                  reason: "the_bed_was_lost",
                  unitId: unit.id,
                },
              ],
            }
          : m,
      ),
      admissions: world.admissions!.map((a) =>
        a.id === admission.id
          ? { ...a, dischargeDateMoves: a.dischargeDateMoves + 1, dischargeDateSetAt: NOW + 12 }
          : a,
      ),
    };
    const after = takeLastLookSnapshot(later, NOW + 30, DEFAULT_DUE_SOON_THRESHOLDS);
    const changes = changesSinceLastLook(before, after, later)!;
    expect(changes.acceptanceWithdrawn).toEqual([{ movementId: movement.id, unitId: unit.id, unitName: unit.name }]);
    expect(changes.dischargeDatesMoved).toEqual([{ admissionId: admission.id, unitId: unit.id, unitName: unit.name }]);
    expect(hasAnyChange(changes)).toBe(true);
    // Nothing new when compared with itself; the fields are absent rather than empty.
    const same = changesSinceLastLook(after, after, later)!;
    expect(same.acceptanceWithdrawn).toBeUndefined();
    expect(same.dischargeDatesMoved).toBeUndefined();
  });

  it("an older picture without the maps reports neither", () => {
    const world = seededWorld();
    const {
      acceptanceWithdrawnByMovement: _a,
      dischargeMovesByAdmission: _d,
      ...old
    } = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    void _a;
    void _d;
    const changes = changesSinceLastLook(
      old,
      takeLastLookSnapshot(world, NOW + 5, DEFAULT_DUE_SOON_THRESHOLDS),
      world,
    )!;
    expect(changes.acceptanceWithdrawn).toBeUndefined();
    expect(changes.dischargeDatesMoved).toBeUndefined();
  });

  it("before any look, reads recorded times in the shift; the seeded demo shows a moved discharge date", () => {
    // The seed carries no withdrawn acceptance (the fixture keeps every movement's unwinds empty).
    const world = seededWorld();
    const changes = changesSinceInstant(world, NOW - 4 * 60, NOW);
    expect(changes.acceptanceWithdrawn).toBeUndefined();
    expect(changes.dischargeDatesMoved?.length ?? 0).toBeGreaterThan(0);
    for (const row of changes.dischargeDatesMoved ?? []) {
      const admission = world.admissions!.find((a) => a.id === row.admissionId)!;
      expect(admission.dischargeDateMoves).toBeGreaterThan(0);
    }
  });
});

describe("last-look world and account fences", () => {
  it("keeps only a hash of the account in the stored picture", () => {
    const world = { ...seededWorld(), worldGeneration: 1, userId: "synthetic-account-look" };
    const snapshot = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(JSON.stringify(snapshot)).not.toContain("synthetic-account-look");
    expect(snapshot.viewer).toBe(hashAccountId("synthetic-account-look"));
    expect(hashAccountId("synthetic-account-look")).toMatch(/^[0-9a-f]{8}$/u);
    expect(hashAccountId("synthetic-account-look")).not.toBe(hashAccountId("synthetic-account-other"));
  });

  it.each([
    { worldGeneration: 2, userId: "account-one", at: NOW },
    { worldGeneration: 1, userId: "account-two", at: NOW },
    { worldGeneration: 1, userId: "account-one", at: NOW - 1 },
  ])("starts fresh after generation, account or clock changes: %j", (next) => {
    const world = { ...seededWorld(), worldGeneration: 1, userId: "account-one" };
    const before = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS);
    const after = takeLastLookSnapshot({ ...world, ...next }, next.at, DEFAULT_DUE_SOON_THRESHOLDS);
    expect(changesSinceLastLook(before, after, world)).toBeUndefined();
  });
});

describe("scoped fifteen-minute deltas", () => {
  it("isolates an incoming ED arm while the sender ED still sees downstream decisions", () => {
    const seed = seededWorld();
    const referral = {
      ...seed.referrals[0]!,
      raisedAt: NOW - 10,
      destinations: [
        {
          destination: { kind: "emergency_department" as const, edId: "rph-ed", purpose: "bed" as const },
          state: "queued" as const,
        },
        {
          destination: { kind: "emergency_department" as const, edId: "fsh-ed", purpose: "bed" as const },
          state: "queued" as const,
        },
      ],
    };
    for (const sender of [false, true]) {
      const world = {
        ...seed,
        referrals: [referral],
        movements: sender ? [{ ...seed.movements[0]!, originEdId: "rph-ed", referralId: referral.id }] : [],
      };
      const before = takeLastLookSnapshot(
        scopeLastLookWorld(world, "ed:rph-ed"),
        NOW - 2,
        DEFAULT_DUE_SOON_THRESHOLDS,
        "ed:rph-ed",
      );
      const changed = {
        ...world,
        referrals: [
          {
            ...referral,
            destinations: [
              referral.destinations[0]!,
              { ...referral.destinations[1]!, state: "declined" as const, decidedAt: NOW },
            ],
          },
        ],
      };
      const after = takeLastLookSnapshot(
        scopeLastLookWorld(changed, "ed:rph-ed"),
        NOW,
        DEFAULT_DUE_SOON_THRESHOLDS,
        "ed:rph-ed",
      );
      expect(scopedChangesSinceLastLook(before, after).updates?.filter((r) => r.kind === "referral")).toHaveLength(
        sender ? 1 : 0,
      );
    }
  });
  it("detects status changes on existing movement IDs and isolates units", () => {
    const world = seededWorld();
    const movement = world.movements[0]!;
    const unitId = world.units[0]!.id;
    const beforeWorld = {
      ...world,
      movements: [{ ...movement, acceptedUnitId: unitId, stage: "accepted_awaiting_bed" as const }],
    };
    const scoped = scopeLastLookWorld(beforeWorld, `ward:${unitId}`);
    const before = takeLastLookSnapshot(scoped, NOW - 5, DEFAULT_DUE_SOON_THRESHOLDS, `ward:${unitId}`);
    const later = {
      ...scoped,
      movements: [
        {
          ...scoped.movements[0]!,
          stage: "arrived" as const,
          closure: { at: NOW, outcome: "arrived" as const, reason: "" },
        },
      ],
    };
    const after = takeLastLookSnapshot(later, NOW, DEFAULT_DUE_SOON_THRESHOLDS, `ward:${unitId}`);
    expect(scopedChangesSinceLastLook(before, after).updates).toEqual([{ kind: "movement", id: movement.id }]);
    expect(scopeLastLookWorld(beforeWorld, "ward:unrelated").movements).toEqual([]);
  });

  it("counts from the real last look, not the last 15 minutes, across a day rollover (D-687)", () => {
    const world = scopeLastLookWorld(seededWorld(), "ed:unrelated");
    for (const minutesAgo of [16, 60, 26 * 60]) {
      const before = takeLastLookSnapshot(world, NOW - minutesAgo, DEFAULT_DUE_SOON_THRESHOLDS, "ed:unrelated");
      const after = {
        ...before,
        at: NOW,
        records: [{ kind: "movement" as const, id: "WF-SYNTHETIC", values: [1], at: NOW - minutesAgo + 1 }],
      };
      expect(scopedChangesSinceLastLook(before, after)).toMatchObject({
        since: NOW - minutesAgo,
        basis: "look",
        updates: [{ kind: "movement", id: "WF-SYNTHETIC" }],
      });
      // Seen once, it is not counted again.
      expect(scopedChangesSinceLastLook(after, { ...after, at: NOW + 60 }).updates).toEqual([]);
    }
  });

  it("before any look, counts recorded times from the previous shift's start, as Home does (D-687)", () => {
    const world = scopeLastLookWorld(seededWorld(), "ed:unrelated");
    const start = previousShiftStartInstant(NOW);
    const picture = takeLastLookSnapshot(world, NOW, DEFAULT_DUE_SOON_THRESHOLDS, "ed:unrelated");
    const at = (instant: number) => ({
      ...picture,
      records: [{ kind: "movement" as const, id: "WF-SYNTHETIC", values: [1], at: instant }],
    });
    expect(scopedChangesSinceLastLook(undefined, at(start - 1))).toMatchObject({
      since: start,
      basis: "shift",
      updates: [],
    });
    expect(scopedChangesSinceLastLook(undefined, at(start)).updates).toHaveLength(1);
  });

  it("does not read a missing time as a recent one when a record is older than the window (D-687)", () => {
    const world = seededWorld();
    const unitId = world.units[0]!.id;
    const old = {
      ...world.movements[0]!,
      acceptedUnitId: unitId,
      openedAt: previousShiftStartInstant(NOW) - 60,
      acceptedAt: undefined,
      referredAt: undefined,
      leftDepartmentAt: undefined,
      closure: undefined,
      transport: undefined,
      stageChanges: [],
      referralAnswerHistory: [],
      withdrawnReferrals: [],
    };
    const scoped = scopeLastLookWorld({ ...world, movements: [old], referrals: [], bedReleases: [] }, `ward:${unitId}`);
    const picture = takeLastLookSnapshot(scoped, NOW, DEFAULT_DUE_SOON_THRESHOLDS, `ward:${unitId}`);
    expect(scopedChangesSinceLastLook(undefined, picture).updates).toEqual([]);
  });

  it("rejects malformed scoped records and starts fresh across world/account changes", () => {
    const before = takeLastLookSnapshot(seededWorld(), NOW - 5, DEFAULT_DUE_SOON_THRESHOLDS, "ward:synthetic");
    expect(
      parseLastLookSnapshot(JSON.stringify({ ...before, records: [{ kind: "note", values: ["typed"] }] })),
    ).toBeUndefined();
    const after = { ...before, viewer: hashAccountId("another-account"), at: NOW };
    expect(scopedChangesSinceLastLook(before, after).since).toBe(previousShiftStartInstant(NOW));
    expect(scopedChangesSinceLastLook({ ...before, worldGeneration: 99 }, after).since).toBe(
      previousShiftStartInstant(NOW),
    );
  });
});

it("keeps another ward's answer on a shared referral outside this ward's delta", () => {
  const world = seededWorld();
  const ownId = world.units[0]!.id;
  const otherId = world.units[1]!.id;
  const source = world.referrals.find((r) => r.destinations.some((a) => a.destination.kind === "psychiatric_ward"))!;
  const addressing = source.destinations.find((a) => a.destination.kind === "psychiatric_ward")!;
  const own = { ...addressing, destination: { ...addressing.destination, unitId: ownId }, state: "queued" as const };
  const other = { ...own, destination: { ...own.destination, unitId: otherId } };
  const beforeWorld = { ...world, movements: [], referrals: [{ ...source, destinations: [own, other] }] };
  const before = takeLastLookSnapshot(
    scopeLastLookWorld(beforeWorld, `ward:${ownId}`),
    NOW - 5,
    DEFAULT_DUE_SOON_THRESHOLDS,
    `ward:${ownId}`,
  );
  const later = {
    ...beforeWorld,
    referrals: [{ ...source, destinations: [own, { ...other, state: "declined" as const, decidedAt: NOW }] }],
  };
  const after = takeLastLookSnapshot(
    scopeLastLookWorld(later, `ward:${ownId}`),
    NOW,
    DEFAULT_DUE_SOON_THRESHOLDS,
    `ward:${ownId}`,
  );
  expect(scopedChangesSinceLastLook(before, after).updates).toEqual([]);
});

it("scopes ED referrals by explicit address or linked sender department, never a site code", () => {
  const world = seededWorld();
  const movement = world.movements[0]!;
  const referral = world.referrals[0]!;
  const edId = movement.originEdId!;
  const addressed = {
    ...referral,
    id: "RF-SYNTHETIC-ED",
    destinations: [
      {
        destination: { kind: "emergency_department" as const, edId, purpose: "psychiatric_review" as const },
        state: "queued" as const,
      },
    ],
  };
  const linked = { ...referral, id: "RF-SYNTHETIC-SENDER" };
  const scoped = scopeLastLookWorld(
    { ...world, movements: [{ ...movement, referralId: linked.id }], referrals: [addressed, linked] },
    `ed:${edId}`,
  );
  expect(scoped.referrals.map((r) => r.id)).toEqual([addressed.id, linked.id]);
  const unrelated = scopeLastLookWorld({ ...world, movements: [], referrals: [linked] }, `ed:${edId}`);
  expect(unrelated.referrals).toEqual([]);
});

it("counts recorded transport arrivals, referral answers and ward releases without new record IDs", () => {
  const world = seededWorld();
  const movement = world.movements.find((m) => m.transport)!;
  const referral = world.referrals.find((r) => r.destinations.some((a) => a.destination.kind === "psychiatric_ward"))!;
  const unitId = world.units[0]!.id;
  const release = { ...world.bedReleases[0]!, unitId, state: "confirmed" as const };
  const addressing = referral.destinations.find((a) => a.destination.kind === "psychiatric_ward")!;
  const scopedReferral = {
    ...referral,
    destinations: [{ ...addressing, destination: { ...addressing.destination, unitId }, state: "queued" as const }],
  };
  const beforeWorld = {
    ...world,
    movements: [{ ...movement, acceptedUnitId: unitId }],
    referrals: [scopedReferral],
    bedReleases: [release],
  };
  const scope = `ward:${unitId}`;
  const before = takeLastLookSnapshot(
    scopeLastLookWorld(beforeWorld, scope),
    NOW - 5,
    DEFAULT_DUE_SOON_THRESHOLDS,
    scope,
  );
  const later = {
    ...beforeWorld,
    movements: [{ ...beforeWorld.movements[0]!, transport: { ...movement.transport!, arrivedAt: NOW } }],
    referrals: [
      {
        ...scopedReferral,
        destinations: [{ ...scopedReferral.destinations[0]!, state: "accepted" as const, decidedAt: NOW }],
      },
    ],
    bedReleases: [{ ...release, state: "discharged" as const, confirmedAt: NOW }],
  };
  const after = takeLastLookSnapshot(scopeLastLookWorld(later, scope), NOW, DEFAULT_DUE_SOON_THRESHOLDS, scope);
  expect(scopedChangesSinceLastLook(before, after).updates).toEqual([
    { kind: "referral", id: referral.id },
    { kind: "movement", id: movement.id },
    { kind: "release", id: release.id },
  ]);
});

it("retains this ward's own closed answer but ignores subsequent movement at another ward", () => {
  const world = seededWorld();
  const movement = world.movements.find((m) => m.transport)!;
  const wardA = world.units[0]!.id;
  const wardB = world.units[1]!.id;
  const scope = `ward:${wardA}`;
  const initial = {
    ...world,
    referrals: [],
    bedReleases: [],
    movements: [
      {
        ...movement,
        referredUnitIds: [wardA, wardB],
        acceptedUnitId: undefined,
        stage: "destination_review" as const,
        referralAnswerHistory: [],
        withdrawnReferrals: [],
      },
    ],
  };
  const picture = (w: LastLookWorld, at: number) =>
    takeLastLookSnapshot(scopeLastLookWorld(w, scope), at, DEFAULT_DUE_SOON_THRESHOLDS, scope);
  const before = picture(initial, NOW - 5);
  const declined = {
    ...initial,
    movements: [
      {
        ...initial.movements[0]!,
        referredUnitIds: [wardB],
        referralAnswerHistory: [{ unitId: wardA, at: NOW - 4, answer: "declined" as const }],
      },
    ],
  };
  const closed = picture(declined, NOW - 4);
  expect(scopedChangesSinceLastLook(before, closed).updates).toEqual([{ kind: "movement", id: movement.id }]);
  const acceptedElsewhere = {
    ...declined,
    movements: [
      {
        ...declined.movements[0]!,
        acceptedUnitId: wardB,
        acceptedAt: NOW - 3,
        stage: "accepted_awaiting_bed" as const,
        transport: { ...movement.transport!, collectedAt: NOW - 2, arrivedAt: NOW - 1 },
        stageChanges: [{ at: NOW - 3, to: "accepted_awaiting_bed" as const, by: "ward" }],
      },
    ],
  };
  expect(scopedChangesSinceLastLook(closed, picture(acceptedElsewhere, NOW)).updates).toEqual([]);
  const withdrawn = {
    ...declined,
    movements: [
      {
        ...declined.movements[0]!,
        withdrawnReferrals: [{ unitId: wardA, at: NOW, reason: "coordinator_withdrew" as const }],
      },
    ],
  };
  expect(scopedChangesSinceLastLook(closed, picture(withdrawn, NOW)).updates).toEqual([
    { kind: "movement", id: movement.id },
  ]);
});

it("counts an explicit incoming ED referral's recorded physical arrival, independently of its sender site", () => {
  const world = seededWorld();
  const referral = world.referrals[0]!;
  const edId = world.movements[0]!.originEdId!;
  const scope = `ed:${edId}`;
  const beforeWorld = {
    ...world,
    movements: [],
    referrals: [
      {
        ...referral,
        triagedAt: undefined,
        inDepartmentAt: undefined,
        destinations: [
          {
            state: "queued" as const,
            destination: { kind: "emergency_department" as const, edId, purpose: "psychiatric_review" as const },
          },
        ],
      },
    ],
  };
  const before = takeLastLookSnapshot(
    scopeLastLookWorld(beforeWorld, scope),
    NOW - 5,
    DEFAULT_DUE_SOON_THRESHOLDS,
    scope,
  );
  const afterWorld = { ...beforeWorld, referrals: [{ ...beforeWorld.referrals[0]!, inDepartmentAt: NOW }] };
  const after = takeLastLookSnapshot(scopeLastLookWorld(afterWorld, scope), NOW, DEFAULT_DUE_SOON_THRESHOLDS, scope);
  expect(scopedChangesSinceLastLook(before, after).updates).toEqual([{ kind: "referral", id: referral.id }]);
});
