import {
  plannedArrivalDueAt,
  type Admission,
  type PlannedAdmission,
} from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";

/** The words when a booking is heading to a full ward (REG-62, clinical sitting 26 Dec 2026). */
export const PLANNED_NO_BED_DUE = "No bed ready and no discharge due before then";

/**
 * Whether a booked ward has no ready bed and no expected discharge recorded before the booked time.
 * Both are read as recorded; nothing is predicted and no bed is held.
 */
export function plannedBedAtRisk(
  planned: Pick<PlannedAdmission, "unitId" | "expectedArrivalAt" | "arrivalTimeNotKnown" | "state">,
  readyBeds: number | undefined,
  admissions: readonly Admission[],
  now: Instant,
): boolean {
  if (planned.state !== "booked" || readyBeds === undefined || readyBeds > 0) return false;
  const dueAt = plannedArrivalDueAt(planned);
  if (dueAt === null) return false;
  return !admissions.some(
    (stay) =>
      stay.unitId === planned.unitId &&
      stay.state === "occupied" &&
      stay.expectedDischargeAt !== null &&
      stay.expectedDischargeAt >= now &&
      stay.expectedDischargeAt <= dueAt,
  );
}
