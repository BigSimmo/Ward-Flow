"use client";

import { useMemo } from "react";

import { useOptionalWardFlowSelect, useWardNetwork } from "@/components/ward-management/ward-flow-provider";
import type { HealthService, Unit } from "@/components/ward-management/ward-model";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { wardsNotLoaded } from "@/components/ward-management/ward-not-loaded";

/**
 * The wards that did not load (BL-23, D-715), all of them or one service's or site's. Empty when all did.
 */
export function useWardsNotLoaded(place: { service?: HealthService | null; siteCode?: string } = {}): readonly Unit[] {
  const { service, siteCode } = place;
  const { sites } = useWardNetwork();
  const units = useOptionalWardFlowSelect("units")?.units;
  return useMemo(
    () =>
      wardsNotLoaded(sites, units).filter(
        (unit) =>
          (siteCode === undefined || unit.siteCode === siteCode) && (!service || unitHealthService(unit) === service),
      ),
    [sites, units, service, siteCode],
  );
}
