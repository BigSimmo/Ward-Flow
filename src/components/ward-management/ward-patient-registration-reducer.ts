import type { WardFlowState } from "./ward-flow-reducer";
import type { AuditDecision } from "./ward-audit";
import type { WardFlowEvent } from "./ward-flow-events";
import type { CorrectPatientIdentityEvent } from "./ward-corrections";
import type { RecordPatientUmrnEvent } from "./ward-patient-umrn-events";
import {
  ADMIN_DETAIL_FIELDS,
  GENDERS,
  sameRecordNumber,
  UMRN_PLACEHOLDER_REFUSAL,
  umrnIsPlaceholder,
  type AdminDetailField,
  type Patient,
} from "./ward-patients";
import { DOUBLE_RECORD_REFUSAL, hasPossibleDoubleRecord } from "./ward-double-record";
import { isCalendarDay, isPatientRegistrationScope, latestDateOfBirth } from "./ward-patient-registration";
import { RECORDED_SEXES } from "./ward-model-vocabulary";
import { ABORIGINAL_OR_TORRES_STRAIT_ISLANDER_STATUSES } from "./ward-patient-aboriginal-status";

// The bound lives in `ward-patient-registration.ts` so Add patient can share it without loading this
// lazy slice; it is still read from here beside `dateOfBirthProblem`.
export { latestDateOfBirth };

/**
 * Why a date of birth cannot be stored, or undefined when it can (production audit 24 Oct 2026,
 * ENG-02). It must be a real "YYYY-MM-DD" calendar date, not before 1900 and not after `today`'s
 * Perth calendar day, or after `demoDay` when that is a real calendar day before it (H-0372: the
 * caller's demo day can only tighten the bound). The wording never quotes the caller's text.
 */
export function dateOfBirthProblem(dateOfBirth: unknown, today: Date, demoDay?: unknown): string | undefined {
  if (!isCalendarDay(dateOfBirth)) {
    return typeof dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)
      ? "ADD_PATIENT date of birth is not a real calendar date"
      : "ADD_PATIENT date of birth must be a date written YYYY-MM-DD";
  }
  if (dateOfBirth < "1900-01-01") return "ADD_PATIENT date of birth is before 1900";
  if (dateOfBirth > latestDateOfBirth(today, demoDay)) return "ADD_PATIENT date of birth is in the future";
  return undefined;
}

