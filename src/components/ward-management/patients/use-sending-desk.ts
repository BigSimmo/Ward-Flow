import type { Admission } from "@/components/ward-management/ward-admissions";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { sendingUnitId } from "@/components/ward-management/ward-journey-notice-to";
import type { Change } from "@/components/ward-management/ward-permit";
import { usePermit } from "@/components/ward-management/shell/use-permit";

/** Who sends this journey, and whether the desk in use may mark it ready to move (R2-3-16). */
export function useSendingDesk(
  role: WardFlowRole,
  movement: Movement | undefined,
  admissions: readonly Admission[],
  referrals: readonly Referral[],
) {
  // Only the ward that has the patient readies the handover, never the receiving ward's desk.
  const permit = usePermit({ type: "HANDOVER_READY", role, movementId: movement?.id ?? "" } as Change);
  const unitId =
    role === "ward" && movement
      ? (sendingUnitId(movement, admissions) ??
        referrals.find((referral) => referral.id === movement.referralId)?.originUnitId)
      : undefined;
  return {
    unitId,
    acting: unitId ? { actingUnitId: unitId } : {},
    readyElsewhere: role === "ward" && permit.kind === "never",
    // D-76: a journey from a community team has the team as its sender, not an ED.
    label: movement?.originUnitId
      ? "Sending ward"
      : movement && movement.originEdId === undefined
        ? "Sending community team"
        : "Sending ED",
  };
}
