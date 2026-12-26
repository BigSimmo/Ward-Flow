import {
  neededWardChoiceReasons,
  wardChoiceAnswered,
  wardChoiceChecks,
  wardChoiceReasonNeeded,
  type WardChoiceCheck,
  type WardChoiceReasons,
} from "@/components/ward-management/ward-choice-checks";
import type { Unit } from "@/components/ward-management/ward-model";
import type { ReferralAgeBand } from "@/components/ward-management/ward-model-vocabulary";
import { cohortOffered } from "@/components/ward-management/ward-referrals";
import { wardReferralDestinations } from "./ward-referral-drawer-model";

type WardNeeds = Parameters<typeof wardReferralDestinations>[1];

/** Whether the form lists this ward. REG-179: a ward with locked and open beds is offered for either need. */
export function wardListedFor(
  ward: Parameters<typeof cohortOffered>[0] & { unitId: string; hasLockedBeds?: boolean; hasOpenBeds?: boolean },
  ageBand: ReferralAgeBand | "",
  security: string,
  sendingUnitId: string | undefined,
): boolean {
  const bed = (security === "Secure" && ward.hasLockedBeds) || (security === "Open" && ward.hasOpenBeds);
  return !!ageBand && cohortOffered(ward, ageBand) && !!bed && ward.unitId !== sendingUnitId;
}

/**
 * Q27b and P6 (clinical sitting 26 Dec 2026): what each chosen ward warns about, the first still
 * without its listed reason, and the requests with their reasons.
 */
export function chosenWardArms(
  units: readonly Unit[],
  unitIds: readonly string[],
  needs: WardNeeds,
  given: Record<string, WardChoiceReasons>,
) {
  const [asked] = wardReferralDestinations([""], needs);
  const choiceChecks: Record<string, WardChoiceCheck[]> = Object.fromEntries(
    units.filter((unit) => unitIds.includes(unit.id)).map((unit) => [unit.id, wardChoiceChecks(unit, asked!)]),
  );
  const unanswered = units.find(
    (unit) => choiceChecks[unit.id] && !wardChoiceAnswered(choiceChecks[unit.id]!, given[unit.id]),
  );
  const arms = wardReferralDestinations(unitIds, needs).map((arm) => {
    const reasons = neededWardChoiceReasons(choiceChecks[arm.unitId!] ?? [], given[arm.unitId!]);
    return reasons ? { ...arm, choiceReasons: reasons } : arm;
  });
  return { choiceChecks, choiceError: unanswered ? wardChoiceReasonNeeded(unanswered.name) : null, arms };
}
