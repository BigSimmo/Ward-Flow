import { departmentLabel } from "./ward-absence-labels";
import type { Admission } from "./ward-admissions";
import type { HealthService, Movement, Unit } from "./ward-model";
import { edById, siteByCode, unitById } from "./ward-sites";

/**
 * D-76 (21 Oct 2026): a journey from an accepted community referral starts at the referring
 * community team, named without an address. Every other journey starts at an emergency department.
 */
export function communityOriginLabel(origin: Movement["originCommunity"]): string {
  return origin?.teamName ? `${origin.teamName} (community)` : "A community team";
}

/** Said when a ward-to-ward journey's sending stay, or its ward, cannot be found. */
export const SENDING_WARD_NOT_RECORDED = "Sending ward not recorded";

type Origin = Pick<Movement, "originEdId" | "originCommunity" | "originUnitId">;

/** The start of a journey that has no ED: the sending ward, or else the referring community team. */
export function nonEdOriginLabel(movement: Pick<Origin, "originCommunity" | "originUnitId">): string {
  if (movement.originUnitId === undefined) return communityOriginLabel(movement.originCommunity);
  return unitById(movement.originUnitId)?.name ?? SENDING_WARD_NOT_RECORDED;
}

/** Where a journey starts, in words: the department as given, the sending ward or the referring community team. */
export function movementOriginLabel(movement: Origin, edName: string | undefined): string {
  return movement.originEdId === undefined ? nonEdOriginLabel(movement) : departmentLabel(movement.originEdId, edName);
}

/** The origin's name: the department, sending ward or community team. Undefined only for an ED id that does not resolve. */
export function originName(movement: Origin): string | undefined {
  return movement.originEdId === undefined ? nonEdOriginLabel(movement) : edById(movement.originEdId)?.name;
}

/** Where an arriving person is coming from: the ED, the sending ward or the community origin's label. */
export function originPlaceLabel(movement: Origin): string {
  return originName(movement) ?? "Emergency department";
}

/** The origin's site: the department's, the sending ward's, or the site the community referral was raised from. */
export function originSiteCode(movement: Origin): string | undefined {
  if (movement.originUnitId !== undefined) return unitById(movement.originUnitId)?.siteCode;
  return movement.originEdId === undefined ? movement.originCommunity?.siteCode : edById(movement.originEdId)?.siteCode;
}

/** The words beside a wait figure: a journey that starts at a ward stay never waited in an ED. */
export function waitPlaceWords(movement: Pick<Movement, "originUnitId">): "in ED" | "waiting" {
  return movement.originUnitId === undefined ? "in ED" : "waiting";
}

/** The sending ward's name, on a journey that starts at a ward the network knows. */
export function sendingWardName(movement: Pick<Movement, "originUnitId">): string | undefined {
  return movement.originUnitId === undefined ? undefined : unitById(movement.originUnitId)?.name;
}

/** The health service of the sending ward, on a journey that starts at one. */
export function sendingWardService(movement: Pick<Movement, "originUnitId">): HealthService | undefined {
  return movement.originUnitId === undefined ? undefined : siteByCode(originSiteCode(movement))?.service;
}

/**
 * WF-J03 (8 Nov 2026): a ward-to-ward or inpatient journey starts at the sending ward, the ward of
 * its source admission, never the ED or community team the patient first came from. Undefined for
 * a journey with no source admission, which starts at its ED or community team.
 */
export function sourceWardName(
  movement: Pick<Movement, "sourceAdmissionId" | "originUnitId">,
  admissions: readonly Pick<Admission, "id" | "unitId">[],
  units: readonly Pick<Unit, "id" | "name">[],
): string | undefined {
  if (movement.sourceAdmissionId === undefined) return undefined;
  const unitId =
    movement.originUnitId ?? admissions.find((admission) => admission.id === movement.sourceAdmissionId)?.unitId;
  return units.find((unit) => unit.id === unitId)?.name ?? SENDING_WARD_NOT_RECORDED;
}
