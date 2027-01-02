// The sending ward records a transfer patient absent: the receiving ward and Transport are told, see it
// on their copy of the journey, and see it go when the return is recorded. Synthetic data only.
import { describe, expect, it } from "vitest";

import { arrivalRows } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { absentFromSendingWard } from "@/components/ward-management/ward-source-absence";
import { unitById } from "@/components/ward-management/ward-sites";

import { SENDER, type TestEvent, World } from "./helpers/ward-stay-journey";

const ward = (unitId: string): WardAccess => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
const OFFICER: WardAccess = { role: "officer", scope: { kind: "jobs" } };

/** An accepted transfer to another hospital's ward with its bed pulled. */
function transfer(before: (world: World, admissionId: string) => void = () => {}) {
  for (const unit of new World().state.units) {
    if (unit.id === SENDER || unit.siteCode === unitById(SENDER)!.siteCode) continue;
    const world = new World();
    const { patientId, admissionId } = world.admitted();
    before(world, admissionId);
    try {
      const destination = { kind: "psychiatric_ward", unitId: unit.id, sex: "Female", gender: "Female" };
      const needs = { secureBedNeeded: false, involuntaryBedNeeded: false, highAcuityNursingNeeded: false };
      world.send({
        type: "RECEIVE_REFERRAL",
        role: "coordinator",
        source: "psychiatric_ward",
        originUnitId: SENDER,
        originSiteCode: "SCGH",
        patientId,
        urgency: 2,
        ageBand: "Adult",
        destinations: [{ ...destination, ...needs }],
        homeRegion: "Perth Metropolitan",
        suburb: { kind: "named", name: "Bentley" },
        transportNeeded: true,
        history: "Synthetic.",
      } as TestEvent);
      const referralId = world.state.referrals.at(-1)!.id;
      world.send({
        type: "ACCEPT_REFERRAL",
        role: "coordinator",
        referralId,
        destinationKind: "psychiatric_ward",
        unitId: unit.id,
      });
      for (let bedNumber = 1; bedNumber <= unit.beds; bedNumber += 1) {
        const hold = { type: "HOLD_REFERRAL_BED", role: "ward", referralId, unitId: unit.id, bedNumber } as const;
        const next = wardFlowReducer(world.state, { ...hold, actingUnitId: unit.id, now: world.now + 1 });
        if (next.rejections.length > 0) continue;
        world.send({ ...hold, actingUnitId: unit.id });
        return { world, admissionId, receiver: unit, movementId: world.state.movements.at(-1)!.id };
      }
    } catch {
      continue;
    }
  }
  throw new Error("no synthetic ward can take the transfer");
}

const absence = (admissionId: string): TestEvent => ({
  type: "RECORD_ABSENT_WITHOUT_LEAVE",
  role: "ward",
  actingUnitId: SENDER,
  admissionId,
});

const book = (world: World, movementId: string): TestEvent => ({
  type: "BOOK_TRANSPORT",
  role: "ward",
  actingUnitId: SENDER,
  movementId,
  provider: "Ambulance service",
  escortRequired: false,
  cadNumber: "SYN-CAD-ABSENCE-01",
  transportLegalStatus: "voluntary",
  estimatedAt: world.now + 60,
});

function copyFor(world: World, access: WardAccess, movementId: string) {
  const options = { now: world.now, places: wardPlaceLookup(world.state.units) };
  const { state } = scopeWardFlowState(world.state, access, options);
  // A second pass over the same copy says the same.
  const again = scopeWardFlowState(state, access, options).state;
  const movement = state.movements.find((row) => row.id === movementId)!;
  expect(again.movements.find((row) => row.id === movementId)?.absentFromSendingWard).toBe(
    movement.absentFromSendingWard,
  );
  return { state, movement };
}

