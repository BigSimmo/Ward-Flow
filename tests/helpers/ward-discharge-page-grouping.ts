import { releaseHoldUps } from "@/components/ward-management/discharges/discharge-hold-ups";
import type { DischargeGrouping } from "@/components/ward-management/discharges/discharge-board-model";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

/**
 * The Discharges page's own grouping over the seed (PJ-11, D-764): any date, and held up by any listed
 * reason, the stay's long-stay and ready-delay reasons included. Every other screen groups by blocker.
 */
export function dischargePageGrouping(admissions = seedWardFlowState().admissions): DischargeGrouping {
  const stays = new Map(admissions.map((stay) => [stay.id, stay]));
  return {
    heldUpAnyDate: true,
    isHeldUp: (release) => releaseHoldUps(release, stays.get(release.admissionId)).length > 0,
  };
}
