"use client";

import { useMemo } from "react";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { PlaceLookup } from "@/components/ward-management/ward-role-access";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import {
  statisticsAllowedScope,
  statisticsBrowseAllowed,
  statisticsPlacesFromWards,
  type StatisticsOpenable,
} from "./statistics-scope-access";
import { StatisticsCommunityScreen } from "./statistics-community-screen";
import { StatisticsEdScreen } from "./statistics-ed-screen";
import { StatisticsIndexRoute } from "./statistics-index-route";
import { StatisticsScreen } from "./statistics-screen";
import { StatisticsServiceScreen } from "./statistics-service-screen";
import { StatisticsWardScreen } from "./statistics-ward-screen";
import type { BrowseSegment } from "./statistics-browse";
import type { StatisticsScope } from "./statistics-scope";

const BROWSE: readonly BrowseSegment[] = ["wards", "eds", "services", "teams"];

/**
 * G-01 (5 Dec 2026, D-375): the one Statistics page. `scope` (already checked against the known places by the
 * route) names a service, ward, ED or team and opens that place's own statistics here; none is the whole network. `browse` opens the network's
 * Browse card on one list (the four old index addresses).
 */
export function StatisticsScopedHome({ scope, browse }: { scope: StatisticsScope | null; browse?: string }) {
  const control = useExecutiveStatisticsControl();
  const access = useEffectiveWardAccess();
  // The executive desk reads the de-identified roll-up, never operational rows (D-80 guard).
  return control.executive || access.role === "executive" ? (
    <ExecutiveScopedHome scope={scope} browse={browse} />
  ) : (
    <OperationalScopedHome scope={scope} browse={browse} />
  );
}

function OperationalScopedHome(props: { scope: StatisticsScope | null; browse?: string }) {
  const { units } = useWardFlowSelect("units");
  const places = useMemo(() => statisticsPlacesFromWards([], units), [units]);
  return <AllowedScopedHome {...props} places={places} />;
}

function ExecutiveScopedHome(props: { scope: StatisticsScope | null; browse?: string }) {
  const data = useExecutiveStatistics();
  const places = useMemo(() => statisticsPlacesFromWards(data?.wards ?? []), [data]);
  const openable = useMemo(
    () => ({
      eds: data?.openableEmergencyDepartmentIds ?? [],
      teams: data?.openableCommunityTeamIds ?? [],
      services: data?.openableServiceIds ?? [],
    }),
    [data],
  );
  return <AllowedScopedHome {...props} places={places} openable={openable} />;
}

/**
 * Review fix (5 Dec 2026): a scope typed into the address is checked against the desk's access, the
 * way the old per-place address was. One it may not open falls back to the desk's allowed default,
 * so a service desk or site bed manager never sees a place outside its own scope.
 */
function AllowedScopedHome({
  scope: asked,
  browse,
  places,
  openable,
}: {
  scope: StatisticsScope | null;
  browse?: string;
  places: PlaceLookup;
  openable?: StatisticsOpenable;
}) {
  const access = useEffectiveWardAccess();
  const scope = statisticsAllowedScope(access, asked, places, openable);
  // A forbidden scope also drops the Browse list: it belongs to the network page.
  // A Browse list is kept to the lists the old index addresses opened for this desk (bed manager: Wards only).
  const segment =
    scope === asked && browse !== undefined && statisticsBrowseAllowed(access, browse, places) ? browse : undefined;
  if (scope?.kind === "ward") return <StatisticsWardScreen unitId={scope.id} />;
  if (scope?.kind === "ed") return <StatisticsEdScreen edId={scope.id} />;
  if (scope?.kind === "service") return <StatisticsServiceScreen serviceId={scope.id} />;
  if (scope?.kind === "team") return <StatisticsCommunityScreen teamId={scope.id} />;
  const browseSegment = BROWSE.find((candidate) => candidate === segment);
  if (browseSegment) return <StatisticsIndexRoute segment={browseSegment} />;
  return <StatisticsScreen />;
}
