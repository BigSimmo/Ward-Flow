import type { Unit } from "@/components/ward-management/ward-model";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { siteByCode } from "@/components/ward-management/ward-sites";
import {
  screenDecision,
  screenForPath,
  type PlaceLookup,
  type ScreenAddress,
  type WardAccess,
} from "@/components/ward-management/ward-role-access";
import type { StatisticsScope } from "./statistics-scope";

/**
 * Review fix (5 Dec 2026, D-375): the access rule for the one Statistics page. `screenDecision` reads
 * an address path, and the scope is a query value, so each scope is mapped to the address its old
 * per-place page had (`/statistics/ward/<id>` and so on) and the same decision is asked. A scope the
 * desk could not have opened before it cannot open now, and the picker lists none of them.
 */
function statisticsScopeAddress(scope: StatisticsScope | null): ScreenAddress {
  if (!scope) return { screen: "statistics" };
  switch (scope.kind) {
    case "ward":
      return { screen: "statistics", statisticsSection: "ward", unitId: scope.id };
    case "ed":
      return { screen: "statistics", statisticsSection: "ed", edId: scope.id };
    case "team":
      return { screen: "statistics", statisticsSection: "community", teamSlug: scope.id };
    case "service":
      return { screen: "statistics", statisticsSection: "service", serviceId: scope.id };
  }
}

/**
 * The executive roll-up names the EDs, teams and services it releases (`openable...Ids`); a desk reading
 * it may open those only, on top of its access.
 */
export type StatisticsOpenable = {
  readonly eds: readonly string[];
  readonly teams: readonly string[];
  readonly services: readonly string[];
};

export function statisticsScopeAllowed(
  access: WardAccess,
  scope: StatisticsScope | null,
  places: PlaceLookup,
  openable?: StatisticsOpenable,
): boolean {
  if (openable && scope) {
    const released =
      scope.kind === "ed"
        ? openable.eds
        : scope.kind === "team"
          ? openable.teams
          : scope.kind === "service"
            ? openable.services
            : undefined;
    if (released && !released.includes(scope.id)) return false;
  }
  return screenDecision(access, statisticsScopeAddress(scope), places).open;
}

/**
 * The scope to show: the one asked for when the desk may open it, otherwise the whole network when
 * the desk may open that, otherwise the desk's own place (a desk held to one place, D-80).
 */
export function statisticsAllowedScope(
  access: WardAccess,
  scope: StatisticsScope | null,
  places: PlaceLookup,
  openable?: StatisticsOpenable,
): StatisticsScope | null {
  if (statisticsScopeAllowed(access, scope, places, openable)) return scope;
  if (statisticsScopeAllowed(access, null, places, openable)) return null;
  const own = access.scope;
  if (own.kind === "ward" && own.unitIds[0] !== undefined) return { kind: "ward", id: own.unitIds[0] };
  if (own.kind === "ed") return { kind: "ed", id: own.edId };
  if (own.kind === "team") return { kind: "team", id: places.teamSlug(own.teamName) };
  if (own.kind === "service") return { kind: "service", id: own.service };
  return null;
}

/** The place answers for wards known only by id and site (the executive roll-up carries no unit rows). */
export function statisticsPlacesFromWards(
  wards: readonly { id: string; siteCode: string }[],
  units: readonly Unit[] = [],
): PlaceLookup {
  const base = wardPlaceLookup(units);
  const siteOf = new Map(wards.map((ward) => [ward.id, ward.siteCode]));
  return {
    ...base,
    unitSiteCode: (unitId) => base.unitSiteCode(unitId) ?? siteOf.get(unitId),
    unitService: (unitId) => {
      const known = base.unitService(unitId);
      if (known !== undefined) return known;
      const site = siteOf.get(unitId);
      return site === undefined ? undefined : siteByCode(site)?.service;
    },
  };
}

/** May this desk open one Browse list? The same rule as the old index address (`?browse=` reads as that section). */
export function statisticsBrowseAllowed(access: WardAccess, browse: string, places: PlaceLookup): boolean {
  return screenDecision(access, screenForPath(`/bedchart/statistics?browse=${encodeURIComponent(browse)}`), places)
    .open;
}
