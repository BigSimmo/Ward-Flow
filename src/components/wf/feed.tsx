"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Check, Inbox, type LucideIcon } from "lucide-react";
import { Button } from "./button";
import { cx } from "./cx";
import { clk } from "./format";
import { Icon } from "./icon";
import { SrOnly } from "./primitives";
import { StatusGlyph, type WfTone } from "./status-glyph";
import styles from "./feed.module.css";

export type TimelineItem = {
  id: string;
  /** Clock time (`Date` or epoch ms, shown as HH:MM) or a preformatted string. */
  at: Date | number | string;
  tone: WfTone;
  text: ReactNode;
  /** Right-aligned meta ("-1", "+1"). */
  meta?: ReactNode;
};

export type TimelineProps = {
  /** Newest first. */
  items: TimelineItem[];
  /**
   * Hold new items back behind an "N new" button so the list never reorders while someone is
   * reading. On by default.
   */
  holdNew?: boolean;
  /** Accessible name for the list. */
  label?: string;
  className?: string;
};

/**
 * Timeline with glyph nodes and mono times. Items that arrive after mount wait behind an
 * "N new" button; "Up to date" shows when nothing is waiting.
 */
export function Timeline({ items, holdNew = true, label = "Recent activity", className }: TimelineProps) {
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(items.map((item) => item.id)));
  const held = holdNew ? items.filter((item) => !seen.has(item.id)) : [];
  const shown = holdNew ? items.filter((item) => seen.has(item.id)) : items;
  return (
    <div className={cx(styles.tlWrap, className)}>
      {holdNew ? (
        held.length > 0 ? (
          <Button
            variant="sec"
            size="sm"
            icon={ChevronDown}
            className={styles.tlNew}
            onClick={() => setSeen(new Set(items.map((item) => item.id)))}
          >
            {held.length} new
          </Button>
        ) : (
          <span className={styles.upToDate}>
            <Icon icon={Check} size={14} />
            Up to date
          </span>
        )
      ) : null}
      <ol className={styles.tl} aria-label={label}>
        {shown.map((item) => (
          <li key={item.id} className={styles.ev}>
            <span className={styles.time}>{typeof item.at === "string" ? item.at : clk(item.at)}</span>
            <span className={styles.node}>
              <StatusGlyph tone={item.tone} size={10} />
            </span>
            <span className={cx(styles.text, "wf-typed")}>{item.text}</span>
            {item.meta != null ? <span className={styles.evMeta}>{item.meta}</span> : <span />}
          </li>
        ))}
      </ol>
    </div>
  );
}

export type AvatarProps = {
  /** Full name, used for the accessible name and to derive initials. */
  name: string;
  initials?: string;
  me?: boolean;
  online?: boolean;
  size?: "md" | "lg";
  /** Set when the name is already written beside the avatar, so it is not read twice. */
  decorative?: boolean;
  className?: string;
};

function initialsOf(name: string): string {
  const parts = name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

/** Round initials avatar. Names go in text too, not initials alone. */
export function Avatar({
  name,
  initials,
  me = false,
  online = false,
  size = "md",
  decorative = false,
  className,
}: AvatarProps) {
  return (
    <span
      className={cx(styles.av, size === "lg" && styles.lg, me && styles.me, className)}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : online ? `${name}, online` : name}
      aria-hidden={decorative || undefined}
      title={name}
    >
      <span aria-hidden="true">{initials ?? initialsOf(name)}</span>
      {online ? <span className={styles.online} aria-hidden="true" /> : null}
    </span>
  );
}

export type EmptyStateProps = {
  /** Short and specific: "No delays waiting on you". */
  title: ReactNode;
  /** Age or scope only: "Checked at 10:42". No filler sentence. */
  meta?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
  /** For a page or test that finds the empty state by id (replaces the old hand-written line's own id). */
  testId?: string;
};

/** Empty state: one line and its age. Never a blank box, never an explanation. */
export function EmptyState({ title, meta, icon = Inbox, action, className, testId }: EmptyStateProps) {
  return (
    <div className={cx(styles.empty, className)} data-testid={testId}>
      <span className={styles.emptyMark} aria-hidden="true">
        <Icon icon={icon} size={16} />
      </span>
      <span className={styles.emptyText}>
        <span className={styles.emptyTitle}>{title}</span>
        {meta ? <span className={styles.emptyMeta}>{meta}</span> : null}
      </span>
      {action}
    </div>
  );
}

export type StatusLineProps = {
  tone?: WfTone;
  /** Bold lead ("Stale", "Offline", "Transport did not load"). */
  title: ReactNode;
  /** Short meta after it ("as at 10:26"). */
  meta?: ReactNode;
  /** Actions: Refresh, Retry, Compare and Keep mine. */
  actions?: ReactNode;
  /** Use `alert` for a load error the user must act on; otherwise it is a polite status. */
  role?: "status" | "alert";
  className?: string;
};

/** One-line state: stale, offline, load error, edit conflict, view only, saving. */
export function StatusLine({ tone, title, meta, actions, role = "status", className }: StatusLineProps) {
  return (
    <div className={cx(styles.line, className)} role={role}>
      {tone ? <StatusGlyph tone={tone} /> : null}
      <span className={styles.lineText}>
        <span className={styles.lineTitle}>{title}</span>
        {meta ? (
          <>
            <SrOnly>, </SrOnly> {meta}
          </>
        ) : null}
      </span>
      {actions ? <span className={styles.lineActions}>{actions}</span> : null}
    </div>
  );
}
