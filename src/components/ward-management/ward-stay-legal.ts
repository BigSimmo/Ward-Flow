import type { Admission, PlannedAdmission } from "@/components/ward-management/ward-admissions";
import type { LeaveBed, Movement, Referral } from "@/components/ward-management/ward-model";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import { classifyLegalStatus, legalStatusIsOnOrder } from "@/components/ward-management/ward-legal-status";
import { isDetained, isNotVoluntary } from "@/components/ward-management/ward-legal-meaning";

/**
 * A STAY'S LEGAL STATUS, READ ONE WAY (audit A3-1/A3-18, 13 Oct 2026). The movement that brought
 * the person is the record of the form and status; the patient record is the fallback. Used by the
 * absence task, the out-of-area cards and the return sheet, so they never disagree.
 */
export type StayLegalSource = {
  movements?: readonly Movement[];
  patients?: readonly Patient[];
  referrals?: readonly Referral[];
  plannedAdmissions?: readonly PlannedAdmission[];
};

/**
 * The movement that brought the stay. A stay can be linked either way: `admission.movementId`, or
 * only `movement.admissionId` (seeded stays and converted bookings keep `movementId: null`). Reading
 * one link alone missed an absent patient on an order (fresh audit S-1, 26 Oct 2026).
 */
export function stayMovement(admission: Admission, source: StayLegalSource): Movement | undefined {
  if (admission.movementId) return source.movements?.find((candidate) => candidate.id === admission.movementId);
  return source.movements?.find((candidate) => candidate.admissionId === admission.id);
}

/** The recorded legal status for a stay: the movement that brought them, the converted booking, then the record. */
export function stayLegalStatus(admission: Admission, source: StayLegalSource): string | undefined {
  const movement = stayMovement(admission, source);
  if (movement?.legalStatus) return movement.legalStatus;
  const planned =
    admission.plannedLegalStatus ??
    source.plannedAdmissions?.find((booking) => booking.state === "arrived" && booking.admissionId === admission.id)
      ?.legalStatus;
  if (planned) return planned;
  return resolveSubjectPatient(admission, source).patient?.legalStatus;
}

/**
 * WHETHER THE STAY AND THE PATIENT RECORD HOLD DIFFERENT LEGAL STATUSES (D-187 item 1, Q19; mechanics
 * and clock audit M13a, D-210 (Josh, 14 Nov 2026), ruling 5). The patient page's rule: both are kept,
 * the stay's status is the one shown, and one side recorded with the other not is a difference too.
 * The patient page and the TV wall read this, so the "statuses differ" mark appears on both or neither.
 */
export function legalStatusesDiffer(
  movement: Pick<Movement, "legalStatus"> | undefined,
  patient: Pick<Patient, "legalStatus"> | undefined,
): boolean {
  if (movement === undefined || patient === undefined) return false;
  // CARE-3: a stay's Movement made to hold a form says "Not recorded" when nothing is; that is the
  // same as a patient record with no status, not a difference.
  const notRecorded = (status: string | undefined) => classifyLegalStatus(status) === "not_recorded";
  if (notRecorded(movement.legalStatus) && notRecorded(patient.legalStatus)) return false;
  return movement.legalStatus !== patient.legalStatus;
}

/**
 * The same mark on LISTS (Movements, Out of area; review fix, 5 Dec 2026). A list row carries the
 * mark only when BOTH sources hold a recorded status and the two genuinely differ. A patient record
 * with no status yet is not a difference worth a mark on every row (it showed on about 20 of 22
 * Movements rows); the patient page still shows its one-side-recorded case through
 * `legalStatusesDiffer`, which D-210 ruling 5 keeps.
 */
export function legalStatusesDifferBothRecorded(
  movement: Pick<Movement, "legalStatus"> | undefined,
  patient: Pick<Patient, "legalStatus"> | undefined,
): boolean {
  if (!movement || !patient) return false;
  const recorded = (status: string | undefined) => classifyLegalStatus(status) !== "not_recorded";
  return (
    recorded(movement.legalStatus) && recorded(patient.legalStatus) && movement.legalStatus !== patient.legalStatus
  );
}

/** The patient page's words for the mark. */
export const LEGAL_STATUSES_DIFFER = "These two legal statuses differ. Check which is current.";

