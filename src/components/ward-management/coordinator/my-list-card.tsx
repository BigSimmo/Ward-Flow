"use client";

// Home's "My list" (approved Home mock-up v7, 22 Oct 2026): the Alerts queue rows and
// the referrals awaiting a decision, in one card, built from the real Alerts row components.

import { useState, type MouseEvent, type ReactNode } from "react";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import Link from "next/link";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import {
  GroupHead,
  ownerShort,
  pastLimit,
  queueEntryTone,
  useQueueEntryTone,
  type QueueEntry,
  type QueueHandlers,
} from "@/components/ward-management/alerts/alerts-queue";
import {
  extractOverdue,
  legalTypedEnd,
  minutesText,
  namedWait,
  NO_TIME_LISTED_LAST,
  shownAgeFrom,
  withFormWords,
} from "@/components/ward-management/alerts/alerts-model";
import { typedTimeLine } from "@/components/ward-management/ward-legal-time-as-typed";
import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import alertStyles from "@/components/ward-management/alerts/alerts.module.css";
import { withSendingTeam } from "@/components/ward-management/referrals/referral-sending-team";
import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Referral, Unit } from "@/components/ward-management/ward-model";
import { changeReasonLabels } from "@/components/ward-management/ward-change-reasons";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { referralAsked } from "@/components/ward-management/referral-asked-words";
import type { AcceptedAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { alertsNowFigures } from "@/components/ward-management/ward-alerts-figures";
import { acceptedExtraRows } from "@/components/ward-management/alerts/alerts-accepted-section";
import { ACT_NOW_ORDER_LINE, NOTHING_TO_ACT_ON } from "@/components/ward-management/act-now-order";
import { ACT_NOW_TARGET_ID } from "@/components/ward-management/shell/ward-skip-to-act-now";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { Button, buttonClass, Card, Sheet, StatusGlyph } from "@/components/wf";
// Closing-the-loop package A (24 Oct 2026): chase count and overdue promise on a referral row, and
// the coordinated call sheet. The sheet's code loads only when it is opened.
import {
  chaseCountLabel,
  openCommitmentItems,
  promiseOverdue,
} from "@/components/ward-management/referrals/referral-commitments-model";

import { AcceptedPullGroup, acceptedSectionLabel } from "@/components/ward-management/accepted-pull-group";
import { NO_BED_READY_YET } from "@/components/ward-management/ward-accepted-awaiting-pull";
import type { useAcceptedPull } from "./accepted-pull-rows";
import { LinkedAlertItem } from "@/components/ward-management/ward-alert-linked-group";
import { groupLinkedAlerts, type LinkedQueueItem } from "@/components/ward-management/ward-alert-linked-groups";
import { groupSameKind, KindGroup } from "@/components/ward-management/ward-alerts-queue-groups";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { useWardReadyWords } from "@/components/ward-management/use-shared-ready";
import { HomeRow, PhoneRow } from "./home-rows";
import styles from "./home-list.module.css";
import { originPlace, shortPlace } from "@/components/ward-management/origin-place";

const CallSheet = dynamic(
  withLoadRetry(() => import("./call-sheet").then((m) => m.CallSheet)),
  { loading: () => null },
);

/** "Asked 3 times · Promise overdue", from the records alone, or undefined when nothing is recorded. */
function followUpMarker(referral: Referral, now: Instant): string | undefined {
  const items = openCommitmentItems([referral]);
  const asked = items.reduce((total, item) => total + item.chases, 0);
  const parts = [
    asked > 0 ? chaseCountLabel(asked) : undefined,
    items.some((item) => promiseOverdue(item.status, now)) ? "Promise overdue" : undefined,
  ].filter((part): part is string => part !== undefined);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

/**
 * The signed-in coordinator is the bed coordinator, so an item owned by the bed coordinator is theirs.
 * Display wording only; ownership itself is unchanged.
 */
function isYours(entry: QueueEntry): boolean {
  return entry.mine || entry.owner === "Bed coordinator";
}

/**
 * Empty state (pop-state-empty, approved by Josh 31 Oct 2026): an empty group is one calm line with
 * a green tick under its heading, not a blank box. The tick is decoration; the words carry it.
 */
function CalmEmpty({ children }: { children: ReactNode }) {
  return (
    <p className={`${alertStyles.groupEmpty} ${styles.calmEmpty}`}>
      <StatusGlyph tone="success" size={10} />
      <span>{children}</span>
    </p>
  );
}

function AlertAction({ entry, handlers }: { entry: QueueEntry; handlers: QueueHandlers }) {
  const canOpen = useCanOpenHref();
  const label = `${entry.snooze ? "Return now" : entry.action.label} for ${entry.subject.displayName}`;
  // P22: the filled button and the tint agree: only a row past its limit is filled.
  const variant = pastLimit(entry) ? ("pri" as const) : ("sec" as const);
  if (entry.snooze)
    return (
      <Button size="sm" variant="ghost" aria-label={label} onClick={() => handlers.onReturn(entry)}>
        Return now
      </Button>
    );
  // D-809: no bed ready on the accepting ward, so the row has no job; the name still opens the person.
  if (entry.item.noBedReady) return null;
  if (entry.action.kind === "release")
    return (
      <Button size="sm" variant={variant} aria-label={label} onClick={() => handlers.onRelease(entry)}>
        {entry.action.label}
      </Button>
    );
  // INV-CM (14 Nov 2026): a desk that cannot open the action's page (Legal forms for the site bed
  // manager) opens the patient instead, and is offered nothing rather than "Not part of your role".
  if (canOpen(entry.action.href))
    return (
      <Link className={buttonClass({ size: "sm", variant })} href={entry.action.href} aria-label={label}>
        {entry.action.label}
      </Link>
    );
  const patientHref = entry.subject.patientHref;
  if (patientHref === undefined || !canOpen(patientHref)) return null;
  return (
    <Link
      className={buttonClass({ size: "sm", variant: "sec" })}
      href={patientHref}
      aria-label={`Patient page for ${entry.subject.displayName}`}
    >
      {/* Audit two #4 (O24): a link to the patient page says so. */}
      Patient page
    </Link>
  );
}

/**
 * Wave 4 (home mock-up): an alert row's place line, "Bentley Adult Secure · from St John of God
 * Midland ED", the same on the desk and the phone.
 */
function alertWhere({ item, subject, movement, group }: QueueEntry, ready?: string): string {
  const where = withFormWords(
    item,
    subject.to
      ? [subject.to, ready, `from ${shortPlace(subject.from)}`].filter(Boolean).join(" · ")
      : shortPlace(subject.from),
  );
  // Clinical sitting 26 Dec 2026, Q19: a waiting person's row says their tier, as Alerts does.
  const tier = group === "wait" && item.waitClock !== undefined && movement ? `Tier ${movement.urgency}` : undefined;
  // D-809: `ready` already says "No bed ready yet" on a row that waits for a bed.
  return [tier, where, item.noBedReady && ready ? undefined : item.note].filter(Boolean).join(" · ");
}

/** D-671: on a row whose step is Pull the bed, the accepting ward's ready count, "0 ready". */
function useAlertWhere(entry: QueueEntry): string {
  const readyWords = useWardReadyWords();
  const pulls = entry.item.id.startsWith(INBOX_CATEGORIES.bed_agreed_pull.idPrefix);
  return alertWhere(
    entry,
    entry.item.noBedReady ? NO_BED_READY_YET : pulls ? readyWords(entry.movement?.acceptedUnitId) : undefined,
  );
}

/**
 * The time beside an alert row: the age ("10m"), then only what the words add ("overdue", "since
 * 10:37", "No time recorded, last in its group"). A passed legal form shows its typed time, never an age since it.
 */
function alertAge(
  entry: QueueEntry,
  now: Instant,
  dayZero: Date | undefined,
): { age: string | undefined; ageNote: string } {
  // F64: a wait names its clock ("in ED", "since accepted").
  const named = namedWait(entry.item, now);
  if (named) return { age: named.age, ageNote: named.note };
  const legalEnded = legalTypedEnd(entry.item);
  const ageFrom = shownAgeFrom(entry.item, entry.raised);
  const age = ageFrom === undefined ? undefined : minutesText(Math.max(0, now - ageFrom));
  // "10m" over "10m overdue" says the time twice; the second line keeps only what it adds.
  const overdue = entry.raised === undefined ? null : extractOverdue(entry.item.detail);
  const ageNote =
    legalEnded !== undefined
      ? typedTimeLine(legalEnded, now, dayZero)
      : entry.raised === undefined
        ? NO_TIME_LISTED_LAST
        : overdue
          ? overdue.startsWith(`${age} `)
            ? overdue.slice(age!.length + 1)
            : overdue
          : `since ${formatInstantWithDay(entry.raised, now)}`;
  return { age, ageNote };
}

/** P38: an alert about a flagged-urgent movement says why it was flagged, so a mis-tap is seen on the row. */
function useFlagLine(movementId: string | undefined): string | undefined {
  const movements = useOptionalWardFlowSelect("movements")?.movements;
  const movement = movementId ? movements?.find((m) => m.id === movementId) : undefined;
  if (!movement?.flaggedUrgent) return undefined;
  return movement.urgentFlag ? `Flagged urgent: ${changeReasonLabels[movement.urgentFlag.reason]}` : "Flagged urgent";
}

function DeskAlertRow({ entry, now, handlers }: { entry: QueueEntry; now: Instant; handlers: QueueHandlers }) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  // D-562 item 3: red only when overdue, due now or no ward suits; any other Act now row is amber.
  const tone = useQueueEntryTone(entry, now);
  const { subject } = entry;
  const where = useAlertWhere(entry);
  const owner = isYours(entry) ? undefined : `With ${ownerShort(entry.owner)}`;
  const state = entry.seen ? `Acknowledged ${formatInstantWithDay(entry.seen.at, now)}` : undefined;
  const flagLine = useFlagLine(entry.item.movementId || undefined);
  const extra = [flagLine, owner, state].filter(Boolean).join(" · ") || undefined;
  const { age, ageNote } = alertAge(entry, now, dayZero);
  return (
    <HomeRow
      data={{ "data-alert-id": entry.item.id, "data-movement-id": entry.item.movementId || undefined }}
      tone={tone}
      act={entry.group === "act" && !entry.snooze && pastLimit(entry)}
      selected={handlers.selectedId === entry.item.id}
      title={entry.item.title}
      openLabel={`Open ${entry.item.title} for ${subject.displayName}`}
      onOpen={() => handlers.onSelect(entry)}
      name={subject.displayName}
      umrn={subject.umrn}
      where={where}
      extra={extra}
      age={age}
      ageNote={ageNote}
      hideTag={entry.group === "accepted"}
      action={<AlertAction entry={entry} handlers={handlers} />}
    />
  );
}

function PhoneAlertRow({ entry, now, handlers }: { entry: QueueEntry; now: Instant; handlers: QueueHandlers }) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  // D-562 item 3: red only when overdue, due now or no ward suits; any other Act now row is amber.
  const tone = useQueueEntryTone(entry, now);
  const { subject } = entry;
  const where = useAlertWhere(entry);
  const legalEnded = legalTypedEnd(entry.item);
  const flagLine = useFlagLine(entry.item.movementId || undefined);
  // FS-8 (home-390 mock): the age keeps its words ("10m overdue", "5m since 10:37"), as on the desk.
  // A passed legal form's typed time, and the words for no recorded time, take a line of their own.
  const noTime = legalEnded === undefined && entry.raised === undefined && !namedWait(entry.item, now);
  const { age, ageNote } =
    legalEnded === undefined && !noTime ? alertAge(entry, now, dayZero) : { age: undefined, ageNote: "" };
  return (
    <PhoneRow
      data={{ "data-alert-id": entry.item.id, "data-movement-id": entry.item.movementId || undefined }}
      tone={tone}
      act={entry.group === "act" && !entry.snooze && pastLimit(entry)}
      selected={handlers.selectedId === entry.item.id}
      title={entry.item.title}
      openLabel={`Open ${entry.item.title} for ${subject.displayName}`}
      onOpen={() => handlers.onSelect(entry)}
      name={subject.displayName}
      umrn={subject.umrn}
      line={where}
      hideTag={entry.item.noBedReady}
      age={age}
      ageNote={ageNote || undefined}
      note={
        [
          legalEnded !== undefined ? typedTimeLine(legalEnded, now, dayZero) : undefined,
          noTime ? NO_TIME_LISTED_LAST : undefined,
          flagLine,
        ]
          .filter(Boolean)
          .join(" · ") || undefined
      }
      owner={isYours(entry) ? undefined : ownerShort(entry.owner)}
      // FS-8: the row's own step (Release pulled bed, Find a bed), the same as the desk row's.
      action={entry.item.noBedReady && !entry.snooze ? undefined : <AlertAction entry={entry} handlers={handlers} />}
    />
  );
}

