"use client";

/**
 * TR1 (3 Nov 2026): a delivered job in History opens its movement record, so the officer can check
 * what was handed over without searching for it.
 */
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { StatusGlyph } from "@/components/wf";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { movementHref } from "@/components/ward-management/shell/ward-facade";

import styles from "./officer.module.css";
import own from "./officer-history-row.module.css";

/** N-19: the day "Arrived today" counts, in the words the other 7 am figures use. */
export const ARRIVED_TODAY_NOTE = "Arrived since 7:00 am.";

export function OfficerDeliveredRow(props: {
  movementId: string;
  time: string;
  name: string;
  umrn: string | undefined;
  destination: string;
  provider: string;
}) {
  const { movementId, time, name, umrn, destination, provider } = props;
  // FE-42: a link only for a desk that can open the movement page.
  const canOpen = useCanOpenHref()(movementHref(movementId));
  const words = (
    <span>
      <span className={styles.mono}>{time}</span> <strong>{name}</strong>{" "}
      {umrn ? <span className={styles.mono}>{umrn}</span> : null} · {destination}{" "}
      <span className={styles.muted}>({provider})</span>
    </span>
  );
  return (
    <li className={`${styles.plainItem} ${own.row}`}>
      <StatusGlyph tone="success" size={9} />
      {canOpen ? (
        <Link
          className={own.historyLink}
          href={movementHref(movementId)}
          data-testid={`ward-officer-history-${movementId}`}
        >
          {words}
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : (
        words
      )}
    </li>
  );
}

/**
 * U16 (friction review, 30 Nov 2026): the officer's own desk is sent only jobs still on the road
 * (`scopeWorkspace`, Josh's yes of 15 Oct 2026: a collection, never the rest of the journey), so its
 * Arrived today list is always empty. It said "Nothing delivered yet today" while the full-access
 * view listed 6. The officer's desk now says why the list is empty; the access rule is unchanged.
 */
export function deliveredEmptyWords(officerDesk: boolean): { title: string; meta?: string } {
  return officerDesk
    ? { title: "Arrived jobs leave this desk.", meta: "A job drops off your list once it arrives at the ward." }
    : { title: "Nothing delivered since 7:00 am." };
}
