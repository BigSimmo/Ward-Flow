// tests/ward-return-home-from-ward.test.ts
//
// PJ-25, R2-3-12 and R2-3-16 (26 Dec 2026): a planned return home starts at the ward that has the
// patient. That ward is the pick-up, is told the answers and does the sender steps; the person is
// never shown or counted as an ED wait.
import { describe, expect, it } from "vitest";

import { isEdOriginJourney, isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-event-roles";
import { movementOriginLabel, originSiteCode, waitPlaceWords } from "@/components/ward-management/ward-movement-origin";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWorkspace } from "@/components/ward-management/ward-access-scope";
import { commandScopeRefusal } from "@/components/ward-management/ward-access-state";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { transportRouteLabels } from "@/components/ward-management/movements/movements-screen-helpers";
import { openEdJourneys } from "@/components/ward-management/ward-shared-figures";
import { isValidSharedWardFlowState } from "@/components/ward-management/ward-shared-state-validation";
import { unitById } from "@/components/ward-management/ward-sites";

import { SENDER, World } from "./helpers/ward-stay-journey";

const HOME = "rph-adult-secure";
const SENDER_NAME = unitById(SENDER)!.name;

function agreedReturn() {
  const world = new World();
  const { admissionId } = world.admitted();
  world.step(
    {
      type: "RECORD_REPATRIATION",
      role: "coordinator",
      admissionId,
      homeHospital: "RPH",
      receivingWardAgreed: true,
      mode: "road",
      provider: "Ambulance service",
      cadNumber: "SYN-CAD-RETURN-01",
      transportLegalStatus: "voluntary",
    },
    () => ({ type: "UNDO_REPATRIATION", role: "coordinator", admissionId }),
  );
  return { world, admissionId, movementId: world.state.movements.at(-1)!.id };
}

