"use client";

import { refocusIfLost } from "@/components/ward-management/refocus-if-lost";
import type { ReactNode } from "react";
import Link from "next/link";
import { AlarmClock, Check } from "lucide-react";

import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { Movement } from "@/components/ward-management/ward-model";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { ageSexText, SameNameTag } from "@/components/ward-management/ward-tell-apart";
import type { InboxSnoozeEntry } from "@/components/ward-management/ward-inbox-snooze";
import { snoozedLine } from "@/components/ward-management/inbox-snooze-control";
import {
  InfoTip,
  Badge,
  Button,
  Count,
  RowEnd,
  SrOnly,
  StatusGlyph,
  Units,
  buttonClass,
  type WfTone,
} from "@/components/wf";

import { typedTimeLine } from "@/components/ward-management/ward-legal-time-as-typed";
import {
  actNowRowIsRed,
  extractOverdue,
  isFormEndingRow,
  withFormWords,
  legalTypedEnd,
  minutesText,
  namedWait,
  NO_TIME_LISTED_LAST,
  shownAgeFrom,
  silentWardAskedAt,
  type AlertAction,
  type AlertGroup,
  type AlertSubject,
} from "./alerts-model";
import { useCanUseAlertAction } from "./use-can-use-alert-action";
import styles from "./alerts.module.css";
import homeStyles from "@/components/ward-management/coordinator/home-list.module.css";

/** One row of the queue, everything the row, the card and the panel read, computed once. */
export type QueueEntry = {
  item: InboxItem;
  movement: Movement | undefined;
  subject: AlertSubject;
  group: AlertGroup;
  owner: string;
  /** The coordinator's own, or taken by them: what Take and "Yours first" read. */
  mine: boolean;
  /** Clinical sitting 26 Dec 2026, Q17: this desk owns it, by the one owner table (`ward-alert-owners.ts`). */
  owned?: boolean;
  raised: Instant | undefined;
  seen: { at: Instant; by: string } | undefined;
  ownedSince: Instant | undefined;
  snooze: Extract<InboxSnoozeEntry, { kind: "snoozed" }> | undefined;
  action: AlertAction;
  highlighted: boolean;
  /** v10: a highlight is on and this row does not match it, so it recedes by colour. */
  dimmed?: boolean;
};

export type QueueHandlers = {
  selectedId: string | undefined;
  /**
   * Alerts redesign (1 Nov 2026): the first-in-line row, the one alert whose action is a filled
   * button. Every other row's action is a plain secondary button, so one main action stands out.
   */
  firstInLineId?: string;
  onSelect: (entry: QueueEntry) => void;
  onRelease: (entry: QueueEntry) => void;
  onReturn: (entry: QueueEntry) => void;
  /** P39: mark one alert seen from its row. Left out when the desk may not act. */
  onSeen?: (entry: QueueEntry) => void;
  /** RR-03: the alerts whose person shares a surname with somebody else on the list. */
  sameNames?: ReadonlySet<string>;
};

const OWNER_SHORT: Record<string, string> = {
  "Bed coordinator": "You",
  "ED mental health team": "ED team",
  "Ward nurse in charge": "Ward NIC",
};

/**
 * A short owner name for chips and rows. A planned arrival is owned by its booking ward, which is
 * named (Maali, RPH Older Adult), never collapsed to "Ward": two chips both reading "Ward" could not
 * be told apart (ops-15, 13 Oct 2026). Ward names are already short.
 */
export function ownerShort(owner: string, onCoordinatorDesk = true): string {
  const short = OWNER_SHORT[owner];
  // #801: "You" belongs to the coordinator desk alone. The role reads "Bed coordinator" on every
  // desk, so any other desk sees the coordinator's rows under that name.
  if (short === undefined || (short === "You" && !onCoordinatorDesk)) return owner;
  return short;
}

type EntryTone = Extract<WfTone, "danger" | "warning" | "neutral">;

function groupTone(group: AlertGroup): EntryTone {
  return group === "act" ? "danger" : group === "wait" ? "warning" : "neutral";
}