/** Both statuses named, with the mark: the bed panel, and each bed on the printed lists. */
export function legalStatusesDifferWords(record: string | undefined, stay: string): string {
  return `Patient record: ${record || "Not recorded"}. This stay: ${stay}. ${LEGAL_STATUSES_DIFFER}`;
}

/**
 * The sentence beside a recorded legal mismatch (`movement.legalMismatch`, FLAG_LEGAL_MISMATCH) at
 * the step that moves the person: the ED board, the patient page and Handover. A warning only, never
 * a block (D-16: recorded, never overridden). Wording approved by Josh, 14 Nov 2026 (R-LEGAL-4).
 */
export const LEGAL_MISMATCH_WARNING = "Legal status does not match this ward. Check before moving.";

/**
 * R-LEGAL-4 (Josh, 14 Nov 2026): the short chip for the same flag on lists (Search, Movements, the
 * Capacity ward drawer), with the sentence as its title. One pattern: chip on lists, sentence at
 * the moving step. Amber, display only.
 */
export const LEGAL_MISMATCH_CHIP = "Legal mismatch";

/**
 * Clinical hazard H-30 (5 Dec 2026): changing a journey's legal status edits the journey only, so a
 * booking made, or a bed pulled, before the change keeps the old status behind it. These read the
 * journey's own recorded changes (`statusChanges`, each with its time) against the time of the
 * booking or the pull. Display only; nothing is blocked (D-16) and nothing is written.
 */
export const LEGAL_STATUS_CHANGED_CHIP = "Legal status changed";
export const LEGAL_STATUS_CHANGED_TRANSPORT =
  "Legal status changed after this transport was booked. Check the booking.";
export const LEGAL_STATUS_CHANGED_BED =
  "Legal status changed after this bed was pulled. Check the bed and the paperwork.";

function legalChangedAfter(movement: Pick<Movement, "statusChanges">, at: number | undefined): boolean {
  // Q12: a change entered later was not known at the booking, whatever real time was typed for it.
  return at !== undefined && (movement.statusChanges ?? []).some((change) => (change.recordedAt ?? change.at) > at);
}

/** An open transport booking made before the latest legal status change. */
export function legalChangedSinceBooking(movement: Pick<Movement, "statusChanges" | "transport" | "closure">): boolean {
  const job = movement.transport;
  if (!job || movement.closure || job.cancelledAt !== undefined || job.arrivedAt !== undefined) return false;
  return legalChangedAfter(movement, job.bookedAt);
}

/** A held (pulled) bed whose person arrived at a new legal status after the pull. */
export function legalChangedSincePull(
  movement: Pick<Movement, "statusChanges" | "stage" | "closure" | "stageChanges">,
): boolean {
  if (movement.stage !== "pulled" || movement.closure) return false;
  const pull = movement.stageChanges?.findLast((change) => change.to === "pulled");
  return legalChangedAfter(movement, pull?.at);
}

/** The open journeys accepted for one ward whose recorded legal mismatch still stands (R-LEGAL-4). */
export function currentLegalMismatchesFor(movements: readonly Movement[], unitId: string): Movement[] {
  return movements.filter((movement) => movement.acceptedUnitId === unitId && hasCurrentLegalMismatch(movement));
}

/**
 * Whether a recorded legal mismatch still describes this journey: it names the ward that accepted
 * the person, the journey is open, and the recorded status is still the kind the flag named. A flag
 * for a ward the journey has moved on from, or a status since changed, shows nothing. Read only;
 * the stored flag is never changed here.
 */
export function hasCurrentLegalMismatch(
  movement: Pick<Movement, "legalMismatch" | "acceptedUnitId" | "legalStatus" | "closure"> | undefined,
): boolean {
  const flag = movement?.legalMismatch;
  if (!movement || !flag || movement.closure || flag.unitId !== movement.acceptedUnitId) return false;
  return flag.kind === "voluntary_on_locked_ward"
    ? movement.legalStatus === "Voluntary"
    : isNotVoluntary(movement.legalStatus);
}

/** Whether the stay's own journey and its patient record differ, read as the patient page reads them. */
export function stayLegalStatusesDiffer(admission: Admission, source: StayLegalSource): boolean {
  return legalStatusesDiffer(stayMovement(admission, source), resolveSubjectPatient(admission, source).patient);
}

