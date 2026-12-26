"use client";

// A board row's actions: every control the row's menu offers, and the actions group the person
// sheet shows. Split out of `ed-screen.tsx` unchanged (fix list 2.5 and 9.6, 15 Oct 2026).
import { canDecideAfterExamination } from "@/components/ward-management/ward-after-examination";
import { EdCorrectionItems } from "./ed-correction-items";
import { EdEndFormItem } from "./ed-end-form";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ignoreUnavailableActivation } from "@/components/primitive-recipes/ignore-unavailable-activation";
import { Dialog, DisabledReason } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import { MOVEMENT_STAGES, type Movement } from "@/components/ward-management/ward-model";
import { edShortName } from "@/components/ward-management/ward-sites";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { movementReferralLink, transportNeedState } from "@/components/ward-management/ward-derivations";
import { canSetArrivalPlan } from "@/components/ward-management/referrals/arrival-plan-read";
import { TransportExceptionDialog } from "./ed-row-dialogs-lazy";
import { handoverReadyGaps, type FitToTravelClearance } from "@/components/ward-management/ward-transport-checks";
import type { EdBoardRowModel } from "./ed-screen-board-row";
import type { EdScreenContext } from "./ed-screen-context";
import { stillInEdAfterClosure } from "@/components/ward-management/ward-still-listed";
import type { EdRowFacts } from "./ed-screen-row-facts";
import { canChangeEdArrival, edArrivalActionLabel, openEdArrivalCorrection } from "./ed-arrival-correction";
import styles from "./ed.module.css";

/**
 * Audit 1 (CS-07, Josh 20 Oct): a step the ED cannot take back from a toast asks first, naming the
 * person and UMRN, as the ward board's departure confirm does (`board/ward-board.tsx`).
 */
export function EdConfirmedStep({
  label,
  title,
  consequence,
  who,
  umrn,
  onConfirm,
  className,
  testId,
  menuItem = false,
}: {
  label: string;
  title: string;
  consequence: string;
  who: string;
  umrn: string;
  onConfirm: () => void;
  className: string;
  testId: string;
  /** Set by the row's actions menu, which gives each of its items `menuitem`. */
  menuItem?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid={testId}
        data-action={testId}
        role={menuItem ? "menuitem" : undefined}
        className={className}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={`Check: ${who} · ${umrn}. ${consequence}`}
        size="sm"
        data-testid={`${testId}-confirm`}
        secondary={[{ label: "Cancel", onAction: () => setOpen(false) }]}
        primary={{
          label,
          tone: "danger",
          onAction: () => {
            setOpen(false);
            onConfirm();
          },
        }}
      />
    </>
  );
}

/**
 * D-187 item 10 (Q31): Mark ready to move with no medical clearance recorded asks for a reason
 * first, every time, from the same choices as at collection. It is never blocked: the person may
 * continue without a reason, and the engine takes the press without one (D-189 item 9(e)). The board's primary action and the row menu
 * both press it; one dialog per row (`EdHandoverCheck`) asks, so the question survives the menu
 * closing. Which row is asking is kept here, outside the row, because the board rows are plain
 * render functions.
 */
let edHandoverCheckFor: string | undefined;
const edHandoverCheckListeners = new Set<() => void>();
function setEdHandoverCheckFor(movementId: string | undefined) {
  edHandoverCheckFor = movementId;
  for (const listener of edHandoverCheckListeners) listener();
}
function subscribeEdHandoverCheck(listener: () => void) {
  edHandoverCheckListeners.add(listener);
  return () => edHandoverCheckListeners.delete(listener);
}

/** Press Mark ready to move: record it, or ask for the reason first when fit to travel is open. */
export function pressEdHandoverReady(
  row: { movement: Movement; medicalClearance: FitToTravelClearance },
  ctx: Pick<EdScreenContext, "now" | "recordEdStep">,
) {
  if (handoverReadyGaps(row.movement, row.medicalClearance).length > 0) {
    setEdHandoverCheckFor(row.movement.id);
    return;
  }
  ctx.recordEdStep({ type: "HANDOVER_READY", role: "ed", now: ctx.now, movementId: row.movement.id });
}

