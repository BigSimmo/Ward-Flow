"use client";

import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";

/** D-331 item 7: the risks ticked on a journey's own referral, read from the record only. */
export function useMovementRiskFlags(movement: object | undefined): readonly string[] | undefined {
  const selected = useOptionalWardFlowSelect("referrals");
  const referralId = (movement as Partial<Pick<Movement, "referralId">> | undefined)?.referralId;
  if (referralId === undefined) return undefined;
  return selected?.referrals.find((referral) => referral.id === referralId)?.intake?.riskFlags;
}
