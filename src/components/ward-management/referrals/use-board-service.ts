"use client";

import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { movementBelongsToService, referralBelongsToService } from "@/components/ward-management/ward-service-scope";

/**
 * D-674: the Referrals lists follow the chosen service, and the bar above them says how many that
 * hides. A desk held to its own place (`ownPlace`) has no service to choose.
 */
export function useBoardService(ownPlace: boolean, movements: Movement[], units: Unit[]) {
  const chosen = useServiceScope();
  const service = ownPlace ? null : chosen;
  return {
    service,
    inService: (referral: Referral) => service === null || referralBelongsToService(referral, service, units),
    listedMovements:
      service === null ? movements : movements.filter((movement) => movementBelongsToService(movement, service, units)),
  };
}
