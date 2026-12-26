import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement } from "@/components/ward-management/ward-model";

/** The bed line on check-in away from the ward's own page (MR-21), where the bed is not chosen. */
export function arrivalBedWords(
  movement: Pick<Movement, "admissionId">,
  admissions: readonly Pick<Admission, "id" | "bedNumber">[],
): string {
  if (movement.admissionId === undefined) return "No bed pulled. The next ready bed is used.";
  const bedNumber = admissions.find((admission) => admission.id === movement.admissionId)?.bedNumber;
  return bedNumber === undefined ? "Pulled, number not recorded" : `Bed ${String(bedNumber).padStart(2, "0")}`;
}
