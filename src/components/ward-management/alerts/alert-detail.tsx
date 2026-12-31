"use client";

import { useState } from "react";
import { DECLINE_REASON_NOT_SHARED } from "@/components/ward-management/ward-model";
import { escortValue } from "@/components/ward-management/ward-model-movement-parts";
import Link from "next/link";
import { BookingsPeekLink } from "./bookings-peek";
import { Check, ChevronRight, UserRound } from "lucide-react";

import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import type { WardConfiguration } from "@/components/ward-management/ward-configuration";
import { ESCALATION_RECORDED_ONLY } from "@/components/ward-management/ward-change-reasons";
import { formatInstantWithDay, isClockBreached, type Instant } from "@/components/ward-management/ward-clock";
import {
  PLANNED_ADMISSION_REASON_LABELS,
  plannedArrivalExactAt,
  plannedArrivalLabel,
  plannedArrivalText,
  plannedStayText,
} from "@/components/ward-management/ward-admissions";
import { decisionTargetReading } from "@/components/ward-management/ward-decision-targets";
import { inboxItemIsActNow, inboxItemSnoozeCapsAtShiftEnd } from "@/components/ward-management/ward-flow-reducer";
import {
  snoozeReasonLabel,
  type InboxOwnershipEntry,
  type InboxSnoozeEntry,
  type InboxSnoozeReason,
} from "@/components/ward-management/ward-inbox-snooze";
import { InboxRowStatus, snoozedLine } from "@/components/ward-management/inbox-snooze-control";
import { declineReasonLabels } from "@/components/ward-management/movements/movement-workspace-derivations";
import {
  Button,
  DrawerFootRow,
  PanelDrawer,
  type DrawerPagerProps,
  StatusGlyph,
  StatusPill,
  buttonClass,
  cx,
} from "@/components/wf";

import {
  deskActionFor,
  alertDetail,
  alertGroupOf,
  alertKindOf,
  escalationAppliesTo,
  isFormEndingRow,
  legalTypedEnd,
  minutesText,
  raisedAt,
  shownAgeFrom,
  type AlertSubject,
} from "./alerts-model";
import { currentInboxOwner } from "@/components/ward-management/ward-inbox-snooze";
import { typedClock, typedTimeLine } from "@/components/ward-management/ward-legal-time-as-typed";
import { currentLegalDueAt } from "@/components/ward-management/ward-legal-form-progression";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { DeclineLadder, WaitTrack, type TrackPoint } from "./alerts-visuals";
import { AlertArrivedAtWard } from "./alert-arrived-at-ward";
import { AlertPlannedArrival, usePlannedArrivalOffered } from "./alert-planned-arrival";
import { AlertMoreMenu, PullNowSentLine } from "./alert-more-menu";
import { ReleaseOwnershipButton } from "./alert-release-ownership";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useCanUseAlertAction } from "./use-can-use-alert-action";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import styles from "./alerts.module.css";
import rd from "./alert-detail-redesign.module.css";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";

export type AlertDetailHandlers = {
  onTake: (item: InboxItem) => void;
  onAcknowledge: (item: InboxItem) => void;
  onSnooze: (item: InboxItem, until: Instant, reason: InboxSnoozeReason) => void;
  onReturn: (item: InboxItem) => void;
  /** Opens the one "Release pulled bed" sheet (simplification R1): the reason is chosen there. */
  onRelease: (item: InboxItem) => void;
  onEscalate?: (item: InboxItem) => void;
};

type PanelTab = "act" | "activity";

/**
 * The selected alert: who, what, a picture of its recorded times, the facts behind it and every
 * action this screen can take on it, in the kit right drawer (a sheet rising from the foot on a phone).
 */
