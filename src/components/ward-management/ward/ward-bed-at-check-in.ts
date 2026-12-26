import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement } from "@/components/ward-management/ward-model";
import type { BedItem } from "./ward-bed-tone";
import { pulledBedFor } from "./ward-coming-and-going-rows";

/** Check-in with no ready bed: the arrival is recorded and they wait (MR-21). */
export const NO_BED_READY_AT_CHECK_IN = "No bed ready. They wait for one.";

export function bedWords(bedNumber: number): string {
  return `Bed ${String(bedNumber).padStart(2, "0")}`;
}

/** What check-in says about the bed: the one pulled, choose one now, none ready, or not known here. */
export function bedAtCheckIn(
  movement: Movement,
  beds: readonly BedItem[],
): { kind: "pulled"; bedNumber: number } | { kind: "choose" } | { kind: "none" } | { kind: "unknown" } {
  const pulled = pulledBedFor(movement, beds);
  if (pulled) return { kind: "pulled", bedNumber: Number(pulled.bedNumber) };
  if (movement.admissionId !== undefined || beds.length === 0) return { kind: "unknown" };
  const ready = beds.some((bed) => bed.status === "ready" && bed.heldFor === undefined && bed.preparing !== true);
  return ready ? { kind: "choose" } : { kind: "none" };
}

/** MR-21: people in this ward's care whom no bed in the list shows, so nobody checked in disappears. */
export function staysWithoutBed(
  admissions: readonly Admission[],
  unitId: string,
  beds: readonly BedItem[],
): Admission[] {
  const shown = new Set(beds.map((bed) => bed.admissionId).filter((id) => id !== undefined));
  return admissions.filter(
    (admission) => admission.unitId === unitId && admission.state === "occupied" && !shown.has(admission.id),
  );
}
