"use client";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { elapsedLabel } from "@/components/ward-management/ward-derivations";
import type { Movement } from "@/components/ward-management/ward-model";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart } from "@/components/ward-management/ward-shared-figures";
import { ShowMoreRow } from "@/components/wf";
import styles from "./ward-answer-view.module.css";

/** The referral's current facts on the ward's answer page: folded on a phone, all shown elsewhere. */
export function WardAnswerCurrentFacts({
  movement,
  now,
  isPhone,
  showAll,
  onToggle,
}: {
  movement: Movement;
  now: Instant;
  isPhone: boolean;
  showAll: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      {/* Owner, 26 Sept 2026: the patient's name, not the WF journey number. */}
      <dl
        className={styles.answerFacts}
        aria-label="Current facts for this patient"
        data-folded={isPhone && !showAll ? "true" : undefined}
        id="ward-answer-facts"
      >
        <div>
          <dt>Cohort</dt>
          <dd>{movement.cohort}</dd>
        </div>
        <div>
          <dt>Bed needed</dt>
          <dd>{movement.security === "Secure" ? "Locked" : "Open"}</dd>
        </div>
        <div>
          <dt>Sex</dt>
          <dd>{movement.sex}</dd>
        </div>
        {/* Owner answer 2026-09-25 (R7, Q2): gender identity beside sex, same style.
                              Phone (device audit, 11 Oct 2026) shows it only when it differs from sex. */}
        {isPhone && movement.gender === movement.sex ? null : (
          <div>
            <dt>Gender</dt>
            <dd>{movement.gender ?? "Not recorded"}</dd>
          </div>
        )}
        <div>
          <dt>High-acuity nursing</dt>
          <dd>{movement.highAcuity ? "Requested" : "Not requested"}</dd>
        </div>
        <div>
          <dt>From</dt>
          <dd>Emergency department (not named)</dd>
        </div>
        <div>
          <dt>Referred</dt>
          <dd>
            {/* Item 2c (D-296): no recorded ED arrival says so, never a raise-time wait. */}
            {movement.referredAt === undefined
              ? edWaitStart(movement) === undefined
                ? `No ward-referral time recorded; ${ED_ARRIVAL_NOT_RECORDED}`
                : `No ward-referral time recorded; ${elapsedLabel(movement, now)} since this movement opened`
              : edWaitStart(movement) === undefined
                ? `At ${formatInstantWithDay(movement.referredAt, now)}; ${ED_ARRIVAL_NOT_RECORDED}`
                : `At ${formatInstantWithDay(movement.referredAt, now)}, ${elapsedLabel(movement, now)}`}
          </dd>
        </div>
      </dl>

      {isPhone ? (
        <ShowMoreRow expanded={showAll} controls="ward-answer-facts" onClick={onToggle}>
          {showAll ? "Show fewer" : `Show all ${movement.gender === movement.sex ? 6 : 7}`}
        </ShowMoreRow>
      ) : null}
    </>
  );
}
