import type { Movement } from "@/components/ward-management/ward-model";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { absentFromSendingWard } from "@/components/ward-management/ward-source-absence";

/** Whether the sending ward has a journey's person recorded absent now. */
export function useAbsentFromSendingWard(): (movement: Movement) => boolean {
  const leaveBeds = useOptionalWardFlowSelect("leaveBeds")?.leaveBeds;
  return (movement) => absentFromSendingWard(movement, leaveBeds);
}
