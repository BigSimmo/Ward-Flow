"use client";

import type { ReactNode } from "react";
import { Link2 } from "lucide-react";

import type { QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import type { LinkedQueueItem } from "@/components/ward-management/ward-alert-linked-groups";
import styles from "./ward-alert-linked-group.module.css";

/**
 * Closing-the-loop (package E): one grouped item for alerts that name the same record. See
 * `alert-linked-groups.ts` for the grouping rules.
 *
 * Psychology audit P25 (D-373): the item draws ONE row, the alert in the worse state, with its one
 * button. Each other alert is a quiet "Also" line under it that opens that alert, so every alert
 * stays reachable. Section counts still count every alert, so the folded alerts say "+N more on this record".
 * V1-11: they fold behind that one chip, which opens in place.
 */
export function LinkedAlertItem({
  item,
  sectionLabels,
  listClassName,
  renderEntry,
  onOpen,
}: {
  item: Extract<LinkedQueueItem<QueueEntry>, { kind: "linked" }>;
  /** Section names in screen order, to say where an alert from another section is counted. */
  sectionLabels: readonly string[];
  listClassName: string;
  renderEntry: (entry: QueueEntry) => ReactNode;
  onOpen: (entry: QueueEntry) => void;
}) {
  // The worse state leads: a red alert, then an act-now one, else the first recorded. No score.
  const lead =
    item.entries.find((entry) => entry.item.tone === "danger") ??
    item.entries.find((entry) => entry.group === "act") ??
    item.entries[0]!;
  const others = item.entries.filter((entry) => entry !== lead);
  const elsewhere = [...new Set(item.sections.filter((section) => section !== item.sections[0]))]
    .map((section) => sectionLabels[section])
    .filter((label): label is string => label !== undefined);
  return (
    <li className={styles.item} data-linked-record={item.key} data-testid="ward-alerts-linked">
      <ul className={listClassName} aria-label={`Alerts for ${lead.subject.displayName}`}>
        {renderEntry(lead)}
      </ul>
      {/* V1-11 (13 Dec 2026): one "+N more" chip under the row that opens in place; the other alerts
          and the counting note sit inside it, so the row keeps the list's rhythm and never orphans a line. */}
      <details className={styles.more}>
        <summary className={styles.chip}>
          <span className={styles.chipFace}>
            <Link2 size={14} aria-hidden="true" className={styles.icon} />
            <span>+{others.length} more on this record</span>
          </span>
        </summary>
        <p className={styles.head} data-testid="ward-alerts-linked-also">
          {others.map((entry) => (
            <button
              key={entry.item.id}
              type="button"
              className={styles.alsoOpen}
              aria-label={`Open ${entry.item.title} for ${entry.subject.displayName}`}
              onClick={() => onOpen(entry)}
            >
              {entry.item.title}
            </button>
          ))}
          {elsewhere.length > 0 ? (
            <span className={styles.quiet}>Also counted under {elsewhere.join(" and ")}</span>
          ) : null}
        </p>
      </details>
    </li>
  );
}