/** REG-5: a Form 1A receipt, saved with the time typed on the receipt form. */
export function recordEdFormReceived(
  movementId: string,
  received: { receivedAt: Instant; lateReason?: LateEntryReason },
  ctx: Pick<EdScreenContext, "now" | "recordEdStep">,
) {
  ctx.recordEdStep({ type: "RECORD_LEGAL_FORM_RECEIVED", role: "ed", now: ctx.now, movementId, ...received });
}

/** The reason dialog for one row's Mark ready to move. Renders nothing until that row asks. */
export function EdHandoverCheck({
  row,
  ctx,
}: {
  row: EdBoardRowModel;
  ctx: Pick<EdScreenContext, "now" | "recordEdStep">;
}) {
  const openFor = useSyncExternalStore(
    subscribeEdHandoverCheck,
    () => edHandoverCheckFor,
    () => undefined,
  );
  const gaps = handoverReadyGaps(row.movement, row.medicalClearance);
  if (openFor !== row.movement.id || gaps.length === 0) return null;
  return (
    <TransportExceptionDialog
      open
      who={row.patientInfo.formalName}
      action="Mark ready to move"
      gaps={gaps}
      onClose={() => setEdHandoverCheckFor(undefined)}
      onConfirm={(reason) => {
        setEdHandoverCheckFor(undefined);
        ctx.recordEdStep({
          type: "HANDOVER_READY",
          role: "ed",
          now: ctx.now,
          movementId: row.movement.id,
          exception: { gaps, reason },
        });
      }}
      onContinueWithoutReason={() => {
        // D-189 item 9(e): the press goes through without a reason, and none is recorded.
        setEdHandoverCheckFor(undefined);
        ctx.recordEdStep({ type: "HANDOVER_READY", role: "ed", now: ctx.now, movementId: row.movement.id });
      }}
      testId={`ward-ed-handover-check-${row.movement.id}`}
    />
  );
}

/**
 * Usability review, Josh approved 24 Oct 2026 ("blocker named, with the fix beside it"): a greyed row
 * action says why in visible words under it, and when the fix is another action on this same row,
 * that action sits beside the words. Short words only; the full sentence stays on the button's
 * `aria-describedby` and `title`, so screen readers hear what they heard before.
 *
 * Blocker mock-up, Josh approved 26 Oct 2026 ("Approve, ED desk first"): `because` is the missing
 * item in a few words, always shown. Where `why` is given, tapping or focusing the greyed action
 * opens the full block in place: the one-line reason and who acts next, read from the record.
 */
export type EdUnavailableLine = {
  because: string;
  why?: string;
  next?: string;
  fix?: { label: string; testId: string; run: () => void };
};

