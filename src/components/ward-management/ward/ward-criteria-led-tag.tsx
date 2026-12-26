import type { CriteriaLedChip } from "@/components/ward-management/ward-discharge-criteria";
import { StatusGlyph, cx } from "@/components/wf";

import { DATE_MOVED } from "./ward-bed-tone";
import styles from "./ward-criteria-led-tag.module.css";

/**
 * D-64: the small criteria led discharge tag on a Bed board cell and a Home bed tile, shown beside
 * whatever else the tile says. The word carries the meaning and the glyph only colours it. The
 * tile's own accessible name already reads the full phrase, so the tag is hidden from screen readers.
 */
export function CriteriaLedTag({
  chip,
  short = false,
  title,
  bare = false,
  className,
}: {
  chip: CriteriaLedChip;
  /** The Bed board cell has room for the short form only. */
  short?: boolean;
  /** Hover text, for a tag that may end in "…" on a narrow tile. */
  title?: string;
  /** Item C (30 Nov 2026 mock-up): beside a ward tile's status glyph a ready tag reads "CLD" with its
      tick, the count kept in its title, so the whole tag shows on the narrowest tile. */
  bare?: boolean;
  className?: string;
}) {
  return (
    <span className={cx(styles.tag, className)} aria-hidden="true" title={title} data-testid="ward-criteria-led-tag">
      <StatusGlyph tone={chip.tone} size={8} />
      <span className={styles.text}>{bare ? chip.short.split(" ")[0] : short ? chip.short : chip.label}</span>
    </span>
  );
}

/**
 * R2-3-18 (D-703): the bed's "Date moved" mark (`eddMovedBadge`), short on a tile with its count in the
 * title. Hidden from screen readers: the tile's own name reads the whole badge.
 */
export function DateMovedTag({ badge, className }: { badge: string; className?: string }) {
  return (
    <span className={cx(styles.tag, className)} aria-hidden="true" title={badge} data-testid="ward-date-moved-tag">
      <span className={styles.text}>{DATE_MOVED}</span>
    </span>
  );
}
