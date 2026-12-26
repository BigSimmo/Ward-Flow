"use client";

import {
  BookOpen,
  CalendarClock,
  CircleCheck,
  Clock,
  FilePlus2,
  Inbox,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

import { Button, StatusGlyph } from "@/components/wf";
import { isClockBreached, type Instant } from "@/components/ward-management/ward-clock";
import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";

import { ageBandWord, extendedWord, onceOnlyExtensionWarning, regionWord } from "./legal-form-ledger";
import { legalEndMissing, legalFormEnd, NEXT_FORM_TO_RECORD, NO_END_TIME_RECORDED } from "./legal-form-progression";
import { currentLegalDueAt, legalDeadlineText } from "./legal-forms-derivations";
import { nextStep, type NextStepAction } from "./legal-forms-next-step";
import { STANDING_TONE, clockStanding, standingSuffix, standingWord, typedTimeStanding } from "./legal-forms-view";
import { asksRegion } from "./legal-forms-written-time";
import { typedClock } from "./legal-time-as-typed";
import p from "./legal-forms-panel.module.css";

/**
 * ONE FORM PANEL (L35, Josh 3 Nov 2026: "go ahead with all recommendations").
 *
 * The form's summary and its one next step, as the Forms page shows them. Any screen that shows a
 * person's Mental Health Act form (Forms, ED, Transport) renders these two parts, so a form reads
 * the same wherever it is met: the typed end time, the paper's region and age band, any typed
 * extension and its once-only warning, and the caveat. Nothing here computes a legal time (D-72,
 * D-93). Actions stay with the screen: it passes what the buttons do and why they may be off.
 */

const NEXT_ICON: Record<NextStepAction, LucideIcon> = {
  "next-form": FilePlus2,
  extend: CalendarClock,
  "end-time": CalendarClock,
  written: Clock,
  received: Inbox,
  examination: Stethoscope,
  none: CircleCheck,
};

export function LegalFormSummary({
  movement,
  now,
  fromLine,
  toLine,
  onRequirements,
}: {
  movement: Movement;
  now: Instant;
  /** Where the person is now, usually the emergency department's name. */
  fromLine: string;
  /** The receiving ward, or the screen's words for none yet. */
  toLine: string;
  /** Opens what the form needs. Without it the form code shows as a plain label. */
  onRequirements?: (code: string) => void;
}) {
  const thresholds = useDueSoonThresholds();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const legalForm = movement.legalForm;
  const end = legalFormEnd(movement);
  const standing = clockStanding(movement, now, thresholds);
  // P-251: a current form with no end time typed is amber, never the quiet grey of nothing due.
  const tone = legalEndMissing(movement) ? "warning" : STANDING_TONE[standing];
  // A form a person recorded as ended keeps its typed expiry as history only (A1: never inferred).
  // Legal times only as typed (Josh, 31 Oct 2026): the typed clock time and its warning words, never
  // a running figure or a bar filling towards it.
  const dueAt = currentLegalDueAt(movement);
  const typedStanding = typedTimeStanding(movement, now, thresholds);
  // H13: the typed ledger fields, shown as typed. The once-only mark warns and never blocks.
  const extended = extendedWord(movement);
  const onceOnly = onceOnlyExtensionWarning(movement);
  return (
    <div className={p.summary}>
      <div className={p.clock} data-tone={tone}>
        <span className={p.clockLine}>
          <StatusGlyph tone={tone} size={10} />
          {dueAt !== undefined ? (
            <>
              <span className={p.clockBig}>{typedClock(dueAt, now, dayZero)}</span>
              <span className={p.clockWord}>
                {isClockBreached(dueAt, now) ? "Ended" : "Ends"}
                {standingSuffix(typedStanding)}
              </span>
            </>
          ) : (
            <>
              <span className={p.clockBig}>
                {end?.kind === "recorded"
                  ? "Ended"
                  : end
                    ? NEXT_FORM_TO_RECORD
                    : movement.formedAt !== undefined
                      ? NO_END_TIME_RECORDED
                      : standingWord(standing, thresholds)}
              </span>
              <span className={p.clockWord}>{legalDeadlineText(movement, now, dayZero)}</span>
            </>
          )}
        </span>
        {legalForm && onRequirements ? (
          <button type="button" className={p.formChip} onClick={() => onRequirements(legalForm.code)}>
            <BookOpen size={14} aria-hidden="true" /> Form {legalForm.code}
          </button>
        ) : legalForm ? (
          <span className={p.formChip}>Form {legalForm.code}</span>
        ) : null}
      </div>
      <dl className={p.route}>
        <div>
          <dt>From</dt>
          <dd>{fromLine}</dd>
        </div>
        <div>
          <dt>To</dt>
          <dd>{toLine}</dd>
        </div>
        <div>
          <dt>Legal status</dt>
          <dd>{movement.legalStatus}</dd>
        </div>
        <div>
          {/* REG-142 (sitting, 26 Dec 2026): this is who handles the move, not who owns the form. */}
          <dt>Who is moving this patient</dt>
          <dd>{movement.owner}</dd>
        </div>
        {/* Q28m (sitting, 26 Dec 2026): region is asked only for a Form 1A and the age band no longer,
            so each shows only where it is asked or an older record holds it. */}
        {asksRegion(legalForm?.code) || legalForm?.region ? (
          <div>
            <dt>Region</dt>
            <dd data-testid="ward-legal-ledger-region">{regionWord(movement)}</dd>
          </div>
        ) : null}
        {legalForm?.ageBand ? (
          <div>
            <dt>Age band</dt>
            <dd>{ageBandWord(movement)}</dd>
          </div>
        ) : null}
        {extended ? (
          <div>
            <dt>Extended</dt>
            <dd data-testid="ward-legal-ledger-extended">{extended}</dd>
          </div>
        ) : null}
      </dl>
      {onceOnly ? (
        <p className={p.warn} data-testid="ward-legal-ledger-once-only">
          <StatusGlyph tone="warning" size={9} />
          <span>{onceOnly}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * The one next step for the form, with Extend when the typed end has gone by. A current form with no
 * end time typed always offers Add the end time here, even while another step leads (P-251).
 */
export function LegalFormNextStep({
  movement,
  now,
  onExtend,
  extendUnavailable,
}: {
  movement: Movement;
  now: Instant;
  /** Opens the extend sheet. Without it the step is named but the screen offers no button. */
  onExtend?: () => void;
  extendUnavailable?: string;
}) {
  const step = nextStep(movement, now);
  const NextIcon = NEXT_ICON[step.action];
  const addEnd = onExtend ? (
    <Button
      variant="sec"
      className={p.nextButton}
      onClick={onExtend}
      disabledReason={extendUnavailable}
      data-testid="ward-legal-add-end-time"
    >
      Add the end time
    </Button>
  ) : null;
  return (
    <>
      <div className={p.next} data-action={step.action} data-testid="ward-legal-next-step">
        <span className={p.nextIcon} aria-hidden="true">
          <NextIcon size={16} aria-hidden="true" />
        </span>
        <span className={p.nextText}>
          <span className={p.nextTitle}>{step.title}</span>
          <span className={p.nextDetail}>{step.detail}</span>
        </span>
        {step.action === "extend" && onExtend ? (
          <Button variant="sec" className={p.nextButton} onClick={onExtend} disabledReason={extendUnavailable}>
            Extend recorded form
          </Button>
        ) : step.action === "end-time" ? (
          addEnd
        ) : null}
      </div>
      {addEnd && step.action !== "end-time" && legalEndMissing(movement) ? (
        <div className={p.next} data-action="end-time">
          <span className={p.nextIcon} aria-hidden="true">
            <CalendarClock size={16} aria-hidden="true" />
          </span>
          <span className={p.nextText}>
            <span className={p.nextTitle}>{NO_END_TIME_RECORDED}</span>
            <span className={p.nextDetail}>Type it from the form.</span>
          </span>
          {addEnd}
        </div>
      ) : null}
    </>
  );
}
