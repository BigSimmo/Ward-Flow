"use client";

import {
  LEAVING_DESTINATIONS,
  endedInWardTransfer,
  type Admission,
} from "@/components/ward-management/ward-admissions";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { transferReceivingUnitId } from "@/components/ward-management/patients/patient-care-journey";

type LeftStay = Pick<Admission, "leavingDestination"> & Partial<Pick<Admission, "receivingUnitId" | "careJourney">>;

/**
 * MR-24 (clinical sitting 26 Dec 2026): where a stay ended. A move to another psychiatric ward names
 * the receiving ward, or says it is not recorded.
 */
export function leavingDestinationWords(
  stay: LeftStay | undefined,
  nameOf: (unitId: string) => string | undefined,
): string | undefined {
  const label = LEAVING_DESTINATIONS.find((item) => item.id === stay?.leavingDestination)?.label;
  if (!stay || !label || !endedInWardTransfer(stay)) return label;
  const unitId = transferReceivingUnitId({ careJourney: stay.careJourney, receivingUnitId: stay.receivingUnitId });
  return `${label}, ${(unitId && nameOf(unitId)) ?? "receiving ward not recorded"}`;
}

export function LeavingDestinationWords({ stay }: { stay: LeftStay | undefined }) {
  const { units } = useWardFlowSelect("units");
  return <>{leavingDestinationWords(stay, (id) => units.find((unit) => unit.id === id)?.name) ?? "Not recorded"}</>;
}
