"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { ListPicker, type ListPickerOption } from "@/components/wf";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { allEmergencyDepartments } from "@/components/ward-management/ward-sites";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model-vocabulary";
import { parseStatisticsScope, statisticsScopeHref, statisticsScopeValue } from "./statistics-scope";
import styles from "./statistics-nav.module.css";

const NETWORK = "network";

/**
 * G-01 mock-up (5 Dec 2026): the one scope picker. Whole network, or any health service, ward, ED or
 * community team, with search. It replaces the Compare, Services, Wards, EDs and Teams tabs, the
 * Browse card's way in to a place, and each place page's own "Change ..." menu.
 */
export function StatisticsScopePicker() {
  const router = useRouter();
  const params = useSearchParams();
  const { units } = useWardFlowSelect("units");
  const current = statisticsScopeValue(parseStatisticsScope(params.get("scope") ?? undefined)) || NETWORK;
  const options = useMemo<ListPickerOption[]>(
    () => [
      { value: NETWORK, label: "Whole network", group: "Network" },
      ...HEALTH_SERVICES.map((name) => ({ value: `service:${name}`, label: name, group: "Health services" })),
      ...units.map((unit) => ({ value: `ward:${unit.id}`, label: unit.name, hint: unit.siteCode, group: "Wards" })),
      ...allEmergencyDepartments().map((ed) => ({ value: `ed:${ed.id}`, label: ed.name, group: "Emergency departments" })),
      ...COMMUNITY_TEAM_PAGES.map((team) => ({ value: `team:${team.id}`, label: team.name, group: "Community teams" })),
    ],
    [units],
  );
  return (
    <div className={styles.scopePicker} data-testid="ward-statistics-scope">
      <ListPicker
        label={<span className="sr-only">Scope</span>}
        value={current}
        required
        options={options}
        onChange={(value) => {
          if (value === null || value === current) return;
          router.push(statisticsScopeHref(value === NETWORK ? null : parseStatisticsScope(value)));
        }}
      />
    </div>
  );
}
