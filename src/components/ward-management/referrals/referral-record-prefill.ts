import { isOpen } from "../ward-derivations";
import type { HomeRegion, Movement, Referral } from "../ward-model";
import type { Patient } from "../ward-patients";
import { resolveSubjectPatient } from "../ward-patient-resolver";
import { edById, siteByCode } from "../ward-sites";
import type { Admission } from "../ward-admissions";
import { isClockBreached, type Instant } from "../ward-clock";
import { currentLegalPosition } from "../ward-legal-form-progression";
import { stayLegalStatus, stayMovement } from "../ward-stay-legal";
import { carryNote } from "./referral-carry-over";
import type { ProfileLookup } from "../settings/settings-profile";
import { EMPTY_DOCUMENTATION, type DocumentationDraft } from "./referral-flow-panels";
import type { ReferralContact } from "./referral-submission";

/**
 * WHAT THE RECORD ALREADY SAYS, SO THE REFERRAL FORM DOES NOT ASK IT AGAIN.
 *
 * Workflow speed audit, 26 Oct 2026 (WS-06, WS-07, WS-08, WS-11). Each helper reads one fact the
 * record holds and returns it, or nothing. None of them guesses: a fact not recorded stays blank
 * and the form asks for it, as before.
 */

type RecordState = { patients: readonly Patient[]; referrals: readonly Referral[]; movements: readonly Movement[] };

/**
 * WS-06 (H-0971): medical clearance recorded on the ED board is carried into the Documentation
 * step. Cleared is "yes". Recorded as not cleared is "no", so the form still asks for the expected
 * time and a contact. Nothing recorded leaves the answer blank.
 */
export function documentationFromBoard(movement: Pick<Movement, "medicalClearance"> | undefined): DocumentationDraft {
  const clearance = movement?.medicalClearance;
  if (!clearance) return EMPTY_DOCUMENTATION;
  return { ...EMPTY_DOCUMENTATION, medical: clearance.cleared ? "yes" : "no" };
}

/**
 * WS-07 (H-0972): the referrer's details. A draft in progress wins, then the details this person
 * last sent from this tab, then the profile for the desk they are on. Before this the profile only
 * filled in when the form was opened from an entry point, so an ED clinician typed five fields at
 * the first Send.
 */
export function initialReferrerContact(
  kept: ReferralContact | undefined,
  lastSent: ReferralContact | null,
  profile: ProfileLookup,
): ReferralContact {
  if (kept) return kept;
  if (lastSent) return lastSent;
  if (profile.status === "available") {
    const { name, role, phone, email, location } = profile.profile;
    return { name, role, phone, email, location };
  }
  return { name: "", email: "", phone: "", role: profile.role ?? "", location: "" };
}

/** Every open journey for this person, found through the patient resolver, newest first. */
function openJourneysFor(patientId: string, state: RecordState): Movement[] {
  return state.movements
    .filter((movement) => isOpen(movement) && resolveSubjectPatient(movement, state).patient?.id === patientId)
    .sort((a, b) => b.openedAt - a.openedAt);
}

/**
 * WS-08 (H-0973): the person's open ED movement, if one is already running. The form shows it
 * before Send, so a second ED does not start a second journey without knowing.
 */
export function openEdJourneyFor(
  patientId: string | undefined,
  state: RecordState,
): { movementId: string; siteCode: string; edName: string } | undefined {
  if (!patientId) return undefined;
  for (const movement of openJourneysFor(patientId, state)) {
    const ed = edById(movement.originEdId);
    if (ed) return { movementId: movement.id, siteCode: ed.siteCode, edName: ed.name };
  }
  return undefined;
}

/** What the region and hospital readers look through. */
export type RegionRecordState = RecordState & { admissions: readonly Admission[]; dayZero: Date };

export type RecordedRegion = {
  region?: HomeRegion;
  /** Where it came from, for the "Check it" note. Absent for the journey the form was opened on. */
  note?: string;
  /** The person's records name different regions, so the form leaves it blank and asks. */
  disagree?: true;
};

/**
 * WS-11 (H-0976), widened by PJ-24 (Josh, 26 Dec 2026): the home region any retained record holds
 * for this person: a journey, a stay or a referral. When the records disagree nothing is filled.
 * The note names the newest of the records that agree.
 */
