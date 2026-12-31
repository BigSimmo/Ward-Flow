import type { Movement, Referral } from "./ward-model";

/** Whether this journey is a ward's transfer, not a planned return home from the same kind of stay. */
export function isWardTransferJourney(
  movement: Pick<Movement, "referralId" | "sourceAdmissionId" | "originUnitId">,
  referrals: readonly Pick<Referral, "id" | "source" | "originUnitId">[],
): boolean {
  if (movement.sourceAdmissionId === undefined || movement.originUnitId === undefined) return false;
  const referral = referrals.find((candidate) => candidate.id === movement.referralId);
  return referral?.source === "psychiatric_ward" && referral.originUnitId === movement.originUnitId;
}

/**
 * PJ-02 (26 Dec 2026): the sending ward recorded that the patient left on this ward to ward transfer.
 * They are on the way whether or not the transport crew has recorded collecting them.
 */
export function leftOnTransfer(movement: Pick<Movement, "stage" | "sendingWardLeftAt">): boolean {
  return movement.stage === "moving" && movement.sendingWardLeftAt !== undefined;
}

/**
 * Whether the officer may still record the steps up to Collected: the patient is ready to move, or
 * has left on a transfer with the collection not recorded yet.
 */
export function crewStepsOpen(movement: Pick<Movement, "stage" | "sendingWardLeftAt" | "transport">): boolean {
  return (
    movement.stage === "handover_ready" ||
    (leftOnTransfer(movement) && movement.transport !== undefined && movement.transport.collectedAt === undefined)
  );
}
