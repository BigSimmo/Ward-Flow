"use client";

import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { WardUnresolvedBody } from "@/components/ward-management/ward-unresolved-body";
import {
  ChevronLeft,
  ChevronRight,
  ChevronRight as RowChevron,
  History,
  ShieldCheck,
  UserRound,
  Info,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { capacityBreakdown } from "@/components/ward-management/ward-bed-availability";
import { pullHoldText } from "@/components/ward-management/ward-bed-hold";
import {
  elapsedLabel,
  eligibilityWarning,
  isOpen,
  restrictionNotice,
} from "@/components/ward-management/ward-derivations";
import {
  checkedGates,
  eligibility,
  gateMark,
  wardFacingGateDetail,
  withReadyWords,
} from "@/components/ward-management/ward-eligibility";
import { BED_STATE_LABELS, bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { formatWardOccupancy, wardOccupancy } from "@/components/ward-management/ward-occupancy";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardModalFocus, useWardPageScrollLock } from "@/components/ward-management/ward-modal-focus";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";
import { ignoreUnavailableActivation } from "@/components/ui-primitives";
import { offeredForReady, readyPartition } from "@/components/ward-management/ward-shared-ready";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { usePermitFor } from "@/components/ward-management/shell/use-permit";
import { dispatchPermission } from "@/components/ward-management/ward-role-permissions";
import type { Change } from "@/components/ward-management/ward-permit";
import { DECLINE_REASON_LABELS } from "@/components/ward-management/ward-referrals";
import { CardSafetyTags } from "@/components/ward-management/patients/card-safety-tags";
import { ArrivalStaffingNote } from "@/components/ward-management/ward-arrival-staffing-note";
import { referralDated } from "@/components/ward-management/referrals/referral-inbox";
import { bedCountMarker } from "@/components/ward-management/ward-bed-count-marker";
import { undoneToastTitle, useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { HIGH_ACUITY_STAFFING_REFUSAL, OVERRIDE_REASON_REQUIRED } from "@/components/ward-management/ward-flow-reducer";
import {
  EXTRA_TRAVEL_HOLD_MINUTES,
  MOVEMENT_DECLINE_REASONS,
  type DeclineReason,
  type Movement,
  type Unit,
} from "@/components/ward-management/ward-model";
import { OVERRIDE_REASONS, type OverrideReason } from "@/components/ward-management/ward-change-reasons";
import { WARD_GATE_LABELS, wardSafeRejectionReason } from "./ward-rejection-text";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { recordedMovementMedicalClearance } from "@/components/ward-management/ward-medical-clearance";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import {
  Hero,
  HeroStat,
  LiveChip,
  OccupancyRing,
  Stepper,
  StatusGlyph,
  buttonClass,
  useIsPhone,
  PhoneSheet,
  ShowMoreRow,
  EmptyState,
} from "@/components/wf";
import { MissingValue } from "@/components/wf/missing-value";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { agoMinutes } from "@/components/ward-management/ward-ago-text";
import { DeclineReasonText, declineReasonHintId } from "./ward-decline-reason-text";
import { declineReasonWaitlists } from "./ward-decline-toast-text";
import styles from "./ward-answer-view.module.css";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import footerStyles from "@/components/ward-management/shell/ward-prototype-footer.module.css";
import { useWardCommandCompletion, wardCommandFailure } from "./use-ward-command-completion";
import { DeclineFailureNote, useAnswerToast, useAwaitingFocus, useDeclineFailure } from "./ward-answer-feedback";
import {
  canSubmitDecline,
  canSubmitOverride,
  DECLINE_SUBMIT_UNAVAILABLE_REASON,
  OVERRIDE_SUBMIT_UNAVAILABLE_REASON,
} from "./ward-home-tab-model";
import { declineTargetLeftNote } from "./decline-target-left";
import { WardAcceptDialog } from "./ward-answer-accept-dialog";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { isConstantObservation, observationSummary } from "@/components/ward-management/ward-observation";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { identityAbsenceNote } from "./ward-screen-derivations";
import { WardAnswerCensus } from "./ward-answer-census";
import { isSecondRowTap, onRowTap } from "@/components/ward-management/row-tap-guard";
import { wardRecentAnswers } from "./ward-recent-answers";
import { ED_ARRIVAL_NOT_RECORDED, edWaitStart } from "@/components/ward-management/ward-shared-figures";

const ANSWER_ALERT_LINE = CLINICAL_VALUES.bedAlertLine.value; // the hero ring's signed alert line
const ANSWER_MARKER_TICK = CLINICAL_VALUES.bedMarkerTick.value; // D-438: the 85% marker tick only

const WARD_ACTION_REJECTION_LABELS: Record<string, string> = {
  ACCEPT_IN_PRINCIPLE: "Accept",
  PULL_PATIENT: "Pull the bed",
  PATIENT_ARRIVED: "Check-in",
};

// Owner, 26 Sept 2026: the patient's name, not the WF journey number.
function referralAnswerBlocked(movement: Movement, unit: Unit, who?: string): string | undefined {
  if (movement.acceptedUnitId !== undefined && movement.acceptedUnitId !== unit.id) {
    return `${who ?? "This patient"} was already accepted by another ward.`;
  }
  return undefined;
}

export interface WardAnswerViewProps {
  unitId: string;
  /** The request to open on, when a link names one; otherwise the longest wait. */
  initialMovementId?: string;
  /**
   * Simplification 26 Nov 2026 (area 3, item 2): drawn inside the Ward page's Referrals tab. No hero,
   * no Confirm your beds form, no census and no Recent answers (the Ward hero, its Confirm numbers
   * dialog and the tab's "This ward's answers" rail carry those); Previous and Next sit in the head.
   */
  embedded?: boolean;
  /**
   * FE-16: the tab's own accept step. Accepting the last request takes this panel away, so the message
   * and Undo (D-192 item 3) are raised by the tab, which stays. Left out, this view raises them.
   */
  acceptStep?: ReturnType<typeof useUndoableStep>["run"];
}

/** A decline reason in the one list's wording (D-78); a value off the list shows as written. */
/** Why Accept waits: the pull time limit starts with nothing chosen (Josh, 31 Oct 2026). */

/** Said when a decline's Undo did not save (refused, or the save failed). */
const DECLINE_UNDO_NOT_RECORDED = "Undo was not recorded. Nothing was changed.";

function declineReasonLabel(reason: DeclineReason): string {
  return DECLINE_REASON_LABELS[reason] ?? reason.replace(/_/g, " ");
}

/**
 * Redesign (approved by Josh, 31 Oct 2026): with nothing to answer the Bed request panel is one line;
 * the Census squares are filled by state (ready, pulled, closed, occupied) with a key of the same
 * counts. Confirm your beds keeps its stepper and Confirm; Recent answers and "writes to this ward
 * only" stay as they are.
 */
export function WardAnswerView({ unitId, initialMovementId, embedded = false, acceptStep }: WardAnswerViewProps) {
  const [, startTransition] = useTransition();
  const {
    movements,
    units,
    bedReleases,
    leaveBeds,
    admissions,
    dispatch,
    rejections,
    resolvePatientIdentity,
    configuration,
    dayZero,
    wardReferralInbox,
  } = useWardFlowSelect(
    "movements",
    "units",
    "bedReleases",
    "leaveBeds",
    "admissions",
    "dispatch",
    "rejections",
    "resolvePatientIdentity",
    "configuration",
    "dayZero",
    "wardReferralInbox",
  );
  const now = useWardFlowClock();
  const raise = useWardRaise("ward");
  const unit = units.find((candidate) => candidate.id === unitId);
  // D-117 item 3: only the referrals sent to this ward (FD-23) feed the card's flags, dated by the referral (H10).
  const wardReferrals = useMemo(() => referralDated(unit && wardReferralInbox?.(unit.id)), [wardReferralInbox, unit]);

  // CS-08 / Notices option A: hold by journey id, not list position; a Notices link opens its named request.
  const [answerSelection, setAnswerSelection] = useState<{ id?: string; index: number; name?: string }>({
    id: initialMovementId,
    index: 0,
  });
  const [answeredHereId, setAnsweredHereId] = useState<string>();
  // Phone (v10): its own layout. The facts show four until asked, the ISBAR summary and the
  // ward's gates fold, and the beds, census and answers are rows that open in place.
  const isPhone = useIsPhone();
  const [showAllFacts, setShowAllFacts] = useState(false);
  // Phone (v10): the gates, beds, census and answers rows each open their panel as a bottom sheet.
  const [phoneSheet, setPhoneSheet] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState<OverrideReason | undefined>(undefined);
  const [numConsulted, setNumConsulted] = useState(false);
  const [declineOpenFor, setDeclineOpenFor] = useState<string | undefined>(undefined);
  useHoldOpenForm(declineOpenFor !== undefined); // Audit CS3-01: held from opening; one referral at a time.
  const [declineReason, setDeclineReason] = useState<DeclineReason | undefined>(undefined);
  const [declineNudge, setDeclineNudge] = useState(false);
  const declinePendingRef = useRef(false);
  const [declinePending, setDeclinePending] = useState(false);
  const [capacityDraft, setCapacityDraft] = useState<{ unitId: string; revision: number; value: string }>();
  const capacityRevision = unit?.allocatable.revision ?? 0;
  const completeCommand = useWardCommandCompletion();
  const [capacitySave, setCapacitySave] = useState<{
    unitId: string;
    state: "saving" | "saved" | "failed";
    at?: Instant;
  }>();
  // D-496 item 3: the stepper starts at and means the shared Ready. A16-25 (3.4): the ward's named
  // holds, as its board counts them, so Ready matches Capacity.
  const holds = networkNamedHolds(movements, wardReferralInbox?.(unitId) ?? []);
  const readyNow = unit ? readyPartition(unit, admissions, bedReleases, holds).ready : 0;
  const capacityValue =
    capacityDraft?.unitId === unitId && capacityDraft.revision === capacityRevision
      ? capacityDraft.value
      : String(readyNow);

  // Modal & interactive state. The accept dialog belongs to one journey id (CS-08).
  const [acceptModalFor, setAcceptModalFor] = useState<string>();
  // D-75 item 5: the accepting ward can ask for the extra-travel bed hold (`ACCEPT_IN_PRINCIPLE.extendedHold`).
  // The choice belongs to the request it was made for (CS-08), so it never carries to the next one.
  const [holdChoice, setHoldChoice] = useState<{ movementId: string; extended: boolean }>();
  const extendedHoldFor = (movementId: string | undefined) =>
    movementId !== undefined && holdChoice?.movementId === movementId && holdChoice.extended;
  const chooseHold = (movementId: string, extended: boolean) => setHoldChoice({ movementId, extended });
  // Item 26 (30 Nov 2026 rulings): the standard pull time limit starts chosen for every request,
  // amending the 31 Oct 2026 "nothing pre-selected" rule for this choice only.
  const holdChoices = [
    { extended: false, label: `${pullHoldText(configuration.pullHoldMinutes)} standard` },
    {
      extended: true,
      label: `${pullHoldText(configuration.pullHoldMinutes + EXTRA_TRAVEL_HOLD_MINUTES)} with extra travel`,
    },
  ];
  const { toastMessage, setToastMessage, triggerToast, toastDeclined } = useAnswerToast();
  const decline = useDeclineFailure(triggerToast);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const declineFormRef = useRef<HTMLFormElement | null>(null);

  // A response belongs to the attempt that preceded it, without reading a mutable ref in render.
  const [priorRejectionCount, setPriorRejectionCount] = useState<number>();
  const newestRejection =
    priorRejectionCount !== undefined && rejections.length > priorRejectionCount
      ? rejections[rejections.length - 1]
      : undefined;
  const lastActionRejection =
    newestRejection?.attempted === "ACCEPT_IN_PRINCIPLE" || newestRejection?.attempted === "PULL_PATIENT"
      ? newestRejection
      : undefined;

  // Opening Decline moves focus to the first reason, which also scrolls the reasons into view.
  useEffect(() => {
    if (!declineOpenFor || isPhone) return;
    declineFormRef.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
  }, [declineOpenFor, isPhone]);

  // v10 pass 3: Accept dispatches at once and offers Undo on the layout's toast; this page's own
  // toast line carries the outcome where no toast region is mounted.
  const routeRole = useRouteRole();
  // Desks-R2-1 (AK-A-03): the site bed manager confirms beds as itself; sent as the ward, the server
  // refuses it ("not part of your role"), as the ward screen's own confirm already knows.
  const raiseCapacity = useWardRaise(routeRole === "bed_manager" ? "bed_manager" : "ward");
  // Josh, 14 Nov 2026 (AK-A-03, D-192 item 5): a desk whose role may not answer referrals (the site
  // bed manager) is not shown Decline or Accept, only one quiet line naming who answers.
  // D-223: permit() asks the role and this ward's place for each request, so a desk that can never
  // answer it is not offered Decline or Accept.
  const permitFor = usePermitFor();
  const { run: ownStep } = useUndoableStep({
    dispatch,
    rejections,
    now,
    routeRole,
    onMessage: triggerToast,
    sayRefusal: wardSafeRejectionReason,
  });
  const runStep = acceptStep ?? ownStep;

  const hasUnsavedAnswerDraft = Boolean(
    declineReason !== undefined ||
    overrideReason !== undefined ||
    numConsulted ||
    (capacityDraft?.unitId === unitId &&
      capacityDraft.revision === capacityRevision &&
      capacityDraft.value !== String(readyNow)),
  );
  useDirtyStateGuard({ isDirty: hasUnsavedAnswerDraft });

  // A1-9 (audit round 2): longest wait first, as the Referrals board orders its queue.
  const incoming = useMemo(
    () =>
      !unit
        ? []
        : movements
            .filter(
              (movement) =>
                isOpen(movement) && movement.stage === "destination_review" && awaitingWardAnswer(movement, unit.id),
            )
            .sort((left, right) => left.openedAt - right.openedAt),
    [movements, unit],
  );
  const { awaitingRef, markAccepted } = useAwaitingFocus(incoming);
  const acceptModalMovement = incoming.find((movement) => movement.id === acceptModalFor);
  const acceptModalOpen = acceptModalMovement !== undefined;
  useWardModalFocus(acceptModalOpen, modalRef, () => {
    setAcceptModalFor(undefined);
    setHoldChoice(undefined);
    (openerRef.current ?? triggerRef.current)?.focus();
  });
  // Hooks run before the early return below; the accept sheet only opens on a ward's incoming answer.
  useWardPageScrollLock(acceptModalOpen);
  const recentAnswers = useMemo(() => (!unit ? [] : wardRecentAnswers(movements, unit.id)), [movements, unit]);

  if (!unit) {
    return (
      <div className={styles.answerScreen} data-testid="ward-unit-screen">
        <main id="main-content" className={styles.workspace}>
          <WardUnresolvedBody unitId={unitId} testId="ward-unit-unresolved" />
        </main>
      </div>
    );
  }

  const currentUnit = unit;
  const breakdown = capacityBreakdown(currentUnit, bedReleases, leaveBeds, now);
  // The ruled four boxes for the census grid below; "Held" is kept for a leave bed only.
  const states = bedStates(currentUnit, admissions, bedReleases, leaveBeds, holds);
  // The one occupancy figure (Occupied + Pulled, `ward-occupancy.ts`), the same as the Ward page.
  const occupancy = wardOccupancy([currentUnit], admissions, bedReleases);
  // D-179 item 8 (Josh, 13 Nov 2026): Ready leaves out a bed still being made ready; it is counted
  // on its own, from the same `bedStates` call, and may still be pulled (D-181 item 5).
  const pendingPreparation = states.beingMadeReady;
  const heldIndex = incoming.findIndex((movement) => movement.id === answerSelection.id);
  const activeAnswerIndex =
    heldIndex >= 0 ? heldIndex : Math.min(answerSelection.index, Math.max(incoming.length - 1, 0));
  // Audit 24-1 D-01: a shown or linked request that leaves elsewhere keeps its place (no swap).
  const answeredHere = answerSelection.id === answeredHereId && lastActionRejection?.movementId !== answeredHereId;
  const linked = answerSelection.name ? undefined : movements.find((m) => m.id === (initialMovementId ?? null));
  const leftName = answerSelection.name ?? (linked && resolvePatientIdentity(linked).formalName);
  // Simplification 26 Nov 2026 (REPAIR 1): a named or held request that is no longer waiting says so
  // and never swaps for another, even when its name is unknown or nothing else is waiting.
  const selectionLeft = heldIndex < 0 && answerSelection.id !== undefined && !answeredHere;
  const activeMovement = selectionLeft ? undefined : incoming[activeAnswerIndex];
  const pick = (index: number, movement = incoming[index]) => {
    if (movement?.id !== answerSelection.id) {
      setOverrideReason(undefined);
      setNumConsulted(false);
    }
    setAnswerSelection({ id: movement?.id, index, name: movement && resolvePatientIdentity(movement).formalName });
  };
  if (activeMovement && answerSelection.id !== activeMovement.id) pick(activeAnswerIndex, activeMovement);
  const selectAnswer = (index: number) => {
    setAnsweredHereId(undefined);
    pick(index);
    setHoldChoice(undefined);
  };
  // CS-08: close when the original request has left; never confirm the next person in its place.
  const phoneAcceptLeft = phoneSheet === "accept" && answerSelection.id !== undefined && heldIndex < 0;
  if ((acceptModalFor !== undefined && !acceptModalOpen) || phoneAcceptLeft) {
    setAcceptModalFor(undefined);
    if (phoneAcceptLeft) setPhoneSheet(null);
    setToastMessage({ message: "This request was answered or withdrawn.", warning: true });
  }
  // A4-10 (H-0121): a decline form goes with its row and says nothing; the empty cards say why.
  const declineLeftNote = declineTargetLeftNote(declineOpenFor, incoming, recentAnswers, (id) =>
    movements.some((m) => m.id === id && m.withdrawnReferrals.some((entry) => entry.unitId === currentUnit.id)),
  );
  function openPhoneAccept() {
    selectAnswer(activeAnswerIndex);
    setHoldChoice(undefined);
    setPhoneSheet("accept");
  }

  function toggleDecline(movementId: string) {
    if (declinePendingRef.current) return;
    startTransition(() => {
      setDeclineOpenFor((current) => (current === movementId ? undefined : movementId));
      setDeclineReason(undefined);
      setDeclineNudge(false);
    });
  }

  function submitDecline(event: FormEvent<HTMLFormElement>, movementId: string) {
    event.preventDefault();
    void confirmDecline(movementId);
  }

  /** Desktop and phone keep the reason until this particular command is accepted. */
  async function confirmDecline(movementId: string) {
    if (declinePendingRef.current) return;
    if (!canSubmitDecline(declineReason)) {
      setDeclineNudge(true);
      return;
    }
    setDeclineNudge(false);
    setPriorRejectionCount(rejections.length);
    setAnsweredHereId(movementId);
    decline.clear();
    declinePendingRef.current = true;
    setDeclinePending(true);
    const declined = incoming.find((movement) => movement.id === movementId);
    const who = declined ? resolvePatientIdentity(declined).formalName : undefined;
    try {
      const outcome = await raise("DECLINE", {
        movementId,
        unitId: currentUnit.id,
        actingUnitId: currentUnit.id,
        reason: declineReason,
      });
      if (outcome?.status === "accepted" && outcome.isCurrent?.() !== false) {
        setDeclineOpenFor(undefined);
        setDeclineReason(undefined);
        // D-271 (2): Undo takes back exactly this decline (or waitlist), this ward's own.
        const step = outcome.undoStep;
        const recordSeq =
          step?.undoType === "UNDO_WARD_DECLINE" && step.subjectId === movementId ? step.seq : undefined;
        const unitIdHere = currentUnit.id;
        const waitlisted = declineReasonWaitlists(declineReason);
        toastDeclined(
          declineReason,
          who,
          recordSeq === undefined
            ? undefined
            : () => {
                void Promise.resolve(
                  raise("UNDO_WARD_DECLINE", { movementId, actingUnitId: unitIdHere, recordSeq }),
                ).then(
                  (undone) => {
                    if (!undone || undone.status === "accepted")
                      triggerToast(undoneToastTitle(waitlisted ? "Waiting list place" : "Decline", who));
                    else
                      triggerToast(
                        undone.message ? refusalReasonText(undone.message) : DECLINE_UNDO_NOT_RECORDED,
                        "warning",
                      );
                  },
                  () => triggerToast(DECLINE_UNDO_NOT_RECORDED, "warning"),
                );
              },
          now,
        );
      } else {
        setAnsweredHereId(undefined);
        decline.fail(movementId, outcome?.message ? refusalReasonText(outcome.message) : undefined);
      }
    } catch {
      setAnsweredHereId(undefined);
      decline.fail(movementId);
    } finally {
      declinePendingRef.current = false;
      setDeclinePending(false);
    }
  }

  function handleAccept(movementId: string, withExtendedHold = false) {
    markAccepted(0);
    setPriorRejectionCount(rejections.length);
    setAnsweredHereId(movementId);
    const unitIdHere = currentUnit.id;
    const accepted = incoming.find((movement) => movement.id === movementId);
    const who = accepted ? resolvePatientIdentity(accepted).formalName : undefined;
    // v10 pass 3: Accept, then Undo on the toast (`UNDO_ACCEPT_IN_PRINCIPLE`, this ward's own).
    // Owner, 26 Sept 2026: no WF journey number in a person-facing toast; it names the person (24-1 B-08).
    runStep(
      {
        type: "ACCEPT_IN_PRINCIPLE",
        role: "ward",
        now,
        movementId,
        unitId: unitIdHere,
        actingUnitId: unitIdHere,
        ...(withExtendedHold ? { extendedHold: true as const } : {}),
      },
      {
        success: who ? `Accepted in principle for ${who}` : "Accepted in principle",
        // D-125 (audit M2): a refusal names the person too.
        who,
        undo: (at) => ({
          type: "UNDO_ACCEPT_IN_PRINCIPLE",
          role: "ward",
          now: at,
          movementId,
          actingUnitId: unitIdHere,
        }),
        undone: "Undone: Acceptance · The referral is back with this ward",
      },
    );
    setAcceptModalFor(undefined);
    // The choice stays, keyed to this request, so an override reason sends it again.
  }

  function submitOverride(event: FormEvent<HTMLFormElement>, movementId: string) {
    event.preventDefault();
    if (!overrideReason || !lastActionRejection) return;
    const attempted = lastActionRejection.attempted;
    if (attempted !== "ACCEPT_IN_PRINCIPLE" && attempted !== "PULL_PATIENT") return;
    const isAcuityRefusal = lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL);
    if (!canSubmitOverride(overrideReason, isAcuityRefusal, numConsulted)) return;
    setPriorRejectionCount(rejections.length);
    setAnsweredHereId(movementId);
    if (attempted === "ACCEPT_IN_PRINCIPLE") {
      raise("ACCEPT_IN_PRINCIPLE", {
        movementId,
        unitId: currentUnit.id,
        actingUnitId: currentUnit.id,
        overrideReason,
        ...(extendedHoldFor(movementId) ? { extendedHold: true as const } : {}),
      });
    } else {
      raise("PULL_PATIENT", {
        movementId,
        unitId: currentUnit.id,
        actingUnitId: currentUnit.id,
        overrideReason,
        numConsulted: isAcuityRefusal && numConsulted ? true : undefined,
      });
    }
    setOverrideReason(undefined);
    setNumConsulted(false);
  }
  function submitCapacity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(capacityValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setCapacitySave({ unitId: currentUnit.id, state: "saving" });
    // R-BEDS-18: one status line, moved by the server's own answer, so it clears when the save lands.
    completeCommand(
      `capacity:${currentUnit.id}`,
      () =>
        raiseCapacity("CONFIRM_CAPACITY", {
          unitId: currentUnit.id,
          actingUnitId: currentUnit.id,
          // The record keeps the offered count: beds being made ready or named are added back.
          value: offeredForReady(currentUnit, admissions, bedReleases, holds, Math.floor(parsed)),
          expectedRevision: capacityRevision,
        }),
      (outcome) =>
        setCapacitySave(
          wardCommandFailure(outcome)
            ? { unitId: currentUnit.id, state: "failed" }
            : { unitId: currentUnit.id, state: "saved", at: now },
        ),
    );
  }

  // The request waiting longest, for the hero's sub line.
  // Item 2c (D-296): the oldest wait leaves out anyone with no ED arrival recorded.
  const oldestWaiting = [...incoming]
    .filter((movement) => edWaitStart(movement) !== undefined)
    .sort((left, right) => left.openedAt - right.openedAt)[0];

  const phoneGatesVerdict = activeMovement
    ? withReadyWords(eligibility(activeMovement, unit, now), readyNow)
    : undefined;
  const identityNote = activeMovement && identityAbsenceNote(resolvePatientIdentity(activeMovement));
  const phoneGates = phoneGatesVerdict
    ? {
        pass: checkedGates(phoneGatesVerdict.gates).filter((gate) => gate.pass).length,
        total: checkedGates(phoneGatesVerdict.gates).length,
      }
    : undefined;

  /** Phone: the ward's own gates sit under one row saying whether this patient fits; it opens them as a sheet. */
  function phoneGatesSection(section: ReactNode, pass: number, total: number) {
    if (!isPhone) return section;
    return (
      <>
        <button
          type="button"
          className={styles.phoneGates}
          aria-haspopup="dialog"
          data-testid="ward-answer-fold-gates"
          onClick={() => {
            setPhoneSheet("gates");
          }}
        >
          <StatusGlyph tone={pass === total ? "success" : "warning"} size={10} />
          <span className={styles.phoneFoldText}>
            <span className={styles.phoneFoldTitle}>{pass === total ? "Passes bed checks" : "Check the gates"}</span>
            <span className={styles.phoneFoldLine}>
              <span className={styles.phoneGatesCount}>
                {pass}/{total}
              </span>{" "}
              of this ward&rsquo;s own gates pass
            </span>
          </span>
          <RowChevron strokeWidth={1.75} size={16} aria-hidden="true" className={styles.phoneFoldChevron} />
        </button>
        <PhoneSheet
          open={phoneSheet === "gates"}
          onClose={() => {
            setPhoneSheet(null);
          }}
          title="This ward's own gates"
          description={`Checked against ${currentUnit.name} now`}
          height="tall"
        >
          <div className={`${styles.phoneSheetScope} ${styles.phoneSheetGates}`}>{section}</div>
        </PhoneSheet>
      </>
    );
  }

  /** Phone: a panel is one row (title, one line, a count) that opens it as a bottom sheet. */
  function phoneFold(id: string, title: string, line: ReactNode, count: ReactNode, panel: ReactNode) {
    if (!isPhone) return panel;
    const description =
      id === "capacity"
        ? `Writes to ${currentUnit.name} only`
        : id === "history"
          ? "Recorded acceptances and declines for this ward"
          : id === "census"
            ? `${currentUnit.beds} beds · ${states.ready} ready`
            : undefined;
    return (
      <>
        <button
          type="button"
          className={styles.phoneFold}
          aria-haspopup="dialog"
          data-testid={`ward-answer-fold-${id}`}
          onClick={() => {
            setPhoneSheet(id);
          }}
        >
          <span className={styles.phoneFoldText}>
            <span className={styles.phoneFoldTitle}>{title}</span>
            <span className={styles.phoneFoldLine}>{line}</span>
          </span>
          <span className={styles.phoneFoldCount}>{count}</span>
          <RowChevron strokeWidth={1.75} size={16} aria-hidden="true" className={styles.phoneFoldChevron} />
        </button>
        <PhoneSheet
          open={phoneSheet === id}
          onClose={() => {
            setPhoneSheet(null);
          }}
          title={title}
          description={description}
        >
          <div className={`${styles.phoneSheetScope} ${styles.phoneFoldBody}`}>{panel}</div>
        </PhoneSheet>
      </>
    );
  }

  // Fix plan item 10: incoming patients on a constant observation level, accepted here and still open
  // (audit 24-4 NA2-12: a closed journey is no longer incoming).
  const activeSpeciallingCount = movements.filter(
    (m) => isOpen(m) && isConstantObservation(m.observation) && m.acceptedUnitId === unit.id,
  ).length;

  /** Previous and Next show only when there is more than one request to step through. */
  // Audit two #60 (P61): `compact` is the pager in the referral panel's head, two ghost icon buttons
  // either side of "2 of 5", for the Referrals tab where the embedded title went.
  function answerNav(variant: "onHero" | "sec" | "ghost", compact = false) {
    return (
      <span
        className={compact ? `${styles.heroNav} ${styles.panelNav}` : styles.heroNav}
        role="group"
        aria-label="Bed request position"
      >
        <button
          type="button"
          className={buttonClass({ variant, size: "sm", iconOnly: compact })}
          aria-disabled={activeAnswerIndex === 0 ? "true" : undefined}
          aria-describedby={activeAnswerIndex === 0 ? "ward-answer-prev-reason" : undefined}
          title={activeAnswerIndex === 0 ? "Already on the first request." : undefined}
          onClick={(event) => {
            if (activeAnswerIndex === 0) {
              ignoreUnavailableActivation(event);
              return;
            }
            selectAnswer(activeAnswerIndex - 1);
          }}
        >
          <ChevronLeft strokeWidth={1.75} size={14} aria-hidden="true" />
          {compact ? <span className="sr-only">Previous request</span> : "Previous"}
        </button>
        {activeAnswerIndex === 0 ? (
          <span id="ward-answer-prev-reason" className="sr-only">
            Already on the first request.
          </span>
        ) : null}
        <span className={styles.heroNavPos}>
          {compact ? null : "Request "}
          <b>{activeAnswerIndex + 1}</b> of <b>{incoming.length}</b>
        </span>
        <button
          type="button"
          className={buttonClass({ variant, size: "sm", iconOnly: compact })}
          aria-disabled={activeAnswerIndex >= incoming.length - 1 ? "true" : undefined}
          aria-describedby={activeAnswerIndex >= incoming.length - 1 ? "ward-answer-next-reason" : undefined}
          title={activeAnswerIndex >= incoming.length - 1 ? "Already on the last request." : undefined}
          onClick={(event) => {
            if (activeAnswerIndex >= incoming.length - 1) {
              ignoreUnavailableActivation(event);
              return;
            }
            selectAnswer(activeAnswerIndex + 1);
          }}
        >
          {compact ? <span className="sr-only">Next request</span> : "Next"}
          <ChevronRight strokeWidth={1.75} size={14} aria-hidden="true" />
        </button>
        {activeAnswerIndex >= incoming.length - 1 ? (
          <span id="ward-answer-next-reason" className="sr-only">
            Already on the last request.
          </span>
        ) : null}
      </span>
    );
  }

  const Workspace = embedded ? "div" : "main";

  return (
    <div
      className={styles.answerScreen}
      data-testid={embedded ? "ward-referrals-answer" : "ward-unit-screen"}
      data-embedded={embedded ? "true" : undefined}
    >
      {/* Audit two #60 (P61): in the Referrals tab the tab names the panel, so the embedded title
          went; the pager sits in the referral panel's head. */}
      {embedded ? null : (
        <div className={styles.answerTop}>
          <Hero
            level={1}
            eyebrow={
              isPhone
                ? `Ward answer · ${unit.name}`
                : `Ward answer · ${siteByCode(unit.siteCode)?.name ?? unit.siteCode}${unitHealthService(unit) ? ` · ${unitHealthService(unit)}` : ""}`
            }
            // One title on every device (device audit, 11 Oct 2026; the build guide's "Nothing to answer").
            title={
              incoming.length === 0
                ? "Nothing to answer"
                : `${incoming.length} ${incoming.length === 1 ? "request" : "requests"} to answer`
            }
            titleMeta={
              isPhone
                ? activeMovement
                  ? `Tier ${activeMovement.urgency} · ${edWaitStart(activeMovement) === undefined ? ED_ARRIVAL_NOT_RECORDED : `waiting ${elapsedLabel(activeMovement, now).replace(/ waiting$/, "")}`} · from an ED`
                  : // Round 2: the Ready figure below carries the bed count, so the line keeps only the last answer.
                    recentAnswers[0]?.at !== undefined
                    ? `Last answer at ${formatInstantWithDay(recentAnswers[0].at, now)}`
                    : undefined
                : undefined
            }
            stats={
              isPhone ? (
                <>
                  <HeroStat value={states.ready} label="Ready" tone="success" />
                  <HeroStat value={formatWardOccupancy(occupancy)} label="In use" />
                  {phoneGates ? (
                    <HeroStat
                      value={`${phoneGates.pass}/${phoneGates.total}`}
                      label="Gates pass"
                      tone={phoneGates.pass === phoneGates.total ? "success" : "warning"}
                    />
                  ) : (
                    <HeroStat value={recentAnswers.length} label="Answers" />
                  )}
                </>
              ) : undefined
            }
            lead={
              isPhone ? undefined : (
                <OccupancyRing
                  percent={occupancy.percent}
                  alertAt={ANSWER_ALERT_LINE}
                  markerAt={ANSWER_MARKER_TICK}
                  scope={unit.name}
                  // Ruling 4 (D-191): the figure reads "In use", as Home and Capacity; at or over the alert
                  // line the amber dot stays, never the words "at risk".
                  status={
                    occupancy.percent !== null && Math.round(occupancy.percent) >= ANSWER_ALERT_LINE
                      ? { tone: "warning", word: `In use, at or over ${ANSWER_ALERT_LINE}%` }
                      : { tone: "success", word: `In use, under ${ANSWER_ALERT_LINE}%` }
                  }
                />
              )
            }
            aside={
              incoming.length > 1 ? (
                <>
                  {isPhone ? <LiveChip state="live" onHero /> : null}
                  {answerNav("onHero")}
                </>
              ) : isPhone ? (
                <LiveChip state="live" onHero />
              ) : null
            }
            bar={
              isPhone ? undefined : (
                <div className={styles.heroChips} role="group" aria-label={`${unit.name} beds`}>
                  {/* Facts, not filters: the same ruled four as the Census below, plus being made ready. */}
                  <HeroStat inline value={states.occupied} label={BED_STATE_LABELS.occupied} />
                  <HeroStat inline value={states.ready} label={BED_STATE_LABELS.ready} tone="success" />
                  {/* U3: no "0 being made ready" chip; it shows only when a bed is being made ready. */}
                  {pendingPreparation > 0 ? (
                    <HeroStat inline value={pendingPreparation} label={BED_STATE_LABELS.beingMadeReady} />
                  ) : null}
                  <HeroStat inline value={states.pulled} label={BED_STATE_LABELS.pulled} />
                  <HeroStat inline value={states.closed} label={BED_STATE_LABELS.closed} />
                </div>
              )
            }
            foot={
              isPhone ? undefined : (
                <span className={styles.heroFoot}>
                  <span className={styles.heroFootMeta}>
                    {unit.name}
                    {oldestWaiting ? (
                      <>
                        {" "}
                        · oldest <b>{elapsedLabel(oldestWaiting, now)}</b>
                      </>
                    ) : null}
                  </span>
                </span>
              )
            }
          />
        </div>
      )}

      <Workspace id={embedded ? undefined : "main-content"} className={styles.workspace}>
        {/* Two-Column Layout Grid */}
        <div className={styles.answerGrid}>
          {/* Left Column: SBAR Clinical Referral Panel */}
          <section
            ref={awaitingRef}
            aria-label="Awaiting your answer"
            className={
              activeMovement
                ? styles.answerSplit
                : incoming.length === 0 && !isPhone
                  ? `${styles.panel} ${styles.allAnsweredPanel}`
                  : styles.panel
            }
            data-empty={incoming.length === 0}
            // Audit four 106: with nothing to answer and no note, the panel (and its "No requests waiting"
            // band, which repeats the title) is not drawn; the grid stays one column for the Census.
            style={incoming.length === 0 && !selectionLeft && !declineLeftNote ? { display: "none" } : undefined}
          >
            {activeMovement || isPhone || incoming.length === 0 ? null : (
              <div className={styles.panelHeader}>
                <div className={styles.panelHeaderLeft}>
                  <h2 className={styles.panelTitle}>Bed request</h2>
                </div>
                <span className={styles.panelSub}>{selectionLeft ? "choose a request" : "none waiting"}</span>
              </div>
            )}

            {/* Round 2: the title already says "Nothing to answer", so the notice is one line on every
                device and says only what happens next. */}
            {incoming.length === 0 && !selectionLeft ? (
              <div className={styles.allAnswered} data-testid="ward-answer-all-answered">
                {declineLeftNote ? <p role="status">{declineLeftNote}</p> : null}
              </div>
            ) : selectionLeft ? (
              <div className={styles.sbarCard} data-testid="ward-answer-selection-left">
                <p role="status">
                  {leftName ? `${leftName}’s request` : "This request"} was answered, withdrawn or has gone.
                </p>
                {incoming.length > 0 ? (
                  <button
                    type="button"
                    className={buttonClass({ variant: "sec", size: "sm" })}
                    onClick={() => selectAnswer(Math.min(activeAnswerIndex, incoming.length - 1))}
                  >
                    Show request {Math.min(activeAnswerIndex, incoming.length - 1) + 1} of {incoming.length}
                  </button>
                ) : null}
              </div>
            ) : activeMovement ? (
              (() => {
                // Owner, 26 Sept 2026: no WF journey number. Josh, 22 Oct 2026: the ward does see the
                // patient's name and UMRN before it answers, never where else they were referred.
                const blocked = referralAnswerBlocked(activeMovement, unit);
                // The kit's phone button (40px, with its 48px invisible cover); the desk keeps the small one.
                const decisionSize = isPhone ? "md" : "sm";
                const notice = restrictionNotice(activeMovement, unit);
                const declineLabel = `Decline for ${resolvePatientIdentity(activeMovement).formalName}`;
                const eligibilityIssue = eligibilityWarning(activeMovement, unit, now);
                const eligibilityVerdict = withReadyWords(eligibility(activeMovement, unit, now), readyNow);
                const failedGateCount = eligibilityVerdict.gates.filter((gate) => !gate.pass).length;
                // Information-only gates (acuity, specialling) are listed but never counted as passing.
                const checkedGateCount = checkedGates(eligibilityVerdict.gates).length;
                const declineOpen = declineOpenFor === activeMovement.id;
                // The route's role decides as before (a bed manager is not shown these, Josh 14 Nov);
                // permit() adds this ward's place.
                const answerFor = (type: "DECLINE" | "ACCEPT_IN_PRINCIPLE") =>
                  ({
                    type,
                    role: routeRole,
                    now,
                    movementId: activeMovement.id,
                    unitId: unit.id,
                    actingUnitId: unit.id,
                  }) as Change;
                const mayAnswer = (type: "DECLINE" | "ACCEPT_IN_PRINCIPLE") =>
                  dispatchPermission(routeRole, type).allowed && permitFor(answerFor(type)).kind !== "never";
                const mayDecline = mayAnswer("DECLINE");
                const mayAccept = mayAnswer("ACCEPT_IN_PRINCIPLE");
                // FD-23: a ward-only view reads no referral records, so the shared reader gets none and
                // returns the movement's own recorded clearance (recording one writes it here too).
                const clearance = recordedMovementMedicalClearance(activeMovement, []);
                // Audit 1, Josh 20 Oct (CS-02, NB-1): recorded facts only; absent reads "Not recorded".
                const sbarSections = (
                  <>
                    <div className={styles.sbarSection}>
                      <span className={styles.sbarTag}>Situation</span>
                      <div className={styles.sbarContent}>
                        {activeMovement.cohort} cohort. {activeMovement.security === "Secure" ? "Locked" : "Open"} bed
                        requested. Legal status: {activeMovement.legalStatus}
                        {activeMovement.legalForm ? `, ${legalFormName(activeMovement.legalForm)}` : ""}.
                      </div>
                    </div>

                    <div className={styles.sbarSection}>
                      <span className={styles.sbarTag}>Assessment</span>
                      <div className={styles.sbarContent} data-testid="ward-answer-assessment">
                        Medical clearance:{" "}
                        {clearance === undefined
                          ? "Not recorded"
                          : clearance.cleared
                            ? `Medically cleared at ${formatInstantWithDay(clearance.at, now)}`
                            : "Recorded as not cleared"}
                        . Observation level: {observationSummary(activeMovement.observation)}.
                        {/* Audit two #60 (P60): the gates card beside this counts the gates. */}
                      </div>
                    </div>
                  </>
                );

                return (
                  <div className={styles.splitGrid} data-testid={`ward-incoming-${activeMovement.id}`}>
                    <div className={styles.referralCard}>
                      <div className={styles.panelHeader}>
                        <div className={styles.panelHeaderLeft}>
                          <span
                            className={styles.answerTier}
                            data-flagged-urgent={activeMovement.flaggedUrgent ? "true" : undefined}
                          >
                            {activeMovement.urgency}
                            <span className="sr-only">
                              {activeMovement.flaggedUrgent ? ", urgent admission enquiry" : ", tier"}
                            </span>
                          </span>
                          <h2 className={styles.panelTitle}>Incoming referral</h2>
                        </div>
                        {embedded && incoming.length > 1 ? answerNav("ghost", true) : null}
                      </div>
                      <div className={styles.sbarCard}>
                        {/* Patient Dossier Header */}
                        {isPhone ? (
                          /* Phone (v10): the person's name and UMRN with the person tile; the facts below carry cohort and sex. */
                          <div className={styles.phonePatientHead}>
                            <span className={styles.phonePatientTile} aria-hidden="true">
                              <UserRound strokeWidth={1.75} size={18} aria-hidden="true" />
                            </span>
                            <span className={styles.phoneFoldText}>
                              {/* Josh, 22 Oct 2026: a ward sees who is coming before it answers. */}
                              <span className={styles.phoneFoldTitle}>
                                {resolvePatientIdentity(activeMovement).formalName}
                              </span>
                              <span className={styles.phonePatientLine}>
                                {resolvePatientIdentity(activeMovement).umrn}
                              </span>
                            </span>
                          </div>
                        ) : null}
                        {isPhone ? (
                          <div className={styles.phonePatientChips}>
                            <span className={styles.phonePatientChip}>
                              <ShieldCheck strokeWidth={1.75} size={14} aria-hidden="true" />
                              {activeMovement.legalStatus}
                            </span>
                            {isConstantObservation(activeMovement.observation) ? (
                              <span className={styles.phonePatientChip}>
                                {observationSummary(activeMovement.observation)}
                              </span>
                            ) : null}
                            {activeMovement.highAcuity ? (
                              <span className={styles.phonePatientChip}>High acuity</span>
                            ) : null}
                          </div>
                        ) : (
                          <div className={styles.patientDossierBanner}>
                            <div>
                              <div className={styles.patientNameLine}>
                                {resolvePatientIdentity(activeMovement).formalName} &middot;{" "}
                                {resolvePatientIdentity(activeMovement).umrn}
                              </div>
                              <div className={styles.patientMetaLine}>
                                {/* Audit two #60 (P59): the wait only; the facts below carry cohort,
                                    bed and sex. */}
                                {edWaitStart(activeMovement) === undefined
                                  ? ED_ARRIVAL_NOT_RECORDED
                                  : elapsedLabel(activeMovement, now)}
                              </div>
                            </div>
                            <div className={styles.patientDossierBadges}>
                              <span className={styles.badge} data-tone="danger">
                                {activeMovement.legalStatus}
                              </span>
                              {isConstantObservation(activeMovement.observation) ? (
                                <span className={styles.badge} data-tone="warn">
                                  {observationSummary(activeMovement.observation)}
                                </span>
                              ) : null}
                              {activeMovement.highAcuity ? (
                                <span className={styles.badge} data-tone="warn">
                                  High Acuity
                                </span>
                              ) : null}
                            </div>
                          </div>
                        )}
                        {/* Referral risk flags (H10), an interpreter need and, for aggression or
                            absconding, "Plan staffing for this arrival" (D-117 item 3). FD-23: only
                            referrals sent to this ward are read; a letter riding on the movement too. */}
                        <div className={styles.safetyTagsRow}>
                          <CardSafetyTags
                            movement={activeMovement}
                            referrals={wardReferrals}
                            patient={resolvePatientIdentity(activeMovement).patient}
                            dayZero={dayZero}
                            testId={`ward-answer-safety-tags-${activeMovement.id}`}
                          />
                          <ArrivalStaffingNote movement={activeMovement} referrals={wardReferrals} />
                        </div>

                        {/* SBAR Narrative Sections */}
                        {isPhone ? null : sbarSections}

                        {/* 8 Current Facts */}
                        {/* Owner, 26 Sept 2026: the patient's name, not the WF journey number. */}
                        <dl
                          className={styles.answerFacts}
                          aria-label="Current facts for this patient"
                          data-folded={isPhone && !showAllFacts ? "true" : undefined}
                          id="ward-answer-facts"
                        >
                          <div>
                            <dt>Cohort</dt>
                            <dd>{activeMovement.cohort}</dd>
                          </div>
                          <div>
                            <dt>Bed needed</dt>
                            <dd>{activeMovement.security === "Secure" ? "Locked" : "Open"}</dd>
                          </div>
                          <div>
                            <dt>Sex</dt>
                            <dd>{activeMovement.sex}</dd>
                          </div>
                          {/* Owner answer 2026-09-25 (R7, Q2): gender identity beside sex, same style.
                              Phone (device audit, 11 Oct 2026) shows it only when it differs from sex. */}
                          {isPhone && activeMovement.gender === activeMovement.sex ? null : (
                            <div>
                              <dt>Gender</dt>
                              <dd>{activeMovement.gender ?? "Not recorded"}</dd>
                            </div>
                          )}
                          <div>
                            <dt>Observation level</dt>
                            <dd>{observationSummary(activeMovement.observation)}</dd>
                          </div>
                          <div>
                            <dt>High-acuity nursing</dt>
                            <dd>{activeMovement.highAcuity ? "Requested" : "Not requested"}</dd>
                          </div>
                          <div>
                            <dt>Legal status</dt>
                            <dd>{activeMovement.legalStatus}</dd>
                          </div>
                          <div>
                            <dt>From</dt>
                            <dd>Emergency department (not named)</dd>
                          </div>
                          <div>
                            <dt>Referred</dt>
                            <dd>
                              {/* Item 2c (D-296): no recorded ED arrival says so, never a raise-time wait. */}
                              {activeMovement.referredAt === undefined
                                ? edWaitStart(activeMovement) === undefined
                                  ? `No ward-referral time recorded; ${ED_ARRIVAL_NOT_RECORDED}`
                                  : `No ward-referral time recorded; ${elapsedLabel(activeMovement, now)} since this movement opened`
                                : edWaitStart(activeMovement) === undefined
                                  ? `At ${formatInstantWithDay(activeMovement.referredAt, now)}; ${ED_ARRIVAL_NOT_RECORDED}`
                                  : `At ${formatInstantWithDay(activeMovement.referredAt, now)}, ${elapsedLabel(activeMovement, now)}`}
                            </dd>
                          </div>
                        </dl>

                        {isPhone ? (
                          <ShowMoreRow
                            expanded={showAllFacts}
                            controls="ward-answer-facts"
                            onClick={() => setShowAllFacts((open) => !open)}
                          >
                            {showAllFacts
                              ? "Show fewer"
                              : `Show all ${activeMovement.gender === activeMovement.sex ? 8 : 9}`}
                          </ShowMoreRow>
                        ) : null}
                        {isPhone ? (
                          <details className={styles.phoneIsbar}>
                            <summary className={styles.phoneLinkRow}>Show ISBAR summary</summary>
                            {sbarSections}
                          </details>
                        ) : null}

                        {identityNote ? <p className={styles.answerIdentityAbsence}>{identityNote}</p> : null}
                      </div>
                    </div>

                    <div className={styles.gatesCard}>
                      {/* 11 Clinical Gates Region */}
                      {phoneGatesSection(
                        <section
                          className={styles.answerGates}
                          // Owner, 26 Sept 2026: the patient's name, not the WF journey number.
                          aria-label="This ward's own gates for this patient"
                        >
                          <div className={styles.answerGatesHeading}>
                            <h3>This ward&rsquo;s own gates</h3>
                            <span>
                              {checkedGateCount - failedGateCount} of {checkedGateCount} pass
                            </span>
                          </div>
                          <ul>
                            {eligibilityVerdict.gates.map((gate) => (
                              <li key={gate.gate} data-pass={gate.pass} data-mark={gateMark(gate)}>
                                <span className={styles.answerGateMark} aria-hidden="true">
                                  {gateMark(gate) === "info" ? (
                                    <Info size={12} strokeWidth={1.75} aria-hidden="true" />
                                  ) : (
                                    <StatusGlyph tone={gate.pass ? "success" : "closed"} size={12} />
                                  )}
                                </span>
                                <span className={styles.answerGateCopy}>
                                  <strong>{WARD_GATE_LABELS[gate.gate] ?? gate.gate}</strong>
                                  <span>{wardFacingGateDetail(gate)}</span>
                                </span>
                                <strong className={styles.answerGateVerdict}>
                                  {gateMark(gate) === "info" ? "For information" : gate.pass ? "Pass" : "Does not pass"}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        </section>,
                        checkedGateCount - failedGateCount,
                        checkedGateCount,
                      )}

                      {notice ? (
                        <span
                          className={`${styles.badge} ${styles.noticeBadge}`}
                          data-testid={`ward-restriction-notice-${activeMovement.id}`}
                          data-level={notice.level}
                          data-tone="warn"
                        >
                          {notice.text}
                        </span>
                      ) : null}

                      {eligibilityIssue ? (
                        <span
                          className={`${styles.badge} ${styles.noticeBadge}`}
                          data-testid={`ward-eligibility-warning-${activeMovement.id}`}
                          data-level={eligibilityIssue.level}
                          data-tone="danger"
                        >
                          {eligibilityIssue.text}
                        </span>
                      ) : null}

                      {blocked ? (
                        <>
                          <span id={`ward-accept-unavailable-${activeMovement.id}`} className="sr-only">
                            {blocked}
                          </span>
                          <span id={`ward-decline-unavailable-${activeMovement.id}`} className="sr-only">
                            {blocked}
                          </span>
                        </>
                      ) : null}

                      {lastActionRejection?.movementId === activeMovement.id ? (
                        <p
                          className={styles.noticeProminent}
                          role="alert"
                          data-testid={`ward-action-rejection-${activeMovement.id}`}
                        >
                          {WARD_ACTION_REJECTION_LABELS[lastActionRejection.attempted] ?? lastActionRejection.attempted}{" "}
                          not recorded: {wardSafeRejectionReason(lastActionRejection.reason)}
                        </p>
                      ) : null}

                      <DeclineFailureNote failure={decline.failure} movementId={activeMovement.id} />

                      {/* Override Reason Form */}
                      {lastActionRejection &&
                      lastActionRejection.movementId === activeMovement.id &&
                      lastActionRejection.reason.includes(OVERRIDE_REASON_REQUIRED) ? (
                        <form
                          className={styles.declineForm}
                          onSubmit={(event) => submitOverride(event, activeMovement.id)}
                          data-testid={`ward-override-form-${activeMovement.id}`}
                        >
                          <fieldset className={styles.declineFieldset}>
                            <legend className={styles.declineLegend}>Record why this is going ahead anyway</legend>
                            {OVERRIDE_REASONS.map((reason) => (
                              <label key={reason} className={styles.declineOption}>
                                <input
                                  type="radio"
                                  name={`ward-override-${activeMovement.id}`}
                                  value={reason}
                                  checked={overrideReason === reason}
                                  onChange={() => setOverrideReason(reason)}
                                  data-testid={`ward-override-option-${activeMovement.id}`}
                                />
                                {reason}
                              </label>
                            ))}
                            {lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL) ? (
                              <label className={styles.declineOption}>
                                <input
                                  type="checkbox"
                                  checked={numConsulted}
                                  onChange={(event) => setNumConsulted(event.target.checked)}
                                  data-testid={`ward-override-num-consulted-${activeMovement.id}`}
                                />
                                Nurse unit manager consulted
                              </label>
                            ) : null}
                            <button
                              type="submit"
                              className={`${styles.btn} ${styles.btnGood}`}
                              aria-disabled={
                                !canSubmitOverride(
                                  overrideReason,
                                  lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL),
                                  numConsulted,
                                )
                                  ? "true"
                                  : undefined
                              }
                              onClick={
                                !canSubmitOverride(
                                  overrideReason,
                                  lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL),
                                  numConsulted,
                                )
                                  ? ignoreUnavailableActivation
                                  : undefined
                              }
                              aria-describedby={
                                !canSubmitOverride(
                                  overrideReason,
                                  lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL),
                                  numConsulted,
                                )
                                  ? `ward-override-submit-reason-${activeMovement.id}`
                                  : undefined
                              }
                              title={
                                !canSubmitOverride(
                                  overrideReason,
                                  lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL),
                                  numConsulted,
                                )
                                  ? OVERRIDE_SUBMIT_UNAVAILABLE_REASON
                                  : undefined
                              }
                              data-testid={`ward-override-submit-${activeMovement.id}`}
                            >
                              Record reason and continue
                            </button>
                            {!canSubmitOverride(
                              overrideReason,
                              lastActionRejection.reason.includes(HIGH_ACUITY_STAFFING_REFUSAL),
                              numConsulted,
                            ) ? (
                              <span id={`ward-override-submit-reason-${activeMovement.id}`} className="sr-only">
                                {OVERRIDE_SUBMIT_UNAVAILABLE_REASON}
                              </span>
                            ) : null}
                          </fieldset>
                        </form>
                      ) : null}

                      {/* Phone (v10): Decline and Accept each open a bottom sheet first. */}
                      {isPhone ? (
                        <>
                          <PhoneSheet
                            open={declineOpen && !blocked}
                            onClose={() => toggleDecline(activeMovement.id)}
                            title="Decline this request"
                            description="Choose a reason. The referrer sees it."
                            height="tall"
                            secondary={{ label: "Cancel", onAction: () => toggleDecline(activeMovement.id) }}
                            primary={{
                              label: declinePending ? "Confirming decline…" : declineLabel, // 24-7 CT-19
                              disabledReason: declinePending ? "Waiting for confirmation" : undefined,
                              onAction: () => confirmDecline(activeMovement.id),
                            }}
                            data-testid={`ward-decline-sheet-${activeMovement.id}`}
                          >
                            <div className={styles.phoneSheetScope}>
                              <fieldset className={styles.phoneDeclineFieldset} disabled={declinePending}>
                                <legend className={styles.phoneSheetLabel}>Decline reason</legend>
                                {declineNudge && !canSubmitDecline(declineReason) ? (
                                  <p className={styles.phoneSheetNudge} role="alert">
                                    Choose a reason to confirm the decline.
                                  </p>
                                ) : null}
                                {MOVEMENT_DECLINE_REASONS.map((reason, index) => (
                                  <label key={reason} className={styles.phoneRadioRow}>
                                    <input
                                      type="radio"
                                      name={`decline-reason-${activeMovement.id}`}
                                      value={reason}
                                      checked={declineReason === reason}
                                      onChange={() => setDeclineReason(reason)}
                                      aria-describedby={declineReasonHintId(activeMovement.id, reason, "sheet")}
                                      // Visual desk, 22 Oct 2026: the sheet opens on the reasons, not on ×.
                                      data-sheet-autofocus={
                                        (declineReason ? declineReason === reason : index === 0) ? "true" : undefined
                                      }
                                    />
                                    <DeclineReasonText
                                      reason={reason}
                                      label={declineReasonLabel(reason)}
                                      hintId={declineReasonHintId(activeMovement.id, reason, "sheet")}
                                    />
                                  </label>
                                ))}
                              </fieldset>
                              <div className={styles.phoneWaitlist}>
                                <div className={styles.phoneWaitlistHead}>
                                  <StatusGlyph tone="info" size={10} />
                                  <span className={styles.phoneFoldText}>
                                    <span className={styles.phoneFoldTitle}>Accept to the waiting list instead?</span>
                                    <span className={styles.phoneFoldLine}>
                                      The bed request stays open and this ward is next when a bed frees.
                                    </span>
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className={buttonClass({ variant: "sec", size: "md" })}
                                  onClick={() => {
                                    toggleDecline(activeMovement.id);
                                    openPhoneAccept();
                                  }}
                                >
                                  Accept
                                </button>
                              </div>
                            </div>
                          </PhoneSheet>
                          <PhoneSheet
                            open={phoneSheet === "accept" && !blocked}
                            onClose={() => setPhoneSheet(null)}
                            title="Accept referral"
                            description={`${resolvePatientIdentity(activeMovement).formalName} · ${activeMovement.cohort}, ${activeMovement.security === "Secure" ? "locked" : "open"}`}
                            secondary={{ label: "Cancel", onAction: () => setPhoneSheet(null) }}
                            primary={{
                              label: "Accept",
                              onAction: () => {
                                setPhoneSheet(null);
                                handleAccept(activeMovement.id, extendedHoldFor(activeMovement.id));
                              },
                            }}
                            data-testid={`ward-accept-sheet-${activeMovement.id}`}
                          >
                            <div className={styles.phoneSheetScope}>
                              <dl className={styles.phoneAcceptFacts}>
                                <div>
                                  <dt>Patient</dt>
                                  <dd>{resolvePatientIdentity(activeMovement).formalName}</dd>
                                </div>
                                <div>
                                  <dt>Ward</dt>
                                  <dd>{unit.name}</dd>
                                </div>
                                <div>
                                  <dt>Bed</dt>
                                  <dd>{states.ready > 0 ? "Ready now" : "Not ready yet"}</dd>
                                </div>
                              </dl>
                              <div className={styles.phoneSheetField}>
                                <span className={styles.phoneSheetFieldLabel} id={`ward-hold-${activeMovement.id}`}>
                                  Pull time limit
                                </span>
                                <div
                                  className={styles.phoneSegment}
                                  role="group"
                                  aria-labelledby={`ward-hold-${activeMovement.id}`}
                                >
                                  {holdChoices.map((choice) => (
                                    <button
                                      key={choice.label}
                                      type="button"
                                      aria-pressed={extendedHoldFor(activeMovement.id) === choice.extended}
                                      onClick={() => chooseHold(activeMovement.id, choice.extended)}
                                    >
                                      {choice.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <p className={styles.phoneSheetNote}>
                                <StatusGlyph tone="neutral" size={8} />
                                Acceptance in principle holds a place. Nobody is moved and no transport is booked.
                              </p>
                            </div>
                          </PhoneSheet>
                        </>
                      ) : null}

                      {/* DA-19 (design audit, 20 Oct 2026): the not-wired "Ask a question" is gone. */}
                      {/* D-218: a desk that can never answer sees no buttons and no who-does-it line. */}
                      {!mayDecline && !mayAccept ? null : (
                        <div className={styles.decisionArea}>
                          {/* D-75 item 5: the desk's one-step accept offers the same hold choice as the phone sheet. */}
                          {isPhone || blocked || !mayAccept ? null : (
                            <label className={styles.holdInline} htmlFor={`ward-accept-hold-${activeMovement.id}`}>
                              <span className={styles.formLabel}>Pull time limit</span>
                              <select
                                id={`ward-accept-hold-${activeMovement.id}`}
                                className={styles.formSelect}
                                value={extendedHoldFor(activeMovement.id) ? "extended" : "standard"}
                                onChange={(e) => chooseHold(activeMovement.id, e.target.value === "extended")}
                              >
                                {holdChoices.map((choice) => (
                                  <option key={choice.label} value={choice.extended ? "extended" : "standard"}>
                                    {choice.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          {mayDecline ? (
                            <button
                              type="button"
                              data-testid={`ward-decline-toggle-${activeMovement.id}`}
                              data-placement-action="decline"
                              aria-disabled={blocked ? "true" : undefined}
                              aria-describedby={blocked ? `ward-decline-unavailable-${activeMovement.id}` : undefined}
                              title={blocked ?? undefined}
                              aria-expanded={declineOpen}
                              className={buttonClass({ variant: "sec", size: decisionSize })}
                              onClick={
                                blocked ? undefined : () => void (isSecondRowTap() || toggleDecline(activeMovement.id))
                              }
                            >
                              Decline
                            </button>
                          ) : null}
                          {mayAccept ? (
                            <button
                              type="button"
                              data-testid={`ward-accept-${activeMovement.id}`}
                              data-placement-action
                              aria-disabled={blocked ? "true" : undefined}
                              aria-describedby={blocked ? `ward-accept-unavailable-${activeMovement.id}` : undefined}
                              title={blocked ?? undefined}
                              className={buttonClass({ variant: "pri", size: decisionSize })}
                              onClick={() => {
                                if (blocked) return;
                                if (isPhone) {
                                  openPhoneAccept();
                                  return;
                                }
                                // MR-01: the next request takes this one's place, under the same button.
                                onRowTap(() => handleAccept(activeMovement.id, extendedHoldFor(activeMovement.id)));
                              }}
                            >
                              Accept
                            </button>
                          ) : null}
                        </div>
                      )}

                      {/* Inline Decline Form: below the buttons that open it, so the reasons appear in view (UX audit 21 Oct 2026). */}
                      {declineOpen && !blocked && !isPhone ? (
                        <form
                          ref={declineFormRef}
                          className={styles.declineForm}
                          onSubmit={(event) => submitDecline(event, activeMovement.id)}
                          data-testid={`ward-decline-form-${activeMovement.id}`}
                        >
                          <fieldset className={styles.declineFieldset} disabled={declinePending}>
                            <legend className={styles.declineLegend}>Decline reason for this patient</legend>
                            {MOVEMENT_DECLINE_REASONS.map((reason) => (
                              <label key={reason} className={styles.declineOption}>
                                <input
                                  type="radio"
                                  name={`decline-reason-${activeMovement.id}`}
                                  value={reason}
                                  checked={declineReason === reason}
                                  onChange={() => setDeclineReason(reason)}
                                  aria-describedby={declineReasonHintId(activeMovement.id, reason, "desk")}
                                />
                                <DeclineReasonText
                                  reason={reason}
                                  label={declineReasonLabel(reason)}
                                  hintId={declineReasonHintId(activeMovement.id, reason, "desk")}
                                />
                              </label>
                            ))}
                          </fieldset>
                          <button
                            type="submit"
                            aria-disabled={declinePending || !canSubmitDecline(declineReason) ? "true" : undefined}
                            onClick={
                              declinePending || !canSubmitDecline(declineReason)
                                ? ignoreUnavailableActivation
                                : (event) => {
                                    if (!onRowTap()) event.preventDefault();
                                  }
                            }
                            aria-describedby={
                              !canSubmitDecline(declineReason)
                                ? `ward-decline-submit-reason-${activeMovement.id}`
                                : undefined
                            }
                            title={!canSubmitDecline(declineReason) ? DECLINE_SUBMIT_UNAVAILABLE_REASON : undefined}
                            className={`${styles.btn} ${styles.btnDanger}`}
                          >
                            {declinePending ? "Confirming decline…" : declineLabel}
                          </button>
                          {!canSubmitDecline(declineReason) ? (
                            <span id={`ward-decline-submit-reason-${activeMovement.id}`} className="sr-only">
                              {DECLINE_SUBMIT_UNAVAILABLE_REASON}
                            </span>
                          ) : null}
                        </form>
                      ) : null}
                    </div>
                  </div>
                );
              })()
            ) : null}
          </section>

          {/* Right Column: Bed Map Census & Operations */}
          {embedded ? null : (
            <div className={styles.lowerRow}>
              {/* Confirm Your Beds (Capacity Form) */}
              {phoneFold(
                "capacity",
                "Confirm your beds",
                `Ready now ${states.ready} · ${agoMinutes(now - unit.allocatable.confirmedAt)} since confirmed`,
                states.ready,
                <section className={styles.panel} data-answer-panel="capacity" aria-label="Confirm your beds">
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>Confirm your beds</h2>
                  </div>
                  <div className={styles.capacityPanelBody}>
                    <dl className={styles.capacityFacts} aria-label={`Current bed facts for ${unit.name}`}>
                      {/* D-496 item 3: Ready now leads, the one Ready figure the form below sets; the
                        discharge figures use the app's labels, as they count tomorrow too. */}
                      <div>
                        <dt>Ready now</dt>
                        <dd>{states.ready}</dd>
                      </div>
                      {/* Audit three #56 (28 Nov 2026): plain names on this page. The
                        two discharge rows still count tomorrow (Audit 6), so they say so. */}
                      <div>
                        <dt>Empty, ready or not</dt>
                        <dd>{unit.empty.value}</dd>
                      </div>
                      <div>
                        <dt>Confirmed to leave by tomorrow</dt>
                        <dd>{breakdown.confirmedToday}</dd>
                      </div>
                      <div>
                        <dt>Expected to leave by tomorrow</dt>
                        <dd>{breakdown.expectedToday}</dd>
                      </div>
                    </dl>
                    {pendingPreparation > 0 ? (
                      <p className={styles.bedsPendingPreparation} data-testid="ward-answer-beds-pending">
                        <strong>
                          {states.ready} ready, {pendingPreparation} being made ready at {unit.name}.
                        </strong>{" "}
                        A bed being made ready is not counted as ready until it is marked Ready.
                      </p>
                    ) : null}
                    <form className={styles.capacityForm} onSubmit={submitCapacity} data-testid="ward-capacity-form">
                      <span className={styles.capacityLabel} id="ward-capacity-label">
                        Ready beds now, for {unit.name}
                      </span>
                      <div className={styles.capacityRow}>
                        {/* v10: one control only, a stepper; no slider and no free number box. */}
                        <Stepper
                          value={Number(capacityValue) || 0}
                          min={0}
                          max={unit.beds}
                          noun="ready beds"
                          valueTestId="ward-capacity-input"
                          onChange={(next) =>
                            setCapacityDraft({ unitId, revision: capacityRevision, value: String(next) })
                          }
                        />
                        <button
                          type="submit"
                          data-testid="ward-capacity-submit"
                          // R-BEDS-16: the panel's one filled button, named for what it does. UX review
                          // 20 Nov 2026 (broken item 5): the kit's primary button, not bare filled text.
                          className={`${buttonClass({ variant: "pri", size: "md" })} ${styles.capacitySubmit}`}
                        >
                          Confirm {Number(capacityValue) || 0} ready
                        </button>
                      </div>
                      <p className={styles.capacityConfirmed} data-testid="ward-capacity-checked">
                        {bedCountMarker(unit.allocatable.confirmedAt, now)},{" "}
                        {formatInstantWithDay(unit.allocatable.confirmedAt, now)}. Changes {unit.name} only.
                      </p>
                      {capacitySave?.unitId === unitId ? (
                        <p className={styles.capacityConfirmed} role="status" data-testid="ward-capacity-save-status">
                          {capacitySave.state === "saving"
                            ? "Saving…"
                            : capacitySave.state === "saved"
                              ? `Saved ${formatInstantWithDay(capacitySave.at ?? now, now)}`
                              : "Not saved · "}
                          {capacitySave.state === "failed" ? (
                            <button type="submit" className={styles.btn}>
                              Retry
                            </button>
                          ) : null}
                        </p>
                      ) : null}
                    </form>
                  </div>
                </section>,
              )}

              {/* Unit Bed Map Census */}
              {phoneFold(
                "census",
                "Census",
                `${states.occupied} occupied · ${states.ready} ready · ${states.pulled} pulled · ${states.closed} closed`,
                unit.beds,
                <WardAnswerCensus
                  unit={unit}
                  states={states}
                  requestOpen={Boolean(activeMovement)}
                  activeSpeciallingCount={activeSpeciallingCount}
                  onReadySquare={(e) => {
                    if (!activeMovement) return;
                    openerRef.current = e.currentTarget;
                    selectAnswer(activeAnswerIndex);
                    setHoldChoice(undefined);
                    setAcceptModalFor(activeMovement.id);
                  }}
                />,
              )}

              {/* Recent Answers (History Ledger) */}
              {phoneFold(
                "history",
                "Recent answers",
                recentAnswers[0]
                  ? `${recentAnswers[0].outcome}${recentAnswers[0].at !== undefined ? ` at ${formatInstantWithDay(recentAnswers[0].at, now)}` : ""}`
                  : "None recorded yet",
                recentAnswers.length,
                <section className={styles.panel} data-answer-panel="history" aria-label="Recent answers">
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>Recent answers</h2>
                  </div>
                  <div className={styles.historyPanelBody}>
                    {recentAnswers.length === 0 ? (
                      <EmptyState title="No answers yet." icon={History} className={styles.historyEmpty} />
                    ) : (
                      <ul className={styles.historyList} data-testid="ward-answer-history">
                        {recentAnswers.map((answer) => (
                          <li key={answer.key} data-testid={`ward-answer-history-${answer.key}`}>
                            {/* D-39 through the provider's identity projection, so a referral-linked journey keeps its UMRN. */}
                            {/* R-BEDS-17: the person's name leads, time right-aligned, then the UMRN check and outcome. */}
                            <strong>{resolvePatientIdentity({ movementId: answer.movementId }).formalName}</strong>
                            {answer.at === undefined ? (
                              <MissingValue reason="not_recorded" className={styles.historyTime} />
                            ) : (
                              <time className={styles.historyTime}>{formatInstantWithDay(answer.at, now)}</time>
                            )}
                            <span>
                              {resolvePatientIdentity({ movementId: answer.movementId }).umrn} · {answer.outcome}
                              {answer.reason ? ` · ${declineReasonLabel(answer.reason)}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>,
              )}
            </div>
          )}
        </div>
      </Workspace>

      {/* Accept in principle dialog, bound to the journey it was opened for (CS-08). WP-09 (Audit 1,
          Josh 20 Oct): the census cells are counts, not numbered beds, so no bed number is sent and
          the dialog says so rather than imply an allocation. */}
      {acceptModalMovement ? (
        <WardAcceptDialog
          movement={acceptModalMovement}
          patientName={resolvePatientIdentity(acceptModalMovement).formalName}
          unitName={unit.name}
          now={now}
          extended={extendedHoldFor(acceptModalMovement.id)}
          holdChoices={holdChoices}
          dialogRef={modalRef}
          onChooseHold={(extended) => chooseHold(acceptModalMovement.id, extended)}
          onCancel={() => {
            setAcceptModalFor(undefined);
            setHoldChoice(undefined);
            (openerRef.current ?? triggerRef.current)?.focus();
          }}
          onConfirm={() => {
            const opener = openerRef.current;
            handleAccept(acceptModalMovement.id, extendedHoldFor(acceptModalMovement.id));
            if (opener && document.body.contains(opener) && !opener.hasAttribute("disabled")) {
              opener.focus();
            } else {
              triggerRef.current?.focus();
            }
          }}
        />
      ) : null}

      {/* Outside a phone sheet's background inerting, so a failure is still said and Close still works while the decline sheet stays open. */}
      <div role="status" aria-live="polite" data-sheet-inert-skip="">
        {toastMessage ? (
          <div
            className={styles.toast}
            data-testid="ward-answer-toast"
            data-tone={toastMessage.warning ? "warning" : "success"}
          >
            <StatusGlyph tone={toastMessage.warning ? "warning" : "success"} size={10} />
            <span>{toastMessage.message}</span>
            {toastMessage.warning ? (
              <button
                type="button"
                className={styles.toastClose}
                data-testid="ward-answer-toast-close"
                onClick={() => setToastMessage(null)}
              >
                Close
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {embedded ? null : (
        <WardPrototypeFooter
          testId="ward-unit-governance"
          // Audit four #90: inside the page margins, the standard card footer.
          className={footerStyles.inset}
          note={`Scoped to ${unit.name} · Bed decisions remain human-confirmed · Not approved for clinical use`}
        />
      )}
    </div>
  );
}