export function AlertDetail({
  item,
  movement,
  subject,
  units,
  now,
  mine,
  acknowledgements,
  ownership,
  snoozeEntries,
  snoozedUntil,
  configuration,
  handlers,
  actionDisabledReason,
  titleId,
  open,
  onClose,
  testId,
  resolveReturnFocusTarget,
  pager,
}: {
  /** Audit four #31: the list pager in the drawer head. */
  pager?: DrawerPagerProps;
  item: InboxItem;
  movement: Movement | undefined;
  subject: AlertSubject;
  units: readonly Unit[];
  now: Instant;
  mine: boolean;
  acknowledgements: readonly { at: Instant; by: string }[] | undefined;
  ownership: readonly InboxOwnershipEntry[] | undefined;
  snoozeEntries: readonly InboxSnoozeEntry[] | undefined;
  /** The live snooze on this row, when it is snoozed. */
  snoozedUntil: Extract<InboxSnoozeEntry, { kind: "snoozed" }> | undefined;
  configuration: WardConfiguration;
  handlers: AlertDetailHandlers;
  actionDisabledReason?: string;
  titleId?: string;
  open: boolean;
  onClose: () => void;
  testId?: string;
  /** Where focus goes when the drawer closes and its opener row has gone (a release removes it). */
  resolveReturnFocusTarget?: () => HTMLElement | null;
}) {
  const [panelTab, setPanelTab] = useState<PanelTab>("act");
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  // Whether Escalate means anything for THIS alert comes first: a movement's escalation record belongs
  // to its bed search, so an unrelated alert on the same movement must not claim it was escalated.
  const escalationApplies = escalationAppliesTo(item, movement, units, now);
  const isEscalated = escalationApplies && Boolean(movement?.escalation);
  const kind = alertKindOf(item.id);
  const group = alertGroupOf(item);
  // A passed legal form shows its typed time, never an age since it (legal times only as typed).
  const legalEnded = legalTypedEnd(item);
  const opened = raisedAt(item, movement);
  const openedShown = shownAgeFrom(item, opened);
  const seen = acknowledgements?.at(-1);
  // Transport officer: the desk opens only its own jobs, Alerts, On-call and Settings (ROLE_SCREENS).
  // The coordinator's forward link (a movement, a patient, the bed search) is a page this desk cannot
  // open, so every alert's one action opens the officer's job list instead, and Patient is left out.
  const access = useEffectiveWardAccess();
  const officerDesk = access.role === "officer";
  const action = deskActionFor(item, subject, access, movement);
  const canUseAction = useCanUseAlertAction()(action, movement);
  // P085 (27 Oct 2026): when the action already opens the patient, one link to them is enough. A
  // snoozed alert shows no action, so it keeps the Patient link.
  const patientLink = officerDesk
    ? undefined
    : !snoozedUntil && action.kind === "link" && action.href === subject.patientHref
      ? undefined
      : subject.patientHref;
  const unitName = (id: string) => units.find((unit) => unit.id === id)?.name ?? id;
  // "for", not a comma: the family-first name has its own comma ("Smith, Alice").
  const subjectLine = `${item.title} for ${subject.displayName}`;
  // Fable S4 (item 33): a standing "no bed yet" answer is not a decline.
  const declineCount = movement ? refusalDeclines(movement).length : 0;
  // A late booking estimate keeps alerting after departure, until arrival: say which it is.
  const enRoute = movement?.transport?.enRouteAt !== undefined;
  // Alerts redesign: one plain sentence on the state card, and one on what the Act tab's button does.
  const stateNote =
    kind === "hold"
      ? // "Held" is a ward's own bed kept for leave; an incoming bed is pulled.
        `The bed is still pulled${subject.to ? ` at ${subject.to}` : ""}. Release it or pull again.`
      : kind === "declines"
        ? `${declineCount} ${declineCount === 1 ? "ward has" : "wards have"} declined. No ward has accepted.`
        : kind === "nobed"
          ? "No ward in the network is eligible now."
          : kind === "planned" && item.plannedAdmission
            ? `Expected ${plannedArrivalExactAt(item.plannedAdmission) === null ? "" : "at "}${plannedArrivalText(item.plannedAdmission, now)}. No arrival recorded.`
            : kind === "transport"
              ? enRoute
                ? `${movement?.transport?.collectedAt === undefined ? "On the way to collect" : "On the way"} and past its booking estimate. No arrival recorded.`
                : "Accepted and booked. Not left yet."
              : kind === "notify"
                ? // Only the parties still outstanding, as the inbox detail names them.
                  `${item.detail.split(" · ")[0]}.`
                : undefined;
  // The transport officer has none of these acts, so no note tells them to take one.
  const actNote = officerDesk
    ? undefined
    : kind === "hold"
      ? !canUseAction
        ? undefined
        : actionDisabledReason === undefined
          ? "Release needs a reason. Pull again keeps the bed for another pull limit."
          : "Release needs a reason."
      : kind === "nobed"
        ? isEscalated
          ? ESCALATION_RECORDED_ONLY
          : "Escalate when the bed search is exhausted. It is a record only, so someone still needs to ring."
        : kind === "planned"
          ? "Record the arrival, or open the booking to change the time or cancel it."
          : kind === "transport"
            ? enRoute
              ? "Chase opens the booking with the provider's number."
              : "Chase opens the booking with the provider's number. Record the departure once they leave."
            : kind === "notify"
              ? "Record who was told, or record that a notification is not needed."
              : undefined;

  const booking = item.plannedAdmission;
  const plannedArrivalOffered = usePlannedArrivalOffered(kind === "planned" ? booking : undefined);
  const facts: [string, string][] = [];
  if (booking) {
    facts.push(["Planned ward", subject.from]);
    facts.push(["Expected arrival", plannedArrivalLabel(booking, now)]);
    facts.push(["Reason", PLANNED_ADMISSION_REASON_LABELS[booking.reason]]);
    facts.push([
      "Expected stay",
      booking.expectedStayDays === null ? "Not known yet" : plannedStayText(booking.expectedStayDays),
    ]);
    facts.push(["Legal status", booking.legalStatus]);
  } else {
    facts.push(["From", subject.from]);
    if (subject.to) facts.push(["To", subject.to]);
  }
  if (movement?.transport) {
    facts.push(["Provider", movement.transport.provider]);
    facts.push(["Escort", escortValue(movement.transport)]);
    // Transport officer: no Accepted fact; the recorded times and Activity both carry it.
    if (movement.transport.acceptedAt !== undefined && !officerDesk) {
      facts.push(["Accepted", formatInstantWithDay(movement.transport.acceptedAt, now)]);
    }
  }
  // 1.1 (K1): the typed end still in force, from the one current legal position.
  const formDueAt = movement ? currentLegalDueAt(movement) : undefined;
  if (formDueAt !== undefined) {
    facts.push([isClockBreached(formDueAt, now) ? "Form ended" : "Form ends", typedClock(formDueAt, now, dayZero)]);
  }
  // An alert nobody owns (the transport officer's) has no Owner line, rather than a blank one.
  if (item.owner) facts.push(["Owner", item.owner]);

  const declines = kind === "declines" ? [...(movement?.declines ?? [])].sort((a, b) => b.at - a.at) : [];

  const track: TrackPoint[] = [];
  if (kind === "hold") {
    if (movement?.originEdId) track.push({ at: movement.openedAt, label: "Arrived ED", shape: "wait" });
    if (item.since !== undefined) track.push({ at: item.since, label: "Pull ended", shape: "act" });
  } else if (kind === "transport") {
    if (movement?.transport?.acceptedAt !== undefined) {
      track.push({ at: movement.transport.acceptedAt, label: "Transport accepted", shape: "wait" });
    }
  } else if (kind === "planned" && booking) {
    // A booking made days ahead would stretch the track past reading, so only a same-shift one shows.
    const expectedAt = plannedArrivalExactAt(booking);
    if (expectedAt !== null && expectedAt - booking.bookedAt <= 720) {
      track.push({ at: booking.bookedAt, label: "Booked", shape: "wait" });
    }
    // D-701: no point on the track when the time is not known yet.
    if (expectedAt !== null) track.push({ at: expectedAt, label: "Expected", shape: "act" });
  } else if (kind === "legal") {
    if (item.dueAt !== undefined) {
      track.push({
        at: item.dueAt,
        label: isClockBreached(item.dueAt, now) ? "Form ended" : "Form ends",
        shape: isFormEndingRow(item.id) ? "wait" : "act",
      });
    }
  } else if (kind === "target" || kind === "running") {
    const reading = movement ? decisionTargetReading(movement, now, configuration) : undefined;
    if (reading) {
      track.push({ at: reading.startedAt, label: "Started", shape: "wait" });
      track.push({ at: reading.dueAt, label: "Target", shape: reading.overdue ? "act" : "wait" });
    }
  }

  const activity: { at: Instant; text: string; done: boolean }[] = [];
  if (opened !== undefined) activity.push({ at: opened, text: `Raised, ${alertDetail(item)}`, done: false });
  for (const entry of acknowledgements ?? []) {
    activity.push({ at: entry.at, text: `Acknowledged by ${entry.by}`, done: true });
  }
  for (const entry of ownership ?? []) {
    activity.push({
      at: entry.at,
      text: `${entry.kind === "released" ? "Released" : "Taken"} by ${entry.by}`,
      done: true,
    });
  }
  for (const entry of snoozeEntries ?? []) {
    activity.push({
      at: entry.at,
      text:
        entry.kind === "snoozed"
          ? `Snoozed by ${entry.by}, ${snoozeReasonLabel(entry.reason).toLowerCase()}`
          : `Returned by ${entry.by}`,
      done: true,
    });
  }
  activity.sort((a, b) => b.at - a.at);

  const pictureSection =
    kind === "declines" && declines.length > 0 ? (
      <section className={styles.detailSection} aria-label="Declines over time">
        <div className={styles.sectionHead}>
          <span className={styles.eyebrow}>Declines over time</span>
          <span className={styles.quiet}>none accepted</span>
        </div>
        <DeclineLadder
          now={now}
          steps={declines.map((decline) => ({
            id: `${decline.unitId}-${decline.at}`,
            at: decline.at,
            short: unitName(decline.unitId).split(" ")[0] ?? decline.unitId,
            title: `${unitName(decline.unitId)}, ${decline.reason ? (declineReasonLabels[decline.reason] ?? decline.reason) : DECLINE_REASON_NOT_SHARED}, ${formatInstantWithDay(decline.at, now)}`,
          }))}
        />
      </section>
    ) : track.length > 0 ? (
      <section className={styles.detailSection} aria-label="Recorded times">
        <div className={styles.sectionHead}>
          <span className={styles.eyebrow}>{kind === "hold" ? "Time in ED" : "Recorded times"}</span>
          <span className={`${styles.quiet} ${styles.mono}`}>
            {legalEnded !== undefined
              ? typedTimeLine(legalEnded, now, dayZero)
              : minutesText(Math.max(0, now - Math.min(...track.map((point) => point.at))))}
          </span>
        </div>
        <WaitTrack points={track} now={now} />
      </section>
    ) : null;

  // Device audit (11 Oct 2026): the foot shows the primary and Take, and the rest sit behind one
  // "More actions" disclosure in the body instead of a grid of equal buttons.
  const ownButton = (
    <Button
      icon={mine ? Check : UserRound}
      disabledReason={actionDisabledReason ?? (mine ? "You own this alert" : undefined)}
      // States B review: on a phone the drawn "You own this alert" line stacked under Yours and
      // stretched the foot row; audit three #31 moved "Yours" to the head as a tag instead.
      reasonDisplay={actionDisabledReason ? "tooltip" : "page"}
      aria-label={mine ? `Yours: ${subjectLine}` : `Take ${subjectLine}`}
      onClick={() => handlers.onTake(item)}
    >
      {mine ? "Yours" : "Take"}
    </Button>
  );
  // P019: an alert you took offers Hand back (the Alerts redesign's name for P019's Release) in place
  // of the greyed "Yours".
  // INV-ACTION-148 (14 Nov 2026): Hand back only on a row this desk actually took. A row that is the
  // coordinator's by default has nothing to release, and the press was refused.
  // Audit three #31 (D-192 item 5): an alert that is yours by default shows "Yours" as a tag in the
  // head, not as a dashed button nobody can press. The foot keeps Take only when it can be pressed,
  // and Hand back on an alert this desk took (a real step, so it stays a button).
  const takeButton =
    mine && currentInboxOwner(ownership, item.since) !== undefined ? (
      <ReleaseOwnershipButton
        item={item}
        subjectLine={subjectLine}
        disabledReason={actionDisabledReason}
        fallback={ownButton}
      />
    ) : mine ? null : (
      ownButton
    );
  const ownTag = !officerDesk && mine ? <StatusPill tone="neutral">Yours</StatusPill> : null;
  const moreMenu = officerDesk ? null : (
    <AlertMoreMenu
      item={item}
      movement={movement}
      subjectLine={subjectLine}
      displayName={subject.displayName}
      now={now}
      actionDisabledReason={actionDisabledReason}
      seen={Boolean(seen)}
      snoozed={Boolean(snoozedUntil)}
      actNow={inboxItemIsActNow(item.id)}
      shiftCap={inboxItemSnoozeCapsAtShiftEnd(item.id)}
      escalationApplies={escalationApplies}
      isEscalated={isEscalated}
      onAcknowledge={() => handlers.onAcknowledge(item)}
      onReturn={() => handlers.onReturn(item)}
      onSnooze={(until, reason) => handlers.onSnooze(item, until, reason)}
      onEscalate={() => {
        if (movement && escalationApplies && !isEscalated) handlers.onEscalate?.(item);
      }}
    />
  );

  const tone = group === "act" ? "danger" : group === "wait" ? "warning" : "neutral";
  const tagLabel = group === "act" ? "Act now" : group === "wait" ? "Waiting" : "Running";
  // The triangle never sits in a pill (triangle guard, plan 2k): the tag takes a control's tone, and
  // the act-now triangle stays on the state line in the body.
  const tagTone = tone === "danger" ? "neutral" : tone;
  // #47: the Activity tab shows only when there is activity; with none there is no tab row at all.
  const hasActivity = activity.length > 0;
  const drawerTabs = hasActivity
    ? [
        { id: "act" as const, label: "Act" },
        { id: "activity" as const, label: "Activity", count: activity.length },
      ]
    : undefined;
  const openAge =
    openedShown !== undefined &&
    (!officerDesk || track.length === 0 || (kind === "declines" && declines.length > 0)) ? (
      <span className={styles.quiet}>
        open <span className={styles.mono}>{minutesText(Math.max(0, now - openedShown))}</span>
      </span>
    ) : legalEnded !== undefined ? (
      <span className={styles.quiet}>{typedTimeLine(legalEnded, now, dayZero)}</span>
    ) : null;

  const actPanel = (
    <>
      {/* What the alert is, how long it has been open and its recorded times: neutral, no tint. */}
      <div className={rd.drawerState}>
        <div className={rd.drawerStateTop}>
          <StatusGlyph tone={tone} />
          <span className={styles.detailTitle}>{item.title}</span>
          {/* Transport officer: the age shows once, on Recorded times just below, when they show. */}
          {openAge}
        </div>
        {stateNote ? (
          <p className={rd.stateNote}>
            <SpelledCodes text={stateNote} />
          </p>
        ) : null}
        {pictureSection}
      </div>

      {declines.length > 0 ? (
        <section className={rd.drawerSection} aria-label="Declined">
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>Declined {declines.length}</span>
          </div>
          <ul className={styles.declineList}>
            {declines.map((decline) => (
              <li key={`${decline.unitId}-${decline.at}`} className={styles.declineRow}>
                <StatusGlyph tone="neutral" size={9} />
                <span className={styles.declineText}>
                  <span className={styles.declineUnit}>{unitName(decline.unitId)}</span>
                  <span className={styles.quiet}>
                    {decline.reason
                      ? (declineReasonLabels[decline.reason] ?? decline.reason)
                      : DECLINE_REASON_NOT_SHARED}
                  </span>
                </span>
                <span className={styles.mono}>{formatInstantWithDay(decline.at, now)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <dl
          className={`${styles.facts} ${rd.facts} ${rd.drawerFacts}`}
          data-testid={booking ? "alerts-drawer-booking" : undefined}
        >
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <InboxRowStatus
        acknowledgements={acknowledgements}
        ownership={ownership}
        since={item.since}
        target={movement ? decisionTargetReading(movement, now, configuration) : undefined}
        now={now}
        className={rd.drawerStatus}
      />

      {actNote ? <p className={rd.drawerNote}>{actNote}</p> : null}
      {snoozedUntil ? <p className={rd.drawerNote}>{snoozedLine(snoozedUntil, now)}</p> : null}
      {/* Transport officer: Take, Acknowledge, Snooze and Escalate are the coordinator's, so they are
          left out and the app's own sentence says why, once. */}
      {officerDesk ? <p className={rd.drawerNote}>{actionDisabledReason}</p> : null}
      {movement ? <PullNowSentLine movement={movement} /> : null}
    </>
  );

  const activityPanel = (
    <ul className={rd.activity}>
      {activity.map((entry, index) => (
        <li key={`${entry.at}-${index}`}>
          <time>{formatInstantWithDay(entry.at, now)}</time>
          <StatusGlyph tone={entry.done ? "success" : group === "act" ? "danger" : "warning"} size={9} />
          <span>{entry.text}</span>
        </li>
      ))}
    </ul>
  );

  const patientButton = patientLink ? (
    <Link className={buttonClass({ variant: "sec" })} href={patientLink}>
      Patient page
      <ChevronRight size={14} aria-hidden="true" />
    </Link>
  ) : null;

  // Audit four item 13: a due planned arrival's filled step is Record check-in (the shared confirm);
  // Open bookings becomes the quiet second link beside it.
  const plannedArrival = plannedArrivalOffered && booking ? booking : undefined;
  const foot = snoozedUntil ? (
    patientButton || !officerDesk ? (
      <>
        <DrawerFootRow className={rd.drawerTools}>
          {officerDesk ? null : takeButton}
          {patientButton}
          {moreMenu}
        </DrawerFootRow>
      </>
    ) : null
  ) : (
    <>
      {plannedArrival ? (
        <AlertPlannedArrival
          booking={plannedArrival}
          displayName={subject.displayName}
          wardName={subject.from}
          className={`${styles.wide} ${rd.primary}`}
        />
      ) : !canUseAction ? null : action.kind === "link" && action.bookingsUnitId !== undefined ? (
        <BookingsPeekLink
          unitId={action.bookingsUnitId}
          href={action.href}
          className={buttonClass({ variant: "pri", className: `${styles.wide} ${rd.primary}` })}
        >
          {/* Safety rule 5: every main button names the person. */}
          {officerDesk ? action.label : `${action.label} for ${subject.displayName}`}
        </BookingsPeekLink>
      ) : action.kind === "link" ? (
        <Link className={buttonClass({ variant: "pri", className: `${styles.wide} ${rd.primary}` })} href={action.href}>
          {/* Safety rule 5: every main button names the person. */}
          {officerDesk ? action.label : `${action.label} for ${subject.displayName}`}
        </Link>
      ) : (
        <Button
          variant="pri"
          className={`${styles.wide} ${rd.primary}`}
          data-testid="alerts-release-pulled-bed"
          onClick={() => handlers.onRelease(item)}
        >
          {/* CT-19: the release names its patient; the reason is chosen in the shared sheet. */}
          Release pulled bed for {subject.displayName}
        </Button>
      )}
      {officerDesk && !patientButton ? null : (
        <DrawerFootRow className={rd.drawerTools}>
          {officerDesk ? null : takeButton}
          {plannedArrival && canUseAction && action.kind === "link" && action.bookingsUnitId !== undefined ? (
            <BookingsPeekLink
              unitId={action.bookingsUnitId}
              href={action.href}
              className={buttonClass({ variant: "sec" })}
            >
              {action.label}
            </BookingsPeekLink>
          ) : null}
          {action.kind !== "link" && movement ? (
            <AlertArrivedAtWard
              movement={movement}
              displayName={subject.displayName}
              disabledReason={actionDisabledReason}
            />
          ) : null}
          {patientButton}
          {moreMenu}
        </DrawerFootRow>
      )}
    </>
  );

  // Drawer review (6 Nov 2026): the alert opens in the kit right drawer at every width (a sheet on a
  // phone), so the queue keeps the page's one scroll and its full width. One subtitle line, the
  // group as the tag, kit tabs under the head, one scroll body and a light foot with one filled action.
  return (
    <PanelDrawer
      open={open}
      onClose={onClose}
      resolveReturnFocusTarget={resolveReturnFocusTarget}
      pager={pager}
      title={subject.displayName}
      titleId={titleId}
      subtitle={
        // Gate r10 F2: row one is name, pager and close; the tags ride the subtitle line, and each
        // part draws its dot before it, so a wrapped line never ends on a dangling "·".
        <span className={rd.drawerSubtitle}>
          {subject.umrn ? <span className={cx(rd.subItem, styles.mono)}>{subject.umrn}</span> : null}
          {subject.legalStatus ? <span className={rd.subItem}>{subject.legalStatus}</span> : null}
          <span className={rd.subTags}>
            <StatusPill tone={tagTone}>{tagLabel}</StatusPill>
            {ownTag}
          </span>
        </span>
      }
      closeLabel="Close alert"
      tabs={drawerTabs}
      tab={panelTab}
      onTabChange={setPanelTab}
      tabsLabel="Alert"
      region={{ label: "Selected alert" }}
      testId={testId}
      className={rd.drawer}
      bodyClassName={rd.drawerBody}
      foot={foot}
    >
      {panelTab === "activity" && hasActivity ? activityPanel : actPanel}
    </PanelDrawer>
  );
}
