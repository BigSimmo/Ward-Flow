"use client";

// Clinical sitting 26 Dec 2026, Q16 (F64): "Accepted, bed not pulled" is one neutral list below
// Waiting, longest first, whether the ward accepted a referral or said yes on Ask wards.

import type { ReactNode } from "react";

import { AcceptedPullGroup, acceptedSectionLabel } from "@/components/ward-management/accepted-pull-group";
import {
  AcceptedPullRows,
  type AcceptedExtraRow,
  type useAcceptedPull,
} from "@/components/ward-management/coordinator/accepted-pull-rows";
import type { AcceptedAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import type { Instant } from "@/components/ward-management/ward-clock";

import { waitStart } from "./alerts-model";
import { AlertPullPhoneRows } from "./alerts-pull-phone-rows";
import type { QueueEntry } from "./alerts-queue";
import styles from "./alerts.module.css";

/** Accepted alert rows, ready to sit among the accepted referrals. */
export function acceptedExtraRows(
  entries: readonly QueueEntry[],
  renderEntry: (entry: QueueEntry) => ReactNode,
): AcceptedExtraRow[] {
  return entries.map((entry) => ({
    key: entry.item.id,
    at: waitStart(entry.item, entry.raised),
    noBedReady: entry.item.noBedReady,
    node: renderEntry(entry),
  }));
}

export function AlertsAcceptedSection({
  className,
  toPull,
  entries,
  now,
  phone,
  pull,
  renderEntry,
}: {
  className: string;
  toPull: readonly AcceptedAwaitingPull[];
  entries: readonly QueueEntry[];
  now: Instant;
  phone: boolean;
  pull: ReturnType<typeof useAcceptedPull>;
  renderEntry: (entry: QueueEntry) => ReactNode;
}) {
  const total = toPull.length + entries.length;
  if (total + pull.kept.length === 0) return null;
  const extra = acceptedExtraRows(entries, renderEntry);
  const shared = { now, pulling: pull.pulling, setPulling: pull.setPulling };
  const kept = { kept: pull.kept, onUndo: pull.undo };
  // Only a list with a referral to pull is the pull list: a ward desk with none of its own has none.
  const testId = toPull.length > 0 ? "ward-alerts-accepted-to-pull" : "ward-alerts-accepted-agreed";
  return (
    <section className={className} aria-label={acceptedSectionLabel([...toPull, ...extra])}>
      {total === 0 || phone ? (
        <>
          {/* Wave 4 H5 (ruling item 3): a bed just pulled keeps its row with "Undo pull · until HH:MM". */}
          {pull.kept.length > 0 ? (
            <AcceptedPullRows {...shared} {...kept} toPull={[]} phone={phone} testId="ward-alerts-pulled-kept" />
          ) : null}
          {total > 0 ? <AlertPullPhoneRows {...shared} toPull={toPull} extra={extra} testId={testId} /> : null}
        </>
      ) : (
        <div className={styles.pullGroup}>
          <AcceptedPullGroup {...shared} {...kept} toPull={toPull} extra={extra} phone={false} testId={testId} />
        </div>
      )}
    </section>
  );
}