describe("a transfer patient recorded absent by the sending ward", () => {
  it("is told to the receiving ward and Transport, shown on their copies, and cleared on return", () => {
    const { world, admissionId, receiver, movementId } = transfer();
    world.send(book(world, movementId));
    expect(copyFor(world, OFFICER, movementId).movement.absentFromSendingWard).toBeUndefined();

    world.step(absence(admissionId), () => ({
      type: "UNDO_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      actingUnitId: SENDER,
      admissionId,
    }));
    const from = unitById(SENDER)!.name;
    const away = `The patient for ${movementId} is recorded absent from ${from}.`;
    expect(world.notices("transfer_absence_ward")).toMatchObject([
      { to: { role: "ward", placeId: receiver.id }, about: { movementId }, sentence: away },
    ]);
    expect(world.notices("transfer_absence_officer")).toMatchObject([{ to: { role: "officer" }, sentence: away }]);

    for (const access of [ward(receiver.id), OFFICER]) {
      const { state, movement } = copyFor(world, access, movementId);
      expect(movement.absentFromSendingWard).toBe(true);
      expect(state.leaveBeds.some((bed) => bed.admissionId === admissionId)).toBe(false);
      expect(state.notices.some((notice) => notice.kind.startsWith("transfer_absence_"))).toBe(true);
    }
    const copy = copyFor(world, ward(receiver.id), movementId).movement;
    const [row] = arrivalRows({
      accepted: [copy],
      beds: [],
      unit: receiver,
      now: world.now,
      nameOf: () => "Journey, Synthetic",
      desk: "ward",
    });
    expect(row!.lines).toContain("Absent from the sending ward");
    // The stored journey is untouched, and a desk with the ward's records reads the absence itself.
    expect(world.movement(movementId).absentFromSendingWard).toBeUndefined();
    expect(absentFromSendingWard(world.movement(movementId), world.state.leaveBeds)).toBe(true);

    const leaveBedId = world.state.leaveBeds.find((bed) => bed.admissionId === admissionId)!.id;
    world.send({ type: "END_LEAVE_BED", role: "ward", actingUnitId: SENDER, leaveBedId });
    const back = `The patient for ${movementId} is back at ${from}.`;
    expect(world.notices("transfer_absence_ward").at(-1)?.sentence).toBe(back);
    expect(world.notices("transfer_absence_officer").at(-1)?.sentence).toBe(back);
    expect(copyFor(world, OFFICER, movementId).movement.absentFromSendingWard).toBeUndefined();
  });

  it("is marked when the bed is pulled for someone already absent, and Collected is never blocked", () => {
    const { world, receiver, movementId } = transfer((early, admissionId) => early.send(absence(admissionId)));
    expect(world.notices("transfer_absence_ward")).toEqual([]);
    expect(copyFor(world, ward(receiver.id), movementId).movement.absentFromSendingWard).toBe(true);
    world.send(book(world, movementId));
    world.send({ type: "HANDOVER_READY", role: "ward", actingUnitId: SENDER, movementId });
    world.send({ type: "TRANSPORT_ACCEPTED", role: "officer", movementId });
    world.send({ type: "TRANSPORT_EN_ROUTE", role: "officer", movementId });
    world.send({ type: "PATIENT_COLLECTED", role: "officer", movementId, identityChecked: true });
    expect(world.movement(movementId).stage).toBe("moving");
    // The crew has them, so no desk still calls them absent, though the ward's own record stays open.
    for (const access of [ward(receiver.id), OFFICER])
      expect(copyFor(world, access, movementId).movement.absentFromSendingWard).toBeUndefined();
  });

  it("says nothing about ordinary leave", () => {
    const { world, admissionId, receiver, movementId } = transfer();
    world.send({
      type: "RECORD_LEAVE_BED",
      role: "ward",
      unitId: SENDER,
      actingUnitId: SENDER,
      admissionId,
      expectedReturn: world.now + 120,
    } as TestEvent);
    expect(world.notices("transfer_absence_ward")).toEqual([]);
    expect(copyFor(world, ward(receiver.id), movementId).movement.absentFromSendingWard).toBeUndefined();
  });
});