export function MyListCard({
  act,
  noWardFound = [],
  accepted = [],
  snoozedCount = 0,
  formsSoon = [],
  alsoOnRecord = [],
  heldBeds = [],
  toPull = [],
  pull,
  since,
  referrals,
  units,
  now,
  phone,
  handlers,
  selectedReferralId,
  onSelectReferral,
  decideHref,
  focus = "all",
  onShowAll,
  referralCap,
}: {
  act: QueueEntry[];
  /** Clinical sitting 26 Dec 2026 (F64): no ward suits, or every ward asked declined. Longest wait first. */
  noWardFound?: QueueEntry[];
  /** Q16: people a ward accepted on Ask wards, listed with `toPull` in the one accepted group. */
  accepted?: readonly QueueEntry[];
  /** MR-23: alerts snoozed off this list, said in the foot so an overdue one never just vanishes. */
  snoozedCount?: number;
  /** Clinical sitting 26 Dec 2026, Q9: typed form end times within the soon warning, earliest first. */
  formsSoon?: QueueEntry[];
  /**
   * The Waiting and Targets running alerts, in the same scope. Needs you lists Act now only, but a
   * record's "+N more on this record" counts these too, so Home and Alerts say the same N.
   */
  alsoOnRecord?: readonly (readonly QueueEntry[])[];
  /**
   * D-210 item 8 (R2-46-08): a bed still held for someone now in a bed elsewhere, to check and release.
   * Not act now, so it has its own group and count and joins neither figure above.
   */
  heldBeds?: QueueEntry[];
  /** WS-02: referrals a ward has accepted with no bed pulled yet, in their own neutral group (Q16). */
  toPull?: readonly AcceptedAwaitingPull[];
  pull: Pick<ReturnType<typeof useAcceptedPull>, "pulling" | "setPulling" | "kept" | "undo">;
  /**
   * Wave 4 (D-191, notes item 7): the "Since 07:00 · … Review" line, folded into the top of this
   * card so Needs you is one card, not two.
   */
  since?: ReactNode;
  referrals: Referral[];
  units: readonly Unit[];
  now: Instant;
  phone: boolean;
  handlers: QueueHandlers;
  selectedReferralId: string | undefined;
  /**
   * D-92 (Josh, 31 Oct 2026): a referral row opens that referral in the right-hand panel, as the
   * Waiting rows do. Only its Decide button goes to the Referrals board.
   */
  onSelectReferral: (referralId: string) => void;
  /**
   * WS-04 (workflow speed audit, 26 Oct 2026): where Decide goes, the referral on the Referrals
   * board with Accept and Decline in view. It used to open a read-only preview with neither.
   */
  decideHref: (referralId: string) => string;
  /** Hero counts narrow the list to one group; "all" shows every group. */
  focus?: "all" | "act" | "decide";
  onShowAll?: () => void;
  /** Home flow mock-up: show this many referral rows, then Show all (8 rows then Show more). */
  referralCap?: number;
}) {
  const [allReferrals, setAllReferrals] = useState(false);
  // Friction pass item 6a (Josh, 9 Nov 2026): the coordinator decides in Home's panel, so a plain
  // click on Decide opens the referral there. The href stays for a new tab or middle click, and
  // every other desk still goes to the Referrals board.
  const decidesHere = useRouteRole() === "coordinator";
  const decideHere = (referralId: string) =>
    decidesHere
      ? {
          "aria-haspopup": "dialog" as const,
          onClick: (event: MouseEvent<HTMLAnchorElement>) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onSelectReferral(referralId);
          },
        }
      : {};
  const shownReferrals = referralCap === undefined || allReferrals ? referrals : referrals.slice(0, referralCap);
  const [callSheetOpen, setCallSheetOpen] = useState(false);
  const patientOf = usePatientOf();
  const nameFor = usePatientNameDisplay();
  // One person counts once (Q18), as the bell and Alerts count them.
  const actCount = alertsNowFigures(
    act.map((entry) => entry.item),
    0,
  ).actNow;
  // D-562 item 3: the Act now mark is red only while one of its rows is.
  const urgentMinutes = useDueSoonThresholds().urgentMinutes;
  const actHasRed = act.some((entry) => queueEntryTone(entry, now, urgentMinutes) === "danger");
  // Ruling 2 (D-191): Needs you is Act now and Referrals to decide only. "Waiting on others" is gone:
  // a late planned arrival is in Later today's Past planned time, discharge notices stay in Alerts,
  // and a waiting alert on a person is a mark on their Flow row (Q340).
  const total = actCount + referrals.length;

  // As Alerts: alerts on one record draw one row with the rest folded under it ("+N more on this
  // record"), and runs of three or more of one kind become one group row. Counts still count alerts.
  const renderAlert = (entry: QueueEntry) =>
    phone ? (
      <PhoneAlertRow key={entry.item.id} entry={entry} now={now} handlers={handlers} />
    ) : (
      <DeskAlertRow key={entry.item.id} entry={entry} now={now} handlers={handlers} />
    );
  const alertRows = (list: QueueEntry[]) => {
    const listClassName = phone ? alertStyles.phoneRows : styles.hrows;
    const items = groupLinkedAlerts([list, ...(list === act ? alsoOnRecord : [])]).sections[0] ?? [];
    const renderMember = (queued: LinkedQueueItem<QueueEntry>) =>
      queued.kind === "single" ? (
        renderAlert(queued.entry)
      ) : (
        <LinkedAlertItem
          key={queued.key}
          item={queued}
          sectionLabels={["Act now", "Waiting", "Targets running"]}
          listClassName={listClassName}
          renderEntry={renderAlert}
          onOpen={handlers.onSelect}
        />
      );
    return (
      <ul className={listClassName}>
        {groupSameKind(items, { foldLinked: true }).map((queued) =>
          queued.kind === "kind" ? (
            <KindGroup
              key={queued.key}
              group={queued}
              now={now}
              listClassName={listClassName}
              renderEntry={(entry) => renderMember(queued.members[queued.entries.indexOf(entry)]!)}
            />
          ) : (
            renderMember(queued)
          ),
        )}
      </ul>
    );
  };

  // A referral row leads with what is being decided (tier and ward asked), not a repeated label.
  const referralRows = (
    <ul className={phone ? alertStyles.phoneRows : styles.hrows}>
      {shownReferrals.map((referral) => {
        const who = patientOf(referral);
        const name = nameFor(who.formalName, who.umrn);
        const title = `Tier ${referral.urgency} · ${referralAsked(referral, units)}`;
        const from = withSendingTeam(`from ${originPlace(referral)}`, referral);
        const profile = referral.homeRegion ? `${referral.ageBand}, ${referral.homeRegion}` : referral.ageBand;
        const age = minutesText(Math.max(0, now - referral.raisedAt));
        const marker = followUpMarker(referral, now);
        const shared = {
          data: { "data-referral-id": referral.id },
          tone: "info" as const,
          act: false,
          selected: selectedReferralId === referral.id,
          title,
          openLabel: `Open referral for ${name}`,
          onOpen: () => onSelectReferral(referral.id),
          name,
          umrn: who.umrn,
        };
        return phone ? (
          <PhoneRow
            key={referral.id}
            {...shared}
            line={[from, profile, marker].filter(Boolean).join(" · ")}
            inlineTitle
            age={age}
            ageNote="waiting"
            owner={undefined}
            action={
              // Second visual review (13 Dec 2026): one phone row anatomy. Decide is the row's one action
              // under its lines, the same button and place as an alert row's.
              <Link
                href={decideHref(referral.id)}
                className={buttonClass({ size: "sm" })}
                aria-label={`Decide referral for ${name}`}
                {...decideHere(referral.id)}
              >
                Decide
              </Link>
            }
          />
        ) : (
          <HomeRow
            key={referral.id}
            {...shared}
            // Wave 4 (notes item 6, A16-23): one plain line, "Tier 3 · Any suitable ward · from Royal
            // Perth ED · Adult, Perth Metropolitan", in place of three stacked lines.
            inlineTitle
            where={[from, profile, marker].filter(Boolean).join(" · ")}
            age={age}
            ageNote="waiting"
            action={
              <Link
                href={decideHref(referral.id)}
                className={buttonClass({ size: "sm" })}
                aria-label={`Decide referral for ${name}`}
                {...decideHere(referral.id)}
              >
                Decide
              </Link>
            }
          />
        );
      })}
    </ul>
  );

  const actGroup = (
    // WS-18: the target of the shell's "Skip to Act now" link (shell/ward-skip-to-act-now.tsx).
    <section className={alertStyles.group} aria-label="Act now" id={ACT_NOW_TARGET_ID} tabIndex={-1}>
      {/* V1-3 (D-436): Act now prints its order, the one Alerts uses and states (`act-now-order.ts`). */}
      {/* DA-038: at zero the red mark becomes a plain ring and the order hint goes. */}
      <GroupHead
        tone={actCount === 0 ? "neutral" : actHasRed ? "danger" : "warning"}
        label="Act now"
        count={actCount}
        order={actCount > 0 ? ACT_NOW_ORDER_LINE : undefined}
      />
      {act.length > 0 ? alertRows(act) : <CalmEmpty>{NOTHING_TO_ACT_ON}</CalmEmpty>}
    </section>
  );
  const noWardGroup =
    noWardFound.length > 0 ? (
      <section className={alertStyles.group} aria-label="No ward found" data-testid="home-no-ward-found">
        <GroupHead tone="warning" label="No ward found" count={noWardFound.length} order="longest wait first" />
        {alertRows(noWardFound)}
      </section>
    ) : null;
  const acceptedGroup =
    toPull.length + accepted.length + pull.kept.length > 0 ? (
      <section
        className={alertStyles.group}
        aria-label={acceptedSectionLabel([...toPull, ...accepted.map((entry) => entry.item)])}
      >
        {/* V1-1 (D-436 item 2): the accepted rows under one header, longest first, five then Show all.
          Wave 4 H5 (ruling item 3): a bed just pulled keeps its row, with Undo, until its window ends. */}
        <AcceptedPullGroup
          toPull={toPull}
          extra={acceptedExtraRows(accepted, renderAlert)}
          now={now}
          phone={phone}
          testId="home-accepted-to-pull"
          pulling={pull.pulling}
          setPulling={pull.setPulling}
          kept={pull.kept}
          onUndo={pull.undo}
        />
      </section>
    ) : null;
  const formsSoonGroup =
    formsSoon.length > 0 ? (
      <section className={alertStyles.group} aria-label="Form ending soon" data-testid="home-forms-soon">
        <GroupHead tone="warning" label="Form ending soon" count={formsSoon.length} aside="earliest first" />
        {alertRows(formsSoon)}
      </section>
    ) : null;
  const heldGroup =
    heldBeds.length === 0 ? null : (
      <section className={alertStyles.group} aria-label="Held beds to check">
        <GroupHead tone="warning" label="Held beds to check" count={heldBeds.length} />
        {alertRows(heldBeds)}
      </section>
    );
  const decideGroup = (
    <section className={alertStyles.group} aria-label="Referrals to decide">
      <GroupHead tone="info" label="Referrals to decide" count={referrals.length} order="longest wait first" />
      {referrals.length > 0 ? referralRows : <CalmEmpty>No referral is waiting on a decision.</CalmEmpty>}
      {referralCap !== undefined && referrals.length > referralCap ? (
        <button
          type="button"
          className={styles.showMore}
          aria-expanded={allReferrals}
          onClick={() => setAllReferrals((open) => !open)}
        >
          {allReferrals ? "Show fewer" : `Show all ${referrals.length}`}
        </button>
      ) : null}
    </section>
  );
  const body = (
    <div className={styles.needsBody}>
      {focus === "all" ? null : (
        <p className={styles.focusLine} data-testid="home-list-focus-line">
          <span>
            Showing {focus === "act" ? "Act now" : "Referrals to decide"} only.{" "}
            {total - (focus === "act" ? actCount : referrals.length)} more in the list.
          </span>
          <button type="button" className={styles.focusClear} onClick={onShowAll} data-testid="home-list-show-all">
            Show all {total}
          </button>
        </p>
      )}
      {focus === "decide" ? null : actGroup}
      {focus === "all" ? formsSoonGroup : null}
      {focus === "all" ? noWardGroup : null}
      {focus === "all" ? acceptedGroup : null}
      {focus === "act" ? null : decideGroup}
      {focus === "all" ? heldGroup : null}
    </div>
  );

  return (
    <Card
      className={styles.needsCard}
      data-testid="home-my-list"
      aria-label={`Needs you, ${total} ${total === 1 ? "item" : "items"}`}
    >
      {since}
      {body}
      <div className={styles.needsFoot}>
        {/* Home mock-up: one quiet line; each group's head already says "oldest first". */}
        <span>
          {snoozedCount > 0
            ? `${snoozedCount} ${snoozedCount === 1 ? "alert" : "alerts"} snoozed. Snoozed items come back by themselves.`
            : "Snoozed items come back by themselves."}
        </span>
        {/* Design audit A26 (5 Nov 2026): the kit small button, so it keeps the 40px phone size. */}
        <Button
          variant="ghost"
          size="sm"
          className={styles.footAction}
          aria-haspopup="dialog"
          onClick={() => setCallSheetOpen(true)}
          data-testid="home-call-sheet-open"
        >
          Ward calls
        </Button>
      </div>
      {callSheetOpen ? (
        <Sheet
          open
          onClose={() => setCallSheetOpen(false)}
          title="Ward calls"
          description="Wards to ring about waiting referrals, in call order. Screen and print only."
          testId="home-call-sheet"
        >
          <CallSheet />
        </Sheet>
      ) : null}
    </Card>
  );
}
