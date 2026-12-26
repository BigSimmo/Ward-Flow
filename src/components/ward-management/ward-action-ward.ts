import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";

/** Journey steps that act on the accepting ward's own bed or arrival. Any other journey step names no ward. */
const JOURNEY_STEPS_AT_WARD: ReadonlySet<WardFlowEvent["type"]> = new Set<WardFlowEvent["type"]>([
  "RELEASE_PULL",
  "RELEASE_HELD_BED",
  "RELEASE_DIVERTED_BED",
  "RELEASE_AND_REOPEN_SEARCH",
  "PATIENT_ARRIVED",
  "SET_ARRIVAL_DETAILS",
  "WITHDRAW_ACCEPTANCE",
  "UNDO_ACCEPT_IN_PRINCIPLE",
]);

/**
 * D-706: the one ward an accepted action was for, so that ward's Activity can list it whoever did it.
 * Read from the action's own ward, else the record it acted on, else the ward desk that sent it.
 * `undefined` when the action was for no single ward (a referral to several wards, say).
 */
export function wardActedOn(state: WardFlowState, event: WardFlowEvent): string | undefined {
  const ids = event as unknown as Record<string, unknown>;
  const known = (id: unknown) =>
    typeof id === "string" && state.units.some((unit) => unit.id === id) ? id : undefined;
  const heldBy = (rows: readonly { id: string; unitId?: string | null }[], id: unknown) =>
    typeof id === "string" ? known(rows.find((row) => row.id === id)?.unitId) : undefined;
  return (
    known(ids.unitId) ??
    heldBy(state.bedReleases, ids.releaseId) ??
    heldBy(state.leaveBeds, ids.leaveBedId) ??
    heldBy(state.admissions, ids.admissionId) ??
    (JOURNEY_STEPS_AT_WARD.has(event.type)
      ? known(state.movements.find((movement) => movement.id === ids.movementId)?.acceptedUnitId)
      : undefined) ??
    (event.role === "ward" ? known(ids.actingUnitId) : undefined)
  );
}
