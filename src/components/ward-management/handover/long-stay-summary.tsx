"use client";

import { delayChaseText, holdUpChaseOf } from "@/components/ward-management/ward-delayed-discharge";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useId, useState } from "react";
import { Badge, Button, Card, CardHead, ShowMoreRow } from "@/components/wf";
import {
  STAY_ESCALATION_TARGETS,
  STAY_ESCALATION_TARGET_LABELS,
  type StayEscalationTarget,
} from "@/components/ward-management/ward-stay-escalation-targets";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { longStaySummaries, strandedPromptText } from "@/components/ward-management/ward-stranded";

import styles from "./long-stay-summary.module.css";

/** How many show below those past the escalation point before "Show all" (REG-248). */
const LONG_STAYS_SHOWN = 5;

/**
 * Long stay and delayed discharge summary (Top 25 item 20), on the
 * handover Beds tab. One row per person the stranded prompts would name (`ward-stranded.ts`): days
 * in bed, the recorded barrier and hold, and when the delayed discharge escalation point falls
 * against the ward's own expected discharge date. Read only. `admissions` is already scoped to the
 * wards in the handover's scope. Renders nothing when nobody is flagged.
 */
export function LongStaySummary({
  admissions,
  bedReleases,
  now,
  nameFor,
  wardFor,
  onEscalate,
}: {
  admissions: readonly Admission[];
  bedReleases: readonly BedRelease[];
  now: Instant;
  nameFor: (admission: Admission) => string;
  wardFor: (unitId: string) => string;
  /** 22d: one tap records the escalation to a role, named for the toast and its Undo (item 93). Left out where this desk may not record it. */
  onEscalate?: (admission: Admission, to: StayEscalationTarget, who?: string) => void;
}) {
  const baseId = useId();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero ?? null;
  const summaries = longStaySummaries(admissions, now, bedReleases);
  const [showAll, setShowAll] = useState(false);
  if (summaries.length === 0) return null;
  // REG-248: everyone past the escalation point leads and always shows; five more follow, then the fold.
  const reached = summaries.filter((summary) => summary.escalationReached);
  const ordered = [...reached, ...summaries.filter((summary) => !summary.escalationReached)];
  const foldAt = reached.length + LONG_STAYS_SHOWN;
  const folds = ordered.length > foldAt + 1;
  const shown = folds && !showAll ? ordered.slice(0, foldAt) : ordered;
  const byId = new Map(admissions.map((admission) => [admission.id, admission]));

  return (
    // Fable batch 3: a kit card with a head and a count chip, as "Beds now" above it.
    <Card
      className={styles.card}
      aria-labelledby={`${baseId}-ward-long-stay-summary-heading`}
      data-testid="ward-long-stay-summary"
    >
      <CardHead
        id={`${baseId}-ward-long-stay-summary-heading`}
        title="Long stays and delayed discharges"
        aside={
          <Badge size="sm" tone="neutral">
            {summaries.length}
          </Badge>
        }
      />
      <ul id={`${baseId}-list`} className={`${styles.list} ${styles.cardList}`}>
        {shown.map((summary) => {
          const admission = byId.get(summary.flag.admissionId);
          if (!admission) return null;
          const { flag } = summary;
          const chase = holdUpChaseOf(admission, now);
          const chaseText = chase ? delayChaseText(chase, dayZero) : null;
          return (
            <li key={flag.admissionId} className={styles.row} data-testid={`ward-long-stay-${flag.admissionId}`}>
              <div className={styles.top}>
                <span className={styles.name}>{nameFor(admission)}</span>
                <span>{wardFor(admission.unitId)}</span>
                <Badge size="sm" tone="neutral">
                  {flag.days} day{flag.days === 1 ? "" : "s"} since admission
                </Badge>
                {summary.escalationReached ? (
                  <Badge size="sm" tone="warning">
                    Escalation point reached
                  </Badge>
                ) : null}
              </div>
              <p className={styles.detail}>{strandedPromptText(flag) || "Past the expected discharge date"}</p>
              <p className={styles.detail}>
                {/* R2-3-19 (D-391 item 2): the ward's recorded reason a ready person has not left, read only. */}
                {flag.barrier === null && summary.delayReason !== null
                  ? ""
                  : `Barrier: ${flag.barrier ?? "Not recorded"}. `}
                Held-up reason:{" "}
                {[...new Set([summary.delayReason, summary.blockReason])].filter(Boolean).join(", ") || "Not recorded"}.
                {chaseText ? ` ${chaseText}.` : null}
              </p>
              <p className={styles.detail}>
                {summary.escalationAt === undefined
                  ? `Escalation point: ${summary.escalateAfterHours} hours after an expected discharge date, once one is recorded.`
                  : `Escalation point: ${formatInstantWithDay(summary.escalationAt, now)}, ${summary.escalateAfterHours} hours after the expected discharge date.`}
              </p>
              {summary.hoursPastExpected === undefined ? null : (
                <p className={styles.detail}>Now {summary.hoursPastExpected} hours past the expected discharge date.</p>
              )}
              {summary.escalationReached ? (
                <EscalationLine admission={admission} name={nameFor(admission)} onEscalate={onEscalate} now={now} />
              ) : null}
            </li>
          );
        })}
      </ul>
      {folds ? (
        <ShowMoreRow
          onClick={() => setShowAll((all) => !all)}
          expanded={showAll}
          controls={`${baseId}-list`}
          total={ordered.length}
        />
      ) : null}
    </Card>
  );
}

/** 22d: who the delayed discharge was escalated to and when, or one tap to record it. */
function EscalationLine({
  admission,
  name,
  onEscalate,
  now,
}: {
  admission: Admission;
  /** The person's name, so each group's accessible label tells the groups apart. */
  name: string;
  onEscalate?: (admission: Admission, to: StayEscalationTarget, who?: string) => void;
  now: Instant;
}) {
  const latest = admission.stayEscalations?.at(-1);
  const expected = admission.expectedDischargeAt;
  if (latest && expected !== null && latest.at > expected) {
    return (
      <p className={styles.detail} data-testid={`ward-long-stay-escalated-${admission.id}`}>
        Escalated to {STAY_ESCALATION_TARGET_LABELS[latest.to].toLowerCase()}, {formatInstantWithDay(latest.at, now)}.
      </p>
    );
  }
  if (!onEscalate) return null;
  return (
    <div className={styles.top} role="group" aria-label={`Record who this was escalated to, ${name}`}>
      <span className={styles.detail}>Escalated to</span>
      {STAY_ESCALATION_TARGETS.map((target) => (
        <Button
          key={target}
          variant="sec"
          size="sm"
          data-testid={`ward-long-stay-escalate-${admission.id}-${target}`}
          onClick={() => onEscalate(admission, target, name)}
        >
          {STAY_ESCALATION_TARGET_LABELS[target]}
        </Button>
      ))}
    </div>
  );
}
