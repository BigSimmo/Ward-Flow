"use client";

import { useContext, useId, type ComponentProps, type ReactNode } from "react";

import { HistoryFoldContext } from "./folded-history-context";

import { ReferralHistoryAndCorrections } from "./referral-history-corrections";

import ph from "./referral-match-phone.module.css";
import styles from "./referral-page.module.css";

/**
 * The decision pane's other show-more controls ("Submitted documentation", "Referrer cancelled?")
 * are native disclosures from today's files. Wrapped in this, their summary row is drawn as the
 * same chevron row as Written history (Josh, 30 October 2026: one disclosure style in the pane).
 * `display: contents`, so the wrapper adds no box and the layout around them is unchanged.
 */
export function Disclosure({ children }: { children: ReactNode }) {
  if (children === null || children === undefined || children === false) return null;
  return <div className={styles.disclosure}>{children}</div>;
}

/**
 * Written history and Corrections behind one button, drawn exactly where the panel opens, so the
 * button and what it reveals sit together. The Timeline tab still shows them in full.
 */
export function FoldedHistory(props: ComponentProps<typeof ReferralHistoryAndCorrections>) {
  const fold = useContext(HistoryFoldContext);
  const panelId = useId();
  if (fold === null) return <ReferralHistoryAndCorrections {...props} />;
  return (
    <>
      <button
        type="button"
        className={styles.disclosureRow}
        aria-expanded={fold.open}
        aria-controls={fold.open ? panelId : undefined}
        aria-label={`${fold.open ? "Hide" : "Show"} written history and corrections`}
        onClick={fold.onToggle}
      >
        Written history and corrections
      </button>
      {fold.open ? (
        <div id={panelId}>
          <ReferralHistoryAndCorrections {...props} />
        </div>
      ) : null}
    </>
  );
}

/**
 * Psychology audit P16 (30 Nov 2026, D-373): the rare actions under the decision (Flag turnaround
 * priority, Record referrer cancellation) sit in one closed group with their count, so Ask wards
 * stands alone on first view. Every control stays and works as before. Nothing is drawn for none.
 */
export function ReviewAndCorrections({ count, children }: { count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <Disclosure>
      <details data-testid="ward-referral-match-review-group">
        <summary>
          <span>
            Review and corrections <span className={ph.k}>{count}</span>
          </span>
        </summary>
        {children}
      </details>
    </Disclosure>
  );
}
