import { wardPlaceLookup } from "./ward-access-places";
import type { HealthService, Unit } from "./ward-model";
import { accessIsWholeNetwork, unitInScope, type WardAccess } from "./ward-role-access";

/**
 * The wards a report may total for this desk (issue #628). A scoped desk holds only its own wards'
 * stays, so a bed figure over every ward in the network would set its own patients against beds it
 * cannot see, and a ward whose pulled stays were scoped away would read them as occupied. Its
 * reports count its own wards only; a whole-network desk keeps every ward.
 *
 * At the ward root because the shell, the Tools sheet, Capacity and Reports all read it.
 */
export function ownUnits(access: WardAccess, units: readonly Unit[]): readonly Unit[] {
  if (accessIsWholeNetwork(access)) return units;
  const places = wardPlaceLookup(units);
  return units.filter((unit) => unitInScope(access.scope, unit.id, places));
}

/**
 * D-672: the wards a desk may set against its own waiting list. A site or service desk holds only its
 * own people, so its waiting less the whole network's beds read as beds to spare that are not there.
 */
export function gapUnits(access: WardAccess, units: readonly Unit[]): readonly Unit[] {
  return access.scope.kind === "site" || access.scope.kind === "service" ? ownUnits(access, units) : units;
}

/** The service a desk is held to (D-672), or null: its figures are its own beside network-wide ones. */
export function deskServiceOf(access: WardAccess): HealthService | null {
  return access.scope.kind === "service" ? access.scope.service : null;
}
