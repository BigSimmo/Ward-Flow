"use client";

import { LEAVE_BED_OPEN_WARNING_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import {
  Button,
  Card,
  CardBody,
  CardHead,
  Hero,
  HeroFigures,
  HeroTop,
  LiveChip,
  ShowMoreRow,
  StatusGlyph,
  foldHidden,
  foldLimit,
  tableClasses,
  useIsPhone,
} from "@/components/wf";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { unitInScope } from "@/components/ward-management/ward-role-access";
import { dayOf, formatInstant, formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { ListPrintButton } from "@/components/ward-management/ward-list-print-button";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { wardNames } from "@/components/ward-management/tools/ward-tool-remind-store";
import pageTopStyles from "@/components/ward-management/page-top-title.module.css";
import { leaveTrackerRows } from "./leave-tracker";
import { leaveOpenAdviceApplies } from "../ward-model-leave";
import { leaveBedNeedsOpenWarning } from "../ward-legal-clock";
import styles from "./leave-screen.module.css";
import { usePrintClock } from "@/components/ward-management/use-print-clock";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { sameNameIds } from "@/components/ward-management/ward-same-name";
import { ageSexText, SameNameTag } from "@/components/ward-management/ward-tell-apart";
import { useShowAll } from "@/components/ward-management/use-printing";

/** The clock face in mono, the day words ("yesterday") in the text face. */
function LeaveTime({ instant, now }: { instant: Instant; now: Instant }) {
  const { clockWithDay } = usePrintClock();
  const text = clockWithDay(instant, now);
  const space = text.indexOf(" ");
  if (space < 0) return <>{text}</>;
  return (
    <span className={styles.clock}>
      {text.slice(0, space)}
      <span className={styles.day}>{text.slice(space)}</span>
    </span>
  );
}

/**
 * The ward page's Leave monitoring, where leave is ended: `#ward-leave-bed-form` opens the ward's
 * All discharges view (ward-screen.tsx reads the hash), the same address the ward's own links use.
 */
const leaveOnWardHref = (unitId: string) => `${unitHref(unitId)}#ward-leave-bed-form`;

/** About eight rows, then the kit's Show more (DESIGN-SYSTEM.md section 4). */
const LEAVE_ROWS = 8;

/**
 * Feature 23 (Josh, 9 Nov 2026): everyone on leave across the desk's wards, with where their bed is,
 * the kind of leave, when they left, when they are expected back and the status. Read only; leave is
 * recorded and ended from the ward's own page, which an overdue or absent row opens (Open ward).
 * Print uses the browser's own print, as the other lists do. Synthetic records only.
 */
/** The signed leave prompt's hours (AK-V-53), for the "Over 24 h" chip (R-BEDS-7). */
const OPEN_WARNING_HOURS = LEAVE_BED_OPEN_WARNING_MINUTES / 60;

export function LeaveScreen() {
  const zone = useClockZoneLabel();
  const {
    leaveBeds,
    units,
    admissions,
    bedReleases,
    movements,
    referrals,
    patients,
    plannedAdmissions,
    resolvePatientIdentity,
    dayZero,
    dispatch,
    rejections,
  } = useWardFlowSelect(
    "dispatch",
    "rejections",
    "leaveBeds",
    "units",
    "admissions",
    "bedReleases",
    "movements",
    "referrals",
    "patients",
    "plannedAdmissions",
    "resolvePatientIdentity",
    "dayZero",
  );
  const now = useWardFlowClock();
  const routeRole = useRouteRole();
  const roleGate = useRoleGate();
  const mayEndLeave = roleGate("END_LEAVE_BED").allowed;
  const mayReviewWarnings = roleGate("EVALUATE_LEAVE_BED_WARNINGS").allowed;
  const raise = useWardRaise(routeRole);
  const { run: runStep } = useUndoableStep({ dispatch, rejections, now, routeRole });
  /** L1 (friction challenge): the row's one action. Ends this person's leave, with the standard Undo toast. */
  const markBack = (leaveBedId: string, unitId: string, who: string) =>
    runStep(
      { type: "END_LEAVE_BED", role: routeRole, now, leaveBedId, actingUnitId: unitId },
      {
        success: "Back on the ward",
        who,
        undo: (at) => ({
          type: "UNDO_BED_STEP",
          role: routeRole,
          now: at,
          leaveBedId,
          ...(routeRole === "ward" ? { actingUnitId: unitId } : {}),
        }),
        undone: "Undone: Back on leave",
      },
    );
  const access = useEffectiveWardAccess();
  const canOpenHref = useCanOpenHref();
  const myWardHref = access.scope.kind === "ward" && access.scope.unitIds[0] ? unitHref(access.scope.unitIds[0]) : null;
  // One list filter at a time, chosen by pressing a hero figure (audit two #69): on leave, due back
  // today, overdue or absent (the red figure), or away over 24 hours (R-BEDS-7). Pressing again clears.
  const [filter, setFilter] = useState<"all" | "on_leave" | "due_today" | "needs_action" | "over_24h">("all");
  const needsActionOnly = filter === "needs_action";
  const isPhone = useIsPhone();
  const [showAll, setShowAll] = useShowAll();
  // Paper prints every row, whatever the screen folds (the browser's own print command too).
  useEffect(() => {
    let wasOpen: boolean | null = null;
    const openAll = () =>
      flushSync(() =>
        setShowAll((open) => {
          wasOpen = open;
          return true;
        }),
      );
    const putBack = () => {
      if (wasOpen !== null) setShowAll(wasOpen);
      wasOpen = null;
    };
    window.addEventListener("beforeprint", openAll);
    window.addEventListener("afterprint", putBack);
    return () => {
      window.removeEventListener("beforeprint", openAll);
      window.removeEventListener("afterprint", putBack);
    };
  }, [setShowAll]);
  const rows = useMemo(() => {
    const places = wardPlaceLookup(units);
    const names = wardNames(units);
    return leaveTrackerRows(
      { leaveBeds, units, admissions, bedReleases, movements, referrals, patients, plannedAdmissions },
      now,
      (unitId) => unitInScope(access.scope, unitId, places),
      (unit) => names.get(unit.id) ?? unit.name,
    );
  }, [leaveBeds, units, admissions, bedReleases, movements, referrals, patients, plannedAdmissions, now, access]);
  const needsAction = rows.filter((row) => row.status === "absent" || row.status === "overdue");
  const over24h = rows.filter((row) => row.over24h);
  const dueTodayRows = rows.filter((row) => row.status === "due_today");
  // Someone absent without leave is not "on leave"; they are counted under "overdue or absent".
  const onLeaveRows = rows.filter((row) => row.status !== "absent");
  const dueToday = dueTodayRows.length;
  const onLeave = onLeaveRows.length;
  const shown =
    filter === "needs_action"
      ? needsAction
      : filter === "over_24h"
        ? over24h
        : filter === "due_today"
          ? dueTodayRows
          : filter === "on_leave"
            ? onLeaveRows
            : rows;
  const toggle = (next: typeof filter) => setFilter((current) => (current === next ? "all" : next));
  const hidden = showAll ? 0 : foldHidden(shown.length, LEAVE_ROWS);
  const visible = hidden > 0 ? shown.slice(0, foldLimit(shown.length, LEAVE_ROWS)) : shown;
  // RR-03 (Josh, 26 Dec 2026): two people on the list with one surname both carry the tag.
  const sameNames = sameNameIds(
    rows.flatMap((row) => (row.admission ? [{ ...resolvePatientIdentity(row.admission), id: row.id }] : [])),
  );
  return (
    <main id="main-content" className={styles.main} data-testid="ward-leave-screen">
      <h1 className="sr-only">Leave</h1>
      <Hero
        testId="ward-leave-hero"
        className={pageTopStyles.hero}
        title="People on leave"
        // Audit two #22 and #71: no "Updated hh:mm" stamp; the live chip beside it shows the time.
        aside={<LiveChip state="live" onHero age={formatInstant(now)} />}
      >
        <HeroTop
          testId="ward-leave-top"
          figures={
            <HeroFigures
              label="Leave figures"
              items={[
                {
                  id: "on",
                  value: onLeave,
                  label: "on leave",
                  onClick: () => toggle("on_leave"),
                  pressed: filter === "on_leave",
                  testId: "ward-leave-figure-on",
                  linkTestId: "ward-leave-figure-on-filter",
                },
                {
                  id: "today",
                  value: dueToday,
                  label: "due back today",
                  onClick: () => toggle("due_today"),
                  pressed: filter === "due_today",
                  testId: "ward-leave-figure-today",
                  linkTestId: "ward-leave-figure-today-filter",
                },
                {
                  id: "act",
                  value: needsAction.length,
                  label: "not back or absent",
                  // Red when someone on an order is missing or late back; amber when all are voluntary (D-493).
                  tone: needsAction.some((row) => row.statusTone === "danger")
                    ? "danger"
                    : needsAction.length > 0
                      ? "warning"
                      : undefined,
                  // The figure is the list's filter (as on Out of area); it replaced the card's own chip.
                  onClick: () => toggle("needs_action"),
                  pressed: needsActionOnly,
                  testId: "ward-leave-figure-act",
                  linkTestId: "ward-leave-figure-act-filter",
                },
                {
                  // R-BEDS-7: the fourth figure, the signed leave prompt's hours; it was the card's own chip.
                  id: "over",
                  value: over24h.length,
                  label: `away over ${OPEN_WARNING_HOURS} h`,
                  onClick: () => toggle("over_24h"),
                  pressed: filter === "over_24h",
                  testId: "ward-leave-figure-over",
                  linkTestId: "ward-leave-figure-over-filter",
                },
              ]}
            />
          }
        />
      </Hero>
      {/* On paper only: what the list holds and when, as the other printed lists say. */}
      <p className={styles.printScope} data-testid="ward-leave-print-scope">
        {needsActionOnly
          ? "Not back or absent only"
          : filter === "over_24h"
            ? `Over ${OPEN_WARNING_HOURS} h only`
            : filter === "due_today"
              ? "Due back today only"
              : "Everyone on leave"}{" "}
        · As at {formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })} · Identifiers may be included
      </p>
      <Card aria-labelledby="ward-leave-list" className={styles.listCard}>
        <CardHead
          id="ward-leave-list"
          // Design review (27 Nov 2026): the card keeps its visible title, so its head is not a band
          // holding only Print.
          title={
            needsActionOnly
              ? "Not back or absent"
              : filter === "over_24h"
                ? `Away over ${OPEN_WARNING_HOURS} h`
                : filter === "due_today"
                  ? "Due back today"
                  : "All on leave"
          }
          action={
            <span className={styles.headActions}>
              {/* Clinical sitting 26 Dec 2026, Q21: moved here from a movement's actions. Shown only when a
                person on leave has a bed past the prompt; absent and late people are never counted. */}
              {mayReviewWarnings &&
              leaveBeds.some(
                (leave) =>
                  rows.some((row) => row.id === leave.id) &&
                  leaveOpenAdviceApplies(leave, now) &&
                  leaveBedNeedsOpenWarning(leave.confirmedAt, leave.openWarningAt, now),
              ) ? (
                <Button
                  size="sm"
                  onClick={() => raise("EVALUATE_LEAVE_BED_WARNINGS")}
                  data-testid="ward-leave-review-warnings"
                  data-print-hide
                >
                  Review leave bed warnings
                </Button>
              ) : null}
              {/* Print sits with the list it prints, as on Legal forms and Movements, so the page title
            keeps its own line height. On a phone the printer alone keeps the head on one line. */}
              {rows.length === 0 ? null : (
                <ListPrintButton iconOnly={isPhone} disabled={shown.length === 0} testId="ward-leave-print" />
              )}
            </span>
          }
        />
        <CardBody flush>
          {shown.length === 0 && filter === "all" ? (
            <div className={styles.empty} data-testid="ward-leave-empty">
              <p className={styles.emptyTitle}>Nobody is on leave</p>
              <p>Leave starts from the person&apos;s bed card on the ward page.</p>
              {myWardHref ? (
                <Link href={myWardHref} className={styles.emptyLink}>
                  Open My ward
                </Link>
              ) : null}
            </div>
          ) : shown.length === 0 ? (
            <p className={styles.empty}>
              {needsActionOnly
                ? "Nobody is late back or absent."
                : filter === "over_24h"
                  ? `Nobody has been away over ${OPEN_WARNING_HOURS} h.`
                  : filter === "due_today"
                    ? "Nobody is due back today."
                    : "Nobody is on leave."}
            </p>
          ) : (
            <div className={styles.scroll}>
              <table
                id="ward-leave-table"
                className={`${tableClasses.table} ${styles.table}`}
                aria-labelledby="ward-leave-list"
              >
                <thead>
                  <tr>
                    <th scope="col">Patient</th>
                    <th scope="col">Ward and bed</th>
                    <th scope="col">Leave</th>
                    <th scope="col">Left</th>
                    <th scope="col">Expected back</th>
                    <th scope="col">Status</th>
                    {mayEndLeave ? (
                      <th scope="col" data-print-hide>
                        <span className="sr-only">Action</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const person = row.admission ? resolvePatientIdentity(row.admission) : undefined;
                    const name = person?.formalName ?? "Not recorded";
                    const patientId = person?.patient?.id;
                    return (
                      <tr
                        key={row.id}
                        data-testid={`ward-leave-row-${row.id}`}
                        data-status={row.status}
                        data-other-day={
                          dayOf(row.leftAt) !== dayOf(now) || dayOf(row.expectedReturn) !== dayOf(now)
                            ? "true"
                            : undefined
                        }
                        className={
                          row.status === "absent" || row.status === "overdue" ? tableClasses.actNow : undefined
                        }
                      >
                        <th scope="row" className={styles.person}>
                          {patientId ? <Link href={patientHref(patientId)}>{name}</Link> : name}{" "}
                          <SameNameTag show={sameNames.has(row.id)} testId={`ward-leave-same-name-${row.id}`} />
                          {person?.umrn && !isPhone ? (
                            <span className={styles.umrn}>
                              <span>{person.umrn}</span>
                              {ageSexText(person.patient, dayZero, now)}
                            </span>
                          ) : null}
                        </th>
                        <td className={styles.ward}>
                          {row.wardName}
                          <span className={styles.sub}>{row.bedLabel}</span>
                          {person?.umrn && isPhone ? (
                            <span className={styles.sub}>
                              <span className={styles.umrnInline}>{person.umrn}</span>
                              {ageSexText(person.patient, dayZero, now)}
                            </span>
                          ) : null}
                          {(row.status === "absent" || row.status === "overdue" || row.over24h) &&
                          canOpenHref(unitHref(row.unitId)) ? (
                            <Link
                              href={leaveOnWardHref(row.unitId)}
                              className={styles.wardLink}
                              aria-label={`Open ward ${row.wardName}, where leave is ended`}
                              data-print-hide
                              data-testid={`ward-leave-open-ward-${row.id}`}
                            >
                              Open ward
                            </Link>
                          ) : null}
                        </td>
                        <td className={styles.kind}>{row.kind}</td>
                        <td className={styles.time}>
                          <span className={styles.phoneLabel}>Left </span>
                          <LeaveTime instant={row.leftAt} now={now} />
                        </td>
                        <td className={`${styles.time} ${styles.back}`}>
                          {row.noLeave ? (
                            "No return time"
                          ) : (
                            <>
                              {row.returnTimeNotKnown ? (
                                <span>Check by </span>
                              ) : (
                                <span className={styles.phoneLabel}>Due back </span>
                              )}
                              <LeaveTime instant={row.expectedReturn} now={now} />
                            </>
                          )}
                        </td>
                        <td className={styles.statusCell}>
                          <span className={styles.status}>
                            <StatusGlyph tone={row.statusTone} size={9} />
                            {row.statusWords}
                          </span>
                          {row.openWarning ? (
                            <span className={styles.openWarning} data-testid={`ward-leave-open-warning-${row.id}`}>
                              {row.openWarning}
                            </span>
                          ) : null}
                        </td>
                        {mayEndLeave ? (
                          <td className={styles.actionCell} data-print-hide>
                            <Button
                              size="sm"
                              variant="sec"
                              onClick={() =>
                                markBack(row.id, row.unitId, person?.umrn ? `${name} · ${person.umrn}` : name)
                              }
                              aria-label={`Back on the ward: ${name}`}
                              data-testid={`ward-leave-back-${row.id}`}
                            >
                              Back on the ward
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {foldHidden(shown.length, LEAVE_ROWS) > 0 ? (
            <div data-print-hide>
              <ShowMoreRow
                onClick={() => setShowAll((open) => !open)}
                expanded={showAll}
                controls="ward-leave-table"
                total={shown.length}
              />
            </div>
          ) : null}
        </CardBody>
      </Card>
      <WardPrototypeFooter testId="ward-leave-footer" />
    </main>
  );
}
