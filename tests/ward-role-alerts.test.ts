import { describe, expect, it } from "vitest";

import {
  PUSH_ROLES,
  actNowAlerts,
  applyCommand,
  scopeWorld,
  scopedActNowAlerts,
  seedWorld,
  worldNow,
  type SharedWorld,
} from "../backend/ward-flow/engine";
import { activeActNowItems } from "../src/components/ward-management/ward-act-now-items";
import { alertOwnerOf } from "../src/components/ward-management/ward-alert-owners";
import { acceptedPullTaskRows } from "../src/components/ward-management/ward-alerts-figures";
import { ROLE_SCREENS, type WardAccess } from "../src/components/ward-management/ward-role-access";
import { ROLE_ALERT_WINDOW_MINUTES } from "../src/components/ward-management/ward-role-alerts";
import { GENERAL_OBSERVATION } from "../src/components/ward-management/ward-observation";
import { DIVERSION_REASONS, TRANSPORT_WHEREABOUTS } from "../src/components/ward-management/ward-change-reasons";

/** D-80: phone alerts for transport officers (their jobs) and community teams (their updates). */
const at = new Date("2026-10-24T02:00:00Z");
const world = seedWorld(at);
const now = worldNow(world, at);
const TEAM = "Midland Community Team";
const officer: WardAccess = { role: "officer", scope: { kind: "jobs" } };
const team: WardAccess = { role: "community", scope: { kind: "team", teamName: TEAM } };
const coordinator: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
const ids = (alerts: readonly { id: string }[]) => alerts.map((alert) => alert.id);

/** A catchment client admitted half an hour ago, and the team's own referral answered just now. */
function withTeamUpdates(base: SharedWorld): SharedWorld {
  const client = base.state.patients.find((patient) => patient.catchmentCommunityTeam === TEAM)!;
  const [stay] = base.state.admissions;
  const referral = base.state.referrals.find((candidate) => candidate.source === "community")!;
  return {
    ...base,
    state: {
      ...base.state,
      admissions: base.state.admissions.map((admission) =>
        admission.id === stay.id
          ? { ...admission, patientId: client.id, state: "occupied", arrivedAt: now - 30, leftAt: null }
          : admission,
      ),
      referrals: base.state.referrals.map((candidate) =>
        candidate.id === referral.id
          ? {
              ...candidate,
              sendingTeamName: TEAM,
              destinations: candidate.destinations.map((line) => ({
                ...line,
                state: "declined" as const,
                decidedAt: now - 5,
              })),
            }
          : candidate,
      ),
    } as SharedWorld["state"],
  };
}

