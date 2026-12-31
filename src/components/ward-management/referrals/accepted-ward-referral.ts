import { recordedNotMedicallyCleared } from "../ward-medical-clearance";
import type { Admission } from "../ward-admissions";
import { isClockBreached, type Instant } from "../ward-clock";
import { isWaitingInEd } from "../ward-ed-presence";
import { currentLegalPosition, FORM_RECORDED_ENDED } from "../ward-legal-form-progression";
import { typedTimePhrase } from "../ward-legal-time-as-typed";
import type { LegalStatus, Movement, Referral, Unit } from "../ward-model";
import type { Observation } from "../ward-observation";
import { acceptedAddressing } from "../ward-referrals";
import { SELECTABLE_LEGAL_FORMS } from "../ward-legal-forms";
import { allEmergencyDepartments } from "../ward-sites";
import { acceptedWardOf, startsAcceptedJourneyAtEd } from "./accepted-awaiting-pull";

export {
  acceptedWardOf,
  acceptedReferralsAwaitingPull,
  acceptedPullDesk,
  PULL_DESK_REFUSAL,
  type AcceptedAwaitingPull,
} from "./accepted-awaiting-pull";

/**
 * The newest referral for this person that a ward has accepted and that still waits on the ward's
 * next step: no bed held on the accepted arm yet, and no movement or admission raised from it. An
 * acceptance with a held bed, or one whose placement already happened (even a stay that has since
 * ended), is not "accepted, no bed held".
 */
export function acceptedWardReferralFor(
  patientId: string | undefined,
  referrals: readonly Referral[],
  units: readonly Pick<Unit, "id" | "name">[],
  placements: {
    movements?: readonly Pick<Movement, "referralId">[];
    admissions?: readonly Pick<Admission, "referralId">[];
  } = {},
): ({ referral: Referral } & NonNullable<ReturnType<typeof acceptedWardOf>>) | undefined {
  if (patientId === undefined) return undefined;
  for (let index = referrals.length - 1; index >= 0; index -= 1) {
    const referral = referrals[index]!;
    if (referral.patientId !== patientId) continue;
    const ward = acceptedWardOf(referral, units);
    if (!ward) continue;
    if (acceptedAddressing(referral)?.heldBedNumber !== undefined) return undefined;
    const placed =
      placements.movements?.some((movement) => movement.referralId === referral.id) === true ||
      placements.admissions?.some((admission) => admission.referralId === referral.id) === true;
    return placed ? undefined : { referral, ...ward };
  }
  return undefined;
}

/** What a one-step pull can reuse, and where each value came from. Absent means nothing recorded. */
export type RecordedPullDetails = {
  legalStatus?: LegalStatus;
  /** A form code, or `null` when the ED board records no form. Absent when there is no ED record. */
  legalFormCode?: string | null;
  /** The due time a person typed on the ED board's form. Carried, never computed. */
  legalFormDueAt?: Instant;
  observation?: Observation;
  /** Where the legal form and observation came from: the person's open journey on the ED board. */
  fromEdBoard: boolean;
  /**
   * D-210 (Josh, 14 Nov 2026), ruling 7 (audit H5): the ED board's form had ended, so it is shown as
   * information only and the form is left "Not recorded". `typedEndAt` is the typed expiry that has
   * gone by, when that is how it ended; absent when a person recorded the form as ended.
   */
  endedForm?: { code: string; typedEndAt?: Instant };
  /**
   * S4 (clinical sitting 26 Dec 2026): the form the referral named, "Form 3A", when the ED board does
   * not hold that form or there is no ED record. Shown beside the choices, never chosen for the desk (D-188).
   */
  referralSaid?: string;
  /** D-562 item 9: a ward-to-ward transfer's form, filled from the referral for staff to confirm. */
  confirmForm?: true;
  /** Q27a: someone recorded "Not medically cleared" on the referral or on the person's ED wait. */
  notCleared?: true;
};

/** "Form 3B ended 10:32 as typed", or "Form 3B ended, recorded as ended": information, never a pre-fill. */
export function endedFormWords(
  ended: NonNullable<RecordedPullDetails["endedForm"]>,
  now: Instant,
  dayZero: Date | undefined,
): string {
  if (ended.typedEndAt === undefined) return `Form ${ended.code} ended (${FORM_RECORDED_ENDED.toLowerCase()})`;
  return `Form ${ended.code} ${typedTimePhrase(ended.typedEndAt, now, dayZero)}`;
}

