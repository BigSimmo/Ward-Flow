import type { WardAccess } from "@/components/ward-management/ward-role-access";
import type { Movement } from "@/components/ward-management/ward-model";

/** Who a release of a pulled bed is recorded under: the coordinator, or the ward holding the bed. */
export type PullReleaseDesk = { role: "coordinator" } | { role: "ward"; actingUnitId: string };

/**
 * The desk that may release this pulled bed, by the engine's own rule for `RELEASE_PULL`
 * (`EVENT_ROLE`, D-223 item 2): the coordinator, or the ward the bed is pulled at. Undefined for
 * every other desk, whose Release button is left out (D-223 item 3).
 */
export function pullReleaseDesk(
  access: WardAccess,
  movement: Pick<Movement, "acceptedUnitId"> | undefined,
): PullReleaseDesk | undefined {
  if (access.role === "coordinator") return { role: "coordinator" };
  const unitId = movement?.acceptedUnitId;
  if (access.role !== "ward" || access.scope.kind !== "ward" || unitId === undefined) return undefined;
  return access.scope.unitIds.includes(unitId) ? { role: "ward", actingUnitId: unitId } : undefined;
}
