import type { Metadata } from "next";

import { notFound } from "next/navigation";

import { communityTeamById } from "@/components/ward-management/community/community-derivations";
import { parseStatisticsScope } from "@/components/ward-management/statistics/statistics-scope";
import {
  isKnownHealthService,
  knownEmergencyDepartment,
  knownWardUnit,
} from "@/components/ward-management/ward-known-places";
import { StatisticsScopedHome } from "@/components/ward-management/statistics/statistics-scoped-home";

export const metadata: Metadata = {
  title: "Statistics — BedChart",
  description: "Synthetic coordinator statistics view for the BedChart prototype.",
};

type PageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

/**
 * G-01 mock-up (5 Dec 2026): the one Statistics page. `?scope=` names a service, ward, ED or team;
 * `?browse=` opens the network's Browse card on one list. The old per-place addresses redirect here.
 *
 * ⚠️ **It must never pass `admissions`, `referrals`, `bedReleases` or `movements`.** The screens accept
 * them as test overrides; a route that passed any would pin the page to a fixture and quietly override
 * live state. There is no role gate here, and the screen says so on itself rather than implying one.
 */
/**
 * The statistics route. It must never pass `admissions`, `referrals`, `bedReleases` or `movements`:
 * `StatisticsScreen` accepts all four as optional test overrides, and a route that passed any would
 * pin the page to a fixture instead of live state.
 */
export default async function WardStatisticsPage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const parsed = parseStatisticsScope(one(params.scope));
  // DA-32: a scope that names no place shows "Page not found", not a page reporting success.
  const known =
    parsed === null ||
    (parsed.kind === "ward" && knownWardUnit(parsed.id) !== undefined) ||
    (parsed.kind === "ed" && knownEmergencyDepartment(parsed.id) !== undefined) ||
    (parsed.kind === "service" && isKnownHealthService(parsed.id)) ||
    (parsed.kind === "team" && communityTeamById(parsed.id) !== null);
  if (!known) notFound();
  const scope = parsed?.kind === "ed" ? { kind: "ed" as const, id: knownEmergencyDepartment(parsed.id)!.id } : parsed;
  return <StatisticsScopedHome scope={scope} browse={one(params.browse)} />;
}