/** How long the row shows: its named wait ("in ED"), else the alert's own age. */
function rowAge(entry: QueueEntry, now: Instant): string | undefined {
  const wait = namedWait(entry.item, now);
  if (wait) return wait.age;
  const from = shownAgeFrom(entry.item, entry.raised);
  return from === undefined ? undefined : minutesText(Math.max(0, now - from));
}

/** Clinical sitting 26 Dec 2026, Q19: a stuck person's row names their tier. */
function EntryTier({ entry }: { entry: QueueEntry }) {
  if (entry.group !== "wait" || entry.item.waitClock === undefined || !entry.movement) return null;
  return (
    <Badge size="sm" className={homeStyles.hrowTag}>
      <span aria-hidden="true">T{entry.movement.urgency}</span>
      <SrOnly>Tier {entry.movement.urgency}</SrOnly>
    </Badge>
  );
}

/**
 * A row's colour on Home and Alerts. D-562 item 3 (Josh, 31 Dec 2026): an Act now row is red only when
 * it is overdue, due now or no ward suits; every other Act now row is amber. A wait is amber, an
 * accepted person and a running target neutral (Q16).
 */
export function queueEntryTone(
  entry: Pick<QueueEntry, "item" | "group">,
  now: Instant,
  urgentMinutes: number,
): EntryTone {
  if (entry.group === "act") return actNowRowIsRed(entry.item, now, urgentMinutes) ? "danger" : "warning";
  return groupTone(entry.group);
}

/** `queueEntryTone` with the Settings urgent window; neutral with no row. */
export function useQueueEntryTone(entry: Pick<QueueEntry, "item" | "group"> | undefined, now: Instant): EntryTone {
  const { urgentMinutes } = useDueSoonThresholds();
  return entry ? queueEntryTone(entry, now, urgentMinutes) : "neutral";
}

function stateLine(entry: QueueEntry, now: Instant): string | undefined {
  if (entry.snooze) return snoozedLine(entry.snooze, now);
  if (entry.mine && entry.ownedSince !== undefined)
    return `Taken by you ${formatInstantWithDay(entry.ownedSince, now)}`;
  if (entry.seen) return `Acknowledged ${formatInstantWithDay(entry.seen.at, now)}`;
  return undefined;
}

/**
 * Psychology audit P22 (D-373): an act-now alert is "past its limit" when the engine's own words say it
 * is overdue, or a legal form has ended. Only these get the full tint and the filled button.
 */
export function pastLimit(entry: QueueEntry): boolean {
  return (
    entry.group === "act" &&
    (extractOverdue(entry.item.detail) !== null ||
      // Clinical sitting 26 Dec 2026, Q9: a form whose typed end is still to come is not past its limit.
      (legalTypedEnd(entry.item) !== undefined && !isFormEndingRow(entry.item.id)))
  );
}

function RowAction({ entry, handlers, size = "sm" }: { entry: QueueEntry; handlers: QueueHandlers; size?: "sm" }) {
  const canUse = useCanUseAlertAction();
  // Only a row past its limit has a filled action (P22); with no first in line, the row keeps its usual look.
  const variant =
    handlers.firstInLineId === undefined ? undefined : pastLimit(entry) ? ("pri" as const) : ("sec" as const);
  if (entry.snooze) {
    return (
      <Button
        size={size}
        variant="ghost"
        className={styles.btn}
        aria-label={`Return ${entry.item.title} now for ${entry.subject.displayName}`}
        onClick={() => handlers.onReturn(entry)}
      >
        Return now
      </Button>
    );
  }
  // D-809: no bed ready on the accepting ward, so the row has no job; the name still opens the person.
  if (entry.item.noBedReady) return null;
  if (!canUse(entry.action, entry.movement)) return null;
  if (entry.action.kind === "release") {
    return (
      <Button
        size={size}
        variant={variant}
        className={styles.btn}
        aria-label={`${entry.action.label} for ${entry.subject.displayName}`}
        onClick={() => handlers.onRelease(entry)}
      >
        {entry.action.label}
      </Button>
    );
  }
  return (
    <Link
      className={buttonClass({ size, variant, className: styles.btn })}
      href={entry.action.href}
      aria-label={`${entry.action.label} for ${entry.subject.displayName}`}
    >
      {entry.action.label}
    </Link>
  );
}

