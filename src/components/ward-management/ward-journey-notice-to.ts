import type { Notice } from "@/components/ward-management/ward-model";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement } from "@/components/ward-management/ward-model";

type Journey = Pick<Movement, "originEdId" | "originUnitId" | "sourceAdmissionId">;

/** The ward a journey leaves: the one it names, else the ward of its sending stay. */
export function sendingUnitId(
  movement: Pick<Journey, "originUnitId" | "sourceAdmissionId">,
  admissions: readonly Pick<Admission, "id" | "unitId">[],
): string | undefined {
  if (movement.originUnitId !== undefined || movement.sourceAdmissionId === undefined) return movement.originUnitId;
  return admissions.find((stay) => stay.id === movement.sourceAdmissionId)?.unitId;
}

/**
 * R2-3-12 (26 Dec 2026): who sent this journey, for a notice about its answer or its bed. A journey
 * that leaves a ward stay tells that ward; every other one tells its emergency department.
 */
export function journeySenderNoticeTo(
  movement: Journey,
  admissions: readonly Pick<Admission, "id" | "unitId">[],
): Notice["to"] {
  return movement.originUnitId !== undefined || movement.sourceAdmissionId !== undefined
    ? { role: "ward", placeId: sendingUnitId(movement, admissions) }
    : { role: "ed", placeId: movement.originEdId };
}