/** Registration mutation; the reducer's event permission and audit wrapper remain authoritative. */
export function reducePatientRegistration(
  state: WardFlowState,
  event: Extract<WardFlowEvent, { type: "ADD_PATIENT" }>,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
): WardFlowState {
  // Keep a bounded source-desk association until a referral/encounter exists.
  if (event.registrationScope !== undefined && !isPatientRegistrationScope(event.registrationScope, state.units)) {
    return reject(state, event, "ADD_PATIENT registration scope must name a known source desk");
  }
  //
  // `event.gender` is optional; membership-checked rather than trusted from the type.
  if (event.gender !== undefined && !GENDERS.includes(event.gender)) {
    return reject(state, event, "ADD_PATIENT gender must be chosen from GENDERS");
  }
  // WT-05 (walk-through, 26 Oct 2026): recorded sex is asked once here and carried to every later
  // step. Optional like gender; "Not recorded" is the key absent, never stored as a value.
  if (event.sex !== undefined && !RECORDED_SEXES.some((sex) => sex === event.sex && sex !== "Not recorded")) {
    return reject(state, event, "ADD_PATIENT sex must be chosen from RECORDED_SEXES");
  }
  // Finding 51 (Josh, 27 Oct 2026): saved when answered, never required.
  const indigenous = event.aboriginalOrTorresStraitIslanderStatus;
  if (indigenous !== undefined && !ABORIGINAL_OR_TORRES_STRAIT_ISLANDER_STATUSES.some((s) => s === indigenous)) {
    return reject(
      state,
      event,
      "ADD_PATIENT Aboriginal or Torres Strait Islander status must be chosen from the listed answers",
    );
  }
  // ENG-02 (production audit 24 Oct 2026): the form's non-blank rule is not the only guard. Any
  // desk calling the server reaches this reducer, and a person with no record number or name
  // cannot be matched. Trimmed values are checked and stored.
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const umrn = text(event.umrn);
  const givenName = text(event.givenName);
  const familyName = text(event.familyName);
  // FLOW-17 (D-441 item 5): "to allocate later" is a stated choice, never a blank UMRN by accident.
  const toAllocate = event.umrnToAllocate === true;
  if (event.umrnToAllocate !== undefined && !toAllocate) {
    return reject(state, event, "ADD_PATIENT umrnToAllocate must be true when it is given");
  }
  if (toAllocate && umrn !== "") return reject(state, event, "ADD_PATIENT has a UMRN and UMRN to allocate later");
  if (umrn === "" && !toAllocate) return reject(state, event, "ADD_PATIENT needs a UMRN");
  // REG-45 (D-771): a word such as "TBC" is no record number. The rule RECORD_PATIENT_UMRN already uses.
  if (umrn !== "" && umrnIsPlaceholder(umrn)) return reject(state, event, UMRN_PLACEHOLDER_REFUSAL);
  if (givenName === "" || familyName === "") return reject(state, event, "ADD_PATIENT needs a given and a family name");
  // The reducer holds no calendar day of its own, so the upper bound is the real date, tightened to
  // the caller's demo day when one is sent (H-0372, TC2-10: a loaded scenario can set the demo day
  // before the real date). A missing or malformed demo day falls back to the real date.
  const dateProblem = dateOfBirthProblem(event.dateOfBirth, new Date(), event.demoToday);
  if (dateProblem !== undefined) return reject(state, event, dateProblem);
  // Defensive uniqueness check: Reject duplicate UMRNs to prevent split clinical records
  // A UMRN to allocate is no record number: it never matches another blank one (FLOW-17).
  const existingPatient = umrn === "" ? undefined : state.patients.find((p) => sameRecordNumber(p.umrn, umrn));
  if (existingPatient) {
    return reject(state, event, `ADD_PATIENT UMRN collision: ${umrn} already belongs to patient ${existingPatient.id}`);
  }
  // Q28c (clinical sitting 26 Dec 2026): checks every record, not only the ones the desk can see. It
  // asks once and never blocks: the same request with `doubleRecordChecked` goes through.
  if (event.doubleRecordChecked !== undefined && event.doubleRecordChecked !== true) {
    return reject(state, event, "ADD_PATIENT doubleRecordChecked must be true when it is given");
  }
  if (
    !event.doubleRecordChecked &&
    hasPossibleDoubleRecord(state.patients, { givenName, familyName, dateOfBirth: event.dateOfBirth })
  ) {
    return reject(state, event, DOUBLE_RECORD_REFUSAL);
  }
  // Optional typed details: blank/whitespace means "not yet recorded" (key absent), never store "".
  const optional = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
  const suburb = optional(event.suburb);
  // RF7 (Josh, 3 Nov 2026): the rest of the person's details, each optional and never blocking.
  // Note 3 (Josh, 8 Nov 2026): and the clerk's administrative details, on the same terms.
  const typedDetails: Partial<
    Pick<
      Patient,
      "preferredName" | "address" | "generalPractitioner" | "catchmentCommunityTeam" | "interpreterLanguage"
    > &
      Record<AdminDetailField, string>
  > = {};
  for (const key of [
    "preferredName",
    "address",
    "generalPractitioner",
    "catchmentCommunityTeam",
    "interpreterLanguage",
    ...ADMIN_DETAIL_FIELDS,
  ] as const) {
    const value = optional(event[key]);
    if (value !== undefined) typedDetails[key] = value;
  }
  const patient: Patient = {
    id: `PT-A${String(state.patientSequence + 1).padStart(2, "0")}`,
    umrn,
    givenName,
    familyName,
    dateOfBirth: event.dateOfBirth,
    // Spread in only when supplied: "not yet recorded" is the key absent, never
    // present-and-`undefined`.
    ...(event.gender === undefined ? {} : { gender: event.gender }),
    ...(event.sex === undefined ? {} : { sex: event.sex }),
    ...(suburb === undefined ? {} : { suburb }),
    ...typedDetails,
    ...(indigenous === undefined ? {} : { aboriginalOrTorresStraitIslanderStatus: indigenous }),
    // v10 pass 2: when the record was added, so Add patient can count "Added today".
    addedAt: event.now,
    ...(event.registrationScope === undefined ? {} : { registrationScope: event.registrationScope }),
  };
  return { ...state, patients: [...state.patients, patient], patientSequence: state.patientSequence + 1 };
}

