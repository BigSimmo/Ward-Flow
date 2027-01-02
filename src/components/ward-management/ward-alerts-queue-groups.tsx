"use client";

// The Alerts queue's owner menu and same-kind groups (Alerts redesign, approved by Josh 31 Oct 2026).
// Split from `alerts-screen.tsx` for the line cap.
import { ChevronDown, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import { Button, Menu, SrOnly, StatusGlyph, Units, foldHidden, type WfTone } from "@/components/wf";

import { alertKindOf, minutesText, shownAgeFrom, waitStart } from "@/components/ward-management/alerts/alerts-model";
import { EVERY_WARD_DECLINED } from "@/components/ward-management/ed/ed-bed-search-step";
import { leadAlert, type LinkedQueueItem } from "@/components/ward-management/ward-alert-linked-groups";
import { useQueueEntryTone, type QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import { usePrinting } from "@/components/ward-management/use-printing";
import styles from "@/components/ward-management/alerts/alerts-screen-parts.module.css";

/**
 * The owner highlight as one menu instead of a row of chips that ran off the panel. A desk whose
 * alerts have no owner (the transport officer) has nothing to pick, so no menu shows.
 */
export function OwnerMenu({
  owners,
  value,
  onChange,
  labelFor,
  countFor,
}: {
  owners: readonly string[];
  value: string | null;
  onChange: (owner: string | null) => void;
  labelFor: (owner: string) => string;
  countFor: (owner: string) => number;
}) {
  if (owners.length === 0) return null;
  // Alerts overhaul (4 Nov 2026): the kit Menu, not a browser select (Q36), as a chip-sized trigger
  // that sits at the end of the filter row instead of a full-width line of its own.
  return (
    <Menu
      label="Highlight by owner"
      align="end"
      className={styles.ownerMenu}
      items={[
        { id: "any", label: "Any owner", checked: value === null, checkable: "radio", onSelect: () => onChange(null) },
        ...owners.map((owner) => ({
          id: owner,
          label: labelFor(owner),
          meta: String(countFor(owner)),
          checked: value === owner,
          checkable: "radio" as const,
          onSelect: () => onChange(owner),
        })),
      ]}
      trigger={(props) => (
        <Button
          {...props}
          variant={value === null ? "sec" : "tint"}
          size="sm"
          icon={UserRound}
          iconEnd={ChevronDown}
          aria-label={value === null ? "Highlight by owner" : `Highlighting ${labelFor(value)}`}
        >
          {value === null ? "Owner" : labelFor(value)}
        </Button>
      )}
    />
  );
}

type KindGroupItem = {
  kind: "kind";
  key: string;
  title: string;
  /** One alert a member: its own, or the one that leads its record. */
  entries: QueueEntry[];
  /** The members as queued, in the same order as `entries`. */
  members: LinkedQueueItem<QueueEntry>[];
};

/** Same-kind rows grouped when there are at least this many in a row. */
const KIND_GROUP_MIN = 3;

/**
 * Point 17: runs of three or more alerts of one recorded kind in a row ("Transport awaiting
 * departure" five times) become one group row. It groups by the alert's recorded kind only, never
 * by wording, and claims nothing about the people being linked: each alert keeps its own row,
 * action and order inside the group, and section counts still count alerts.
 *
 * R2-22-03 (D-436 item 2): with `foldLinked`, Home also groups a person who has other alerts, by the
 * alert that leads their row. Without it (Alerts) that person's row stands alone.
 */
export function groupSameKind(
  items: readonly LinkedQueueItem<QueueEntry>[],
  { foldLinked = false }: { foldLinked?: boolean } = {},
): (LinkedQueueItem<QueueEntry> | KindGroupItem)[] {
  const out: (LinkedQueueItem<QueueEntry> | KindGroupItem)[] = [];
  let run: { lead: QueueEntry; member: LinkedQueueItem<QueueEntry> }[] = [];
  let runKind: string | undefined;
  const flush = () => {
    if (run.length >= KIND_GROUP_MIN) {
      const { item } = run[0]!.lead;
      out.push({
        kind: "kind",
        key: `kind:${runKind}:${item.id}`,
        title: item.title,
        entries: run.map(({ lead }) => lead),
        members: run.map(({ member }) => member),
      });
    } else {
      out.push(...run.map(({ member }) => member));
    }
    run = [];
    runKind = undefined;
  };
  for (const member of items) {
    const lead = member.kind === "single" ? member.entry : foldLinked ? leadAlert(member.entries) : undefined;
    // Clinical sitting 26 Dec 2026, Q9: each end time row names its person and time, so none is folded.
    const kind = lead && lead.item.formWords === undefined ? alertKindOf(lead.item.id) : undefined;
    if (kind !== runKind) flush();
    if (lead && kind !== undefined) {
      run.push({ lead, member });
      runKind = kind;
    } else {
      out.push(member);
    }
  }
  flush();
  return out;
}

/** How many people with no ward asked show before the list folds (clinical sitting 26 Dec 2026, Q19). */
const UNASKED_SHOWN = 3;

/**
 * Clinical sitting 26 Dec 2026, Q19: people with no ward asked keep their own rows. The three who have
 * waited longest show, then one button shows them all.
 */
function UnaskedRows({ group, renderEntry }: Pick<Parameters<typeof KindGroup>[0], "group" | "renderEntry">) {
  const [open, setOpen] = useState(false);
  const printing = usePrinting();
  const hidden = foldHidden(group.entries.length, UNASKED_SHOWN);
  const declined = group.entries.filter((entry) => entry.item.title === EVERY_WARD_DECLINED).length;
  const which =
    declined === 0
      ? " with no ward asked yet"
      : declined === group.entries.length
        ? " declined by every ward"
        : " still needing a ward";
  const shown = open || printing || hidden === 0 ? group.entries : group.entries.slice(0, UNASKED_SHOWN);
  return (
    <>
      {shown.map(renderEntry)}
      {hidden > 0 ? (
        <li className={styles.foldRow}>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={open}
            data-testid="ward-alerts-show-unasked"
            onClick={() => setOpen((on) => !on)}
          >
            {open ? "Show fewer" : `Show all ${group.entries.length}${which}`}
          </Button>
        </li>
      ) : null}
    </>
  );
}

/** One group row ("Transport awaiting departure · 5 people") that opens to each alert's own row. */
export function KindGroup(props: Parameters<typeof KindGroupRow>[0]) {
  const { group, renderEntry } = props;
  return alertKindOf(group.entries[0]?.item.id ?? "") === "unasked" ? (
    <UnaskedRows group={group} renderEntry={renderEntry} />
  ) : (
    <KindGroupRow {...props} />
  );
}

function KindGroupRow({
  group,
  now,
  listClassName,
  renderEntry,
}: {
  group: KindGroupItem;
  now: Instant;
  listClassName: string;
  renderEntry: (entry: QueueEntry) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // INV-PRINT-025: paper lists every member, as the screen does once "Show each" is pressed.
  const printing = usePrinting();
  // The group row reads like its members: their glyph first, the oldest wait on the right.
  const first = group.entries[0];
  // D-562 item 3: the first member's own colour, so a group of amber Act now rows is amber.
  const tone: WfTone = useQueueEntryTone(first, now);
  // A passed legal form adds no age here: its time reads as typed (D-93).
  const raised = group.entries.flatMap((entry) => {
    const from = shownAgeFrom(entry.item, waitStart(entry.item, entry.raised));
    return from === undefined ? [] : [from];
  });
  const oldest = raised.length > 0 ? Math.min(...raised) : undefined;
  return (
    <li className={styles.kindGroup} data-testid="ward-alerts-kind-group">
      <button type="button" className={styles.kindHead} aria-expanded={open} onClick={() => setOpen((on) => !on)}>
        <span className={styles.kindGlyph}>
          <StatusGlyph tone={tone} />
        </span>
        <span className={styles.kindText}>
          <span className={styles.kindTitle}>
            <b>{group.title}</b>
            <span className={styles.kindCount}>{group.entries.length} people</span>
          </span>
          <span className={styles.kindNames}>
            {group.entries.map((entry) => entry.subject.displayName).join(" · ")}
          </span>
        </span>
        {oldest === undefined ? null : (
          <span className={styles.kindAge}>
            <SrOnly>Oldest open </SrOnly>
            <Units>{minutesText(Math.max(0, now - oldest))}</Units>
          </span>
        )}
        <span className={styles.kindOpen}>
          <span className={styles.kindOpenWord}>{open ? "Hide" : "Show each"}</span>
          <ChevronDown size={14} aria-hidden="true" className={open ? styles.flip : undefined} />
        </span>
      </button>
      {open || printing ? <ul className={listClassName}>{group.entries.map(renderEntry)}</ul> : null}
    </li>
  );
}
