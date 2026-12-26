/**
 * Whether anything is holding a stay up, and what goes when nothing is. Apart from the rest of the
 * delay rules because the record itself, which every page loads, needs only these two.
 */
import type { Admission } from "./ward-admissions";

/** True while anything is recorded holding this stay up: a hold-up, a long-stay reason or a delay. */
export function hasHoldUp(
  admission: Pick<Admission, "blockReason" | "dischargeBarrier" | "clinicallyReadySince">,
): boolean {
  return Boolean(admission.blockReason || admission.dischargeBarrier) || admission.clinicallyReadySince != null;
}

/** FR-18: a stay with nothing left holding it up has nobody left to chase, so the owner and day go too. */
export function withoutSpentChase(admission: Admission): Admission {
  if (hasHoldUp(admission) || (admission.delayedDischargeOwner == null && admission.delayedDischargeChaseBy == null))
    return admission;
  return { ...admission, delayedDischargeOwner: null, delayedDischargeChaseBy: null };
}
