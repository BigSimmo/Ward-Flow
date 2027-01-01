"use client";

import Link from "next/link";

import { buttonClass, StatusGlyph, TierTile } from "@/components/wf";
import { ORIGIN_NOT_RECORDED } from "@/components/ward-management/ward-model";

import { referralBoardHref } from "../ed/ed-bed-search-step";
import { askingForShort, waitWords } from "../referrals/referral-board-parts";
import { useReplyRules } from "@/components/ward-management/use-ward-reply-rules";
import { askedWardsDeclinedLine } from "../referral-asked-words";
import type { Instant } from "../ward-clock";
import type { Referral } from "../ward-model";
import styles from "./bed-meeting-agenda.module.css";

/** One referral awaiting a decision on the bed meeting's agenda, with its way to the board. */
export function AgendaReferralRow({ referral, now, name }: { referral: Referral; now: Instant; name: string }) {
  const { waited, due, overdue } = waitWords(referral, now, useReplyRules());
  return (
    <li className={styles.agendaRow}>
      <div className={styles.row}>
        <div className={styles.rowText}>
          <span className={styles.name}>
            <TierTile tier={referral.urgency} />
            {overdue ? <StatusGlyph tone="danger" size={8} /> : null}
            {name}
            {overdue ? <span className={styles.urgency}>Overdue</span> : null}
          </span>
          <span className={styles.detail}>
            {waited} · {due} · {referral.originSiteCode ?? ORIGIN_NOT_RECORDED} ·{" "}
            {askedWardsDeclinedLine(referral) ?? askingForShort(referral)}
          </span>
        </div>
        <Link
          href={referralBoardHref(referral.id)}
          className={`${buttonClass({ variant: "ghost", size: "sm" })} ${styles.addAction} ${styles.addActionLink}`}
          aria-label={`Decide the referral for ${name}`}
        >
          Decide
        </Link>
      </div>
    </li>
  );
}