function rowData(entry: QueueEntry, handlers: QueueHandlers) {
  return {
    // A planned arrival row has no movement behind it.
    "data-movement-id": entry.item.movementId || undefined,
    "data-alert-id": entry.item.id,
    "data-tone": entry.item.tone,
    "data-selected": handlers.selectedId === entry.item.id ? "true" : undefined,
    "data-highlighted": entry.highlighted ? "true" : undefined,
    "data-dim": entry.dimmed ? "true" : undefined,
    "data-act": entry.group === "act" && !entry.snooze ? "true" : undefined,
    "data-past-limit": entry.group === "act" && !entry.snooze && pastLimit(entry) ? "true" : undefined,
    "data-snoozed": entry.snooze ? "true" : undefined,
    "data-testid": entry.snooze ? `ward-alerts-snoozed-${entry.item.id}` : undefined,
  };
}

/** "10m overdue" under "10m" says the time twice; the note keeps only what it adds. */
function ageNoteFor(entry: QueueEntry, age: string | undefined, now: Instant, dayZero: Date | undefined): string {
  // A snoozed alert says when it comes back, even a legal one with a typed end.
  if (entry.snooze) return snoozedLine(entry.snooze, now);
  const wait = namedWait(entry.item, now);
  if (wait) return wait.note;
  const ended = legalTypedEnd(entry.item);
  if (ended !== undefined) return typedTimeLine(ended, now, dayZero);
  if (silentWardAskedAt(entry.item) !== undefined) return "since asked";
  if (entry.raised === undefined) return NO_TIME_LISTED_LAST;
  const overdue = extractOverdue(entry.item.detail);
  if (!overdue) return `since ${formatInstantWithDay(entry.raised, now)}`;
  return age !== undefined && overdue.startsWith(`${age} `) ? overdue.slice(age.length + 1) : overdue;
}

/**
 * Desktop row (Alerts redesign, 1 Nov 2026): Home's act-now row. Glyph, the alert, then
 * "Surname, Given UMRN · where", then how long with a short note, then one action. The owner and
 * any acknowledgement follow on a quiet line when it is not yours.
 */
