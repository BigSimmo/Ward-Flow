import type { HomeCatchment } from "../ward-local";
import type { HomeRegion, Movement, Referral } from "../ward-model";
import type { Patient } from "../ward-patients";
import { catchmentRoutingDestinations, lookupCatchment } from "../ward-catchment";
import { catchmentFromAddress } from "./referral-catchment-suggestion";
import { communityTeamOptions } from "./referral-destination-options";

/**
 * REG-131: the person's home catchment for the "Local" mark, from what is already recorded: the
 * catchment confirmed on the referral, else the suburb by the same rule New referral takes as
 * confirmed (`catchmentFromAddress`, D-436 item 8). Anything less certain leaves the service out.
 */
export function homeCatchment(
  region: HomeRegion | undefined,
  referral: Pick<Referral, "suburb" | "intake"> | undefined,
  patient?: Pick<Patient, "suburb" | "catchmentCommunityTeam">,
): HomeCatchment {
  const recorded = referral?.intake?.catchment;
  const service =
    recorded?.confirmed && recorded.service
      ? recorded.service
      : recorded?.notKnown
        ? undefined
        : serviceFromSuburb(
            referral?.suburb.kind === "named" ? referral.suburb.name : patient?.suburb,
            recorded?.teamName || patient?.catchmentCommunityTeam,
          );
  return { ...(region ? { region } : {}), ...(service ? { service } : {}) };
}

/** The same for a journey, read with the referral that opened it. */
export function movementHomeCatchment(
  movement: Pick<Movement, "homeRegion" | "referralId">,
  referrals: readonly Referral[],
  patient: Patient | undefined,
): HomeCatchment {
  return homeCatchment(
    movement.homeRegion,
    referrals.find((referral) => referral.id === movement.referralId),
    patient,
  );
}

function serviceFromSuburb(suburb: string | undefined, recordedTeam: string | undefined) {
  if (!suburb?.trim()) return undefined;
  const teams = catchmentRoutingDestinations(lookupCatchment(suburb));
  // A name the catchment source does not hold (the sample intake's) cannot disagree with it.
  const known = recordedTeam && communityTeamOptions().includes(recordedTeam) ? recordedTeam : undefined;
  return teams?.length === 1 ? catchmentFromAddress(suburb, teams[0]!, known)?.service : undefined;
}
