"use client";

import { useMemo } from "react";

import { shiftEndInstant } from "@/components/ward-management/ward-board-time-features";
import { dayOf, MINUTES_PER_DAY, type Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { HealthService, Unit } from "@/components/ward-management/ward-model";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { movementBelongsToService, unitHealthService } from "@/components/ward-management/ward-service-scope";

import { plannedRows, tomorrowOutlook, type PlannedRow, type TomorrowOutlook } from "./planned-model";

/**
 * D-674: Later today follows the chosen service. A stay or booking belongs to its ward's service; one
 * with no recorded service stays listed, as `movementBelongsToService` keeps one.
 */
function atServiceWard<Row extends { unitId: string }>(
  rows: readonly Row[],
  service: HealthService | null,
  units: readonly Unit[],
): readonly Row[] {
  if (service === null) return rows;
  const elsewhere = new Set(
    units.filter((unit) => (unitHealthService(unit) ?? service) !== service).map((unit) => unit.id),
  );
  return rows.filter((row) => !elsewhere.has(row.unitId));
}

/** The rest of the shift's planned rows, read once by Home for the tab count and the list. */
export function usePlannedRows(now: Instant, service: HealthService | null = null): readonly PlannedRow[] {
  const { movements, admissions, plannedAdmissions, units, configuration } = useWardFlowSelect(
    "movements",
    "admissions",
    "plannedAdmissions",
    "units",
    "configuration",
  );
  const nameOf = usePatientOf();
  const until = shiftEndInstant(now);
  const startOfDay = dayOf(now) * MINUTES_PER_DAY;
  const endOfDay = startOfDay + MINUTES_PER_DAY;
  return useMemo(
    () =>
      plannedRows({
        movements:
          service === null
            ? movements
            : movements.filter((movement) => movementBelongsToService(movement, service, units)),
        admissions: atServiceWard(admissions, service, units),
        plannedAdmissions: atServiceWard(plannedAdmissions ?? [], service, units),
        units,
        configuration,
        now,
        until,
        endOfDay,
        startOfDay,
        nameOf,
      }),
    [movements, admissions, plannedAdmissions, units, configuration, now, until, endOfDay, startOfDay, nameOf, service],
  );
}

/** Tomorrow's recorded expected discharges and planned admissions, for the foot of Later today. */
export function useTomorrowOutlook(now: Instant, service: HealthService | null = null): TomorrowOutlook {
  const { admissions, plannedAdmissions, units } = useWardFlowSelect("admissions", "plannedAdmissions", "units");
  const nameOf = usePatientOf();
  const endOfDay = (dayOf(now) + 1) * MINUTES_PER_DAY;
  // Audit M3: a night shift's Later today runs past midnight, so tomorrow starts after its end.
  const shiftEnd = shiftEndInstant(now);
  return useMemo(
    () =>
      tomorrowOutlook({
        admissions: atServiceWard(admissions, service, units),
        plannedAdmissions: atServiceWard(plannedAdmissions ?? [], service, units),
        units,
        nameOf,
        endOfDay,
        shiftEnd,
      }),
    [admissions, plannedAdmissions, units, nameOf, endOfDay, shiftEnd, service],
  );
}
