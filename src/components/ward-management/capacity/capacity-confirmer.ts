import type { Unit } from "@/components/ward-management/ward-model";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";

/**
 * The role that confirmed a ward's bed figure, for its "Confirmed 10:22 · Nurse in charge" line
 * (FR-17, D-711): a desk's own name, never a person's. A ward figure saved before the desk was
 * recorded was the ward's own (`CapacityFigure.confirmedBy`, D-80). A figure from the feed was
 * confirmed by nobody, so nothing is said.
 */
export function capacityConfirmer(unit: Pick<Unit, "allocatable">): string | undefined {
  if (unit.allocatable.source !== "ward") return undefined;
  return WARD_FLOW_ROLE_LABELS[unit.allocatable.confirmedBy ?? "ward"];
}

/** " · Nurse in charge", to follow a confirmed time, or nothing when nobody confirmed the figure. */
export function confirmedByText(unit: Pick<Unit, "allocatable">): string {
  const role = capacityConfirmer(unit);
  return role === undefined ? "" : ` · ${role}`;
}