/** The list-row reading of the same, for the Out of area table: both statuses when both are recorded and differ. */
export function stayDifferingLegalStatuses(
  admission: Admission,
  source: StayLegalSource,
): { stay: string; record: string } | undefined {
  const movement = stayMovement(admission, source);
  const patient = resolveSubjectPatient(admission, source).patient;
  if (!movement || !patient?.legalStatus || !legalStatusesDifferBothRecorded(movement, patient)) return undefined;
  return { stay: movement.legalStatus, record: patient.legalStatus };
}

/** On an order: a recorded status that is not voluntary (`legalStatusIsOnOrder`). Not recorded is not assumed either way. */
export function isOnOrder(status: string | undefined): boolean {
  return legalStatusIsOnOrder(status);
}

/**
 * The short legal word for a stay's second line: "Form 6A" with its register title when a form is recorded and the person
 * is on an order, else the recorded status in its shortest words, or undefined when nothing is
 * recorded. The word comes from `classifyLegalStatus`, not from `isOnOrder`: that yes/no is
 * fail-safe for the absence steps and would call a CTO, a referral or "Not recorded"
 * "Involuntary" (production audit 24 Oct 2026, EDR-02). A recorded status only; nothing is computed.
 */
export function stayLegalShort(admission: Admission, source: StayLegalSource): string | undefined {
  const status = stayLegalStatus(admission, source);
  const kind = classifyLegalStatus(status);
  if (status === undefined || kind === "not_recorded") return undefined;
  if (kind === "voluntary") return "Voluntary";
  // Audit H4 (14 Nov 2026): the one current legal position. A form a person recorded as ended is not
  // named as the person's authority; the recorded status says where they stand.
  const position = currentLegalPosition(stayMovement(admission, source));
  const code = position.ended ? undefined : position.form?.code;
  // H-0842: the form reads with its register title, never the bare code.
  if (code) return legalFormName({ code });
  if (kind === "cto") return "CTO";
  if (kind === "referred") return "Referred for exam";
  if (kind === "detained")
    return /^detained awaiting examination$/i.test(status.trim()) ? "Awaiting exam" : "Involuntary";
  return "Status unrecognised";
}

/**
 * A3-13: "absent without leave" is the term for a person on an order, so a voluntary patient's
 * recorded absence reads "Not back from leave" (D-493). Either source reading involuntary wins, as in
 * the reducer's guards. The patient page, Ward home and its arrivals panel all read this. Words only.
 */
export function absenceVoluntary(record: Movement | undefined, patient: Patient | undefined): boolean {
  // A movement that did not proceed is history; an arrival's status stays in force for the stay.
  const movement = record?.closure && record.closure.outcome !== "arrived" ? undefined : record;
  const status = movement?.legalStatus ?? patient?.legalStatus ?? "";
  return /^voluntary\b/i.test(status.trim()) && !isDetained(patient?.legalStatus);
}

/**
 * `absenceVoluntary` for a stay: its own movement and its patient record. A stay whose booking says
 * anything but Voluntary counts as on an order (D-332), so it never reads as voluntary here.
 */
export function stayAbsenceVoluntary(admission: Admission, source: StayLegalSource): boolean {
  if (awayStayCountsAsOnOrder(admission, source)) return false;
  return absenceVoluntary(stayMovement(admission, source), resolveSubjectPatient(admission, source).patient);
}

/**
 * Item 3 (30 Nov 2026 rulings): whether a held leave bed's passed return time raises "Return time
 * has passed". Not for an absence (its own row), a departed stay or a recorded Voluntary; "legal
 * status not recorded", including a blank status, counts as on an order.
 */
/**
 * D-332 (Josh, 2 Dec 2026), item 2: the fail-safe rule for a person away from the ward. Only a
 * recorded Voluntary is left out; "legal status not recorded", a blank status included, counts as on
 * an order (as D-69). The absence row and the return-passed row both read this.
 */
export function awayStayCountsAsOnOrder(admission: Admission, source: StayLegalSource): boolean {
  return classifyLegalStatus(stayLegalStatus(admission, source)) !== "voluntary";
}

export function leaveReturnPassedApplies(
  leaveBed: Pick<LeaveBed, "expectedReturn" | "absentWithoutLeave">,
  admission: Admission | undefined,
  source: StayLegalSource,
): admission is Admission {
  if (leaveBed.absentWithoutLeave || !admission || admission.state === "departed") return false;
  return awayStayCountsAsOnOrder(admission, source);
}
