"use client";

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
 * G-01 mock-up (5 Dec 2026): the one Statistics page. `scope` (already checked against the known places by the
 * route) names a service, ward, ED or team and opens that place's own statistics here; none is the whole network. `browse` opens the network's
 * Browse card on one list (the four old index addresses).
 */
export function StatisticsScopedHome({ scope, browse }: { scope: StatisticsScope | null; browse?: string }) {
  if (scope?.kind === "ward") return <StatisticsWardScreen unitId={scope.id} />;
  if (scope?.kind === "ed") return <StatisticsEdScreen edId={scope.id} />;
  if (scope?.kind === "service") return <StatisticsServiceScreen serviceId={scope.id} />;
  if (scope?.kind === "team") return <StatisticsCommunityScreen teamId={scope.id} />;
  const segment = BROWSE.find((candidate) => candidate === browse);
  if (segment) return <StatisticsIndexRoute segment={segment} />;
  return <StatisticsScreen />;
}
