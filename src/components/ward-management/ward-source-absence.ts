import type { LeaveBed, Movement } from "@/components/ward-management/ward-model";

/** Said on every desk waiting for a person their sending ward has recorded absent. */
export const ABSENT_FROM_SENDING_WARD = "Absent from the sending ward";

/**
 * The sending ward has this person recorded absent now. Read from the absence itself, so it goes when
 * the return is recorded, and no longer applies once the crew has recorded the person collected. A desk not sent the sending ward's records is told by its copy of the journey.
 */
export function absentFromSendingWard(
  movement: Pick<
    Movement,
    "closure" | "transport" | "sourceAdmissionId" | "referralSourceAdmissionId" | "absentFromSendingWard"
  >,
  leaveBeds: readonly Pick<LeaveBed, "admissionId" | "absentWithoutLeave">[] = [],
): boolean {
  if (movement.closure !== undefined || movement.transport?.collectedAt !== undefined) return false;
  if (movement.absentFromSendingWard === true) return true;
  const stayId = movement.sourceAdmissionId ?? movement.referralSourceAdmissionId;
  return (
    stayId !== undefined && leaveBeds.some((bed) => bed.admissionId === stayId && bed.absentWithoutLeave !== undefined)
  );
}