describe("a planned return home starts at the ward that has the patient", () => {
  it("names the ward, waits for a bed from it, and is no ED's", () => {
    const { world, admissionId, movementId } = agreedReturn();
    const movement = world.movement(movementId);
    expect(movement).toMatchObject({ originUnitId: SENDER, sourceAdmissionId: admissionId });
    expect(movement.originEdId).toBeUndefined();
    expect(movement.blocker).toContain(`agreed; waiting for a bed from ${SENDER_NAME}`);
    expect(movement.owner).toBe(SENDER_NAME);
    expect(movementOriginLabel(movement, undefined)).toBe(SENDER_NAME);
    expect(transportRouteLabels(movement, world.state.units).originLabel).toBe(SENDER_NAME);
    expect(originSiteCode(movement)).toBe("SCGH");
    expect(waitPlaceWords(movement)).toBe("waiting");
    expect(isEdOriginJourney(movement)).toBe(false);
    expect(isWaitingInEd(movement)).toBe(false);
    expect(openEdJourneys(world.state.movements, world.now).people).not.toContain(movement);
  });

  it("runs from accept to arrive, with each step undone and redone and saved and reloaded", () => {
    const { world, admissionId, movementId } = agreedReturn();
    const start = { sender: world.held(SENDER), home: world.held(HOME) };
    const noticesBefore = world.state.notices.length;
    world.send({ type: "REFER_TO_UNITS", role: "coordinator", movementId, unitIds: [HOME] });
    world.send({ type: "ACCEPT_IN_PRINCIPLE", role: "ward", movementId, unitId: HOME, actingUnitId: HOME });
    world.send({ type: "PULL_PATIENT", role: "ward", movementId, unitId: HOME, actingUnitId: HOME });
    expect(world.held(HOME).pulled).toBe(start.home.pulled + 1);
    expect(world.held(SENDER)).toEqual(start.sender);

    world.send({
      type: "BOOK_TRANSPORT",
      role: "ward",
      actingUnitId: SENDER,
      movementId,
      provider: "Ambulance service",
      escortRequired: false,
      cadNumber: "SYN-CAD-RETURN-02",
      transportLegalStatus: "voluntary",
      estimatedAt: world.now + 60,
    });
    expect(world.refused({ type: "HANDOVER_READY", role: "ward", actingUnitId: HOME, movementId })).toContain(
      "only the ward that has the patient",
    );
    expect(world.refused({ type: "HANDOVER_READY", role: "ed", movementId })).toContain("only the desk that sent");
    world.step({ type: "HANDOVER_READY", role: "ward", actingUnitId: SENDER, movementId }, () => ({
      type: "UNDO_ED_STEP",
      role: "ward",
      actingUnitId: SENDER,
      movementId,
    }));
    const undoTransport = () => ({ type: "UNDO_TRANSPORT_STEP" as const, role: "officer" as const, movementId });
    world.step({ type: "TRANSPORT_ACCEPTED", role: "officer", movementId }, undoTransport);
    world.step({ type: "TRANSPORT_EN_ROUTE", role: "officer", movementId }, undoTransport);
    world.step({ type: "PATIENT_COLLECTED", role: "officer", movementId, identityChecked: true }, undoTransport);
    world.step({ type: "PATIENT_ARRIVED", role: "ward", movementId, actingUnitId: HOME }, () => ({
      type: "UNDO_TRANSPORT_STEP",
      role: "ward",
      actingUnitId: HOME,
      movementId,
    }));
    expect(world.stay(admissionId).state).toBe("departed");
    expect(world.held(SENDER).occupied).toBe(start.sender.occupied - 1);
    expect(world.held(HOME)).toEqual({ occupied: start.home.occupied + 1, pulled: start.home.pulled });
    const told = world.state.notices.slice(noticesBefore).filter((notice) => notice.about.movementId === movementId);
    expect(told.some((notice) => notice.to.role === "ed")).toBe(false);
    expect(told.find((notice) => notice.kind === "accepted_in_principle")?.to).toEqual({
      role: "ward",
      placeId: SENDER,
    });
  });

  it("tells the sending ward of a wait list answer and a decline", () => {
    const { world, movementId } = agreedReturn();
    world.send({ type: "REFER_TO_UNITS", role: "coordinator", movementId, unitIds: [HOME] });
    world.send({
      type: "DECLINE",
      role: "ward",
      movementId,
      unitId: HOME,
      actingUnitId: HOME,
      reason: "no_suitable_bed",
    });
    world.send({
      type: "DECLINE",
      role: "ward",
      movementId,
      unitId: HOME,
      actingUnitId: HOME,
      reason: "acuity_mix",
    });
    const kinds = world.state.notices.filter((notice) => notice.about.movementId === movementId);
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds.every((notice) => notice.to.role === "ward" && notice.to.placeId === SENDER)).toBe(true);
  });

  it("lets the sending ward, and no ED or receiving ward, ready the handover", () => {
    const { world, movementId } = agreedReturn();
    expect(EVENT_ROLE.HANDOVER_READY).toContain("ward");
    const options = { now: world.now, places: wardPlaceLookup(world.state.units) };
    const sender: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [SENDER] } };
    const receiver: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [HOME] } };
    const ed: WardAccess = { role: "ed", scope: { kind: "ed", edId: "scgh-ed" } };
    const ready = { type: "HANDOVER_READY", role: "ward", movementId };
    expect(commandScopeRefusal(world.state, sender, ready, options)).toBeNull();
    expect(commandScopeRefusal(world.state, receiver, ready, options)).not.toBeNull();
    expect(commandScopeRefusal(world.state, ed, { ...ready, role: "ed" }, options)).not.toBeNull();
    const sees = (access: WardAccess) =>
      scopeWorkspace(world.state, access, options).movements.some((movement) => movement.id === movementId);
    expect(sees(sender)).toBe(true);
    expect(sees(ed)).toBe(false);
  });

  it("loads a return saved with an ED start and gives it its ward", () => {
    const { world, movementId } = agreedReturn();
    const rest = { ...world.movement(movementId), originUnitId: undefined };
    const saved = JSON.parse(
      JSON.stringify({
        ...world.state,
        movements: world.state.movements.map((row) =>
          row.id === movementId ? { ...rest, originEdId: "scgh-ed" } : row,
        ),
      }),
    );
    expect(isValidSharedWardFlowState(saved)).toBe(true);
    const loaded = saved.movements.find((row: { id: string }) => row.id === movementId);
    expect(loaded.originUnitId).toBe(SENDER);
    expect(loaded.originEdId).toBeUndefined();
  });
});
