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

/**
 * Everyone the Discharges page counts as held up over the seed (N-07 with PJ-11, D-764): each current
 * stay with any recorded reason, once, with a release or not. Worked out from the stays alone.
 */
export function dischargePageHeldUpStays(admissions = seedWardFlowState().admissions) {
  return admissions.filter(
    (stay) =>
      stay.state !== "departed" &&
      (stay.blockReason !== null ||
        Boolean(stay.dischargeBarrier) ||
        (Number.isFinite(stay.clinicallyReadySince ?? Number.NaN) && Boolean(stay.delayedDischargeReason))),
  );
}