export function recordedHomeRegion(
  patientId: string | undefined,
  liveMovement: Pick<Movement, "homeRegion"> | undefined,
  state: RegionRecordState,
): RecordedRegion {
  const live = liveMovement?.homeRegion;
  const found: { region: HomeRegion; at: Instant; note: string }[] = [];
  const isTheirs = (record: Movement | Referral | Admission) =>
    resolveSubjectPatient(record, state).patient?.id === patientId;
  if (patientId) {
    for (const movement of state.movements)
      if (movement.homeRegion && isTheirs(movement))
        found.push({ region: movement.homeRegion, at: movement.openedAt, note: "From an earlier journey" });
    for (const stay of state.admissions)
      if (stay.homeRegion && isTheirs(stay)) {
        const current = stay.state === "occupied";
        found.push({
          region: stay.homeRegion,
          at: current ? Infinity : (stay.arrivedAt ?? stay.pulledAt ?? -Infinity),
          note: current ? carryNote("stay", undefined, state.dayZero) : "From an earlier stay",
        });
      }
    for (const referral of state.referrals)
      if (referral.homeRegion && isTheirs(referral))
        found.push({
          region: referral.homeRegion,
          at: referral.raisedAt,
          note: carryNote("referral", referral.raisedAt, state.dayZero),
        });
  }
  const regions = new Set([...(live ? [live] : []), ...found.map((record) => record.region)]);
  if (regions.size > 1) return { disagree: true };
  if (live) return { region: live };
  const newest = found.reduce<(typeof found)[number] | undefined>(
    (latest, record) => (latest && latest.at >= record.at ? latest : record),
    undefined,
  );
  return newest ? { region: newest.region, note: newest.note } : {};
}

/**
 * PJ-24: the hospital a community team last referred this person from, for "Referring service
 * location". Only that same team's own referrals count, and only when they all name one hospital.
 */
export function recordedReferringSite(
  patientId: string | undefined,
  sendingTeam: string,
  state: RecordState & { dayZero: Date },
): { site: string; note: string } | undefined {
  if (!patientId || !sendingTeam.trim()) return undefined;
  const theirs = state.referrals.filter(
    (referral) =>
      referral.source === "community" &&
      referral.sendingTeamName === sendingTeam &&
      siteByCode(referral.originSiteCode) !== undefined &&
      resolveSubjectPatient(referral, state).patient?.id === patientId,
  );
  const site = theirs[0]?.originSiteCode;
  if (!site || theirs.some((referral) => referral.originSiteCode !== site)) return undefined;
  return { site, note: carryNote("referral", Math.max(...theirs.map((r) => r.raisedAt)), state.dayZero) };
}

/**
 * WS-11 (H-0976): the catchment is taken as confirmed when the record already names this person's
 * community team and a home region is known. Change still reopens it, so the referrer can correct
 * it; it is asked only when the record does not say.
 */
export function catchmentFromRecord(
  patient: Pick<Patient, "catchmentCommunityTeam"> | undefined,
  team: string,
  homeRegion: HomeRegion | "" | undefined,
): boolean {
  const recorded = patient?.catchmentCommunityTeam?.trim();
  return !!recorded && recorded === team.trim() && !!homeRegion;
}

/**
 * D-562 item 9: the legal answer on record for a person in a bed on the sending ward, offered for the
 * ward to confirm: the stay's current form, else a recorded "Voluntary". An ended or expired form is
 * not offered, and no status is worked out from a form.
 */
export function recordedSendingWardLegal(
  wardId: string | undefined,
  patientId: string | undefined,
  state: RecordState & { admissions: readonly Admission[] },
  now: Instant,
): string | undefined {
  if (!wardId || !patientId) return undefined;
  const stay = state.admissions.find(
    (admission) =>
      admission.unitId === wardId &&
      admission.state === "occupied" &&
      resolveSubjectPatient(admission, state).patient?.id === patientId,
  );
  if (!stay) return undefined;
  const position = currentLegalPosition(stayMovement(stay, state));
  if (position.form) {
    const gone = position.ended || (position.dueAt !== undefined && isClockBreached(position.dueAt, now));
    return gone ? undefined : `Form ${position.form.code}`;
  }
  return stayLegalStatus(stay, state) === "Voluntary" ? "Voluntary" : undefined;
}
