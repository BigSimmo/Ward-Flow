"use client";

import { useMemo } from "react";

import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { Unit } from "@/components/ward-management/ward-model";
import { ownUnits } from "@/components/ward-management/ward-own-units";

/** This desk's own wards (`ownUnits`), for a report screen. */
export function useOwnUnits(units: readonly Unit[]): readonly Unit[] {
  const access = useEffectiveWardAccess();
  return useMemo(() => ownUnits(access, units), [access, units]);
}
