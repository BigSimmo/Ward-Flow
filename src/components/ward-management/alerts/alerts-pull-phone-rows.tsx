"use client";

// Visual review (5 Nov 2026): on a phone, Alerts' "Accepted, bed not pulled" rows use the same row
// layout as every other act-now alert, with Pull the bed as their one action under the lines. The desk
// keeps Home's shared rows (`AcceptedPullRows`); the sheet stays with `useAcceptedPull`.

import { originPlace } from "@/components/ward-management/origin-place";
import type { AcceptedAwaitingPull } from "@/components/ward-management/referrals/accepted-ward-referral";
import { withSendingTeam } from "@/components/ward-management/referrals/referral-sending-team";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useWardReadyWords } from "@/components/ward-management/use-shared-ready";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { InfoTip, Badge, Button, Count, ShowMoreRow, StatusGlyph, buttonClass } from "@/components/wf";
import Link from "next/link";
import { useId, useState } from "react";

import { acceptedPullShown } from "@/components/ward-management/accepted-pull-group";
import { ACCEPTED_PULL_TONE } from "@/components/ward-management/accepted-pull-tone";
import homeStyles from "@/components/ward-management/coordinator/home-list.module.css";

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

export function AlertPullPhoneRows({
  toPull,
  now,
  testId,
  pulling,
  setPulling,
}: {
  toPull: readonly AcceptedAwaitingPull[];
  now: Instant;
  testId: string;
  pulling: AcceptedAwaitingPull | undefined;
  setPulling: (entry: AcceptedAwaitingPull) => void;
}) {
  const patientOf = usePatientOf();
  const nameFor = usePatientNameDisplay();
  const readyWords = useWardReadyWords();
  const headId = useId();
  // DA-050: five rows then "Show all N", as on Home and the desk.
  const [all, setAll] = useState(false);
  const folds = acceptedPullShown(toPull, false).length < toPull.length;
  // Second visual review (13 Dec 2026): one "Accepted, bed not pulled" header carries the tag and the
  // count once, as on the desk and on Home; the rows below leave the tag out.
  return (
    <div role="group" aria-labelledby={headId} data-testid={`${testId}-group`}>
      <h3 className={homeStyles.pullHead} id={headId} data-phone="true">
        <span className={homeStyles.pullHeadGlyph}>
          <StatusGlyph tone={ACCEPTED_PULL_TONE} />
        </span>
        <Badge size="sm">Accepted, bed not pulled</Badge>
        <Count n={toPull.length} />
        <span className={homeStyles.pullHeadAside}>
          <InfoTip about="this order">Order: oldest first.</InfoTip>
        </span>
      </h3>
      <ul className={styles.phoneRows} data-testid={testId} id={`${headId}-rows`}>
        {acceptedPullShown(toPull, all).map((entry) => {
          const { referral } = entry;
          const who = patientOf(referral);
          const name = nameFor(who.formalName, who.umrn);
          const decidedAt = acceptedAt(entry);
          const openLabel = `Pull the bed for ${name} at ${entry.unitName}`;
          // Mechanism review Q1: no journey can start from this referral, so the action is the ward link.
          const holdHref = entry.startsJourney ? undefined : `${unitHref(entry.unitId)}?tab=board`;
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
                holdHref ? (
                  <Link
                    href={holdHref}
                    className={styles.rowOpen}
                    aria-label={`${openLabel}: Accepted, bed not pulled`}
                  >
                    <span className={styles.rowOpenText}>{name}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={styles.rowOpen}
                    aria-current={pulling?.referral.id === referral.id ? "true" : undefined}
                    aria-label={`${openLabel}: Accepted, bed not pulled`}
                    onClick={() => setPulling(entry)}
                  >
                    <span className={styles.rowOpenText}>{name}</span>
                  </button>
                )
              }
              // Gate r10 F8: name first, as every other alert row; the tag is in the group header above.
              who={who.umrn ? <span className={styles.umrn}>{who.umrn}</span> : undefined}
              line={[`${entry.unitName} accepted`, readyWords(entry.unitId), from].filter(Boolean).join(" · ")}
              action={
                holdHref ? (
                  <Link
                    href={holdHref}
                    className={`${buttonClass({ variant: "sec", size: "sm" })} ${styles.btn}`}
                    title={`Open ${entry.unitName} bed board`}
                    data-placement-action
                    aria-label={`Pull the bed for ${name} at ${entry.unitName}`}
                  >
                    {/* Audit tidy (13 Dec 2026): one label for this step, "Pull the bed" as the rest of the app; the link still opens the bed board. */}
                    Pull the bed
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    // P22: never past a limit, so never the filled button (as the desk's rows).
                    variant="sec"
                    className={styles.btn}
                    data-placement-action
                    aria-label={`Pull the bed for ${name} at ${entry.unitName}`}
                    onClick={() => setPulling(entry)}
                  >
                    Pull the bed
                  </Button>
                )
              }
              age={decidedAt === undefined ? "" : minutesText(Math.max(0, now - decidedAt))}
            />
          );
        })}
      </ul>
      {folds ? (
        <ShowMoreRow
          expanded={all}
          controls={`${headId}-rows`}
          total={toPull.length}
          onClick={() => setAll((open) => !open)}
        />
      ) : null}
    </div>
  );
}