export function AlertRow({
  entry,
  now,
  handlers,
}: {
  entry: QueueEntry;
  now: Instant;
  maxAge?: number;
  handlers: QueueHandlers;
}) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const tone = useQueueEntryTone(entry, now);
  const { subject } = entry;
  const where = withFormWords(entry.item, subject.to ? `${subject.to}, from ${subject.from}` : subject.from);
  // An alert about a ward or ED, not a person: no movement, booking, stay or person behind it.
  const unitAlert =
    !entry.item.movementId &&
    !entry.item.plannedAdmission &&
    !entry.item.admissionId &&
    !entry.item.personId &&
    !subject.patientHref;
  const state = entry.snooze ? undefined : stateLine(entry, now);
  // The owner shows only when it is not you, by its full name, as on Home.
  const owner = entry.mine || entry.owned || !entry.owner ? undefined : entry.owner;
  const age = entry.snooze ? undefined : rowAge(entry, now);
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the row click is a pointer shortcut, and its Open button is the keyboard route
    <li
      className={`${homeStyles.hrow} ${homeStyles.hrowStacked} ${styles.queueRow}`}
      {...rowData(entry, handlers)}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) return;
        handlers.onSelect(entry);
      }}
    >
      <span className={homeStyles.hrowGlyph}>
        <StatusGlyph tone={tone} />
      </span>
      {/* Audit four item 108: one row grammar, Home's. Who or where first (the person, or the ward or
          ED on an alert about a unit), then the alert as a tag, then the detail. */}
      <span className={homeStyles.hrowMain}>
        <span className={homeStyles.hrowWho}>
          <button
            type="button"
            className={`${homeStyles.hrowName} ${homeStyles.hrowNameOpen}`}
            aria-current={handlers.selectedId === entry.item.id ? "true" : undefined}
            aria-label={`${unitAlert ? subject.from : subject.displayName}, open ${entry.item.title}`}
            data-testid="ward-alerts-open"
            onClick={() => handlers.onSelect(entry)}
          >
            {unitAlert ? subject.from : subject.displayName}
          </button>{" "}
          {unitAlert ? null : (
            <>
              <SameNameTag show={handlers.sameNames?.has(entry.item.id) ?? false} />
              <span className={homeStyles.hrowUmrn}>
                <span>{subject.umrn}</span>
                {ageSexText(subject.patient, dayZero, now)}
              </span>
            </>
          )}
          <EntryTier entry={entry} />
          {/* The accepted group's heading carries its tag once (D-436 item 2). */}
          {entry.group === "accepted" ? null : (
            <Badge size="sm" className={homeStyles.hrowTag}>
              {entry.item.title}
            </Badge>
          )}
        </span>
        {unitAlert ? (
          entry.item.detail ? (
            <span className={homeStyles.hrowLine}>{entry.item.detail}</span>
          ) : null
        ) : (
          <span className={homeStyles.hrowLine}>{[where, entry.item.note].filter(Boolean).join(" · ")}</span>
        )}
        {owner || state ? (
          <span className={homeStyles.hrowExtra}>
            {owner ? (
              <>
                With <span>{owner}</span>
              </>
            ) : null}
            {owner && state ? " · " : null}
            {state}
          </span>
        ) : null}
      </span>
      {/* V1-24 (13 Dec 2026 audit): the kit's one row end. Time, the Seen tick (its column is always
          kept, so a seen row's time does not shift) and the one action sit in fixed columns. */}
      <RowEnd
        className={styles.queueEnd}
        time={
          age === undefined ? undefined : (
            <span className={homeStyles.mono}>
              <Units>{age}</Units>
            </span>
          )
        }
        timeNote={ageNoteFor(entry, age, now, dayZero)}
        chevron={false}
        status={
          /* P39: a quiet tick marks the alert seen in one tap (it was Acknowledge inside More). It goes
             once the alert is seen or snoozed, so a handled row has one control less. */
          handlers.onSeen && !entry.seen && !entry.snooze ? (
            <Button
              size="sm"
              variant="ghost"
              icon={Check}
              className={styles.seenTick}
              aria-label={`Mark ${entry.item.title} for ${subject.displayName} seen`}
              data-testid="alerts-row-seen"
              onClick={(event) => {
                refocusIfLost(nextSeenButton(event.currentTarget));
                handlers.onSeen?.(entry);
              }}
            >
              Seen
            </Button>
          ) : null
        }
        action={<RowAction entry={entry} handlers={handlers} />}
      />
    </li>
  );
}

/** REG-160: once a row is seen, focus goes to Seen on the row now in its place, else to that row's own name. */
function nextSeenButton(pressed: HTMLElement): () => HTMLElement | null {
  const shown = (testId: string) =>
    [...document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)].filter((button) => button.offsetParent);
  const place = shown("alerts-row-seen").indexOf(pressed);
  return () => {
    const left = shown("alerts-row-seen");
    return left[Math.min(Math.max(place, 0), left.length - 1)] ?? shown("ward-alerts-open")[0] ?? null;
  };
}

export function GroupHead({
  tone,
  icon,
  label,
  count,
  aside,
  order,
}: {
  tone?: WfTone;
  icon?: ReactNode;
  label: string;
  count: number;
  aside?: ReactNode;
  /** How the group is sorted, kept behind the ⓘ (Josh, 26 Dec 2026). */
  order?: string;
}) {
  return (
    <h2 className={styles.groupHead}>
      {icon || tone ? (
        <span className={styles.groupGlyph}>{icon ?? <StatusGlyph tone={tone ?? "neutral"} />}</span>
      ) : null}
      <span>{label}</span>
      <Count n={count} />
      {aside ? <span className={styles.groupAside}>{aside}</span> : null}
      {order ? (
        <span className={styles.groupAside}>
          <InfoTip about="this order">Order: {order}.</InfoTip>
        </span>
      ) : null}
    </h2>
  );
}

/**
 * Phone row layout (v10): a list row in one inset card. Glyph, the opener, the patient, the route and
 * its one action (Q180), with how long and the owner on the right. Every act-now row on Alerts uses
 * it, the accepted-to-pull rows too, so the list reads as one.
 */
