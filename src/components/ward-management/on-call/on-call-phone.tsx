"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Copy, Mail, Search } from "lucide-react";
import { Button, Icon, RadioGroup, SrOnly, StatusGlyph, cx, type DrawerPagerProps } from "@/components/wf";
import { usePrinting } from "@/components/ward-management/use-printing";
import {
  SERVICE_META,
  availability,
  groupRows,
  hhmm,
  isAnswering,
  keyLineLabel,
  notConfirmedText,
  type DirectoryService,
  numberAt,
  type CoverDays,
  type DirectoryEntry,
  type DirectoryTab,
} from "./on-call-directory";
import { ContactDrawer, ServiceAnswering, ServiceTag, isWardRow, type ContactActions } from "./on-call-parts";

import styles from "./on-call.module.css";

/**
 * Phone: its own layout, designed at 390 by 844 (owner, 9 October 2026: phone is never a trimmed
 * desktop). The job on the move is to find the right line and reach it, so the hero holds one focal
 * bed flow card, the directory is an inset grouped list with a Copy button on every row, and the
 * contact card rises as a bottom sheet with large action tiles.
 */

const FOCAL = [
  ["sw-bfc", "State"],
  ["nmhs-bfc", "NMHS"],
  ["emhs-bfc", "EMHS"],
  ["smhs-bfc", "SMHS"],
  ["cahs-bfc", "CAHS"],
  ["wachs-bfc", "WACHS"],
] as const;

function Until({ entry, minute, days }: { entry: DirectoryEntry; minute: number; days?: CoverDays }) {
  const now = availability(entry, minute, days);
  if (now.kind === "on")
    return now.allDay ? (
      <span className={styles.phoneUntil}>
        <StatusGlyph tone="success" size={9} />
        24 hours
      </span>
    ) : (
      <span className={cx(styles.phoneUntil, now.soon && styles.untilSoon)}>
        <StatusGlyph tone={now.soon ? "warning" : "success"} size={9} />
        Until <b className={styles.mono}>{hhmm(now.until)}</b>
      </span>
    );
  if (now.kind === "off")
    return (
      <span className={cx(styles.phoneUntil, styles.untilOff)}>
        <StatusGlyph tone="neutral" size={9} />
        Opens <b className={styles.mono}>{hhmm(now.opens)}</b>
      </span>
    );
  if (now.kind === "unconfirmed")
    return (
      <span className={cx(styles.phoneUntil, styles.untilOff)}>
        <StatusGlyph tone="neutral" size={9} />
        {notConfirmedText(now.day)}
      </span>
    );
  return null;
}

function CallButton({ entry, actions, onHero }: { entry: DirectoryEntry; actions: ContactActions; onHero?: boolean }) {
  const number = numberAt(entry, actions.minute, actions.days);
  // Copy only, never a link that rings (D-189).
  if (number)
    return (
      <Button
        variant="sec"
        className={styles.phoneCopy}
        aria-label={`Copy number for ${entry.name}${entry.siteCode ? `, ${entry.siteCode}` : ""}`}
        onClick={() => actions.onCopy(number, "Number copied")}
      >
        Copy
      </Button>
    );
  if (entry.email)
    return (
      <button
        type="button"
        className={cx(styles.phoneCall, onHero && styles.phoneCallHero)}
        aria-label={`Copy email for ${entry.name}`}
        onClick={(event) => {
          event.stopPropagation();
          actions.onCopy(entry.email!, "Email copied");
        }}
      >
        <Icon icon={Mail} size={20} />
      </button>
    );
  return <span />;
}

