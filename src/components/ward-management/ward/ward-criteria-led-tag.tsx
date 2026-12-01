import type { CriteriaLedChip } from "@/components/ward-management/ward-discharge-criteria";
import { StatusGlyph, cx } from "@/components/wf";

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
