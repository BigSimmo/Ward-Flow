import { duplicateCandidates, type Patient, type PatientIdentityDraft } from "./ward-patients";

/**
 * Compare name and date of birth before a patient is added (clinical sitting 26 Dec 2026, Q28c).
 * The screens warn from the records the desk can see. The engine holds every record, so it asks once
 * when the match is outside the desk's view. It says only that a match exists, never whose it is.
 */
export const DOUBLE_RECORD_TITLE = "Possible double record.";
export const DOUBLE_RECORD_NOTE = "Same name and date of birth. Open the record to check before adding.";
export const DOUBLE_RECORD_REFUSAL =
  "Possible double record. Same name and date of birth as a record already held. Check, then press add again if this is a different person.";

export function hasPossibleDoubleRecord(patients: readonly Patient[], draft: Omit<PatientIdentityDraft, "umrn">) {
  return duplicateCandidates(patients, { ...draft, umrn: "" }).sameNameSameBirthDate.length > 0;
}

/** The identity a person was warned about, so a changed name or date of birth is asked about again. */
export function doubleRecordKey(draft: Omit<PatientIdentityDraft, "umrn">): string {
  return JSON.stringify([
    draft.givenName.trim().toLowerCase(),
    draft.familyName.trim().toLowerCase(),
    draft.dateOfBirth.trim(),
  ]);
}
