import Link from "next/link";
import { useId, useState } from "react";

import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { FormalName, ShowMoreRow, StatusGlyph, foldHidden, foldLimit } from "@/components/wf";

import type { LegalClockFace } from "../ward-legal-time-as-typed";
import type { WatchReason, WatchRow } from "./needs-watching";
import styles from "./needs-watching-card.module.css";

/** Rows shown before "Show more"; paper always lists everyone. */
const WATCH_ROWS = 8;

function Reason({ reason, face }: { reason: WatchReason; face: LegalClockFace }) {
  const detail = reason.detail(face);
  return (
    <span className={styles.reason}>
      <span className={styles.words}>
        {reason.tone === "neutral" ? null : <StatusGlyph tone={reason.tone} size={9} />}
        {reason.words}
      </span>
      {detail ? <span className={styles.detail}>{detail}</span> : null}
    </span>
  );
}

/**
 * "Needs watching" (clinical sitting 26 Dec 2026, Q7): the first group on Handover. One row a person,
 * with every reason they are on it. The list is `needsWatching`, which the print and the copy read too.
 */
export function NeedsWatchingCard({
  rows,
  layout,
  face = "screen",
  printing = false,
  onPick,
}: {
  rows: readonly WatchRow[];
  layout: "desktop" | "phone";
  face?: LegalClockFace;
  /** Paper never folds. */
  printing?: boolean;
  /** Opens the journey, for a person with no patient record to open. */
  onPick: (movementId: string) => void;
}) {
  const baseId = useId();
  const [showAll, setShowAll] = useState(false);
  if (rows.length === 0) return null;
  const hidden = printing ? 0 : foldHidden(rows.length, WATCH_ROWS);
  const shown = showAll || hidden === 0 ? rows : rows.slice(0, foldLimit(rows.length, WATCH_ROWS));
  return (
    <section
      className={styles.panel}
      data-layout={layout}
      aria-labelledby={`${baseId}-heading`}
      data-testid="ward-handover-needs-watching"
    >
      <h2 id={`${baseId}-heading`} className={styles.heading}>
        Needs watching <span className={styles.count}>{rows.length}</span>
      </h2>
      <ul className={styles.list} id={`${baseId}-list`}>
        {shown.map((row) => {
          const body = (
            <>
              <span className={styles.who}>
                <span className={styles.name}>
                  <FormalName name={row.name} />
                </span>
                <span className={styles.place}>{[row.umrn, row.place].filter(Boolean).join(" · ")}</span>
              </span>
              <span className={styles.reasons}>
                {row.reasons.map((reason) => (
                  <Reason key={reason.words} reason={reason} face={face} />
                ))}
              </span>
            </>
          );
          const { patientId, movementId } = row;
          return (
            <li key={row.key} data-testid="ward-handover-watch-row">
              {patientId ? (
                <Link href={patientHref(patientId)} className={styles.row}>
                  {body}
                </Link>
              ) : movementId ? (
                <button type="button" data-print-show="" className={styles.row} onClick={() => onPick(movementId)}>
                  {body}
                </button>
              ) : (
                <div className={styles.row}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {hidden > 0 ? (
        <ShowMoreRow onClick={() => setShowAll((all) => !all)} expanded={showAll} controls={`${baseId}-list`}>
          {showAll ? "Show fewer" : `Show ${hidden} more`}
        </ShowMoreRow>
      ) : null}
    </section>
  );
}
