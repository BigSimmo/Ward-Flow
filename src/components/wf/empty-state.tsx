"use client";

import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";
import { cx } from "./cx";
import { Icon } from "./icon";
import styles from "./feed.module.css";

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
  "use no memo";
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
