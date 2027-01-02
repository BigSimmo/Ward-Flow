import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  hasNewerJourney,
  isLostOnTheWay,
  lastRecordedPlace,
  tripEndedWords,
} from "@/components/ward-management/ward-still-listed";
import { byPlannedArrival, PLANNED_ADMISSION_CANCEL_REASON_LABELS } from "../ward-admissions";
import type { Admission, PlannedAdmission } from "../ward-admissions";
import type { Instant } from "../ward-clock";
import type { Movement, Referral } from "../ward-model";
import type { CommunitySenderCopy } from "../ward-referral-visibility";
import { isAwaitingAnswer, referralAllWardsDeclined, referralState } from "../ward-referrals";
import { referralPresentation, type SenderReferralPresentation } from "../ward-partial-view-presenters";
import { isOwnStay } from "./patient-now-adapter";

/**
 * Audit 16 A16-11 and root cause 6.2 (Josh approved, 13 Nov 2026): a person whose only open record
 * is a referral or a booked planned admission is not "Not active". The page's state used to come
 * from the journey and the ward stay alone, so a referral still awaiting an answer read "Not
 * active ... No open referral". These read the other open records so the page can say what is open.
 *
 * "Awaiting an answer" is the rule the Patients list already uses (`search/patient-census.ts`):
 * the referral is still queued and at least one arm is awaiting an answer (not withdrawn). An
 * accepted referral is read by `acceptedWardReferralFor`, which the page already uses.
 *
 * The patient link is read only through `isOwnStay`, the patient page's one approved reader for the
 * person in focus (archived D-14), so this file never reads the link itself.
 */
export type OpenReferral = {
  referralId: string;
  raisedAt: Instant;
  /** Arms still awaiting an answer from a psychiatric ward. */
  wards: number;
  /** Every arm still awaiting an answer, wards included. */
  places: number;
  /** True when every arm awaiting an answer is a community team (no bed is being asked for). */
  communityOnly: boolean;
  /** Every ward asked has declined, and nobody has closed it (Q13, 26 Dec 2026). */
  everyWardDeclined?: true;
  /** This desk sent it and its copy does not say who was asked (FD-23). */
  sent?: true;
};

/** The newest referral for this person that is still awaiting an answer, or undefined. */
export function openReferralFor(
  patientId: string | undefined,
  referrals: readonly Referral[],
): OpenReferral | undefined {
  if (patientId === undefined) return undefined;
  let newest: OpenReferral | undefined;
  for (const referral of referrals) {
    if (!isOwnStay(referral, patientId) || referralState(referral) !== "queued") continue;
    const awaiting = referral.destinations.filter(isAwaitingAnswer);
    if (awaiting.length === 0) continue;
    if (newest && newest.raisedAt >= referral.raisedAt) continue;
    newest = {
      referralId: referral.id,
      raisedAt: referral.raisedAt,
      wards: awaiting.filter((arm) => arm.destination.kind === "psychiatric_ward").length,
      places: awaiting.length,
      communityOnly: awaiting.every((arm) => arm.destination.kind === "community_team"),
    };
  }
  return newest;
}

/**
 * D-567: a sending desk's copy leaves out who was asked and what they said (FD-23), so what stands
 * is read from the outcome it is told, as Referrals reads it. `rest` holds the referrals this desk
 * reads from the record, the only ones its reading of "waiting for triage" may use.
 */