/**
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026, mock-up first): fill a UMRN that was "to allocate later".
 * Only a blank UMRN is filled, once; a recorded UMRN is never changed here. The same uniqueness rule
 * as `ADD_PATIENT`: a UMRN already on another record is refused, so records are never split.
 */
export function reducePatientUmrn(
  state: WardFlowState,
  event: RecordPatientUmrnEvent | CorrectPatientIdentityEvent,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
  decision: AuditDecision,
): WardFlowState {
  if (event.type === "CORRECT_PATIENT_IDENTITY") return reducePatientIdentityCorrection(state, event, reject, decision);
  const patient = state.patients.find((candidate) => candidate.id === event.patientId);
  if (!patient) return reject(state, event, `no patient found for id ${String(event.patientId)}`);
  if (patient.umrn.trim() !== "") return reject(state, event, "This person already has a UMRN");
  const umrn = typeof event.umrn === "string" ? event.umrn.trim() : "";
  if (umrn === "") return reject(state, event, "RECORD_PATIENT_UMRN needs a UMRN");
  if (umrnIsPlaceholder(umrn)) return reject(state, event, UMRN_PLACEHOLDER_REFUSAL);
  const owner = state.patients.find((other) => other.id !== patient.id && sameRecordNumber(other.umrn, umrn));
  if (owner) return reject(state, event, "This UMRN is already on file.");
  decision.outcome = "accepted";
  decision.reasonCode = "none";
  return {
    ...state,
    patients: state.patients.map((candidate) => (candidate.id === patient.id ? { ...candidate, umrn } : candidate)),
  };
}

/**
 * R2-14-6 (Josh, 26 Dec 2026): correct a saved UMRN, name or date of birth. The recording desk or the
 * coordinator only. The same checks as `ADD_PATIENT`, so a UMRN on another record is still refused
 * and records never split. What was replaced stays on the record, marked Corrected.
 */
function reducePatientIdentityCorrection(
  state: WardFlowState,
  event: CorrectPatientIdentityEvent,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
  decision: AuditDecision,
): WardFlowState {
  const patient = state.patients.find((candidate) => candidate.id === event.patientId);
  if (!patient) return reject(state, event, `no patient found for id ${String(event.patientId)}`);
  const recordedBy = patient.registrationScope;
  if (
    event.role !== "coordinator" &&
    (recordedBy === undefined ||
      recordedBy.kind !== event.registrationScope?.kind ||
      recordedBy.placeId !== event.registrationScope.placeId)
  )
    return reject(state, event, "Only the desk that recorded this person, or the coordinator, can correct this");
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const typed = {
    umrn: text(event.umrn),
    givenName: text(event.givenName),
    familyName: text(event.familyName),
    dateOfBirth: text(event.dateOfBirth),
  };
  // A UMRN still to allocate stays blank; a recorded one is never blanked.
  if (typed.umrn === "" && patient.umrn.trim() !== "") return reject(state, event, "Type the UMRN");
  if (typed.givenName === "" || typed.familyName === "") return reject(state, event, "Type a given and a family name");
  const replaced: Partial<typeof typed> = {};
  for (const key of ["umrn", "givenName", "familyName", "dateOfBirth"] as const)
    if (typed[key] !== patient[key]) replaced[key] = patient[key];
  if (Object.keys(replaced).length === 0) return reject(state, event, "Nothing has changed");
  if (replaced.umrn !== undefined) {
    if (umrnIsPlaceholder(typed.umrn)) return reject(state, event, "Type the real UMRN, not a placeholder.");
    if (state.patients.some((other) => other.id !== patient.id && sameRecordNumber(other.umrn, typed.umrn)))
      return reject(state, event, "This UMRN is already on file.");
  }
  if (replaced.dateOfBirth !== undefined && dateOfBirthProblem(typed.dateOfBirth, new Date(), event.demoToday))
    return reject(state, event, "Type a real date of birth, not before 1900 and not after today");
  decision.outcome = "accepted";
  decision.reasonCode = "none";
  const corrected: Patient = {
    ...patient,
    ...typed,
    identityCorrections: [...(patient.identityCorrections ?? []), { at: event.now, by: event.role, ...replaced }],
  };
  return {
    ...state,
    patients: state.patients.map((candidate) => (candidate.id === patient.id ? corrected : candidate)),
  };
}
