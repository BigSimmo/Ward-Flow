"use client";

import { confirmedByText } from "@/components/ward-management/capacity/capacity-confirmer";
import { bedCountMarker } from "@/components/ward-management/ward-bed-count-marker";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import Link from "next/link";
import { CalendarCheck, Ellipsis, FileText, Pencil, X } from "lucide-react";

import {
  Button,
  DrawerFacts,
  DrawerFootRow,
  Menu,
  PanelDrawer,
  StatusGlyph,
  StatusPill,
  buttonClass,
  cx,
  durMinutes,
  type DrawerPagerProps,
  type MenuItem,
} from "@/components/wf";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import {
  PLANNED_ADMISSION_REASON_LABELS,
  plannedAdmissionIsOverdue,
  plannedArrivalExactAt,
  plannedArrivalText,
  plannedStayText,
  type PlannedAdmission,
} from "@/components/ward-management/ward-admissions";
import { dayOf, formatInstant, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { siteLabel } from "@/components/ward-management/ward-absence-labels";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { wardBoardHref } from "@/components/ward-management/shell/ward-facade";
import type { StepDownBoardRow } from "@/components/ward-management/ward-step-down";

import type { PlannedListApi } from "./planned-admissions-panel";
import { StepDownRowDetail, type StepDownReferKit } from "./step-down-board";
import styles from "./capacity-page.module.css";

// Ward peek (D-98): loaded when a drawer opens, so the Capacity page's first download stays the same.
const WardPeekButton = dynamic(
  withLoadRetry(() => import("@/components/ward-management/board/ward-peek").then((m) => m.WardPeekButton)),
  { ssr: false },
);

/**
 * Capacity issue 6 (Josh, 3 Nov 2026): a planned move's pop-up, modelled on the Movements one.
 * Who and when at the top with a bar to the expected time, the steps it passes through, where it
 * is going and the recorded facts, then the next step and every action in a band pinned to the
 * foot. Nothing here writes on its own: each button opens the planned admissions form it names.
 */
export function PlannedMoveDrawer({
  planned,
  now,
  api,
  ready,
  preparing,
  onClose,
  pager,
}: {
  /** Audit three #34: the list pager in the drawer head. */
  pager?: DrawerPagerProps;
  planned: PlannedAdmission | null;
  now: Instant;
  api: PlannedListApi;
  /** Ready beds on the booked ward now, when the page holds its row. */
  ready: number | undefined;
  /** Of those, beds still being made ready (the figure never drops for them). */
  preparing: number;
  onClose: () => void;
}) {
  const { units } = useWardFlowSelect("units");
  const canOpen = useCanOpenHref();
  const patientOf = usePatientOf();
  if (!planned) return null;
  const late = plannedAdmissionIsOverdue(planned, now);
  // D-701: the clock time, or null when it is not known; the bar and countdown need a real one.
  const exactAt = plannedArrivalExactAt(planned);
  const dueToday = planned.expectedArrivalAt !== null && dayOf(planned.expectedArrivalAt) <= dayOf(now);
  // With no day recorded the person may arrive at any time, so check-in stays offered.
  const canArrive = dueToday || planned.expectedArrivalAt === null;
  const unit = units.find((candidate) => candidate.id === planned.unitId);
  const site = unit ? siteByCode(unit.siteCode) : undefined;
  const progress =
    exactAt === null
      ? null
      : Math.min(1, Math.max(0, (now - planned.bookedAt) / Math.max(1, exactAt - planned.bookedAt)));
  const ward = api.unitName(planned.unitId);
  const linked = patientOf(planned).patient;
  const recordHref = linked ? patientHref(linked.id) : null;
  const boardHref = wardBoardHref(planned.unitId);
  // R-BEDS-3: the age of the ward's confirmed count, beside "N ready now", before Record check-in.
  const step = dueToday ? 1 : 0;
  const run = (action: ((target: PlannedAdmission) => void) | undefined) =>
    action
      ? () => {
          onClose();
          action(planned);
        }
      : undefined;
  const arrived = run(api.arrived);
  const change = run(api.change);
  const cancel = run(api.cancel);
  // One filled action in the foot: Record check-in when it is due, otherwise the first page link.
  const lead =
    arrived && canArrive
      ? "arrival"
      : recordHref && canOpen(recordHref)
        ? "record"
        : canOpen(boardHref)
          ? "board"
          : null;

  return (
    <PanelDrawer
      open
      onClose={onClose}
      eyebrow="Planned admission"
      title={api.whoText(planned)}
      subtitle={`${PLANNED_ADMISSION_REASON_LABELS[planned.reason]} · ${planned.ageBand}`}
      tag={<StatusPill>Planned</StatusPill>}
      testId="capacity-planned-detail"
      pager={pager}
      foot={
        <>
          {arrived && canArrive ? (
            <Button variant="pri" className={styles.pmFootWide} icon={CalendarCheck} onClick={arrived}>
              Check in on {ward}
            </Button>
          ) : (
            <p className={styles.pmFootNext}>
              <StatusGlyph tone="neutral" size={9} />
              <span>
                Next: <strong>Arrival</strong>, expected {plannedArrivalText(planned, now)}
              </span>
            </p>
          )}
          <DrawerFootRow>
            {recordHref && canOpen(recordHref) ? (
              <Link href={recordHref} className={buttonClass({ variant: lead === "record" ? "pri" : "sec" })}>
                <FileText strokeWidth={1.75} size={14} aria-hidden="true" />
                Patient page
              </Link>
            ) : null}
            <WardPeekButton
              unitId={planned.unitId}
              href={boardHref}
              label="Open ward"
              variant={lead === "board" ? "pri" : "sec"}
            />
            {/* Audit three #3 (Josh, 28 Nov 2026): Change and Cancel booking sit behind the foot's More
                menu, as on the alert drawer, so Cancel never touches the filled Record check-in. */}
            {change || cancel ? (
              <Menu
                label={`More actions for ${api.whoText(planned)}`}
                align="end"
                items={
                  [
                    ...(change ? [{ id: "change", label: "Change booking", icon: Pencil, onSelect: change }] : []),
                    ...(cancel
                      ? [{ id: "cancel", label: "Cancel booking", icon: X, tone: "danger" as const, onSelect: cancel }]
                      : []),
                  ] satisfies MenuItem[]
                }
                trigger={(props) => (
                  <Button {...props} variant="ghost" icon={Ellipsis} data-testid="capacity-planned-more">
                    More
                  </Button>
                )}
              />
            ) : null}
          </DrawerFootRow>
        </>
      }
    >
      <div className={styles.pmDrawer}>
        <section className={cx(styles.pmHero, late && styles.pmHeroLate)} aria-label="When">
          <div className={styles.pmHeroTop}>
            <span className={styles.pmHeroWhen}>
              {exactAt === null ? (
                <span className={styles.pmHeroWard}>
                  {planned.expectedArrivalAt === null ? "Day and time not known yet" : "Time not known yet"}
                </span>
              ) : (
                <span className={styles.pmHeroTime}>{formatInstant(exactAt)}</span>
              )}
              {planned.expectedArrivalAt === null ? null : (
                <span className={styles.pmHeroDay}>{dayLabel(planned.expectedArrivalAt, now)}</span>
              )}
            </span>
            {exactAt !== null || late ? (
              <span className={styles.pmPill} data-tone={late ? "warning" : "neutral"}>
                {exactAt === null
                  ? "Not arrived"
                  : late
                    ? `${durMinutes(Math.max(0, now - exactAt))} late`
                    : `${durMinutes(Math.max(0, exactAt - now))} to go`}
              </span>
            ) : null}
          </div>
          {progress === null ? null : (
            <span className={styles.pmBar} aria-hidden="true">
              <span
                className={cx(styles.pmBarFill, late && styles.pmBarLate)}
                style={{ width: `${progress * 100}%` }}
              />
            </span>
          )}
          <div className={styles.pmTimeFoot}>
            <span>
              Booked {formatInstantWithDay(planned.bookedAt, now)} by {planned.bookedBy}
            </span>
            {exactAt === null ? null : <span>Due {formatInstant(exactAt)}</span>}
          </div>
        </section>

        <Steps steps={["Booked", "Due", "Arrived"]} current={step} />

        <section className={styles.pmJourney} aria-label="Where to">
          <h3 className={styles.pmSectionHead}>Movement</h3>
          <div className={styles.pmStops}>
            <p className={styles.pmLeg}>
              <span className={styles.pmLegDot} data-kind="from" aria-hidden="true" />
              <span className={styles.pmLegText}>
                <b>
                  <SpelledCodes text={PLANNED_ADMISSION_REASON_LABELS[planned.reason]} />
                </b>
                <span className={styles.pmLegMeta}>
                  {planned.expectedStayDays === null
                    ? "Stay not known yet"
                    : `Booked for ${plannedStayText(planned.expectedStayDays)}`}
                </span>
              </span>
            </p>
            <p className={styles.pmLeg}>
              <span className={styles.pmLegDot} data-kind="to" aria-hidden="true" />
              <span className={styles.pmLegText}>
                <b>
                  <SpelledCodes text={ward} />
                </b>
                <span className={styles.pmLegMeta}>
                  {unit ? siteLabel(unit.siteCode, site?.name) : "Site not recorded"}
                  {preparing > 0 ? ` · ${preparing} being made ready` : ""}
                </span>
              </span>
              {ready !== undefined ? (
                <span className={cx(styles.pmPill, styles.pmPillWrap)} data-tone={ready > 0 ? "success" : "neutral"}>
                  {ready} ready now
                  {unit?.allocatable
                    ? ` · ${bedCountMarker(unit.allocatable.confirmedAt, now).toLowerCase()}${confirmedByText(unit)}`
                    : ""}
                </span>
              ) : null}
            </p>
          </div>
        </section>

        <h3 className={styles.pmSectionHead}>Booking</h3>
      </div>
      <DrawerFacts
        items={[
          { label: "Legal status", value: planned.legalStatus },
          { label: "Recorded sex", value: planned.sex },
          {
            label: "Changes",
            value:
              planned.changeCount === 0
                ? "Not changed"
                : `${planned.changeCount} ${planned.changeCount === 1 ? "change" : "changes"}`,
          },
          { label: "Service", value: site?.service ?? "Not recorded" },
        ]}
      />
    </PanelDrawer>
  );
}

/** A step-down candidate's pop-up: the same frame, with the wards that fit and the refer step. */
export function StepDownDrawer({
  row,
  now,
  kit,
  onClose,
}: {
  row: StepDownBoardRow | null;
  now: Instant;
  kit: StepDownReferKit;
  onClose: () => void;
}) {
  const patientOf = usePatientOf();
  const canOpen = useCanOpenHref();
  if (!row) return null;
  const who = patientOf(row.admission);
  const movement = row.transferMovement;
  const referred = movement?.referredUnitIds.length ?? 0;
  const step =
    movement?.stage === "arrived"
      ? 3
      : movement && ["accepted_awaiting_bed", "pulled", "handover_ready", "moving"].includes(movement.stage)
        ? 2
        : referred > 0
          ? 1
          : 0;
  const since = row.admission.arrivedAt;
  const recordHref = who.patient ? patientHref(who.patient.id) : null;
  const boardHref = wardBoardHref(row.fromUnit.id);
  const site = siteByCode(row.fromUnit.siteCode);

  return (
    <PanelDrawer
      open
      onClose={onClose}
      title={who.formalName}
      subtitle={`${who.umrn} · marked for step down`}
      tag={<StatusPill>Step down</StatusPill>}
      testId="capacity-step-down-detail"
      foot={
        <>
          <p className={styles.pmFootNext}>
            <StatusGlyph tone="neutral" size={9} />
            <span>
              {row.wards.length > 0 ? (
                <>
                  Next: <strong>{referred > 0 ? "Wait for a reply" : "Refer"}</strong>
                  {referred > 0 ? `, ${referred} ${referred === 1 ? "ward" : "wards"} asked` : " to a ward that fits"}
                </>
              ) : (
                <>
                  Next: <strong>Wait</strong> for a ready bed that fits
                </>
              )}
            </span>
          </p>
          <DrawerFootRow>
            {/* Audit two #35 (O19): Ask wards is the one filled button. The Waiting board has no way in for
                a ward person, so it opens the patient page, where Ask wards (the destination row) lives.
                Open ward is the quiet step on the left; a desk that cannot open the patient page keeps
                Open ward as the filled one. */}
            <WardPeekButton
              unitId={row.fromUnit.id}
              href={boardHref}
              label="Open ward"
              variant={recordHref && canOpen(recordHref) ? "sec" : "pri"}
            />
            {recordHref && canOpen(recordHref) ? (
              <Link
                href={recordHref}
                className={buttonClass({ variant: "pri" })}
                data-testid="capacity-step-down-ask-wards"
              >
                Ask wards
              </Link>
            ) : null}
          </DrawerFootRow>
        </>
      }
    >
      <div className={styles.pmDrawer}>
        <section className={styles.pmHero} aria-label="On the ward">
          <div className={styles.pmHeroTop}>
            <span className={styles.pmHeroWhen}>
              <span className={styles.pmHeroWard}>
                <SpelledCodes text={row.fromUnit.name} />
              </span>
              <span className={styles.pmHeroDay}>{site ? siteLabel(row.fromUnit.siteCode, site.name) : ""}</span>
            </span>
            <span className={styles.pmPill} data-tone="neutral">
              {since ? `${durMinutes(Math.max(0, now - since))} on the ward` : "Stay not recorded"}
            </span>
          </div>
          <div className={styles.pmTimeFoot}>
            <span>
              {row.admission.expectedDischargeAt
                ? `Discharge expected ${formatInstantWithDay(row.admission.expectedDischargeAt, now)}`
                : "No expected date set"}
            </span>
            <span>{row.fromUnitHasFreeBed ? "A ready bed on this ward" : "No ready bed on this ward"}</span>
          </div>
        </section>

        <Steps steps={["Marked", "Referred", "Accepted", "Moved"]} current={step} />

        <section className={styles.pmStepDown} aria-label="Wards that fit">
          <h3 className={styles.pmSectionHead}>
            Wards that fit with a ready bed <span className={styles.pmGroupCount}>{row.wards.length}</span>
          </h3>
          <StepDownRowDetail row={row} kit={kit} hideWho />
        </section>
      </div>
    </PanelDrawer>
  );
}

/** The Movements pop-up's step track, for a planned move's own steps. */
function Steps({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className={styles.pmSteps} aria-label="Steps">
      {steps.map((label, index) => (
        <li
          key={label}
          data-state={index < current ? "done" : index === current ? "now" : "next"}
          aria-current={index === current ? "step" : undefined}
        >
          <span className={styles.pmStepDot} aria-hidden="true" />
          <span className={styles.pmStepLabel}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/** "Today", "Tomorrow" or "In 3 days", under the big expected time. */
function dayLabel(at: Instant, now: Instant): string {
  const days = dayOf(at) - dayOf(now);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return "Overdue";
  // The day alone: a booking may have a day and no time (D-701), so no part of a clock time shows here.
  return `In ${days} days`;
}
