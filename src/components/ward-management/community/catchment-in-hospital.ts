import type { Admission } from "@/components/ward-management/ward-admissions";
import { communityTeamKey } from "@/components/ward-management/ward-access-scope";
import type { Instant } from "@/components/ward-management/ward-clock";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import { admissionBelongsToTeam, type CommunityTeam, type TeamReferral } from "./community-derivations";

export type CatchmentStay = {
  key: string;
  person: Patient;
  since: Instant;
  expectedOut: Instant | null;
};

/**
 * REG-174: people living in this team's catchment who are in a hospital bed now and whom no referral
 * brought to the team, so its other lists do not show them. The person and the dates only, whichever
 * desk is reading: never the ward or anything clinical. Longest in hospital first.
 */
export function catchmentInHospital(
  source: {
    admissions: readonly Admission[];
    patients: readonly Patient[];
    referrals: readonly TeamReferral[];
  },
  team: CommunityTeam,
): CatchmentStay[] {
  const teamKey = communityTeamKey(team.name);
  const lookup = { patients: source.patients };
  return source.admissions
    .flatMap((admission): CatchmentStay[] => {
      if (admission.state !== "occupied" || admission.arrivedAt === null) return [];
      // The stay's own person link only: a team's copy leaves out the referral and movement behind it.
      const person = resolveSubjectPatient({ ...admission, referralId: null, movementId: null }, lookup).patient;
      if (!person || communityTeamKey(person.catchmentCommunityTeam) !== teamKey) return [];
      if (admissionBelongsToTeam(admission, team, source.referrals)) return [];
      return [{ key: admission.id, person, since: admission.arrivedAt, expectedOut: admission.expectedDischargeAt }];
    })
    .sort((a, b) => a.since - b.since || a.key.localeCompare(b.key));
}