export function AlertPhoneRowLayout({
  data,
  glyph,
  open,
  who,
  line,
  note,
  action,
  age,
  owner,
}: {
  data: Record<string, string | undefined>;
  glyph: ReactNode;
  /** The row's one Open button, its hit area stretched over the row (.rowOpen::after). */
  open: ReactNode;
  who: ReactNode;
  line: ReactNode;
  /** A short line under the route, in full. */
  note?: ReactNode;
  action: ReactNode;
  age: ReactNode;
  owner?: ReactNode;
}) {
  return (
    <li className={styles.phoneRow} {...data}>
      <span className={styles.phoneRowGlyph}>{glyph}</span>
      <span className={styles.phoneRowText}>
        {open}
        <span className={styles.phoneRowLine}>{who}</span>
        <span className={styles.phoneRowLine}>{line}</span>
        {note ? <span className={styles.phoneRowLine}>{note}</span> : null}
        {/* Q180 (Josh, 1 Nov 2026): one action on every row, on a phone too. */}
        {action === null ? null : <span className={styles.phoneRowAct}>{action}</span>}
      </span>
      <span className={styles.phoneRowEnd}>
        <span className={styles.phoneRowAge}>{age}</span>
        {owner !== undefined ? <span className={styles.phoneRowOwner}>{owner}</span> : null}
      </span>
    </li>
  );
}

/** Phone row (v10) for one alert: the title opens the alert's sheet. */
export function AlertPhoneRow({ entry, now, handlers }: { entry: QueueEntry; now: Instant; handlers: QueueHandlers }) {
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const tone = useQueueEntryTone(entry, now);
  const route = withFormWords(
    entry.item,
    entry.subject.to ? `${entry.subject.from} to ${entry.subject.to}` : entry.subject.from,
  );
  const wait = namedWait(entry.item, now);
  const age = rowAge(entry, now);
  const ended = legalTypedEnd(entry.item);
  const unitAlert =
    !entry.item.movementId &&
    !entry.item.plannedAdmission &&
    !entry.item.admissionId &&
    !entry.item.personId &&
    !entry.subject.patientHref;
  return (
    <AlertPhoneRowLayout
      data={rowData(entry, handlers)}
      glyph={entry.snooze ? <AlarmClock size={14} aria-hidden="true" /> : <StatusGlyph tone={tone} />}
      // Gate r10 F8: the phone row speaks the desktop and Home grammar. The person (or the ward or
      // ED on an alert about a unit) opens the row; the record number and the alert, as a tag, follow.
      open={
        <button
          type="button"
          className={styles.rowOpen}
          aria-current={handlers.selectedId === entry.item.id ? "true" : undefined}
          aria-label={`${unitAlert ? entry.subject.from : entry.subject.displayName}, open ${entry.item.title}`}
          data-testid="ward-alerts-open"
          onClick={() => handlers.onSelect(entry)}
        >
          <span className={styles.rowOpenText}>{unitAlert ? entry.subject.from : entry.subject.displayName}</span>
        </button>
      }
      who={
        <span className={styles.phoneRowTagLine}>
          {unitAlert || !entry.subject.umrn ? null : (
            <>
              <SameNameTag show={handlers.sameNames?.has(entry.item.id) ?? false} />
              <span className={styles.umrn}>
                <span>{entry.subject.umrn}</span>
                {ageSexText(entry.subject.patient, dayZero, now)}
              </span>
            </>
          )}
          <EntryTier entry={entry} />
          {entry.group === "accepted" ? null : <Badge size="sm">{entry.item.title}</Badge>}
        </span>
      }
      line={
        unitAlert
          ? (entry.item.detail ?? route)
          : (entry.item.noBedReady ? [entry.item.note, route] : [route, entry.item.note]).filter(Boolean).join(" · ")
      }
      note={
        entry.raised === undefined && !wait && ended === undefined && !entry.snooze ? NO_TIME_LISTED_LAST : undefined
      }
      action={entry.item.noBedReady && !entry.snooze ? null : <RowAction entry={entry} handlers={handlers} />}
      age={
        wait ? (
          <Units>{[wait.age, wait.note].filter(Boolean).join(" ")}</Units>
        ) : age !== undefined ? (
          <Units>{age}</Units>
        ) : ended !== undefined ? (
          typedTimeLine(ended, now, dayZero)
        ) : (
          ""
        )
      }
      owner={entry.mine || entry.owned ? "You" : ownerShort(entry.owner, false)}
    />
  );
}
