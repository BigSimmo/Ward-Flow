"use client";

// WS-02 (workflow speed audit, 26 Oct 2026): after a ward accepts, the pull was found only through
// Referrals, History and the row. It sits in Act now with its own Pull the bed, on Home and, since
// the Alerts redesign (Q111, Josh 1 Nov 2026), on Alerts too, so the two pages agree.

import alertStyles from "@/components/ward-management/alerts/alerts.module.css";
import type { AcceptedAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { acceptedAskedAt, acceptedDecisionAt, type PulledBed } from "@/components/ward-management/pull-bed-facts";
import { usePullBedStep } from "@/components/ward-management/pull-bed-step";
import { withSendingTeam } from "@/components/ward-management/referrals/referral-sending-team";
import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import { byOldest } from "@/components/ward-management/alerts/alerts-model";
import { referralBoardHref } from "@/components/ward-management/shell/ward-record-address";
import {
  ACCEPTED_NO_BED_TITLE,
  ACCEPTED_PULL_TITLE,
  NO_BED_READY_YET,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { useWardReadyWords } from "@/components/ward-management/use-shared-ready";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { Button, buttonClass } from "@/components/wf";
import Link from "next/link";
import type { ReactNode } from "react";

import { AcceptedPullPhoneRow } from "./accepted-pull-phone-row";
import { ACCEPTED_PULL_TONE } from "@/components/ward-management/accepted-pull-tone";
import { HomeRow } from "./home-rows";
import styles from "./home-list.module.css";
import { originPlace } from "@/components/ward-management/origin-place";
import { PulledBedRow } from "./pulled-bed-row";

/**
 * The Pull the bed sheet's state. The page holds it, not the rows, so the sheet stays open after
 * "Start the journey without the bed": that removes the last row, and the sheet must still show its
 * message and Open the journey link (Alerts #1230 bug). Wave 4 (H5): it also keeps each pulled row
 * for its Undo window (`kept`, `undo`); pass both to `AcceptedPullRows`.
 */
export function useAcceptedPull() {
  return usePullBedStep();
}

/** The ward board is the pull route for referrals that cannot start a journey in one step. */
export function acceptedPullWardBoardHref(entry: AcceptedAwaitingPull) {
  return entry.startsJourney ? undefined : `${unitHref(entry.unitId)}?tab=board`;
}

/** The referral rows and the already-drawn ones in one order, the longest wait first. */
export function mergedAccepted(
  toPull: readonly AcceptedAwaitingPull[],
  extra: readonly AcceptedExtraRow[],
): (AcceptedExtraRow | { key: string; at: Instant | undefined; entry: AcceptedAwaitingPull })[] {
  const rows = [
    ...toPull.map((entry) => ({
      key: entry.referral.id as string,
      at: acceptedDecisionAt(entry) ?? acceptedAskedAt(entry),
      entry,
    })),
    ...extra,
  ];
  return rows.sort((a, b) => byOldest(a, b));
}

/** One already-drawn row that shares this list, with when its wait began. */
export type AcceptedExtraRow = {
  key: string;
  at: Instant | undefined;
  node: ReactNode;
  /** D-809: their ward has no bed ready, so they sit in the waiting list with no job. */
  noBedReady?: boolean;
};

/** The "Accepted, bed not pulled" rows. The page renders the sheet from useAcceptedPull. */
export function AcceptedPullRows({
  toPull,
  now,
  phone,
  testId,
  pulling,
  setPulling,
  kept = [],
  onUndo,
  grouped = false,
  extra = [],
  limit,
}: {
  toPull: readonly AcceptedAwaitingPull[];
  now: Instant;
  phone: boolean;
  testId: string;
  pulling: AcceptedAwaitingPull | undefined;
  setPulling: (entry: AcceptedAwaitingPull) => void;
  /** Wave 4 H5: beds just pulled, kept at the top with their Undo (`useAcceptedPull().kept`). */
  kept?: readonly PulledBed[];
  onUndo?: (pulled: PulledBed) => void;
  /** V1-1 (D-436 item 2): drawn under Home's "Accepted, bed not pulled" header, which carries the tag once. */
  grouped?: boolean;
  /** Clinical sitting 26 Dec 2026, Q16: people a ward accepted on Ask wards, in the one list, longest first. */
  extra?: readonly AcceptedExtraRow[];
  /** How many of the merged rows to draw. */
  limit?: number;
}) {
  const patientOf = usePatientOf();
  const nameFor = usePatientNameDisplay();
  const readyWords = useWardReadyWords();
  return (
    <ul className={phone ? alertStyles.phoneRows : styles.hrows} data-testid={testId}>
      {onUndo
        ? kept.map((pulled) => (
            <PulledBedRow key={`pulled-${pulled.entry.referral.id}`} pulled={pulled} phone={phone} onUndo={onUndo} />
          ))
        : null}
      {mergedAccepted(toPull, extra)
        .slice(0, limit)
        .map((row) => {
          if ("node" in row) return row.node;
          const { entry } = row;
          const { referral } = entry;
          const who = patientOf(referral);
          const name = nameFor(who.formalName, who.umrn);
          const decidedAt = acceptedDecisionAt(entry);
          // P5: with no recorded decision time, the wait still runs from when the ward was asked.
          const askedAt = acceptedAskedAt(entry);
          const waitFrom = decidedAt ?? askedAt;
          const age = waitFrom === undefined ? undefined : splitDuration(Math.max(0, now - waitFrom));
          const ageNote =
            decidedAt !== undefined ? "since accepted" : askedAt !== undefined ? "since asked" : "Time not recorded";
          // Mechanism review Q1 (1 Dec 2026): a referral the engine cannot start a journey from is
          // listed too, and its action is the link to the accepting ward's bed board, where the bed is held.
          const holdHref = acceptedPullWardBoardHref(entry);
          const shared = {
            data: { "data-referral-id": referral.id, "data-pull-unit-id": entry.unitId },
            // D-437 (MIND-10): neutral; no pull limit runs before the pull (`accepted-pull-tone.ts`).
            tone: ACCEPTED_PULL_TONE,
            // P22: no pull-overdue limit exists, so an accepted row is never past its limit: plain surface.
            act: false,
            selected: pulling?.referral.id === referral.id,
            title: entry.noBedReady ? ACCEPTED_NO_BED_TITLE : ACCEPTED_PULL_TITLE,
            openLabel: entry.noBedReady
              ? `Open referral for ${name}`
              : `${holdHref ? "Open ward to pull" : "Pull the bed"} for ${name} at ${entry.unitName}`,
            name,
            umrn: who.umrn,
          };
          // FS-7: the place in words ("from Royal Perth ED"), as the referral rows say it.
          // P22: tint and filled button agree. An accepted row is never past a limit, so its button is the plain one.
          const from = withSendingTeam(`from ${originPlace(referral)}`, referral);
          // D-671: the ward's ready count beside Pull the bed.
          const line = [entry.unitName, entry.noBedReady ? NO_BED_READY_YET : readyWords(entry.unitId), from]
            .filter(Boolean)
            .join(" · ");
          return phone ? (
            <AcceptedPullPhoneRow
              key={referral.id}
              data={shared.data}
              selected={shared.selected}
              name={name}
              umrn={who.umrn}
              // D-14 guard: this file may not read the patient link; the name stays plain text.
              patientId={undefined}
              line={line}
              age={age}
              ageNote={ageNote}
              openLabel={shared.openLabel}
              onPull={() => setPulling(entry)}
              waitingHref={entry.noBedReady ? referralBoardHref(referral.id) : undefined}
              holdHref={holdHref}
              holdTitle={`Open ${entry.unitName} bed board`}
              filled={false}
              tag={!grouped}
            />
          ) : (
            <HomeRow
              key={referral.id}
              {...shared}
              {...(entry.noBedReady
                ? { href: referralBoardHref(referral.id) }
                : holdHref
                  ? { href: holdHref }
                  : { onOpen: () => setPulling(entry) })}
              hideTag={grouped}
              where={line}
              age={age}
              ageNote={ageNote}
              action={
                // D-809: no bed ready on that ward, so there is no job to offer yet.
                entry.noBedReady ? null : holdHref ? (
                  <Link
                    href={holdHref}
                    className={buttonClass({ variant: "sec", size: "sm" })}
                    title={`Open ${entry.unitName} bed board`}
                    aria-label={shared.openLabel}
                    data-placement-action
                  >
                    {/* REG-272: a link that opens the ward's board says so; the button pulls here. */}
                    Open ward to pull
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    variant="sec"
                    data-placement-action
                    aria-label={shared.openLabel}
                    onClick={() => setPulling(entry)}
                  >
                    Pull the bed
                  </Button>
                )
              }
            />
          );
        })}
    </ul>
  );
}
