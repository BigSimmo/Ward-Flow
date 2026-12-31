"use client";

import { useMemo } from "react";

import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import Link from "next/link";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { leaveBedLabels, leaveDueToday } from "@/components/ward-management/leave/leave-tracker";
import { splitAbsences } from "@/components/ward-management/ward-absence-words";
import { WARD_LEAVE_HREF } from "@/components/ward-management/ward-nav";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { EmptyState, StatusGlyph } from "@/components/wf";
import { wardNames } from "./ward-tool-remind-store";
import styles from "./ward-tool-leave-due.module.css";

type DueRow = { id: string; bedLabel: string; dueAt: Instant; overdue: boolean; checkBy: boolean };
type DueWard = { unitId: string; name: string; rows: DueRow[] };

function useLeaveDue(): { wards: DueWard[]; absent: number; notBack: number } {
  const { leaveBeds, units, admissions, movements, patients } = useWardFlowSelect(
    "leaveBeds",
    "units",
    "admissions",
    "movements",
    "patients",
  );
  const now = useWardFlowClock();
  const access = useEffectiveWardAccess();
  return useMemo(() => {
    const own = access.scope.kind === "ward" ? new Set(access.scope.unitIds) : new Set<string>();
    const names = wardNames(units);
    const wards: DueWard[] = [];
    for (const unit of units) {
      const unitLeave = leaveBeds.filter((leave) => leave.unitId === unit.id);
      const due = unitLeave.filter((leave) => leaveDueToday(leave, now));
      if (due.length === 0) continue;
      const labels = leaveBedLabels(unit, unitLeave, admissions);
      wards.push({
        unitId: unit.id,
        name: names.get(unit.id) ?? unit.name,
        rows: due
          .map((leave) => ({
            id: leave.id,
            bedLabel: labels.get(leave.id) ?? "Bed on leave",
            dueAt: leave.expectedReturn,
            checkBy: leave.returnTimeNotKnown === true,
            overdue: leave.expectedReturn < now,
          }))
          .sort((left, right) => left.dueAt - right.dueAt),
      });
    }
    // An absence without leave is not "due back"; the panel says how many it leaves to the Leave page.
    // D-493: people on an order and voluntary patients are two counts, so nobody away drops out.
    const absences = splitAbsences(leaveBeds, { admissions, movements, patients });
    // A ward desk's own ward first, then the rest in network order.
    return {
      wards: wards.sort((left, right) => Number(own.has(right.unitId)) - Number(own.has(left.unitId))),
      ...absences,
    };
  }, [leaveBeds, units, admissions, movements, patients, now, access]);
}

/** Leave beds due back today or overdue, for the Tools row count. */
export function useLeaveDueCount(): number {
  return useLeaveDue().wards.reduce((sum, ward) => sum + ward.rows.length, 0);
}

/** Q326: who is due back from leave today, by ward. Beds only, never a name. */
export function ToolLeaveDue({ onNavigate }: { onNavigate: () => void }) {
  const { wards, absent, notBack } = useLeaveDue();
  const now = useWardFlowClock();
  // An ED desk has this panel but not the Leave page, so it is not offered a link that would refuse it.
  const canOpenHref = useCanOpenHref();
  // Feature 23: the full Leave page, everyone on leave with their status. Polish (9 Nov 2026): the
  // page also lists anyone absent without leave, so the panel says why its count is smaller.
  const seeAll = (
    <>
      {absent > 0 ? (
        <p className={styles.absentNote} data-testid="tool-leave-due-absent">
          {absent} absent without leave, not counted here.
        </p>
      ) : null}
      {notBack > 0 ? (
        <p className={styles.absentNote} data-testid="tool-leave-due-not-back">
          {notBack} not back from leave and marked absent, not counted here.
        </p>
      ) : null}
      {canOpenHref(WARD_LEAVE_HREF) ? (
        <Link href={WARD_LEAVE_HREF} className={styles.seeAll} onClick={onNavigate}>
          Open Leave
        </Link>
      ) : null}
    </>
  );
  if (wards.length === 0)
    return (
      <div className={styles.tool}>
        <EmptyState title="Nobody due back today." />
        {seeAll}
      </div>
    );
  return (
    <div className={styles.tool}>
      {wards.map((ward) => (
        <section key={ward.unitId} className={styles.ward} aria-labelledby={`leave-due-${ward.unitId}`}>
          <h4 className={styles.wardName} id={`leave-due-${ward.unitId}`}>
            {ward.name}
            <span className={styles.count}>{ward.rows.length}</span>
          </h4>
          <ul className={styles.list}>
            {ward.rows.map((row) => (
              <li key={row.id} className={styles.row}>
                <span className={styles.bed}>{row.bedLabel}</span>
                <span className={styles.due}>
                  {row.overdue ? (
                    <span className={styles.overdue}>
                      <StatusGlyph tone="danger" size={9} />
                      Overdue
                    </span>
                  ) : (
                    <span className={styles.back}>Due back</span>
                  )}
                  <span className={styles.time}>
                    {row.checkBy ? "check by " : ""}
                    {formatInstantWithDay(row.dueAt, now)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {seeAll}
    </div>
  );
}
