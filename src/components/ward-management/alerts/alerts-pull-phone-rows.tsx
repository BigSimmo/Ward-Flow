"use client";

// Visual review (5 Nov 2026): on a phone, Alerts' "Accepted, bed not pulled" rows use the same row
// layout as every other act-now alert, with Pull the bed as their one action under the lines. The desk
// keeps Home's shared rows (`AcceptedPullRows`); the sheet stays with `useAcceptedPull`.

import { originPlace } from "@/components/ward-management/origin-place";
import type { AcceptedAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { withSendingTeam } from "@/components/ward-management/referrals/referral-sending-team";
import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useWardReadyWords } from "@/components/ward-management/use-shared-ready";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { Button, ShowMoreRow, StatusGlyph, buttonClass } from "@/components/wf";
import Link from "next/link";
import { useId, useState } from "react";

import { AcceptedHead, acceptedPullShown, splitByBedReady } from "@/components/ward-management/accepted-pull-group";
import { ACCEPTED_PULL_TONE } from "@/components/ward-management/accepted-pull-tone";

import { mergedAccepted, type AcceptedExtraRow } from "@/components/ward-management/coordinator/accepted-pull-rows";
import { referralBoardHref } from "@/components/ward-management/shell/ward-record-address";
import {
  ACCEPTED_NO_BED_TITLE,
  ACCEPTED_PULL_TITLE,
  NO_BED_READY_YET,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { minutesText } from "./alerts-model";
import { AlertPhoneRowLayout } from "./alerts-queue";
import styles from "./alerts.module.css";

/** When the ward accepted: the accepted arm's recorded decision time, when there is one. */
function acceptedAt({ referral, unitId }: AcceptedAwaitingPull): Instant | undefined {
  return referral.destinations.find(
    (arm) =>
      arm.state === "accepted" &&
      arm.destination.kind === "psychiatric_ward" &&
      (arm.acceptedUnitId ?? arm.destination.unitId) === unitId,
  )?.decidedAt;
}

type PhoneRowsProps = {
  toPull: readonly AcceptedAwaitingPull[];
  /** Clinical sitting 26 Dec 2026, Q16: people a ward accepted on Ask wards, in the same list. */
  extra?: readonly AcceptedExtraRow[];
  now: Instant;
  testId: string;
  pulling: AcceptedAwaitingPull | undefined;
  setPulling: (entry: AcceptedAwaitingPull) => void;
};

/** D-809: the people with a bed to pull, then those waiting on a ward with none ready. */
export function AlertPullPhoneRows({ toPull, extra = [], testId, ...rest }: PhoneRowsProps) {
  const referrals = splitByBedReady(toPull);
  const agreed = splitByBedReady(extra);
  return (
    <>
      {referrals.jobs.length + agreed.jobs.length > 0 ? (
        <AcceptedPhoneGroup
          {...rest}
          toPull={referrals.jobs}
          extra={agreed.jobs}
          testId={testId}
          title={ACCEPTED_PULL_TITLE}
        />
      ) : null}
      {referrals.waiting.length + agreed.waiting.length > 0 ? (
        <AcceptedPhoneGroup
          {...rest}
          toPull={referrals.waiting}
          extra={agreed.waiting}
          testId={`${testId}-no-bed`}
          title={ACCEPTED_NO_BED_TITLE}
        />
      ) : null}
    </>
  );
}

function AcceptedPhoneGroup({
  title,
  toPull,
  extra = [],
  now,
  testId,
  pulling,
  setPulling,
}: PhoneRowsProps & { title: string }) {
  const patientOf = usePatientOf();
  const nameFor = usePatientNameDisplay();
  const readyWords = useWardReadyWords();
  const headId = useId();
  // DA-050: five rows then "Show all N", as on Home and the desk.
  const [all, setAll] = useState(false);
  const merged = mergedAccepted(toPull, extra);
  const folds = acceptedPullShown(merged, false).length < merged.length;
  // Second visual review (13 Dec 2026): one "Accepted, bed not pulled" header carries the tag and the
  // count once, as on the desk and on Home; the rows below leave the tag out.
  return (
    <div role="group" aria-labelledby={headId} data-testid={`${testId}-group`}>
      <AcceptedHead id={headId} title={title} count={merged.length} phone />
      <ul className={styles.phoneRows} data-testid={testId} id={`${headId}-rows`}>
        {acceptedPullShown(merged, all).map((row) => {
          if ("node" in row) return row.node;
          const { entry } = row;
          const { referral } = entry;
          const who = patientOf(referral);
          const name = nameFor(who.formalName, who.umrn);
          const decidedAt = acceptedAt(entry);
          // Mechanism review Q1: no journey can start from this referral, so the action is the ward link.
          const holdHref = entry.startsJourney ? undefined : `${unitHref(entry.unitId)}?tab=board`;
          // D-809: no bed ready on that ward, so the name opens the referral and the row offers no pull.
          const openHref = entry.noBedReady ? referralBoardHref(referral.id) : holdHref;
          const openLabel = entry.noBedReady
            ? `Open referral for ${name}`
            : `${holdHref ? "Open ward to pull" : "Pull the bed"} for ${name} at ${entry.unitName}`;
          // FS-7: the place in words, as Home says it.
          const from = withSendingTeam(`from ${originPlace(referral)}`, referral);
          return (
            <AlertPhoneRowLayout
              key={referral.id}
              data={{
                "data-referral-id": referral.id,
                "data-pull-unit-id": entry.unitId,
                "data-selected": pulling?.referral.id === referral.id ? "true" : undefined,
              }}
              // D-437 (MIND-10): a routine accepted row is neutral, as on Home.
              glyph={<StatusGlyph tone={ACCEPTED_PULL_TONE} />}
              open={
                openHref ? (
                  <Link href={openHref} className={styles.rowOpen} aria-label={`${openLabel}: ${title}`}>
                    <span className={styles.rowOpenText}>{name}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={styles.rowOpen}
                    aria-current={pulling?.referral.id === referral.id ? "true" : undefined}
                    aria-label={`${openLabel}: ${title}`}
                    onClick={() => setPulling(entry)}
                  >
                    <span className={styles.rowOpenText}>{name}</span>
                  </button>
                )
              }
              // Gate r10 F8: name first, as every other alert row; the tag is in the group header above.
              who={who.umrn ? <span className={styles.umrn}>{who.umrn}</span> : undefined}
              line={[`${entry.unitName} accepted`, entry.noBedReady ? NO_BED_READY_YET : readyWords(entry.unitId), from]
                .filter(Boolean)
                .join(" · ")}
              action={
                entry.noBedReady ? null : holdHref ? (
                  <Link
                    href={holdHref}
                    className={`${buttonClass({ variant: "sec", size: "sm" })} ${styles.btn}`}
                    title={`Open ${entry.unitName} bed board`}
                    data-placement-action
                    aria-label={openLabel}
                  >
                    {/* REG-272: a link that opens the ward's board says so; the button pulls here. */}
                    Open ward to pull
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    // P22: never past a limit, so never the filled button (as the desk's rows).
                    variant="sec"
                    className={styles.btn}
                    data-placement-action
                    aria-label={openLabel}
                    onClick={() => setPulling(entry)}
                  >
                    Pull the bed
                  </Button>
                )
              }
              age={decidedAt === undefined ? "" : `${minutesText(Math.max(0, now - decidedAt))} since accepted`}
            />
          );
        })}
      </ul>
      {folds ? (
        <ShowMoreRow
          expanded={all}
          controls={`${headId}-rows`}
          total={merged.length}
          onClick={() => setAll((open) => !open)}
        />
      ) : null}
    </div>
  );
}
