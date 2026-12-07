// CARE-3: the Record a form sheet's words for a person already on a ward with no journey.
// The stand-in Movement itself, and the save that makes it real, are `ward-stay-form-movement.ts`.
import type { Admission } from "../ward-admissions";
import type { Movement, Unit } from "../ward-model";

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