/** The hero's focal card: one service's bed flow line, its number large, and the crisis line under it. */
export function PhoneFocal({
  entries,
  actions,
  onOpen,
}: {
  entries: readonly DirectoryEntry[];
  actions: ContactActions;
  onOpen: (id: string) => void;
}) {
  const [focalId, setFocalId] = useState<string>("sw-bfc");
  // Offer only the bed flow lines this list holds (a site manager's may lack some; PR #1470 review).
  const choices = FOCAL.filter(([id]) => entries.some((item) => item.id === id));
  // No bed flow line for this viewer (an officer's transport-only list): no bed flow card.
  const entry = entries.find((item) => item.id === focalId) ?? entries.find((item) => item.id === choices[0]?.[0]);
  if (entry === undefined) return null;
  const crisis = entries.find((item) => item.id === "sw-mherl");
  const now = availability(entry, actions.minute, actions.days);
  const number = numberAt(entry, actions.minute, actions.days);
  const then =
    now.kind === "on" && !now.allDay
      ? now.then
        ? `then ${now.then.label.toLowerCase()}`
        : now.thenNotConfirmed
          ? `then ${notConfirmedText(now.thenNotConfirmed).toLowerCase()}`
          : "then closed"
      : now.kind === "off"
        ? "closed now"
        : "";
  return (
    <div className={styles.focalWrap} id="ward-reach-bed" tabIndex={-1}>
      <div className={styles.focal}>
        <RadioGroup className={styles.focalSeg} aria-label="Bed flow for">
          {choices.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={entry.id === id} onClick={() => setFocalId(id)}>
              {label}
            </button>
          ))}
        </RadioGroup>
        <span className={styles.focalLabel}>{keyLineLabel(entry)}</span>
        <span className={styles.focalNumber}>{number ?? "Not recorded"}</span>
        <span className={styles.focalUntil}>
          <Until entry={entry} minute={actions.minute} days={actions.days} />
          <span>{then}</span>
        </span>
        <div className={styles.focalActions}>
          {number ? (
            <Button
              variant="onHero"
              icon={Copy}
              iconOnly
              aria-label="Copy number"
              onClick={() => actions.onCopy(number, "Number copied")}
            />
          ) : null}
          <Button variant="onHero" onClick={() => onOpen(entry.id)}>
            Details
          </Button>
        </div>
      </div>
      {crisis ? (
        <div className={styles.focalMini}>
          <button type="button" className={styles.focalMiniOpen} onClick={() => onOpen(crisis.id)}>
            <b>MHERL crisis line</b>
            <span className={styles.spacer} />
            <span className={styles.mono}>{numberAt(crisis, actions.minute, actions.days) ?? "Not recorded"}</span>
          </button>
          {numberAt(crisis, actions.minute, actions.days) ? (
            // Live walk 16 Nov 2026: the crisis key line copies in one tap, as the bed flow line does.
            <button
              type="button"
              className={cx(styles.phoneCall, styles.phoneCallHero)}
              aria-label="Copy MHERL crisis line number"
              onClick={() => actions.onCopy(numberAt(crisis, actions.minute, actions.days)!, "Number copied")}
            >
              <Icon icon={Copy} size={20} />
            </button>
          ) : (
            <CallButton entry={crisis} actions={actions} onHero />
          )}
        </div>
      ) : null}
    </div>
  );
}

function PhoneRow({
  entry,
  actions,
  byRole,
  highlighted,
  dimmed = false,
  onOpen,
}: {
  entry: DirectoryEntry;
  actions: ContactActions;
  byRole: boolean;
  highlighted: boolean;
  dimmed?: boolean;
  onOpen: (id: string) => void;
}) {
  const now = availability(entry, actions.minute, actions.days);
  const number = numberAt(entry, actions.minute, actions.days);
  const line = now.kind === "on" ? now.line : now.kind === "none" ? entry.lines[0] : now.next;
  const name = byRole && entry.siteCode && !isWardRow(entry) ? entry.groupTitle : entry.name;
  const sub = isWardRow(entry)
    ? byRole
      ? `${SERVICE_META[entry.service].name} · ${entry.place}`
      : entry.place
    : byRole
      ? SERVICE_META[entry.service].name
      : (line?.label ?? entry.purpose);
  return (
    <li
      className={cx(styles.phoneRow, (now.kind === "off" || now.kind === "unconfirmed") && styles.phoneRowOff)}
      data-highlighted={highlighted || undefined}
      data-dim={dimmed ? "true" : undefined}
    >
      <button type="button" className={styles.phoneRowOpen} onClick={() => onOpen(entry.id)}>
        <span className={styles.phoneRowName}>
          <b>
            {byRole ? <ServiceTag service={entry.service} /> : null}
            {name}
          </b>
          <span className={styles.phoneRowMeta}>
            <Until entry={entry} minute={actions.minute} days={actions.days} />
            {/* Redesign: the place wraps rather than ending in "…" ("St John of God Midland Public …"). */}
            <span className={cx(styles.phoneRowSub, styles.phoneRowSubWrap)}>{sub ? `· ${sub}` : null}</span>
          </span>
        </span>
        <span className={styles.phoneRowEnd}>
          {/* A line with no number says so; only an inbox (no lines at all) reads "Email". */}
          {number ? (
            <span className={styles.number}>{number}</span>
          ) : (
            <span className={styles.cellSub}>{entry.lines.length > 0 ? "Not recorded" : "Email"}</span>
          )}
        </span>
      </button>
      <CallButton entry={entry} actions={actions} />
    </li>
  );
}

