"use client";

import Link from "next/link";

import { StatusGlyph, cx } from "@/components/wf";

import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { formatInstantWithDay, type Instant } from "../ward-clock";
import { ROLE_SCREENS } from "../ward-role-access";
import type { RestrictivePracticeInUse } from "./seclusion-in-use";
import styles from "./seclusion-in-use-line.module.css";

/** Where the open entry is ended: the Forms view, or the seclusion page for a desk with no Forms (Q29). */
function useSeclusionRecordHref(): string | undefined {
  const { role } = useEffectiveWardAccess();
  if (ROLE_SCREENS[role].seclusion === undefined) return undefined;
  return ROLE_SCREENS[role]["legal-forms"] !== undefined
    ? "/bedchart/legal-forms?view=seclusion"
    : "/bedchart/seclusion";
}

/**
 * Clinical sitting 26 Dec 2026, Q8: seclusion or restraint in use, with its typed start and who
 * recorded it, on the bed panel and the patient page. Amber, because red is kept for things due or
 * overdue. It says what is recorded and works nothing out (D-72, D-93).
 */
export function SeclusionInUseLine({
  inUse,
  now,
  card = false,
}: {
  inUse: RestrictivePracticeInUse | undefined;
  now: Instant;
  /** A card of its own (the bed panel) rather than a row inside a card (the patient page). */
  card?: boolean;
}) {
  const href = useSeclusionRecordHref();
  if (!inUse) return null;
  return (
    <div className={cx(styles.line, card && styles.card)} data-testid="seclusion-in-use">
      <StatusGlyph tone="warning" size={9} />
      <p className={styles.words}>
        <strong>{inUse.title}</strong>
        <span className={styles.detail}>
          Started {formatInstantWithDay(inUse.startedAt, now)} · {inUse.recordedBy}
        </span>
      </p>
      {href ? (
        <Link href={href} className={styles.link}>
          Open record
        </Link>
      ) : null}
    </div>
  );
}