export function senderReferralsFor(
  patientId: string | undefined,
  referrals: readonly Referral[],
  summaryFor: (referral: Referral) => SenderReferralPresentation,
) {
  const mine = referrals
    .filter((referral) => patientId !== undefined && isOwnStay(referral, patientId))
    .map((referral) => ({ referral, shown: referralPresentation(referral, summaryFor(referral)) }))
    .filter(({ shown }) => shown.kind !== "record")
    .sort((a, b) => b.referral.raisedAt - a.referral.raisedAt);
  let open: OpenReferral | undefined;
  let outcome: "declined" | "withdrawn" | "closed" | undefined;
  for (const { referral, shown } of mine) {
    if (shown.kind === "unavailable") continue;
    if (shown.state === "queued" && !shown.withdrawn && !shown.closed)
      open ??= {
        referralId: referral.id,
        raisedAt: referral.raisedAt,
        wards: 0,
        places: 0,
        communityOnly: false,
        sent: true,
      };
    else
      outcome ??= shown.withdrawn
        ? "withdrawn"
        : shown.state === "declined"
          ? "declined"
          : shown.closed
            ? "closed"
            : undefined;
  }
  const told = new Set(mine.map(({ referral }) => referral.id));
  return { open, outcome, rest: referrals.filter((referral) => !told.has(referral.id)) };
}

/** What still waits for an answer: the record's own reading first, then what a sending desk is told. */
export function awaitingReferralFor(
  patientId: string | undefined,
  referrals: readonly Referral[],
  sent: OpenReferral | undefined,
): OpenReferral | undefined {
  return openReferralFor(patientId, referrals) ?? everyWardDeclinedReferralFor(patientId, referrals) ?? sent;
}

/**
 * R2-13-01, Q3 and Q13 (clinical sitting 26 Dec 2026): a referral every ward declined stays listed
 * until someone closes it, so the page never says "No open referral" or hides what it recorded.
 */
export function everyWardDeclinedReferralFor(
  patientId: string | undefined,
  referrals: readonly Referral[],
): OpenReferral | undefined {
  if (patientId === undefined) return undefined;
  const [newest] = referrals
    .filter((referral) => isOwnStay(referral, patientId) && referralAllWardsDeclined(referral))
    .sort((a, b) => b.raisedAt - a.raisedAt);
  if (!newest) return undefined;
  const wards = newest.destinations.filter((arm) => arm.destination.kind === "psychiatric_ward").length;
  return {
    referralId: newest.id,
    raisedAt: newest.raisedAt,
    wards,
    places: newest.destinations.length,
    communityOnly: false,
    everyWardDeclined: true,
  };
}

/**
 * NEW-32: a referral this community team sent that was accepted, with nobody admitted yet. The
 * team's copy names no ward (D-657), so the accepted ward cannot be read from it, but the referral
 * is still open and the page must not say otherwise.
 */
export function acceptedSentReferralFor(
  patientId: string | undefined,
  referrals: readonly CommunitySenderCopy[],
): CommunitySenderCopy | undefined {
  if (patientId === undefined) return undefined;
  return referrals.find((referral) => isOwnStay(referral, patientId) && referral.sentOutcome?.kind === "accepted");
}

/** The person's next planned admission that is still booked (not cancelled, not arrived), or undefined. */
export function bookedPlannedAdmissionFor(
  patientId: string | undefined,
  plannedAdmissions: readonly PlannedAdmission[] | undefined,
): PlannedAdmission | undefined {
  if (patientId === undefined || !plannedAdmissions) return undefined;
  return plannedAdmissions
    .filter((booking) => isOwnStay(booking, patientId) && booking.state === "booked" && booking.cancelledAt === null)
    .sort(byPlannedArrival)[0];
}

/** R2-37-3: this person's planned admissions that needed or were given a listed reason, as dated lines. */
export function plannedAdmissionReasons(
  patientId: string | undefined,
  plannedAdmissions: readonly PlannedAdmission[] | undefined,
): { at: number; text: string }[] {
  if (patientId === undefined || !plannedAdmissions) return [];
  return plannedAdmissions
    .filter((booking) => isOwnStay(booking, patientId))
    .flatMap((booking) => [
      ...(booking.authorisationOverride
        ? [
            {
              at: booking.authorisationOverride.at,
              text: `Planned admission booked on a ward not set up for involuntary admissions. ${booking.authorisationOverride.reason}`,
            },
          ]
        : []),
      ...(booking.cancelledAt !== null && booking.cancelReason !== null
        ? [
            {
              at: booking.cancelledAt,
              text: `Planned admission cancelled. ${PLANNED_ADMISSION_CANCEL_REASON_LABELS[booking.cancelReason]}`,
            },
          ]
        : []),
    ]);
}

