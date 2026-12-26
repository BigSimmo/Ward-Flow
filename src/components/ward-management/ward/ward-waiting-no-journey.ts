import type { Admission } from "@/components/ward-management/ward-admissions";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type { Movement } from "@/components/ward-management/ward-model";
import type { PatientResolutionSubject, ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";

/**
 * D-704: people recorded as waiting for a bed in this ward with no journey, so no start time. Anyone
 * with an open journey is already listed by it and is left out. With no UMRN to compare, the person
 * is kept: showing someone twice is safer than showing nobody. No bed is pulled for any of them.
 */
export function waitingWithNoJourney(
  unitId: string,
  admissions: readonly Admission[],
  movements: readonly Movement[],
  identityOf: (subject: PatientResolutionSubject) => Pick<ResolvedPatientInfo, "umrn">,
): Admission[] {
  const waiting = admissions.filter(
    (stay) => stay.unitId === unitId && stay.state === "waitlisted" && stay.movementId == null,
  );
  if (waiting.length === 0) return waiting;
  const open = movements.filter(isOpen);
  const stayIds = new Set(open.map((movement) => movement.admissionId));
  const umrns = new Set(open.map((movement) => identityOf(movement).umrn).filter((umrn) => /\d/u.test(umrn)));
  return waiting.filter((stay) => !stayIds.has(stay.id) && !umrns.has(identityOf(stay).umrn));
}