describe("phone alerts for officers and community teams (D-80)", () => {
  it("lets officers and community teams hear alerts, and gives the team a Movements screen", () => {
    expect(PUSH_ROLES).toEqual(expect.arrayContaining(["officer", "community"]));
    expect(ROLE_SCREENS.community.movements).toBe("own");
  });

  // Clinical sitting 26 Dec 2026, Q18: the officer also hears the act-now rows the officer owns.
  it("gives an officer one alert per open job, and only the act-now rows the officer owns", () => {
    const heard = scopedActNowAlerts(world, officer, at);
    expect(heard.length).toBeGreaterThan(0);
    const jobs = heard.filter((alert) => alert.kind === "job");
    const owned = activeActNowItems(world.state, now)
      .filter(
        (item) => alertOwnerOf({ ...world.state, dayZero: new Date(world.dayZero) }, item, now).desk.role === "officer",
      )
      .map((item) => item.id);
    expect(ids(heard.filter((alert) => alert.kind !== "job")).sort()).toEqual(owned.sort());
    const open = world.state.movements.filter(
      (movement) =>
        movement.transport !== undefined &&
        movement.transport.arrivedAt === undefined &&
        movement.closure === undefined,
    );
    expect(jobs.map((alert) => alert.id.split(":")[1]).sort()).toEqual(open.map((movement) => movement.id).sort());
    // Delivery only sends an id the whole workspace still holds.
    const whole = new Set(ids(actNowAlerts(world, at)));
    expect(ids(heard).every((id) => whole.has(id))).toBe(true);
  });

  it("announces a changed booking as a new job alert and leaves an unchanged one alone", () => {
    const job = world.state.movements.find(
      (movement) => movement.transport !== undefined && movement.closure === undefined,
    )!;
    const before = ids(scopedActNowAlerts(world, officer, at));
    expect(ids(scopedActNowAlerts(structuredClone(world), officer, at))).toEqual(before);
    const changed: SharedWorld = {
      ...world,
      state: {
        ...world.state,
        movements: world.state.movements.map((movement) =>
          movement.id === job.id
            ? {
                ...movement,
                transport: { ...movement.transport!, escortRequired: !movement.transport!.escortRequired },
              }
            : movement,
        ),
      },
    };
    const after = ids(scopedActNowAlerts(changed, officer, at));
    const fresh = after.filter((id) => !before.includes(id));
    expect(fresh).toHaveLength(1);
    expect(fresh[0].startsWith(`job:${job.id}:`)).toBe(true);
  });

  it("tells a community team its referral was answered and its client admitted, inside the window only", () => {
    const updated = withTeamUpdates(world);
    const heard = scopedActNowAlerts(updated, team, at);
    expect(heard.every((alert) => alert.kind === "community")).toBe(true);
    expect(ids(heard).some((id) => id.startsWith("answered:"))).toBe(true);
    expect(ids(heard).some((id) => id.startsWith("admitted:"))).toBe(true);
    const whole = new Set(ids(actNowAlerts(updated, at)));
    expect(ids(heard).every((id) => whole.has(id))).toBe(true);
    // Another team hears none of it.
    const other: WardAccess = { role: "community", scope: { kind: "team", teamName: "Bentley Community Team" } };
    const otherIds = new Set(ids(scopedActNowAlerts(updated, other, at)));
    expect(
      ids(heard)
        .filter((id) => id.startsWith("answered:"))
        .some((id) => otherIds.has(id)),
    ).toBe(false);
    // After the window the updates leave, so nothing is announced late.
    const later = new Date(at.getTime() + (ROLE_ALERT_WINDOW_MINUTES + 1) * 60_000);
    expect(ids(scopedActNowAlerts(updated, team, later)).filter((id) => ids(heard).includes(id))).toEqual([]);
  });

  it("gives two wards answering in the same minute an alert each", () => {
    const updated = withTeamUpdates(world);
    const referral = updated.state.referrals.find((candidate) => candidate.sendingTeamName === TEAM)!;
    const [first] = referral.destinations;
    const twoWards: SharedWorld = {
      ...updated,
      state: {
        ...updated.state,
        referrals: updated.state.referrals.map((candidate) =>
          candidate.id === referral.id
            ? {
                ...candidate,
                destinations: [
                  { ...first, destination: { ...first.destination, kind: "psychiatric_ward", unitId: "ward-a" } },
                  { ...first, destination: { ...first.destination, kind: "psychiatric_ward", unitId: "ward-b" } },
                ],
              }
            : candidate,
        ),
      } as SharedWorld["state"],
    };
    const answered = ids(scopedActNowAlerts(twoWards, team, at)).filter((id) =>
      id.startsWith(`answered:${referral.id}:`),
    );
    expect(new Set(answered).size).toBe(2);
  });

  it("keeps jobs and team updates from the coordinator and place desks", () => {
    const updated = withTeamUpdates(world);
    expect(scopedActNowAlerts(updated, coordinator, at).every((alert) => alert.kind === "act-now")).toBe(true);
    const unit = updated.state.units[0];
    const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } };
    expect(scopedActNowAlerts(updated, ward, at).every((alert) => alert.kind === "act-now")).toBe(true);
  });
});