/** What a referral awaiting an answer was sent to, in the Patients list's words. */
export function openReferralSentTo(open: Pick<OpenReferral, "wards" | "places">): string {
  if (open.wards > 0 && open.wards === open.places)
    return `Sent to ${open.wards} ${open.wards === 1 ? "ward" : "wards"}`;
  return `Sent to ${open.places} ${open.places === 1 ? "place" : "places"}`;
}

/**
 * Lead-VM-1: a ward wait-list stay with no movement (state "waitlisted", person set, no movement)
 * is waiting for a bed at that ward, as Search and the ward board already say. It is not an open
 * movement and not an occupied stay, so patient mode reads "idle" for it; the page uses this to say
 * so instead of "Not active".
 */
export function waitlistedStayFor(
  patientId: string | undefined,
  admissions: readonly Admission[],
): Admission | undefined {
  if (patientId === undefined) return undefined;
  return admissions.find(
    (stay) => stay.state === "waitlisted" && stay.movementId == null && isOwnStay(stay, patientId),
  );
}

/** The open referral as the status card shows it: who it went to, who holds it and when it was raised. */
export function openReferralStatus(open: OpenReferral | undefined) {
  if (!open) return undefined;
  if (open.everyWardDeclined)
    return {
      sentTo: openReferralSentTo(open),
      owner: "Bed coordinator",
      raisedAt: open.raisedAt,
      everyWardDeclined: true as const,
    };
  if (open.sent) return { sentTo: "Sent", owner: "Receiving service", raisedAt: open.raisedAt };
  const owner = open.communityOnly ? "Community team" : open.wards > 0 ? "Ward" : "Receiving service";
  return { sentTo: openReferralSentTo(open), owner, raisedAt: open.raisedAt };
}

/** The ward that accepted the referral, or holds them on its wait-list, with its Bed board address. */
export function acceptedReferralStatus(
  accepted: { unitId: string; unitName: string } | undefined,
  waitlistUnit: { id: string; name: string } | undefined,
  board: (unitId: string) => string | undefined,
  pull: (unitId: string) => (() => void) | undefined = () => undefined,
) {
  if (accepted)
    return { unitName: accepted.unitName, boardHref: board(accepted.unitId), onPull: pull(accepted.unitId) };
  return waitlistUnit
    ? { unitName: waitlistUnit.name, boardHref: board(waitlistUnit.id), waiting: true as const }
    : undefined;
}

/** What is open for the person when no journey or stay is: a bed asked for, a planned stay or a team. */
export function openWorkKind(
  bedAgreedOrWaitlisted: boolean,
  open: OpenReferral | undefined,
  planned: PlannedAdmission | undefined,
): "bed" | "planned" | "community" | undefined {
  if (bedAgreedOrWaitlisted || (open && !open.communityOnly)) return "bed";
  if (planned) return "planned";
  return open ? "community" : undefined;
}

/** Fault 4 (2 Jan 2027): this person's last trip ended short and nobody has recorded where they are now. */
export function tripEndedFor(
  personId: string | undefined,
  lookup: Parameters<typeof resolveSubjectPatient>[1] & { movements: readonly Movement[] },
  admissions: readonly Pick<Admission, "id" | "leftAt" | "leavingDestination">[],
): { words: string; place?: string } | undefined {
  const { movements } = lookup;
  const trip = movements.find(
    (movement) =>
      personId !== undefined &&
      isLostOnTheWay(movement, admissions) &&
      resolveSubjectPatient(movement, lookup).patient?.id === personId &&
      !hasNewerJourney(movement, movements, (other) => resolveSubjectPatient(other, lookup).umrn),
  );
  return trip && { words: tripEndedWords(trip), place: lastRecordedPlace(trip) };
}
