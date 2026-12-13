import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cx } from "./cx";
import styles from "./list-row.module.css";

/**
 * One list-row anatomy (13 Dec 2026 audit, D-436). The right side of a list row: a time column, a
 * status column that is always reserved (so a "Seen" tick on one row never shifts the time on the
 * next), the row's one action and a chevron. Every list uses it, so times and buttons line up.
 *
 * `time` is the figure first ("46 min") and an optional quiet note under it ("since accepted").
 * Pass `status={null}` on every row of a list that has a status column; leave `status` out
 * (`undefined`) only when the list never has one, and the column is not reserved.
 */
export function RowEnd({
  time,
  timeNote,
  status,
  action,
  chevron = true,
  className,
}: {
  time?: ReactNode;
  timeNote?: ReactNode;
  status?: ReactNode;
  action?: ReactNode;
  chevron?: boolean;
  className?: string;
}) {
  const reserveStatus = status !== undefined;
  return (
    <span className={cx(styles.end, className)} data-status={reserveStatus ? undefined : "none"}>
      <span className={styles.time}>
        {time !== undefined && time !== null ? <span>{time}</span> : null}
        {timeNote ? <span data-note="">{timeNote}</span> : null}
      </span>
      {reserveStatus ? <span className={styles.status}>{status}</span> : null}
      <span className={styles.action}>{action}</span>
      <RowChevron show={chevron} />
    </span>
  );
}

/** The row's chevron, quiet ink; hidden on a phone (the whole row is the tap there). */
export function RowChevron({ show = true }: { show?: boolean }) {
  return (
    <span className={styles.chevron} aria-hidden="true">
      {show ? <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" /> : null}
    </span>
  );
}

/**
 * Class names for lists built from native `<table>` markup: `colAction` on the `<col>`, `actionCell`
 * on the wrapper inside the last cell (button then chevron), `needs` for quiet needs text.
 * Getters, so importing this module never reads the CSS module at load time.
 */
export const listRowClasses = {
  get colAction() {
    return styles.colAction;
  },
  get actionCell() {
    return styles.actionCell;
  },
  get needs() {
    return styles.needs;
  },
};