/** Inset grouped list. One group opens at a time, and search opens every group with a match. */
export function PhoneDirectory({
  entries,
  rows,
  tab,
  groupBy,
  firstService,
  actions,
  isHighlighted,
  dimming = false,
  queryActive,
  hitCount,
  otherHits,
  onClearQuery,
  onOpen,
}: {
  entries: readonly DirectoryEntry[];
  rows: readonly DirectoryEntry[];
  tab: DirectoryTab;
  groupBy: "place" | "role";
  firstService?: DirectoryService;
  actions: ContactActions;
  isHighlighted: (entry: DirectoryEntry) => boolean;
  dimming?: boolean;
  queryActive: boolean;
  hitCount: number;
  otherHits: readonly { section: string; label: string; count: number; onShow: () => void }[];
  onClearQuery: () => void;
  onOpen: (id: string) => void;
}) {
  // The open group belongs to one tab and grouping; switching either opens that view's first group.
  const scope = `${tab}:${groupBy}`;
  const [opened, setOpened] = useState<{ scope: string; key: string } | null>(null);
  const blocks = groupRows(entries, rows, tab, groupBy, firstService);
  const firstKey = blocks[0]?.groups[0]?.key;
  const openKey = opened?.scope === scope ? opened.key : firstKey;
  const byRole = (tab === "hospitals" && groupBy === "role") || tab === "mine";
  // Paper never folds: every group prints with its rows.
  const printing = usePrinting();
  return (
    <div className={styles.phoneList} id="ward-reach-switchboard" tabIndex={-1}>
      {queryActive ? (
        <div className={styles.phoneHits}>
          <Icon icon={Search} size={14} />
          <span>
            <span className={styles.mono}>{hitCount}</span> highlighted below
          </span>
          <span className={styles.spacer} />
          {otherHits.map((item) => (
            <Button key={item.section} variant="ghost" size="sm" onClick={item.onShow}>
              {item.count} in {item.label}
            </Button>
          ))}
          <Button variant="ghost" size="sm" onClick={onClearQuery}>
            Clear
          </Button>
        </div>
      ) : null}
      {rows.length ? null : <p className={styles.phoneEmpty}>Star any line to keep it here.</p>}
      {blocks.map((block) => (
        <div key={block.service ?? "all"} className={styles.phoneBlock}>
          {block.service ? (
            <div className={styles.phoneServiceHead}>
              <ServiceTag service={block.service} label={SERVICE_META[block.service].name} strong />
              <span className={styles.spacer} />
              <ServiceAnswering
                short
                answering={block.groups.reduce(
                  (total, group) =>
                    total + group.rows.filter((entry) => isAnswering(entry, actions.minute, actions.days)).length,
                  0,
                )}
                total={block.groups.reduce((total, group) => total + group.rows.length, 0)}
              />
            </div>
          ) : null}
          <div className={styles.phoneBlockList}>
            {block.groups.map((group) => {
              const open =
                printing || tab === "mine" || openKey === group.key || (queryActive && group.rows.some(isHighlighted));
              const on = group.rows.filter((entry) => isAnswering(entry, actions.minute, actions.days)).length;
              return (
                <section key={group.key} className={styles.phoneGroup}>
                  {tab !== "mine" ? (
                    <button
                      type="button"
                      className={styles.phoneGroupHead}
                      aria-expanded={open}
                      onClick={() => setOpened({ scope, key: open ? "" : group.key })}
                    >
                      {group.code ? <span className={styles.code}>{group.code}</span> : null}
                      <b>{group.title}</b>
                      <span className={styles.spacer} />
                      {/* The count never truncates; the hospital name does (device audit 11 Oct 2026). */}
                      <span className={cx(styles.cellSub, styles.mono, styles.phoneGroupCount)}>
                        {on} of {group.rows.length}
                        <SrOnly> answering</SrOnly>
                      </span>
                      <Icon icon={ChevronDown} size={16} className={cx(styles.chevron, !open && styles.chevronShut)} />
                    </button>
                  ) : null}
                  {open ? (
                    <ul className={styles.phoneRows}>
                      {group.rows.map((entry) => (
                        <PhoneRow
                          key={entry.id}
                          entry={entry}
                          actions={actions}
                          byRole={byRole}
                          highlighted={isHighlighted(entry)}
                          dimmed={dimming && !isHighlighted(entry)}
                          onOpen={onOpen}
                        />
                      ))}
                    </ul>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The contact on a phone (OC1): the kit drawer shared with the tablet slide-over (audit four #98),
 * who answers now first with the copy steps in its foot.
 */
export function PhoneSheet({
  entry,
  actions,
  notice,
  pager,
  onClose,
}: {
  entry: DirectoryEntry;
  actions: ContactActions;
  notice: ReactNode;
  pager: DrawerPagerProps;
  onClose: () => void;
}) {
  return (
    <ContactDrawer
      entry={entry}
      actions={actions}
      notice={notice}
      pager={pager}
      onClose={onClose}
      testId="ward-on-call-sheet"
    />
  );
}
