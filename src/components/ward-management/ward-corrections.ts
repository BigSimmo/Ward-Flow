import { formatInstantWithDay, type Instant } from "./ward-clock";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "./ward-flow-roles";

/**
 * CORRECTIONS THAT KEEP THE OLD ENTRY (Josh, 26 Dec 2026: "Identity, discharge, left ward"). The
 * recording desk or the coordinator may correct a person's identity details, a confirmed discharge
 * or a recorded departure. The entry that was wrong stays on the record, marked Corrected, with the
 * desk (a role, never a name) and the time. Exam outcomes, seclusion times and incidents are not
 * corrected this way.
 */
type Correction = { at: Instant; by: WardFlowRole };

/** A discharge confirmation taken back to expected (`REVERT_BED_RELEASE`). */
export type ConfirmationCorrection = Correction & { confirmedAt: Instant };

/** A departure recorded in error: the person is still here (`CORRECT_DEPARTURE`). */
export type DepartureCorrection = Correction & { leftAt: Instant };

/** The identity details a correction replaced (`CORRECT_PATIENT_IDENTITY`): only those that changed. */
export type IdentityCorrection = Correction & {
  umrn?: string;
  givenName?: string;
  familyName?: string;
  dateOfBirth?: string;
};

/** "Corrected by Coordinator, 10:42" */
export function correctedLine(correction: Correction, now: Instant): string {
  return `Corrected by ${WARD_FLOW_ROLE_LABELS[correction.by]}, ${formatInstantWithDay(correction.at, now)}`;
}

/** R2-14-6: correct a saved UMRN, name or date of birth. The four details are typed text. */
export type CorrectPatientIdentityEvent = {
  type: "CORRECT_PATIENT_IDENTITY";
  role: WardFlowRole;
  now: Instant;
  patientId: string;
  umrn: string;
  givenName: string;
  familyName: string;
  dateOfBirth: string;
  /** Away from the coordinator: the desk that recorded the person, which must be the one correcting. */
  registrationScope?: import("./ward-patient-registration").PatientRegistrationScope;
  /** The demo's calendar day, which can only tighten the latest date of birth (as `ADD_PATIENT`). */
  demoToday?: string;
};

/** R2-14-7: a departure "Recorded in error, still here". */
export type CorrectDepartureEvent = {
  type: "CORRECT_DEPARTURE";
  role: WardFlowRole;
  now: Instant;
  admissionId: string;
  actingUnitId: string;
};
