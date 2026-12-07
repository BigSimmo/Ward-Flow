// MOCK-UP CARE-3: a current inpatient with no journey has no Movement to hold a form. This builds a
// synthetic stand-in (id "stay:<admission id>") so the Record a form sheet can list and choose them.
// Visual only: saving is refused by the sheet's normal refusal text.
import type { Admission } from "../ward-admissions";
import { isOpen } from "../ward-derivations";
import type { Movement, Unit } from "../ward-model";
import type { Patient } from "../ward-patients";

export const STAY_STAND_IN_PREFIX = "stay:";

export function isStayStandIn(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith(STAY_STAND_IN_PREFIX);
}

/** The Legal forms link for a stand-in: the id stays raw, as it is not a record-address code. */
export function stayRecordFormHref(admissionId: string): string {
  return `/bedchart/legal-forms?movement=${encodeURIComponent(STAY_STAND_IN_PREFIX + admissionId)}&record=1`;
}

export function stayStandInMovements(
  admissions: readonly Admission[],
  movements: readonly Movement[],
  patients: readonly Patient[],
): Movement[] {
  return admissions.flatMap((admission) => {
    if (admission.state !== "occupied" || !admission.patientId) return [];
    const patientId = admission.patientId;
    if (movements.some((movement) => movement.patientId === patientId && isOpen(movement))) return [];
    const patient = patients.find((candidate) => candidate.id === patientId);
    if (!patient) return [];
    return [
      {
        id: STAY_STAND_IN_PREFIX + admission.id,
        patientId,
        openedAt: admission.arrivedAt ?? admission.pulledAt ?? 0,
        acceptedUnitId: admission.unitId,
        admissionId: admission.id,
      } as unknown as Movement,
    ];
  });
}

/** "Moongate, Ilana · UM100038 · Graylands Adult Secure bed 12" */
export function stayPickerLabel(
  name: string,
  umrn: string,
  movement: Movement,
  admissions: readonly Admission[],
  units: readonly Unit[],
): string {
  const admission = admissions.find((candidate) => candidate.id === movement.admissionId);
  const unit = units.find((candidate) => candidate.id === admission?.unitId);
  const bed = admission?.bedNumber !== undefined ? ` bed ${admission.bedNumber}` : "";
  return `${name} · ${umrn} · ${unit?.name ?? "Ward"}${bed}`;
}
