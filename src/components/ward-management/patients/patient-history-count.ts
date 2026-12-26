import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * R2-15-08: ward stays that have ended and that no presentation on the record already shows (the journey
 * in focus is one presentation, its own stay included). History lists each, so its count holds each.
 */
export function finishedStaysNotListed({
  stays = [],
  liveMovement,
}: {
  stays?: readonly Admission[];
  liveMovement?: Movement;
}): number {
  return stays.filter(
    (stay) =>
      stay.state === "departed" &&
      !(
        liveMovement &&
        (stay.movementId === liveMovement.id ||
          stay.id === liveMovement.admissionId ||
          stay.id === liveMovement.sourceAdmissionId)
      ),
  ).length;
}