/**
 * WS-03 (workflow speed audit, 26 Oct 2026): the legal details already recorded for this person,
 * so pulling the bed does not ask for them again. The person's open wait on the referring ED's
 * board is the newest record of legal status, form and observation level; the referral's own
 * recorded legal status is used when there is no such wait. Nothing is derived: a form is never
 * worked out from a status, and an observation level is never inferred.
 */
export function recordedPullDetails(
  referral: Referral,
  movements: readonly Movement[],
  /** The board clock, so a typed expiry that has gone by is never copied forward (ruling 7). */
  now?: Instant,
): RecordedPullDetails {
  const ed = allEmergencyDepartments().find((place) => place.siteCode === referral.originSiteCode);
  const edWait =
    referral.patientId === undefined || !startsAcceptedJourneyAtEd(referral.source) || !ed
      ? undefined
      : movements
          .filter(
            (movement) =>
              movement.patientId === referral.patientId &&
              movement.originEdId === ed.id &&
              movement.referralId !== referral.id &&
              isWaitingInEd(movement),
          )
          .sort((a, b) => b.openedAt - a.openedAt)[0];
  const referralStatus = LEGAL_STATUSES.find((status) => status === referral.intake?.legalStatus);
  // WT-06 (walk-through, 26 Oct 2026): the referral's one Legal status answer is either Voluntary or
  // the form the referrer chose ("Form 1A"). A chosen form is carried as that form; no status is
  // worked out from it, and no form from a status.
  const referralForm = SELECTABLE_LEGAL_FORMS.find((form) => referral.intake?.legalStatus === `Form ${form.code}`);
  const notCleared =
    referral.medicalClearance?.cleared === false || (edWait && recordedNotMedicallyCleared(edWait, []))
      ? { notCleared: true as const }
      : {};
  // D-562 item 9: on a ward-to-ward transfer the form the sending ward named is not asked again. It is
  // filled in and staff confirm it by pulling the bed. No status is worked out from it (WT-06).
  const wardTransfer = referral.source === "psychiatric_ward" && referral.originUnitId !== undefined;
  if (!edWait && wardTransfer && referralForm)
    return {
      ...notCleared,
      legalFormCode: referralForm.code,
      confirmForm: true,
      ...(referralStatus ? { legalStatus: referralStatus } : {}),
      fromEdBoard: false,
    };
  // S4 (clinical sitting 26 Dec 2026): with no ED record the referral's form is shown, never chosen, so
  // the desk still picks the status and the form (D-188).
  if (!edWait)
    return {
      ...notCleared,
      ...(referralForm ? { referralSaid: `Form ${referralForm.code}` } : {}),
      ...(referralStatus ? { legalStatus: referralStatus } : {}),
      fromEdBoard: false,
    };
  // D-210 (Josh, 14 Nov 2026), ruling 7 (audit H5): read through the one current legal position. A
  // form a person recorded as ended, or one whose typed expiry has gone by, is never copied onto the
  // new journey: it is shown as information and the form is left "Not recorded".
  const position = currentLegalPosition(edWait);
  const said = {
    ...notCleared,
    ...(referralForm && position.form?.code !== referralForm.code ? { referralSaid: `Form ${referralForm.code}` } : {}),
  };
  const passedAt =
    now !== undefined && position.dueAt !== undefined && isClockBreached(position.dueAt, now)
      ? position.dueAt
      : undefined;
  if (position.form && (position.ended || passedAt !== undefined)) {
    return {
      legalStatus: edWait.legalStatus,
      endedForm: { code: position.form.code, ...(passedAt === undefined ? {} : { typedEndAt: passedAt }) },
      observation: edWait.observation,
      fromEdBoard: true,
      ...said,
    };
  }
  // S4: the board holds no form but the referral named one. "No form" would hide that, and the two
  // records disagree, so the status and form are both left for the desk to choose.
  if (!position.form && referralForm) return { observation: edWait.observation, fromEdBoard: true, ...said };
  return {
    legalStatus: edWait.legalStatus,
    legalFormCode: position.form?.code ?? null,
    ...(position.dueAt === undefined ? {} : { legalFormDueAt: position.dueAt }),
    observation: edWait.observation,
    fromEdBoard: true,
    ...said,
  };
}

/** Every `LegalStatus`, in the order the pickers list them. */
export const LEGAL_STATUSES: readonly LegalStatus[] = [
  "Voluntary",
  "Referred for psychiatric examination",
  "Detained awaiting examination",
  "Involuntary inpatient",
];
