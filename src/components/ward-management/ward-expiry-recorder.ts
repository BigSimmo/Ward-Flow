import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { Movement } from "@/components/ward-management/ward-model";
import type { EntryRecorder } from "@/components/ward-management/ward-record-corrections";

/** Who first typed the end time in force: a correction keeps the desk whose entry it corrected. */
export function expiryRecorder(
  history: Movement["legalFormExpiryHistory"],
  dueAt: Instant | undefined,
): EntryRecorder | undefined {
  const entries = history ?? [];
  let index = entries.length - 1;
  if (index < 0 || entries[index]!.dueAt !== dueAt) return undefined;
  while (index > 0 && entries[index]!.basis === "correction") index -= 1;
  const entry = entries[index]!;
  // A correction of an end time whose own entry was never kept: nobody but the coordinator is known.
  return entry.basis === "correction" ? undefined : { by: entry.by as WardFlowRole, placeId: entry.placeId };
}
