"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  ClipboardCheck,
  MessageSquare,
  ShieldCheck,
  Stethoscope,
  Ambulance,
  X,
  type LucideIcon,
} from "lucide-react";

import { StatusGlyph, type WfTone } from "@/components/wf";
import { type CapacityFigure, type Movement, type Notice } from "@/components/ward-management/ward-model";
import { wardAlerts } from "./ward-alert-counts";
import { type Patient } from "@/components/ward-management/ward-patients";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  formatInstant,
  formatInstantWithDay,
  minuteOfDay,
  splitDuration,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { LATE_ARRIVAL_GRACE_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { expectedArrival } from "@/components/ward-management/ward-arrival-timing";
import {
  NAME_NOT_RECORDED,
  UMRN_NOT_RECORDED,
  resolveSubjectPatient,
  withUmrnInPlaceOfMovementIds,
  type ResolvedPatientInfo,
} from "@/components/ward-management/ward-patient-resolver";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";
import { triggerUrgentBuzzAlert, useAudioBuzzPreference } from "@/components/ward-management/shell/ward-sound-store";

// Notices option A (Josh, 22 Oct 2026): the ward's Notices use the shared Alerts drawer's own rows,
// header, filter and footer, so a ward and a coordinator read one pattern.
import drawer from "../ward-tasks-drawer.module.css";
import styles from "./ward-notification-center.module.css";
import { ShowMoreRow } from "@/components/wf";
import { onRowTap } from "@/components/ward-management/row-tap-guard";

/** A list longer than this (and two more) shows these rows first, then Show more. */
const FIRST_ROWS = 6;

export interface WardNotificationCenterProps {
  unitId: string;
  unitName: string;
  now: Instant;
  movements: Movement[];
  patients?: readonly Patient[];
  notices: Notice[];
  refreshRequests?: {
    unitId: string;
    at: Instant;
    byRole: string;
    message?: string;
    urgent?: boolean;
    confirmations?: number;
  }[];
  /** The ward's capacity figure: its own confirmation answers a capacity request (DEC-L5-04). */
  allocatable?: Pick<CapacityFigure, "source" | "confirmedAt" | "confirmations">;
  morningRollupConfirmed?: boolean;
  morningRollupDeadlinePassed?: boolean;
  morningRollupDeadlineMinutes?: number;
  onConfirmMorningRollup?: () => void;
  onAcknowledgeNotice?: (noticeId: string) => void;
  onDismissBuzz?: (buzzKey: string) => void;
  /** Buzzes acknowledged on this screen: they leave the list, as they leave the button's count. */
  dismissedBuzzKeys?: readonly string[];
  onClose?: () => void;
  /** Phone (20 Oct 2026): shown inside a pop-up sheet, which carries its own title and Close. */
  inSheet?: boolean;
}

type FilterKey = "all" | "act" | "check" | "coordinator";

type BuzzEntry = {
  buzz: NonNullable<WardNotificationCenterProps["refreshRequests"]>[number];
  buzzKey: string;
};

/**
 * Phone notices (20 Oct 2026): the same buzz sent again (same sender, words and urgency) shows as
 * one card with how many times it came, newest first, so a run of repeats is answered once. Nothing
 * is merged in the record: each buzz keeps its own key and is acknowledged on its own.
 */
export function groupRepeatedBuzzes(entries: readonly BuzzEntry[]): BuzzEntry[][] {
  const groups = new Map<string, BuzzEntry[]>();
  for (const entry of entries) {
    const key = [entry.buzz.byRole, entry.buzz.message ?? "", entry.buzz.urgent === true].join("\u0000");
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return [...groups.values()].map((group) => [...group].sort((left, right) => right.buzz.at - left.buzz.at));
}

/* Walkthrough code-read, 25 Sept 2026: this called the resolver with movements only, so every
   patient — linked or not — came back "Unknown Patient". Inside the provider it now uses the
   provider's identity projection, exactly as the ward screen does; it never reads the full referral
   array (the ward-only referral boundary). A bare render (component tests) falls back as before. */
function getPatientIdentity(
  movement: Movement,
  movements: Movement[],
  resolveIdentity: ((subject: Movement) => ResolvedPatientInfo) | undefined,
  patients?: readonly Patient[],
): { name: string; umrn?: string } {
  // Some explicitly supplied notification DTOs carry a display name; validate that boundary without an unchecked cast.
  const customName =
    "patientName" in movement && typeof movement.patientName === "string"
      ? movement.patientName
      : "displayName" in movement && typeof movement.displayName === "string"
        ? movement.displayName
        : undefined;
  if (customName) return { name: customName };
  try {
    const resolved = resolveIdentity
      ? resolveIdentity(movement)
      : resolveSubjectPatient(movement, { movements, patients });
    // Redesign (owner rule D-83): surname first, the record name rather than the display name.
    return { name: resolved.formalName, umrn: resolved.umrn === UMRN_NOT_RECORDED ? undefined : resolved.umrn };
  } catch {
    // Owner, 26 Sept 2026: the patient's name, not the WF journey number.
    return { name: NAME_NOT_RECORDED };
  }
}

type RowProps = {
  tone: WfTone;
  icon: LucideIcon;
  title: string;
  /** Status word beside the glyph: "Act now", "Check", "Buzz". */
  status: string;
  meta?: ReactNode;
  value?: string;
  state?: string;
  detail?: ReactNode;
  actions?: ReactNode;
  done?: boolean;
  testId?: string;
};

/** One row in the shared Alerts drawer pattern: icon, title, status line, when, one line of detail, the action. */
function NoticeRow({
  tone,
  icon: RowIcon,
  title,
  status,
  meta,
  value,
  state,
  detail,
  actions,
  done,
  testId,
}: RowProps) {
  const stateTone = tone === "danger" ? "danger" : tone === "warning" ? "warning" : undefined;
  return (
    <li
      className={drawer.row}
      data-tone={tone}
      data-expanded="true"
      data-done={done ? "true" : "false"}
      data-testid={testId}
    >
      <div className={drawer.rowHead}>
        <span className={drawer.rowIcon} aria-hidden="true">
          <RowIcon aria-hidden="true" />
        </span>
        <div className={drawer.rowText}>
          <span className={`${drawer.rowTitle} ${styles.rowTitleWraps}`}>{title}</span>
          <p className={`${drawer.rowMeta} ${styles.rowMetaWraps}`}>
            <StatusGlyph tone={tone} size={9} />
            <span>{status}</span>
            {meta}
          </p>
        </div>
        {value || state ? (
          <div className={drawer.rowWhen}>
            {value ? (
              <span className={drawer.rowValue}>
                {stateTone ? <StatusGlyph tone={tone} size={9} /> : null}
                {value}
              </span>
            ) : null}
            {state ? (
              <span className={drawer.rowState} data-tone={stateTone}>
                {state}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {detail ? (
        <div className={drawer.rowDetail}>
          <p className={drawer.detailLine}>{detail}</p>
        </div>
      ) : null}
      {actions ? <div className={drawer.rowActions}>{actions}</div> : null}
    </li>
  );
}

/** One person inside a shared row: name, record number, when, and their own step. */
type GroupMember = { key: string; name: string; umrn?: string; when: string; action: ReactNode; testId?: string };

/**
 * Redesign: notices of the same kind share one row ("Medical clearance not recorded · 2 people"), with
 * the shared sentence once and one line per person, as the Alerts drawer mock-up groups its alerts.
 */
function NoticeGroupRow({
  tone,
  icon: RowIcon,
  title,
  status,
  detail,
  members,
}: {
  tone: WfTone;
  icon: LucideIcon;
  title: string;
  status: string;
  detail: string;
  members: readonly GroupMember[];
}) {
  return (
    <li className={drawer.row} data-tone={tone} data-expanded="true" data-done="false" data-group="">
      <div className={drawer.rowHead}>
        <span className={drawer.rowIcon} aria-hidden="true">
          <RowIcon aria-hidden="true" />
        </span>
        <div className={drawer.rowText}>
          <span className={`${drawer.rowTitle} ${styles.rowTitleWraps}`}>{title}</span>
          <p className={`${drawer.rowMeta} ${styles.rowMetaWraps}`}>
            <StatusGlyph tone={tone} size={9} />
            <span>{status}</span>
            <span aria-hidden="true">·</span>
            <span>{members.length} people</span>
          </p>
        </div>
      </div>
      <div className={drawer.rowDetail}>
        <p className={drawer.detailLine}>{detail}</p>
      </div>
      <ul className={styles.groupList} aria-label={`${title}, ${members.length} people`}>
        {members.map((member) => (
          <li key={member.key} className={styles.groupMember} data-testid={member.testId}>
            <span className={styles.memberText}>
              <span className={styles.memberWho}>
                <strong>{member.name}</strong>
                {member.umrn ? <span className={drawer.mono}>{member.umrn}</span> : null}
              </span>
              <span className={styles.memberWhen}>{member.when}</span>
            </span>
            {member.action}
          </li>
        ))}
      </ul>
    </li>
  );
}

function PatientMeta({ name, umrn }: { name: string; umrn?: string }) {
  return (
    <>
      <span aria-hidden="true">·</span>
      <strong>{name}</strong>
      {umrn ? (
        <>
          <span aria-hidden="true">·</span>
          <span className={drawer.mono}>{umrn}</span>
        </>
      ) : null}
    </>
  );
}

export function WardNotificationCenter({
  unitId,
  unitName,
  now,
  movements,
  patients,
  notices,
  refreshRequests = [],
  allocatable,
  morningRollupConfirmed = false,
  morningRollupDeadlinePassed = false,
  morningRollupDeadlineMinutes = 570,
  onConfirmMorningRollup,
  onAcknowledgeNotice,
  onDismissBuzz,
  dismissedBuzzKeys,
  onClose,
  inSheet = false,
}: WardNotificationCenterProps) {
  // Read the provider when present (the ward screen); a bare render (component tests) has none, and
  // the resolver then falls back exactly as before.
  const context = useOptionalWardFlowSelect("resolvePatientIdentity", "patients");
  const resolveIdentity = context?.resolvePatientIdentity;
  const effectivePatients = patients ?? context?.patients;
  // D-39: notices name the patient by UMRN. Inside the provider that comes from its identity
  // projection (referral-linked journeys included, without this screen reading referrals).
  const noticeUmrnLookup = useMemo(
    () =>
      resolveIdentity
        ? (movementId: string) => resolveIdentity({ movementId }).umrn
        : { patients: effectivePatients, movements },
    [resolveIdentity, effectivePatients, movements],
  );
  const identityOf = (m: Movement) => getPatientIdentity(m, movements, resolveIdentity, effectivePatients);
  const rollupTimeLabel = formatInstant(morningRollupDeadlineMinutes);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  // Redesign (owner rule): a long list shows its first rows, then Show more.
  const [shownAll, setShownAll] = useState<ReadonlySet<string>>(new Set());
  const firstRows = (id: string, rows: ReactNode[]) => {
    if (rows.length <= FIRST_ROWS + 2 || shownAll.has(id)) return rows;
    return [
      ...rows.slice(0, FIRST_ROWS),
      <li key={`${id}-more`} className={styles.moreRow}>
        <ShowMoreRow onClick={() => setShownAll((previous) => new Set(previous).add(id))}>
          Show {rows.length - FIRST_ROWS} more
        </ShowMoreRow>
      </li>,
    ];
  };
  const [soundEnabled, setSoundEnabled] = useAudioBuzzPreference();
  const baseId = useId();

  // 2. Ward work: the morning numbers, late arrivals and clearance gaps.
  const isCensusOverdue = Boolean(morningRollupDeadlinePassed && !morningRollupConfirmed);
  // One count for the list and the Notices button (ward-alert-counts.ts), so they never disagree.
  const alerts = wardAlerts({
    unitId,
    now,
    movements,
    notices,
    refreshRequests,
    allocatable,
    dismissedBuzzKeys,
    censusOverdue: isCensusOverdue,
  });

  // 1. Coordinator Buzzes matching unitId, still open and not acknowledged here: the ward's capacity
  // confirmation answers one on every desk (DEC-L5-04).
  const matchingBuzzes = alerts.buzzes;

  const hasUrgentBuzz = matchingBuzzes.some(({ buzz }) => buzz.urgent === true);

  // Trigger audio ping when urgent buzz is active
  useEffect(() => {
    if (hasUrgentBuzz) {
      triggerUrgentBuzzAlert();
    }
  }, [hasUrgentBuzz]);

  // Audit 24-7 (CT-13): acknowledging stops the alert; it never plays the chime again.
  const handleAcknowledgeBuzz = (buzzKey: string) => {
    onRowTap(() => onDismissBuzz?.(buzzKey));
  };
  const acknowledgeGroup = (group: readonly BuzzEntry[]) => {
    onRowTap(() => group.forEach(({ buzzKey }) => onDismissBuzz?.(buzzKey)));
  };
  // Urgent buzzes first, then newest first.
  const buzzGroups = groupRepeatedBuzzes(matchingBuzzes).sort(
    (left, right) =>
      Number(right[0]?.buzz.urgent === true) - Number(left[0]?.buzz.urgent === true) ||
      (right[0]?.buzz.at ?? 0) - (left[0]?.buzz.at ?? 0),
  );

  const censusLateMinutes = Math.max(0, minuteOfDay(now) - morningRollupDeadlineMinutes);

  // An arrival is late only while it is still on its way (an arrived patient is not late).
  const overdueArrivals = alerts.overdueArrivals;

  // Audit 1, CS-14 (20 Oct 2026): list incoming journeys with no clearance recorded on their own row.
  // A ward screen reads the transfer's own record only: referral data reaches ward code through the
  // ward-scoped projection (FD-23), which carries no clearance, so the row says "on the transfer".
  // Each row counts once in the badge (ward-clearance-alerts.ts), so a shown row never sits under a zero.
  const { missingClearances, unrecordedClearances } = alerts;

  // Option A: a clearance row opens that patient's request in the ward's Referrals tab (simplification
  // 26 Nov 2026, area 3 item 2), or the transfer
  // once accepted. The request is named in the query, so the Answer view does not land on the oldest one.
  // Redesign: the filled button is kept for Act now rows; a Check row's step is a plain button.
  const transferAction = (m: Movement, filled = true) => {
    const accepted = m.acceptedUnitId === unitId;
    return (
      <Link
        className={filled ? `${drawer.btn} ${drawer.btnPrimary}` : drawer.btn}
        href={
          accepted
            ? movementHref(m.id)
            : `/bedchart/ward/${encodeURIComponent(unitId)}?tab=referrals&movement=${encodeURIComponent(encodeRecordAddress(m.id))}`
        }
        onClick={() => onClose?.()}
      >
        {accepted ? "Open transfer" : "Open request"}
      </Link>
    );
  };

  // 3. Direct Ward Notices
  const wardNotices = alerts.wardNotices;

  // Counts for the heading, the filter and the badge. "Check" holds clearance not recorded: a gap to
  // check, not an alarm, but still counted so every row shown is in the total.
  const { act: actCount, check: checkCount, coordinator: coordinatorCount, total: totalUnreadAlerts } = alerts.counts;

  const filters: { id: FilterKey; label: string; count: number }[] = [
    { id: "all", label: "All", count: totalUnreadAlerts },
    { id: "act", label: "Act now", count: actCount },
    { id: "check", label: "Check", count: checkCount },
    { id: "coordinator", label: "Coordinator", count: coordinatorCount },
  ];
  const showAct = filter === "all" || filter === "act";
  const showCheck = filter === "all" || filter === "check";
  const showCoordinator = filter === "all" || filter === "coordinator";
  const attentionShown = (showAct ? actCount : 0) + (showCheck ? checkCount : 0);

  const attentionRows = [
    showAct && isCensusOverdue ? (
      <NoticeRow
        tone="danger"
        icon={ClipboardCheck}
        title="Morning numbers not confirmed"
        status="Act now"
        meta={
          <>
            <span aria-hidden="true">·</span>
            <span>Due {rollupTimeLabel}</span>
          </>
        }
        value={censusLateMinutes > 0 ? splitDuration(censusLateMinutes) : undefined}
        // Redesign: "Overdue" is kept for legal form times; this is a ward's own daily time.
        state="Late"
        detail="Confirm today's discharges and the beds you can offer."
        key="census-overdue"
        testId="ward-census-overdue"
        actions={
          <button
            type="button"
            className={`${drawer.btn} ${drawer.btnPrimary}`}
            onClick={() => onRowTap(() => onConfirmMorningRollup?.())}
          >
            Confirm numbers
          </button>
        }
      />
    ) : null,
    ...(showAct
      ? overdueArrivals.map((m) => {
          const who = identityOf(m);
          // D-221: a journey is late by the ward's ETA, else the booking estimate; name which.
          const expected = expectedArrival(m);
          const eta = expected === undefined ? "" : formatInstantWithDay(expected.at, now);
          const expectedLabel = expected?.source === "booking" ? "Booking estimate" : "Expected";
          return (
            <NoticeRow
              key={`overdue-${m.id}`}
              tone="danger"
              icon={Ambulance}
              title="Late arrival"
              status="Act now"
              meta={<PatientMeta {...who} />}
              // Redesign: "Overdue" is kept for legal form times.
              value={eta}
              state="Late"
              detail={`${expectedLabel} ${eta}. More than ${LATE_ARRIVAL_GRACE_MINUTES} minutes late.`}
              actions={transferAction(m)}
            />
          );
        })
      : []),
    ...(showAct
      ? missingClearances.length > 1
        ? [
            <NoticeGroupRow
              key="clearance-missing-group"
              tone="danger"
              icon={Stethoscope}
              title="Medical clearance not given"
              status="Act now"
              detail="The transfer cannot go ahead until it is signed off."
              members={missingClearances.map((m) => ({
                key: m.id,
                ...identityOf(m),
                when: "Blocks transfer",
                action: transferAction(m),
              }))}
            />,
          ]
        : missingClearances.map((m) => (
            <NoticeRow
              key={`clearance-${m.id}`}
              tone="danger"
              icon={Stethoscope}
              title="Medical clearance not given"
              status="Act now"
              meta={<PatientMeta {...identityOf(m)} />}
              state="Blocks transfer"
              detail="The transfer cannot go ahead until it is signed off."
              actions={transferAction(m)}
            />
          ))
      : []),
    ...(showCheck
      ? unrecordedClearances.length > 1
        ? [
            <NoticeGroupRow
              key="clearance-unrecorded-group"
              tone="warning"
              icon={Stethoscope}
              title="Medical clearance not recorded"
              status="Check"
              detail="Not recorded on the transfer. Check with the sending team."
              members={unrecordedClearances.map((m) => ({
                key: m.id,
                ...identityOf(m),
                when: m.acceptedUnitId === unitId ? "Before arrival" : "Before you accept",
                action: transferAction(m, false),
                testId: "ward-clearance-not-recorded",
              }))}
            />,
          ]
        : unrecordedClearances.map((m) => (
            // Redesign: "Before arrival" is in the sentence; the right column keeps figures.
            <NoticeRow
              key={`clearance-unrecorded-${m.id}`}
              tone="warning"
              icon={Stethoscope}
              title="Medical clearance not recorded"
              status="Check"
              meta={<PatientMeta {...identityOf(m)} />}
              detail={
                m.acceptedUnitId === unitId
                  ? "Not recorded on the transfer. Check with the sending team before arrival."
                  : "Not recorded on the transfer. Check with the sending team before you accept."
              }
              testId="ward-clearance-not-recorded"
              actions={transferAction(m, false)}
            />
          ))
      : []),
  ].filter(Boolean);

  const buzzRows = buzzGroups.map((group, groupIndex) => {
    const [latest] = group;
    if (!latest) return null;
    const { buzz, buzzKey } = latest;
    const roleLabel =
      buzz.byRole === "coordinator" || !buzz.byRole
        ? "Bed coordinator"
        : buzz.byRole === "bed_manager"
          ? "Site bed manager"
          : buzz.byRole;
    const messageText = buzz.message || "Capacity refresh requested";
    const meta = (
      <>
        <span aria-hidden="true">·</span>
        <span>{roleLabel}</span>
      </>
    );
    if (group.length === 1) {
      return (
        <NoticeRow
          key={`buzz-${buzzKey}`}
          tone={buzz.urgent ? "danger" : "info"}
          icon={Bell}
          title={messageText}
          status={buzz.urgent ? "Urgent buzz" : "Buzz"}
          meta={meta}
          value={formatInstantWithDay(buzz.at, now)}
          actions={
            <button
              type="button"
              className={`${drawer.btn} ${drawer.btnPrimary}`}
              onClick={() => handleAcknowledgeBuzz(buzzKey)}
            >
              Acknowledge
            </button>
          }
        />
      );
    }
    const open = openGroups.has(buzzKey);
    // The key can hold message text with spaces, which would split aria-controls; use the place.
    const eachId = `${baseId}-each-${groupIndex}`;
    return (
      <NoticeRow
        key={`buzz-group-${buzzKey}`}
        tone={buzz.urgent ? "danger" : "info"}
        icon={Bell}
        title={messageText}
        status={`${buzz.urgent ? "Urgent buzz" : "Buzz"} ×${group.length}`}
        meta={meta}
        value={`Latest ${formatInstantWithDay(buzz.at, now)}`}
        testId="ward-buzz-group"
        detail={
          open ? (
            <span id={eachId} className={styles.repeatList}>
              {group.map((entry) => (
                <span key={entry.buzzKey} className={styles.repeatItem}>
                  <time>{formatInstantWithDay(entry.buzz.at, now)}</time>
                  <button type="button" className={drawer.btn} onClick={() => handleAcknowledgeBuzz(entry.buzzKey)}>
                    Acknowledge
                  </button>
                </span>
              ))}
            </span>
          ) : undefined
        }
        actions={
          <>
            <button
              type="button"
              className={`${drawer.btn} ${drawer.btnPrimary}`}
              onClick={() => acknowledgeGroup(group)}
            >
              Acknowledge all {group.length}
            </button>
            <button
              type="button"
              className={drawer.btn}
              aria-expanded={open}
              aria-controls={open ? eachId : undefined}
              onClick={() =>
                setOpenGroups((previous) => {
                  const next = new Set(previous);
                  if (next.has(buzzKey)) next.delete(buzzKey);
                  else next.add(buzzKey);
                  return next;
                })
              }
            >
              {open ? "Hide each" : "Show each"}
            </button>
          </>
        }
      />
    );
  });

  const noticeRows = wardNotices.map((notice) => {
    const isRead = notice.readAt !== undefined;
    return (
      <NoticeRow
        key={notice.id}
        tone={isRead ? "success" : "info"}
        icon={MessageSquare}
        title={withUmrnInPlaceOfMovementIds(notice.sentence, noticeUmrnLookup)}
        status={isRead ? "Read" : "Notice"}
        value={formatInstantWithDay(notice.raisedAt, now)}
        done={isRead}
        actions={
          isRead ? undefined : (
            <button
              type="button"
              className={`${drawer.btn} ${drawer.btnPrimary}`}
              onClick={() => onRowTap(() => onAcknowledgeNotice?.(notice.id))}
            >
              Acknowledge
            </button>
          )
        }
      />
    );
  });

  const nothingFromCoordinator = matchingBuzzes.length === 0 && wardNotices.length === 0;
  const quiet = (text: string) => (
    <p className={styles.quietLine}>
      <StatusGlyph tone="success" size={9} />
      {text}
    </p>
  );

  return (
    // Only the short summary below is a live region, so a change to the counts or filter is heard
    // once rather than as the whole panel re-read. The summary carries a screen-reader-only
    // "sample records" in the same run, so a count is never read out bare (expected red #1,
    // announced figures carry their marker). No visible change.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- catches Escape bubbling up from the focused control inside
    <section
      className={`${styles.panel} ${hasUrgentBuzz ? styles.urgentBuzzPulse : ""} ${inSheet ? styles.inSheet : ""}`}
      aria-label={`Notices for ${unitName}`}
      data-testid="ward-notification-center"
      data-urgent-buzz={hasUrgentBuzz ? "true" : "false"}
      onKeyDown={(event) => {
        if (event.key === "Escape" && onClose) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <span className="sr-only" aria-live="polite" aria-atomic="true" data-testid="ward-notification-live-summary">
        {`${totalUnreadAlerts} unread notification${totalUnreadAlerts === 1 ? "" : "s"}, ${filter} filter active, sample records`}
      </span>
      {inSheet ? null : (
        <div className={drawer.header}>
          <span className={drawer.headerIcon} aria-hidden="true">
            <Bell strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className={drawer.headerText}>
            <h2 className={drawer.heading}>Notices</h2>
            {/* Redesign: the page already says this is the ward's own panel. */}
            <p className={drawer.headerNote}>{unitName}</p>
          </div>
          <span className={drawer.headingCount} data-testid="ward-notification-count">
            <span className={drawer.mono}>{totalUnreadAlerts}</span> open
            <span className="sr-only"> sample records</span>
          </span>
          {onClose ? (
            <button
              type="button"
              className={drawer.closeButton}
              onClick={onClose}
              // Redesign: focus starts on Close, so the sheet itself never draws a focus outline on open.
              data-sheet-autofocus="true"
              aria-label="Close notices"
              title="Close notices"
              data-testid="ward-notification-close-btn"
            >
              <X strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}

      {/* The shared drawer hides its filter on a phone (under 48rem), and so does this one. */}
      <div className={drawer.controls}>
        <div className={drawer.filterBar}>
          <div className={drawer.segmented} role="group" aria-label="Filter notices">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={drawer.segment}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}{" "}
                <span className={drawer.count}>
                  {item.count}
                  <span className="sr-only"> sample records</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={`${drawer.drawerBody} ${styles.body}`}>
        {showAct || showCheck ? (
          attentionShown > 0 ? (
            <section className={drawer.section} aria-labelledby={`${baseId}-heading-attention`}>
              <div className={drawer.sectionHead}>
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <h3 id={`${baseId}-heading-attention`} className={drawer.sectionTitle}>
                  Act now
                </h3>
                <span className={drawer.count}>
                  {attentionShown}
                  <span className="sr-only"> sample records</span>
                </span>
                {/* Redesign: the Alerts drawer mock-up's wording for the same rule. */}
                <span className={drawer.sectionNote}>Leaves when no longer true</span>
              </div>
              <ul className={drawer.list}>{firstRows("attention", attentionRows)}</ul>
            </section>
          ) : filter !== "all" ? (
            quiet(`Nothing to ${filter === "check" ? "check" : "act on"} on ${unitName}.`)
          ) : null
        ) : null}

        {showCoordinator ? (
          nothingFromCoordinator ? (
            quiet(
              attentionShown === 0 && filter === "all"
                ? `Nothing needs attention on ${unitName}.`
                : "No buzzes or notices from the coordinator.",
            )
          ) : (
            <section className={drawer.section} aria-labelledby={`${baseId}-heading-coordinator`}>
              <div className={drawer.sectionHead}>
                <Bell strokeWidth={1.75} aria-hidden="true" />
                <h3 id={`${baseId}-heading-coordinator`} className={drawer.sectionTitle}>
                  From the coordinator
                </h3>
                <span className={drawer.count}>
                  {coordinatorCount}
                  <span className="sr-only"> sample records</span>
                </span>
              </div>
              <ul className={drawer.list}>{firstRows("coordinator", [...buzzRows, ...noticeRows])}</ul>
            </section>
          )
        ) : null}
      </div>

      <div className={`${drawer.drawerFoot} ${styles.foot} ${styles.footEnd}`}>
        {/* Redesign: the explaining sentence moves into the switch's tooltip and spoken label. */}
        <button
          type="button"
          data-testid="ward-buzz-audio-toggle"
          title="Urgent buzzes from the coordinator play a sound."
          aria-describedby={`${baseId}-sound-note`}
          className={drawer.btn}
          aria-pressed={soundEnabled}
          onClick={() => setSoundEnabled(!soundEnabled)}
        >
          {soundEnabled ? (
            <Bell strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <BellOff strokeWidth={1.75} aria-hidden="true" />
          )}
          {soundEnabled ? "Buzz sound on" : "Buzz sound off"}
        </button>
        <span id={`${baseId}-sound-note`} className="sr-only">
          Urgent buzzes from the coordinator play a sound.
        </span>
        {/* WH10 (3 Nov 2026): a clear way out at the foot as well as the head's close. */}
        {onClose && !inSheet ? (
          <button type="button" className={drawer.btn} onClick={onClose} data-testid="ward-notification-done">
            Done
          </button>
        ) : null}
      </div>
    </section>
  );
}
