"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { ListPicker, type ListPickerOption } from "@/components/wf";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { focusAfterAction } from "../focus-after-action";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import { allEmergencyDepartments, edShortName } from "@/components/ward-management/ward-sites";
import { HEALTH_SERVICES } from "@/components/ward-management/ward-model-vocabulary";
import { parseStatisticsScope, statisticsScopeHref, statisticsScopeValue } from "./statistics-scope";
import { statisticsPlacesFromWards, statisticsScopeAllowed, type StatisticsOpenable } from "./statistics-scope-access";
import type { PlaceLookup } from "@/components/ward-management/ward-role-access";
import styles from "./statistics-nav.module.css";

const NETWORK = "network";

/** A scope was just chosen here: its page may be a new mount, so the choice outlives the component. */
let chosenHere = false;

/** The query string, or an empty one where no app router is mounted (a screen rendered on its own in a test). */
function useOptionalSearchParams(): URLSearchParams {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- no app router in a stand-alone render; the call either throws first or runs every time
    return new URLSearchParams(useSearchParams().toString());
  } catch {
    return new URLSearchParams();
  }
}

/**
 * G-01 (5 Dec 2026, D-375): the one scope picker. Whole network, or any health service, ward, ED or
 * community team, with search. It replaces the Compare, Services, Wards, EDs and Teams tabs, the
 * Browse card's way in to a place, and each place page's own "Change ..." menu.
 */
/** The router, or null outside the app router (a screen rendered on its own in a test or preview). */
function useOptionalRouter(): ReturnType<typeof useRouter> | null {
  try {
    return useRouter();
  } catch {
    return null;
  }
}

export function StatisticsScopePicker() {
  const control = useExecutiveStatisticsControl();
  const access = useEffectiveWardAccess();
  // The executive desk reads the de-identified roll-up, never operational rows (D-80 guard).
  return control.executive || access.role === "executive" ? <ExecutiveScopePicker /> : <OperationalScopePicker />;
}

function OperationalScopePicker() {
  const { units } = useWardFlowSelect("units");
  return (
    <ScopePicker
      wards={units.map((unit) => ({ id: unit.id, name: unit.name, siteCode: unit.siteCode }))}
      units={units}
    />
  );
}

function ExecutiveScopePicker() {
  const data = useExecutiveStatistics();
  return (
    <ScopePicker
      wards={(data?.wards ?? []).map((ward) => ({ id: ward.id, name: ward.name, siteCode: ward.siteCode }))}
      openable={
        data
          ? {
              eds: data.openableEmergencyDepartmentIds,
              teams: data.openableCommunityTeamIds,
              services: data.openableServiceIds,
            }
          : { eds: [], teams: [], services: [] }
      }
    />
  );
}

/** The picker's own list, kept to the places this desk may open (review fix, 5 Dec 2026). */
function ScopePicker({
  wards,
  units,
  openable,
}: {
  wards: { id: string; name: string; siteCode: string }[];
  units?: Parameters<typeof statisticsPlacesFromWards>[1];
  openable?: StatisticsOpenable;
}) {
  const access = useEffectiveWardAccess();
  const router = useOptionalRouter();
  const params = useOptionalSearchParams();
  const asked = statisticsScopeValue(parseStatisticsScope(params.get("scope") ?? undefined)) || NETWORK;
  const options = useMemo<ListPickerOption[]>(() => {
    const places: PlaceLookup = statisticsPlacesFromWards(wards, units);
    const allowed = (option: ListPickerOption) =>
      option.value === NETWORK
        ? statisticsScopeAllowed(access, null, places, openable)
        : statisticsScopeAllowed(access, parseStatisticsScope(option.value), places, openable);
    return [
      { value: NETWORK, label: "Whole network", group: "Network" },
      ...HEALTH_SERVICES.map((name) => ({ value: `service:${name}`, label: name, group: "Health services" })),
      ...wards.map((ward) => ({ value: `ward:${ward.id}`, label: ward.name, hint: ward.siteCode, group: "Wards" })),
      ...allEmergencyDepartments().map((ed) => ({
        value: `ed:${ed.id}`,
        label: ed.name,
        short: edShortName(ed),
        group: "Emergency departments",
      })),
      ...COMMUNITY_TEAM_PAGES.map((team) => ({ value: `team:${team.id}`, label: team.name, group: "Community teams" })),
    ].filter(allowed);
  }, [wards, units, access, openable]);
  // A scope typed into the address that this desk may not open is not shown as chosen: the page falls back too.
  const current = options.some((option) => option.value === asked) ? asked : (options[0]?.value ?? NETWORK);
  // Keyboard and screen reader users keep their place: opening the chosen scope dropped focus to the
  // page body.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!chosenHere) return;
    chosenHere = false;
    focusAfterAction(() => [rootRef.current?.querySelector("button")]);
  }, [current]);
  return (
    <div ref={rootRef} className={styles.scopePicker} data-testid="ward-statistics-scope">
      <ListPicker
        label={<span className="sr-only">Scope</span>}
        sheetTitle="Choose a place"
        searchPlaceholder={`Type to filter ${options.length} places`}
        value={current}
        required
        options={options}
        onChange={(value) => {
          if (value === null || value === current) return;
          chosenHere = true;
          const href = statisticsScopeHref(value === NETWORK ? null : parseStatisticsScope(value));
          if (router) router.push(href);
          else window.location.assign(href);
        }}
      />
    </div>
  );
}
