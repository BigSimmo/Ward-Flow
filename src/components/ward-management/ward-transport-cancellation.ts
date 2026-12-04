import type { Admission } from "./ward-admissions";
import type { Instant } from "./ward-clock";
import type { Movement, Notice, TransportJob, UnwindRecord } from "./ward-model";

/** Mark a retained job before the writer clears the movement's accepted ward. */
export function cancelRetainedTransport(
  job: TransportJob,
  at: Instant,
  destinationUnitId: string | undefined,
): TransportJob {
  if (job.cancelledAt !== undefined) return job;
  return {
    ...job,
    cancelledAt: at,
    ...(destinationUnitId !== undefined && { cancelledDestinationUnitId: destinationUnitId }),
  };
}

/** Older D-34 cancellations recorded their ward in the same operation's adjacent withdrawal. */
export function cancelledDestinationUnit(unwinds: readonly UnwindRecord[], index: number): string | undefined {
  const cancelled = unwinds[index];
  if (cancelled.unitId !== undefined) return cancelled.unitId;
  const matches = (entry: UnwindRecord | undefined) =>
    entry?.at === cancelled.at && entry.by === cancelled.by && entry.reason === cancelled.reason;
  const next = unwinds[index + 1];
  const withdrawal = next?.kind === "pull_released" && matches(next) ? unwinds[index + 2] : next;
  if (withdrawal?.kind === "acceptance_withdrawn" && matches(withdrawal)) return withdrawal.unitId;
  return undefined;
}

/** A legacy stopped journey kept its accepting ward. Other legacy closures may have cleared it. */
export function retainedCancellationDestination(movement: Movement): string | undefined {
  return (
    movement.transport?.cancelledDestinationUnitId ??
    (movement.transport?.stoppedAt !== undefined && movement.closure ? movement.acceptedUnitId : undefined)
  );
}

/** Keep an officer cancellation notice independently routable after the movement leaves view. */
export function officerTransportCancellationAbout(
  movement: Movement,
  admissions: readonly Admission[],
  destinationUnitId: string | undefined,
): Notice["about"] {
  const sourceUnitId =
    movement.collectionFromUnitId ??
    (movement.sourceAdmissionId === undefined
      ? undefined
      : admissions.find(({ id }) => id === movement.sourceAdmissionId)?.unitId);
  return {
    movementId: movement.id,
    transportCancellation: {
      ...(movement.originEdId !== undefined && { originEdId: movement.originEdId }),
      ...(sourceUnitId !== undefined && { sourceUnitId }),
      ...(destinationUnitId !== undefined && { destinationUnitId }),
    },
  };
}