describe("a cancelled or stopped transport job reaches the officer (L17-3)", () => {
  const job = world.state.movements.find(
    (movement) =>
      movement.transport !== undefined && movement.transport.arrivedAt === undefined && movement.closure === undefined,
  )!;
  const closure = world.state.movements.find((movement) => movement.closure !== undefined)!.closure;

  it("sends the ordinary cancellation to the job's service and keeps its identity through rebooking", () => {
    const movementId = "WF-005"; // Peel ED to Fremantle, both South Metro.
    const own: WardAccess = { role: "officer", scope: { kind: "jobs", service: "South Metro" } };
    const outside: WardAccess = { role: "officer", scope: { kind: "jobs", service: "North Metro" } };
    const forJob = (alerts: ReturnType<typeof actNowAlerts>) =>
      alerts.filter((alert) => alert.id.startsWith(`job:${movementId}:`));
    const before = forJob(scopedActNowAlerts(world, own, at));
    expect(before).toHaveLength(1);
    expect(forJob(scopedActNowAlerts(world, outside, at))).toEqual([]);

    const beforeJob = world.state.movements.find((movement) => movement.id === movementId)!.transport!;
    const command = { type: "CANCEL_TRANSPORT", role: "coordinator", movementId, reason: "provider_unavailable" };
    const cancelled = applyCommand(world, command, at);
    expect(cancelled.outcome).toBe("accepted");
    const after = cancelled.world.state.movements.find((movement) => movement.id === movementId)!;
    expect(after.transport).toBeUndefined();
    expect(after.unwinds.at(-1)).toMatchObject({
      kind: "transport_cancelled",
      transportId: beforeJob.id,
      unitId: "fre-adult-open",
      at: now,
    });

    const scope = scopeWorld(cancelled.world, own, at);
    expect(scope.state.movements.some((movement) => movement.id === movementId)).toBe(false);
    expect(scope.state.notices).toContainEqual(
      expect.objectContaining({
        kind: "transport_cancelled_officer",
        about: { movementId, transportCancellation: { originEdId: "peel-ed", destinationUnitId: "fre-adult-open" } },
      }),
    );
    const whole = forJob(actNowAlerts(cancelled.world, at));
    const scoped = forJob(scopedActNowAlerts(cancelled.world, own, at));
    expect(whole).toHaveLength(1);
    expect(scoped).toEqual([{ id: whole[0].id, kind: "job", site: null, ended: true }]);
    expect(before[0].id).not.toBe(scoped[0].id);
    expect(forJob(scopedActNowAlerts(cancelled.world, outside, at))).toEqual([]);
    expect(forJob(scopedActNowAlerts(cancelled.world, coordinator, at))).toEqual([]);

    const retry = applyCommand(cancelled.world, command, at);
    expect(retry.outcome).toBe("denied");
    expect(forJob(actNowAlerts(retry.world, at))).toEqual(whole);
    const rebooked = applyCommand(
      cancelled.world,
      {
        type: "BOOK_TRANSPORT",
        role: "ed",
        movementId,
        provider: beforeJob.provider,
        escortRequired: beforeJob.escortRequired,
        transportLegalStatus: "voluntary",
      },
      at,
    );
    expect(rebooked.outcome).toBe("accepted");
    const replacement = rebooked.world.state.movements.find((movement) => movement.id === movementId)?.transport;
    expect(replacement?.id).toBeDefined();
    expect(replacement?.id).not.toBe(beforeJob.id);
    const rebookedAlerts = forJob(scopedActNowAlerts(rebooked.world, own, at));
    expect(rebookedAlerts).toHaveLength(2);
    expect(ids(rebookedAlerts.filter((alert) => alert.ended))).toEqual(ids(scoped));
    expect(ids(rebookedAlerts)).not.toContain(before[0].id);

    const expiry = new Date(at.getTime() + ROLE_ALERT_WINDOW_MINUTES * 60_000);
    expect(forJob(actNowAlerts(rebooked.world, new Date(expiry.getTime() - 60_000)))).toHaveLength(2);
    expect(forJob(actNowAlerts(rebooked.world, expiry)).map((alert) => alert.ended)).toEqual([undefined]);
    expect(forJob(scopedActNowAlerts(rebooked.world, own, expiry)).map((alert) => alert.ended)).toEqual([undefined]);
  });

  it.each([
    "deterioration",
    "ordinary",
    "diverted bed release",
    "referral withdrawal",
    "revoked exam release",
  ] as const)("routes a cross-service cancellation via %s to its original service", (path) => {
    const originEd = "peel-ed";
    const destination = "scgh-adult-open";
    const replacement = "arm-adult-open";
    const origin: WardAccess = { role: "officer", scope: { kind: "jobs", service: "South Metro" } };
    const receiving: WardAccess = { role: "officer", scope: { kind: "jobs", service: "North Metro" } };
    const other: WardAccess = { role: "officer", scope: { kind: "jobs", service: "East Metro" } };
    let current = world;
    const send = (command: Record<string, unknown>, time = at) => {
      const result = applyCommand(current, command, time);
      expect(result.outcome, `${command.type}: ${result.reason}`).toBe("accepted");
      current = result.world;
    };
    send({
      type: "RAISE_REFERRAL",
      role: "ed",
      edId: originEd,
      draft: {
        cohort: "Adult",
        security: "Open",
        sex: "Female",
        gender: "Female",
        observation: GENERAL_OBSERVATION,
        highAcuity: false,
        legalStatus: "Voluntary",
        urgency: 2,
        legalFormCode: null,
      },
    });
    const movementId = current.state.movements.at(-1)!.id;
    const bookTo = (unitId: string, time = at) => {
      send({ type: "REFER_TO_UNITS", role: "coordinator", movementId, unitIds: [unitId] }, time);
      send({ type: "ACCEPT_IN_PRINCIPLE", role: "ward", movementId, unitId, actingUnitId: unitId }, time);
      send({ type: "PULL_PATIENT", role: "ward", movementId, unitId, actingUnitId: unitId }, time);
      send(
        {
          type: "BOOK_TRANSPORT",
          role: "ed",
          movementId,
          provider: "Ambulance service",
          escortRequired: false,
          cadNumber: time === at ? "SYN-CAD-1" : "SYN-CAD-2",
          transportLegalStatus: "voluntary",
        },
        time,
      );
    };
    const forJob = (access: WardAccess, snapshot = current, time = at) =>
      scopedActNowAlerts(snapshot, access, time).filter((alert) => alert.id.startsWith(`job:${movementId}:`));
    const cancellationNotices = (snapshot: SharedWorld) =>
      snapshot.state.notices.filter(
        (notice) => notice.about.movementId === movementId && notice.kind === "transport_cancelled_officer",
      );
    bookTo(destination);
    expect(forJob(origin)).toHaveLength(1);
    expect(forJob(receiving)).toHaveLength(1);
    expect(forJob(other)).toEqual([]);

    if (path !== "ordinary" && path !== "deterioration") {
      if (path === "diverted bed release") {
        send({ type: "HANDOVER_READY", role: "ed", movementId });
        send({ type: "TRANSPORT_ACCEPTED", role: "officer", movementId });
        send({ type: "TRANSPORT_EN_ROUTE", role: "officer", movementId });
        send({ type: "PATIENT_COLLECTED", role: "officer", movementId, identityChecked: true });
        send({
          type: "RECORD_DIVERSION",
          role: "officer",
          movementId,
          reason: DIVERSION_REASONS[0],
          place: TRANSPORT_WHEREABOUTS[1],
        });
        send({ type: "RELEASE_DIVERTED_BED", role: "coordinator", movementId });
      } else if (path === "revoked exam release") {
        send({ type: "RECORD_EXAMINATION", role: "ed", movementId, outcome: "revoked" });
        send({ type: "RELEASE_HELD_BED", role: "coordinator", movementId });
      } else {
        send({ type: "WITHDRAW_REFERRAL", role: "coordinator", movementId });
      }
      const closed = current.state.movements.find(({ id }) => id === movementId)!;
      expect(closed.acceptedUnitId).toBeUndefined();
      expect(closed.transport?.cancelledDestinationUnitId).toBe(destination);
      const ended = forJob(receiving);
      expect(ended).toEqual([
        { id: expect.stringContaining(`job:${movementId}:ended:`), kind: "job", site: null, ended: true },
      ]);
      expect(forJob(origin)).toEqual(ended);
      expect(forJob(other)).toEqual([]);
      const older = structuredClone(current);
      delete older.state.movements.find(({ id }) => id === movementId)!.transport!.cancelledDestinationUnitId;
      expect(forJob(origin, older)).toEqual(ended);
      expect(forJob(receiving, older)).toEqual([]);
      expect(forJob(other, older)).toEqual([]);

      if (path === "referral withdrawal") {
        const receiverCopy = scopeWorld(current, receiving, at);
        expect(receiverCopy.state.movements.some(({ id }) => id === movementId)).toBe(false);
        expect(cancellationNotices(receiverCopy)).toMatchObject([
          { about: { transportCancellation: { destinationUnitId: destination } } },
        ]);
        expect(cancellationNotices(scopeWorld(receiverCopy, receiving, at))).toEqual(cancellationNotices(receiverCopy));
        expect(cancellationNotices(scopeWorld(current, other, at))).toEqual([]);
      }
      return;
    }

    const cancel =
      path === "deterioration"
        ? { type: "RECORD_ED_MEDICAL_DETERIORATION", role: "ed", movementId, actingPlaceId: originEd }
        : { type: "CANCEL_TRANSPORT", role: "coordinator", movementId, reason: "provider_unavailable" };
    send(cancel);
    const cancelled = current.state.movements.find((movement) => movement.id === movementId)!;
    expect(cancelled.acceptedUnitId).toBe(path === "deterioration" ? undefined : destination);
    expect(cancelled.unwinds.find(({ kind }) => kind === "transport_cancelled")?.unitId).toBe(destination);
    const ended = forJob(receiving);
    expect(ended).toEqual([
      { id: expect.stringContaining(`job:${movementId}:ended:`), kind: "job", site: null, ended: true },
    ]);
    expect(forJob(origin)).toEqual(ended);
    expect(forJob(other)).toEqual([]);
    if (path === "deterioration") {
      const sourceCopy = scopeWorld(current, origin, at).state.movements.find(({ id }) => id === movementId);
      expect(sourceCopy?.transport?.cancelledAt).toBe(now);
      expect(sourceCopy?.transport).not.toHaveProperty("cancelledDestinationUnitId");
    }
    const retry = applyCommand(current, cancel, at);
    expect(retry.outcome).toBe("denied");
    expect(forJob(receiving, retry.world)).toEqual(ended);

    // Records created before the destination was written on the cancellation retain its paired withdrawal.
    const withoutRecordedDestination = (snapshot: SharedWorld): SharedWorld => {
      const olderRecord = structuredClone(snapshot);
      const movement = olderRecord.state.movements.find(({ id }) => id === movementId)!;
      for (const unwind of movement.unwinds) if (unwind.kind === "transport_cancelled") delete unwind.unitId;
      if (movement.transport) delete movement.transport.cancelledDestinationUnitId;
      return olderRecord;
    };
    expect(forJob(receiving, withoutRecordedDestination(current))).toEqual(path === "deterioration" ? ended : []);

    const later = new Date(at.getTime() + 60_000);
    if (path === "deterioration") {
      send(
        {
          type: "RECORD_MOVEMENT_MEDICAL_CLEARANCE",
          role: "ed",
          movementId,
          actingPlaceId: originEd,
          cleared: true,
        },
        later,
      );
    } else {
      send({ type: "WITHDRAW_ACCEPTANCE", role: "coordinator", movementId, reason: "the_decision_changed" }, later);
    }
    bookTo(replacement, later);
    const replacementAlerts = forJob(other, current, later);
    expect(replacementAlerts).toHaveLength(1);
    expect(replacementAlerts[0].ended).toBeUndefined();
    expect(forJob(receiving, current, later)).toEqual(ended);
    expect(forJob(origin, current, later).map(({ ended }) => ended)).toEqual([undefined, true]);
    expect(forJob(other, withoutRecordedDestination(current), later)).toEqual(replacementAlerts);
    expect(forJob(receiving, withoutRecordedDestination(current), later)).toEqual(
      path === "deterioration" ? ended : [],
    );
    const replacementCopy = scopeWorld(current, other, later);
    const newJob = replacementCopy.state.movements.find(({ id }) => id === movementId);
    expect(newJob?.transport?.cadNumber).toBe("SYN-CAD-2");
    expect(newJob?.unwinds).toEqual([]);
    expect(cancellationNotices(replacementCopy)).toEqual([]);
    if (path === "ordinary") {
      const receivingCopy = scopeWorld(current, receiving, later);
      const sourceCopy = scopeWorld(current, origin, later);
      const sourceJob = sourceCopy.state.movements.find(({ id }) => id === movementId);
      expect(sourceJob?.unwinds).toMatchObject([{ cadNumber: "SYN-CAD-1" }]);
      expect(sourceJob?.unwinds[0]).not.toHaveProperty("unitId");
      expect(receivingCopy.state.movements.some(({ id }) => id === movementId)).toBe(false);
      expect(cancellationNotices(receivingCopy)[0]?.about.transportCancellation).toEqual({
        destinationUnitId: destination,
      });
      expect(cancellationNotices(sourceCopy)[0]?.about.transportCancellation).toEqual({ originEdId: originEd });
      expect(cancellationNotices(scopeWorld(receivingCopy, receiving, later))).toEqual(
        cancellationNotices(receivingCopy),
      );

      const legacy = structuredClone(current);
      for (const notice of cancellationNotices(legacy)) delete notice.about.transportCancellation;
      expect(cancellationNotices(scopeWorld(legacy, receiving, later))).toEqual(cancellationNotices(receivingCopy));
      expect(cancellationNotices(scopeWorld(legacy, other, later))).toEqual([]);
      expect(cancellationNotices(scopeWorld(withoutRecordedDestination(legacy), other, later))).toEqual([]);
    }
  });

  function ended(base: SharedWorld, cancelledAt: number, stopped: boolean): SharedWorld {
    return {
      ...base,
      state: {
        ...base.state,
        movements: base.state.movements.map((movement) =>
          movement.id === job.id
            ? {
                ...movement,
                closure,
                transport: {
                  ...movement.transport!,
                  cancelledAt,
                  ...(stopped ? { collectedAt: cancelledAt - 10, stoppedAt: cancelledAt } : {}),
                },
              }
            : movement,
        ),
      } as SharedWorld["state"],
    };
  }

  it.each([
    ["cancelled", false],
    ["stopped", true],
  ])("announces a %s job as a new id the officer hears", (_label, stopped) => {
    const before = ids(scopedActNowAlerts(world, officer, at));
    const after = ids(scopedActNowAlerts(ended(world, now - 5, stopped), officer, at));
    const fresh = after.filter((id) => !before.includes(id));
    expect(fresh).toHaveLength(1);
    expect(fresh[0].startsWith(`job:${job.id}:ended:`)).toBe(true);
    // The old open-job id is gone, so the job no longer counts as open.
    expect(after.some((id) => id.startsWith(`job:${job.id}:`) && !id.includes(":ended:"))).toBe(false);
    // Only the officer hears it: the coordinator's act-now list does not change.
    expect(ids(scopedActNowAlerts(ended(world, now - 5, stopped), coordinator, at))).toEqual(
      ids(scopedActNowAlerts(world, coordinator, at)),
    );
  });

  it("announces an ordinary cancel, which removes the job and keeps an unwind record", async () => {
    const { applyCommand } = await import("../backend/ward-flow/engine");
    const open = world.state.movements.find(
      (movement) =>
        movement.transport !== undefined &&
        movement.transport.arrivedAt === undefined &&
        movement.transport.collectedAt === undefined &&
        movement.closure === undefined,
    )!;
    const result = applyCommand(
      world,
      { type: "CANCEL_TRANSPORT", role: "coordinator", movementId: open.id, reason: "provider_unavailable" },
      at,
    );
    expect(result.outcome, result.reason ?? "").toBe("accepted");
    const next = result.world as SharedWorld;
    expect(next.state.movements.find((movement) => movement.id === open.id)?.transport).toBeUndefined();
    const list = ids(scopedActNowAlerts(next, officer, at));
    expect(list.filter((id) => id.startsWith(`job:${open.id}:ended:`))).toHaveLength(1);
    expect(new Set(list).size).toBe(list.length);
  });

  it("lists a cancelled job only once when its movement stays open", () => {
    const open: SharedWorld = {
      ...world,
      state: {
        ...world.state,
        movements: world.state.movements.map((movement) =>
          movement.id === job.id
            ? {
                ...movement,
                transport: { ...movement.transport!, cancelledAt: now - 5 },
                unwinds: [
                  ...movement.unwinds,
                  {
                    kind: "transport_cancelled",
                    at: now - 5,
                    by: "ed",
                    reason: "provider_unavailable",
                    transportId: movement.transport!.id,
                  },
                ],
              }
            : movement,
        ),
      } as SharedWorld["state"],
    };
    const list = ids(scopedActNowAlerts(open, officer, at));
    expect(list.filter((id) => id.startsWith(`job:${job.id}:ended:`))).toHaveLength(1);
    expect(new Set(list).size).toBe(list.length);
  });

  it("lets the cancel alert lapse after the role alert window", () => {
    const stale = ids(scopedActNowAlerts(ended(world, now - ROLE_ALERT_WINDOW_MINUTES, false), officer, at));
    expect(stale.some((id) => id.startsWith(`job:${job.id}:`))).toBe(false);
  });
});

// Clinical sitting 26 Dec 2026, Q16 replaces L17-1: accepted is neutral and sends no phone alert.
describe("an accepted bed still to pull (Q16)", () => {
  it("is on no phone, while the coordinator still sees it on screen", async () => {
    const { acceptedReferralsAwaitingPull } =
      await import("../src/components/ward-management/referrals/accepted-awaiting-pull");
    const toPull = acceptedReferralsAwaitingPull(world.state.referrals, world.state.units, world.state.movements);
    expect(toPull.length).toBeGreaterThan(0);
    const [first] = toPull;
    const id = `accepted-pull-${first.referral.id}`;
    expect(ids(acceptedPullTaskRows(toPull, now))).toContain(id);
    expect(ids(actNowAlerts(world, at))).not.toContain(id);
    expect(ids(scopedActNowAlerts(world, coordinator, at))).not.toContain(id);
    expect(ids(scopedActNowAlerts(world, officer, at))).not.toContain(id);
    const ownWard: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [first.unitId] } };
    expect(ids(scopedActNowAlerts(world, ownWard, at))).not.toContain(id);
  });
});