/** The visible "why" under a greyed row action, and its one fix when this row offers one. */
export function EdUnavailableNote({
  testId,
  line,
  menuItem = false,
  expanded = false,
}: {
  testId: string;
  line: EdUnavailableLine;
  /** Set by the row's actions menu, as for `EdConfirmedStep`. */
  menuItem?: boolean;
  /**
   * Set by the row's actions menu, where the note sits under its greyed item in "Not available
   * yet" (redesign, Josh 31 Oct 2026): the reason, why, who acts next and the one fix all show at
   * once, in that order, with nothing to tap open.
   */
  expanded?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const hasDetail = line.why !== undefined;
  useEffect(() => {
    if (expanded) return;
    // The greyed action is the element just before this note, in the menu and in the sheet alike.
    const note = ref.current;
    const blocked = note?.previousElementSibling;
    if (!hasDetail || !note || !(blocked instanceof HTMLElement)) return;
    const show = () => setOpen(true);
    // Moving on to another item closes it. A tap that gives no focus (iOS) leaves it open.
    const leave = (event: FocusEvent) => {
      const to = event.relatedTarget;
      if (to instanceof Node && to !== blocked && !note.contains(to)) setOpen(false);
    };
    blocked.addEventListener("focus", show);
    blocked.addEventListener("click", show);
    blocked.addEventListener("focusout", leave);
    note.addEventListener("focusout", leave);
    return () => {
      blocked.removeEventListener("focus", show);
      blocked.removeEventListener("click", show);
      blocked.removeEventListener("focusout", leave);
      note.removeEventListener("focusout", leave);
    };
  }, [hasDetail, expanded]);
  const fix = line.fix ? (
    <button
      type="button"
      role={menuItem ? "menuitem" : undefined}
      className={styles.unavailableFix}
      data-unavailable-fix=""
      data-testid={line.fix.testId}
      onClick={line.fix.run}
    >
      {line.fix.label}
    </button>
  ) : null;
  const detail = (
    <>
      <span>{line.why}</span>
      {line.next ? (
        <span className={styles.unavailableNext}>
          Next: <b>{line.next}</b>
        </span>
      ) : null}
    </>
  );
  if (expanded)
    return (
      <span
        ref={ref}
        className={styles.unavailableNote}
        data-unavailable-note=""
        data-unavailable-expanded=""
        data-unavailable-detail={hasDetail ? "" : undefined}
        data-testid={testId}
      >
        {/* The item already names the full reason to screen readers; this is the short visible copy. */}
        <span aria-hidden="true">
          <DisabledReason id={`${testId}-words`}>{line.because}</DisabledReason>
        </span>
        {hasDetail ? (
          <span className={styles.unavailableDetail} data-testid={`${testId}-detail`}>
            {detail}
          </span>
        ) : null}
        {fix}
      </span>
    );
  return (
    <span
      ref={ref}
      className={styles.unavailableNote}
      data-unavailable-note=""
      data-unavailable-detail={hasDetail ? "" : undefined}
      data-testid={testId}
    >
      {/* The button already names the full reason to screen readers; this is the short visible copy. */}
      <span aria-hidden="true">
        <DisabledReason id={`${testId}-words`}>{line.because}</DisabledReason>
      </span>
      {fix}
      {hasDetail ? (
        <span role="status" className={styles.unavailableDetail} data-testid={`${testId}-detail`}>
          {open ? detail : null}
        </span>
      ) : null}
    </span>
  );
}

const PULLED_STAGE_INDEX = MOVEMENT_STAGES.indexOf("pulled");

/** Short words for a step that waits on a ward: before acceptance, or accepted but no bed pulled. */
function waitsOnWard(movement: Movement): string | undefined {
  const index = MOVEMENT_STAGES.indexOf(movement.stage);
  if (index >= PULLED_STAGE_INDEX) return undefined;
  return movement.stage === "accepted_awaiting_bed"
    ? "Needs the ward to pull a bed first"
    : "Needs a ward to accept first";
}

const COLLECTED = "Patient collected. The coordinator stops the journey";

/**
 * The short "why" for each greyed row action, read from the same facts the full reasons in
 * `ed-blocked-reasons.ts` read, in the same order. Each is present only when its action is greyed;
 * an unforeseen reason falls back to the full sentence, so a greyed action is never left silent.
 */
function edUnavailableLines(row: EdBoardRowModel, ctx: EdScreenContext) {
  const { movement, examBlocked, handoverBlocked, transportBlocked, withdrawBlocked, cmhtBlocked, edOutcomeBlocked } =
    row;
  const { toggleBookTransport, toggleExamination, department } = ctx;
  const collected = movement.transport?.collectedAt !== undefined;
  const ended = movement.closure ? "This movement has ended" : undefined;
  const edName = edShortName(department);
  const logBooking = {
    label: "Record transport booking",
    testId: `ward-ed-unavailable-fix-transport-${movement.id}`,
    run: () => toggleBookTransport(movement.id),
  };
  const recordExam = {
    label: "Record examination",
    testId: `ward-ed-unavailable-fix-exam-${movement.id}`,
    run: () => toggleExamination(movement.id),
  };
  const line = (
    blocked: string | undefined,
    because: string | undefined,
    fix?: EdUnavailableLine["fix"],
    detail?: Pick<EdUnavailableLine, "why" | "next">,
  ) => (blocked ? ({ because: because ?? blocked, fix, ...detail } satisfies EdUnavailableLine) : undefined);
  // Blocker mock-up states 1 and 3 (Josh approved 26 Oct 2026): the missing item, its reason, who acts next.
  const waitsOnTransport = movement.stage === "pulled" && !movement.transport;
  const waitsOnExam = !ended && !collected;
  return {
    exam: line(examBlocked, "Already examined"),
    outcome: line(edOutcomeBlocked, ended ?? (collected ? COLLECTED : undefined)),
    handover: line(
      handoverBlocked,
      waitsOnWard(movement) ??
        (waitsOnTransport
          ? "Transport not logged"
          : movement.stage === "handover_ready"
            ? "Already marked ready"
            : "Patient is already on the way"),
      waitsOnTransport && !transportBlocked ? logBooking : undefined,
      waitsOnTransport
        ? {
            why: "A handover is marked ready once the transport booking is logged.",
            next: `ED nurse in charge, ${edName}`,
          }
        : undefined,
    ),
    transport: line(
      transportBlocked,
      waitsOnWard(movement) ??
        (movement.transport ? "Already logged. Cancel it before logging another" : "Patient is already on the way"),
    ),
    withdraw: line(withdrawBlocked, ended ?? (collected ? COLLECTED : "No live referral to withdraw")),
    cmht: line(
      cmhtBlocked,
      ended ??
        (collected
          ? COLLECTED
          : movement.examination?.outcome === "further_examination_ordered"
            ? "Further examination not recorded"
            : "Examination outcome not recorded"),
      // Change 2 (D-77): the person sheet never offers one action twice, so where Record exam is
      // already the sheet's pinned next step, the words stand alone.
      waitsOnExam && !examBlocked && (ctx.boardTable || row.primaryAction !== "exam") ? recordExam : undefined,
      waitsOnExam
        ? {
            why: `${currentLegalPosition(movement).form ? `On ${currentLegalPosition(movement).formWords}` : `Recorded as ${movement.legalStatus.toLowerCase()}`}, so a community referral needs the outcome first.`,
            next: `ED clinician, ${edName}`,
          }
        : undefined,
    ),
  };
}

/** Every action the row offers. The board table puts them in the row's menu; the sheet lists them. */
export function renderEdRowMenuItems(row: EdBoardRowModel, ctx: EdScreenContext): ReactNode {
  const unavailable = edUnavailableLines(row, ctx);
  const note = (key: string, line: EdUnavailableLine | undefined) =>
    line ? <EdUnavailableNote testId={`ward-ed-unavailable-${key}-${row.movement.id}`} line={line} /> : null;
  const {
    movement,
    examBlocked,
    handoverBlocked,
    transportBlocked,
    transportOpen,
    withdrawBlocked,
    withdrawOpen,
    examOpen,
    edOutcomeOpen,
    edOutcomeBlocked,
    cmhtBlocked,
    urgencyChangeOpen,
    legalStatusChangeOpen,
    legalFormExpiryOpen,
    legalFormExpiryIsExtension,
    receiptCorrectionOpen,
    formReceivedOpen,
    isForm1A,
    primaryAction,
  } = row;
  const {
    now,
    referrals,
    thisEdId,
    boardTable,
    recordEdStep,
    toggleExamination,
    setEdOutcomeOpenFor,
    toggleBookTransport,
    setArrivalPlanOpenFor,
    toggleUrgencyChange,
    toggleLegalStatusChange,
    toggleWithdrawReferral,
    toggleReceiptCorrection,
    setFormReceivedOpenFor,
    toggleLegalFormExpiry,
    communityReferralOpenFor,
    setCommunityReferralOpenFor,
    setCommunityTeamChoice,
    setCommunityPurposeChoice,
  } = ctx;
  return (
    <>
      {/* Change 2 (D-77): off the phone sheet when it is already the sheet's pinned next step, so the
          sheet never offers the same action twice. The board table keeps it in the row menu. */}
      {!boardTable && primaryAction === "exam" ? null : (
        <button
          type="button"
          data-testid={`ward-ed-examine-toggle-${movement.id}`}
          aria-disabled={examBlocked ? "true" : undefined}
          aria-describedby={examBlocked ? `ward-ed-examine-unavailable-${movement.id}` : undefined}
          title={examBlocked ?? undefined}
          aria-expanded={examOpen}
          data-next-step={primaryAction === "exam" ? "" : undefined}
          className={`${styles.declineButton}${primaryAction === "exam" ? ` ${styles.primaryActionButton}` : ""}`}
          onClick={examBlocked ? ignoreUnavailableActivation : () => toggleExamination(movement.id)}
        >
          Record examination
        </button>
      )}
      {!boardTable && primaryAction === "exam" ? null : note("exam", unavailable.exam)}
      {canDecideAfterExamination(movement) && (boardTable || primaryAction !== "after_exam") ? (
        <button
          type="button"
          data-testid={`ward-ed-after-exam-toggle-${movement.id}`}
          aria-expanded={examOpen}
          data-next-step={primaryAction === "after_exam" ? "" : undefined}
          className={`${styles.declineButton}${primaryAction === "after_exam" ? ` ${styles.primaryActionButton}` : ""}`}
          onClick={() => toggleExamination(movement.id)}
        >
          Record decision
        </button>
      ) : null}
      <button
        type="button"
        data-testid={`ward-ed-outcome-toggle-${movement.id}`}
        aria-disabled={edOutcomeBlocked ? "true" : undefined}
        aria-describedby={edOutcomeBlocked ? `ward-ed-outcome-unavailable-${movement.id}` : undefined}
        title={edOutcomeBlocked ?? undefined}
        aria-expanded={edOutcomeOpen}
        data-next-step={primaryAction === "outcome" ? "" : undefined}
        className={`${styles.declineButton}${primaryAction === "outcome" ? ` ${styles.primaryActionButton}` : ""}`}
        onClick={
          edOutcomeBlocked
            ? ignoreUnavailableActivation
            : () => setEdOutcomeOpenFor((current) => (current === movement.id ? undefined : movement.id))
        }
      >
        Record outcome
      </button>
      {note("outcome", unavailable.outcome)}
      {edOutcomeBlocked ? (
        <span id={`ward-ed-outcome-unavailable-${movement.id}`} className="sr-only">
          {edOutcomeBlocked}
        </span>
      ) : null}
      <button
        type="button"
        data-testid={`ward-ed-handover-${movement.id}`}
        aria-disabled={handoverBlocked ? "true" : undefined}
        aria-describedby={handoverBlocked ? `ward-ed-handover-unavailable-${movement.id}` : undefined}
        title={handoverBlocked ?? undefined}
        data-next-step={primaryAction === "handover" ? "" : undefined}
        className={`${styles.acceptButton}${primaryAction === "handover" ? ` ${styles.primaryActionButton}` : ""}`}
        onClick={handoverBlocked ? ignoreUnavailableActivation : () => pressEdHandoverReady(row, ctx)}
      >
        Mark ready to move
      </button>
      {note("handover", unavailable.handover)}
      <button
        type="button"
        data-testid={`ward-ed-book-transport-toggle-${movement.id}`}
        aria-disabled={transportBlocked ? "true" : undefined}
        aria-describedby={transportBlocked ? `ward-ed-book-transport-unavailable-${movement.id}` : undefined}
        title={transportBlocked ?? undefined}
        aria-expanded={transportOpen}
        aria-haspopup="dialog"
        data-next-step={primaryAction === "transport" ? "" : undefined}
        className={`${styles.acceptButton}${primaryAction === "transport" ? ` ${styles.primaryActionButton}` : ""}`}
        onClick={transportBlocked ? ignoreUnavailableActivation : () => toggleBookTransport(movement.id)}
      >
        {/* Owner's third ruling, 2026-09-17, verbatim: "you click a button saying it is
            booked" — this logs a booking already made by phone, so the button states that, never
            "Book transport" as though the app were doing the booking. Redesign (Josh, 31 Oct
            2026): a verb, as the popup's own title and the blocker's fix say. */}
        Record transport booking
      </button>
      {note("transport", unavailable.transport)}
      {canSetArrivalPlan(movement) ? (
        <button
          type="button"
          data-testid={`ward-ed-arrival-plan-toggle-${movement.id}`}
          className={styles.acceptButton}
          onClick={() => setArrivalPlanOpenFor(movement.id)}
        >
          {movement.arrivalDetails ? "Edit arrival plan" : "Set arrival plan"}
        </button>
      ) : null}
      {/* Owner ruling, 17 September 2026 (second round, item 10): "No
                                transport needed" is recorded at pull, booking is skipped, and the
                                ward records the arrival.

                                ⚠️ THE ENGINE WAS ALREADY BUILT AND NOBODY COULD REACH IT.
                                `RECORD_TRANSPORT_NEED` has existed in the reducer — refusing a closed
                                movement, allowing re-recording because a patient who could walk at
                                09:00 may need an escort by 11:00 — and sat in the reachability
                                allowlist because no screen dispatched it. This button is the whole
                                gap.

                                ⚠️ IT RECORDS AN ANSWER, IT DOES NOT SKIP A STAGE. The reducer decides
                                what a recorded `needed: false` means for booking; this states the
                                fact and nothing else. Shown only while the answer is unrecorded and
                                no transport exists, because re-recording belongs beside the
                                recorded answer rather than as a second way to say the same thing.
                                K37 (13 Nov 2026): the badge's Change records "needed", so the button
                                shows again then, and "not needed" can be recorded once more. */}
      {movement.transport === undefined && transportNeedState(movement) !== "not_needed" ? (
        <button
          type="button"
          data-testid={`ward-ed-no-transport-needed-${movement.id}`}
          className={styles.acceptButton}
          onClick={() =>
            recordEdStep({
              type: "RECORD_TRANSPORT_NEED",
              role: "ed",
              now,
              movementId: movement.id,
              actingPlaceId: thisEdId,
              needed: false,
            })
          }
        >
          {/* Redesign (Josh, 31 Oct 2026): an action word, not the state it records. */}
          Record no transport needed
        </button>
      ) : null}
      {movement.referralId === undefined && movementReferralLink(movement, referrals).kind === "not_recorded" ? (
        // Audit 1 CS-07: it asks first; item 7 (D-330): the toast then offers Undo.
        <EdConfirmedStep
          label="Record no referral"
          title={`Record that no referral was raised for ${row.patientInfo.displayName}?`}
          consequence="Undo is offered once recorded."
          who={row.patientInfo.displayName}
          umrn={row.patientInfo.umrn}
          testId={`ward-ed-no-referral-raised-${movement.id}`}
          className={styles.acceptButton}
          onConfirm={() =>
            ctx.recordEdEnding
              ? ctx.recordEdEnding({ type: "RECORD_NO_REFERRAL", movementId: movement.id })
              : ctx.raise("RECORD_NO_REFERRAL", { movementId: movement.id })
          }
        />
      ) : null}
      <button
        type="button"
        data-testid={`ward-change-urgency-toggle-${movement.id}`}
        aria-expanded={urgencyChangeOpen}
        className={styles.declineButton}
        onClick={() => toggleUrgencyChange(movement.id, movement.urgency)}
      >
        Change urgency
      </button>
      <button
        type="button"
        data-testid={`ward-change-legal-status-toggle-${movement.id}`}
        aria-expanded={legalStatusChangeOpen}
        className={styles.declineButton}
        onClick={() => toggleLegalStatusChange(movement.id)}
      >
        Change legal status
      </button>
      <button
        type="button"
        data-testid={`ward-ed-withdraw-referral-toggle-${movement.id}`}
        aria-disabled={withdrawBlocked ? "true" : undefined}
        aria-describedby={withdrawBlocked ? `ward-ed-withdraw-referral-unavailable-${movement.id}` : undefined}
        title={withdrawBlocked ?? undefined}
        aria-expanded={withdrawOpen}
        className={styles.declineButton}
        onClick={withdrawBlocked ? ignoreUnavailableActivation : () => toggleWithdrawReferral(movement.id)}
      >
        Withdraw referral
      </button>
      {note("withdraw", unavailable.withdraw)}
      {isForm1A && movement.legalFormReceivedAt === undefined ? (
        <button
          type="button"
          data-testid={`ed-mark-form-received-${movement.id}`}
          data-action={`ed-mark-form-received-${movement.id}`}
          aria-expanded={formReceivedOpen}
          className={styles.acceptButton}
          onClick={() => setFormReceivedOpenFor(formReceivedOpen ? undefined : movement.id)}
        >
          Mark Form 1A received
        </button>
      ) : null}
      {isForm1A && movement.legalFormReceivedAt !== undefined ? (
        <button
          type="button"
          data-testid={`ed-correct-form-receipt-toggle-${movement.id}`}
          aria-expanded={receiptCorrectionOpen}
          className={styles.declineButton}
          onClick={() => toggleReceiptCorrection(movement.id)}
        >
          Correct receipt
        </button>
      ) : null}
      {/* Audit M13e (14 Nov 2026): a form a person recorded as ended takes no expiry or extension,
          as the engine refuses, so neither is offered there. */}
      {movement.legalForm && !currentLegalPosition(movement).ended ? (
        <button
          type="button"
          data-testid={`ward-ed-legal-form-expiry-toggle-${movement.id}`}
          aria-expanded={legalFormExpiryOpen}
          className={styles.declineButton}
          onClick={() => toggleLegalFormExpiry(movement.id)}
        >
          {legalFormExpiryIsExtension ? "Record an extension" : "Record end time from the form"}
        </button>
      ) : null}
      {/* Q11 (sitting, 26 Dec 2026): each shows only to the desk that recorded it, or the coordinator. */}
      <EdCorrectionItems movement={movement} who={row.patientInfo.formalName} className={styles.declineButton} />
      {ctx.endLegalForm ? (
        <EdEndFormItem
          movement={movement}
          who={row.patientInfo.formalName}
          umrn={row.patientInfo.umrn}
          onSave={ctx.endLegalForm}
          className={styles.declineButton}
        />
      ) : null}
      {/* L11-4 (approved 1 Dec 2026): every ward asked declined, so the coordinator decides and the
          row no longer offers Refer to a ward as its button; the ED can still refer again here. */}
      {row.referAgain ? (
        <button
          type="button"
          data-testid={`ward-ed-refer-ward-${movement.id}`}
          className={styles.declineButton}
          onClick={row.openWardReferralSheet}
        >
          Refer to a ward
        </button>
      ) : null}
      <button
        type="button"
        data-testid={`ed-refer-cmht-${movement.id}`}
        data-action={`ed-refer-cmht-${movement.id}`}
        aria-disabled={cmhtBlocked ? "true" : undefined}
        aria-describedby={cmhtBlocked ? `ward-ed-cmht-unavailable-${movement.id}` : undefined}
        title={cmhtBlocked ?? undefined}
        aria-expanded={communityReferralOpenFor === movement.id}
        className={styles.declineButton}
        onClick={
          cmhtBlocked
            ? ignoreUnavailableActivation
            : () => {
                // Each opening starts unset, so a team or purpose chosen for another person is never carried over.
                setCommunityTeamChoice("");
                setCommunityPurposeChoice("");
                setCommunityReferralOpenFor(communityReferralOpenFor === movement.id ? undefined : movement.id);
              }
        }
      >
        Refer to a community team
      </button>
      {note("cmht", unavailable.cmht)}
      {/* Item 2, step B1 (D-296, question 6): correct when the person reached this ED. */}
      {canChangeEdArrival(movement) ? (
        <button
          type="button"
          data-testid={`ward-ed-change-arrival-${movement.id}`}
          aria-haspopup="dialog"
          className={styles.declineButton}
          onClick={() => openEdArrivalCorrection(movement.id)}
        >
          {edArrivalActionLabel(movement)}
        </button>
      ) : null}
    </>
  );
}

/** The person sheet's actions group: Left the department, the withdrawal reason, or every action. */
export function renderEdRowNextGroup(
  row: EdBoardRowModel,
  ctx: EdScreenContext,
  menuItems: ReactNode,
  facts: EdRowFacts,
  /**
   * Lays the actions out as the desktop menu does (groups, "Not available yet"). Passed in, not
   * imported, because `ed-board-controls.tsx` imports this file. Without it the list stays flat.
   */
  actionList?: (parts: { onEditPresentation: () => void; onEditPlan: () => void; children: ReactNode }) => ReactNode,
): ReactNode {
  const editPresentation = () => document.getElementById(`ward-ed-outstanding-${row.movement.id}`)?.click();
  const editPlan = () => document.getElementById(`ward-ed-plan-${row.movement.id}`)?.click();
  const { movement, patientInfo } = row;
  const { boardTable, phoneSheetReason, setPhoneSheetReason } = ctx;
  const { unavailableFacts, transportNoticeFact, extensionHistoryFacts, withdrawUnavailableFact, cmhtNoticeFact } =
    facts;
  return (
    <>
      {(movement.edOutcome !== undefined && !movement.leftDepartmentAt) || stillInEdAfterClosure(movement) ? (
        <div className={styles.tableActionGroup} data-unfolded="true">
          <EdConfirmedStep
            label={stillInEdAfterClosure(movement) ? "Close" : "Left the department"}
            title={`${patientInfo.displayName} has left the department?`}
            consequence="This takes them off this board. Undo is offered once recorded."
            who={patientInfo.displayName}
            umrn={patientInfo.umrn}
            testId={`ward-ed-mark-left-${movement.id}`}
            className={`${styles.acceptButton} ${styles.primaryActionButton}`}
            onConfirm={() =>
              ctx.recordEdEnding
                ? ctx.recordEdEnding({ type: "RECORD_LEFT_DEPARTMENT", movementId: movement.id })
                : ctx.raise("RECORD_LEFT_DEPARTMENT", { movementId: movement.id })
            }
          />
        </div>
      ) : movement.closure ? (
        /*
         * Ward Lead audit (2026-09-17): an ED-initiated withdrawal
         * (`WITHDRAW_REFERRAL`, both its pre- and post-acceptance branches
         * when dispatched as `"ed"`) now stays on this board — see
         * `patients` above — but every control below dispatches an event
         * `RECORD_ED_OUTCOME`/`RECORD_EXAMINATION`/etc. the reducer always
         * refuses once `movement.closure` is set, so none of them are
         * offered here. Only the reason is shown; there is nothing left to
         * do with a withdrawn record. (The `edOutcome` branch above is
         * checked FIRST because `RECORD_ED_OUTCOME` also sets `closure` —
         * this branch must only catch the withdrawal shape, never that one.)
         */
        <p className={styles.sub} data-testid={`ward-ed-withdrawn-reason-${movement.id}`}>
          Withdrawn: {movement.closure.reason}
        </p>
      ) : (
        <>
          <div
            className={styles.phoneSheetActions}
            role="group"
            aria-label={`Actions for ${patientInfo.formalName}`}
            data-testid={`ward-ed-phone-actions-${movement.id}`}
            onClickCapture={(event) => {
              const button = event.target instanceof Element ? event.target.closest("button") : null;
              // A greyed action whose note opens its own reason in place needs no second copy below.
              setPhoneSheetReason(
                button?.getAttribute("aria-disabled") === "true" &&
                  !button.nextElementSibling?.hasAttribute("data-unavailable-detail")
                  ? button.title || undefined
                  : undefined,
              );
            }}
          >
            {actionList ? (
              actionList({ onEditPresentation: editPresentation, onEditPlan: editPlan, children: menuItems })
            ) : (
              <>
                <button type="button" onClick={editPresentation}>
                  Edit presentation
                </button>
                <button type="button" onClick={editPlan}>
                  Edit plan
                </button>
                {menuItems}
              </>
            )}
          </div>
          {phoneSheetReason ? (
            <p className={styles.phoneSheetReason} role="status">
              {phoneSheetReason}
            </p>
          ) : null}
          {boardTable ? null : unavailableFacts}
          {boardTable ? null : transportNoticeFact}
          {boardTable ? null : extensionHistoryFacts}
          {boardTable ? null : withdrawUnavailableFact}
          {boardTable ? null : cmhtNoticeFact}
        </>
      )}
    </>
  );
}
