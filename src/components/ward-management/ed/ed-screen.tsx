"use client";

import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { edWaitPast, longestInEd, waitingSplit } from "@/components/ward-management/ward-shared-figures";
import { movementBreakdownRows } from "@/components/ward-management/count-breakdown-rows";
import { settledWardCommand } from "@/components/ward-management/ward-command-completion";
import { SAVE_NOT_CONFIRMED } from "@/components/ward-management/ward-save-failure";
import { WardNotFoundBody } from "@/components/ward-management/shell/ward-not-found";

import { useMemo, type FormEvent } from "react";
import { createReadmissionIndex } from "@/components/ward-management/ward-readmission";
import { splitDuration } from "@/components/ward-management/ward-clock";
import { pullHoldText } from "@/components/ward-management/ward-bed-hold";
import { targetHoursText } from "@/components/ward-management/ward-target-hours";
import {
  useDueSoonThresholds,
  useWardFlowClock,
  useWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { referralDraftBlockedReason } from "./ed-blocked-reasons";
import { readEdArrival } from "@/components/ward-management/ward-ed-arrival-time";
import { usePrinting } from "@/components/ward-management/use-printing";
import { legalFormStepAbout } from "@/components/ward-management/ward-undo-journey-toasts";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { allEmergencyDepartments, edById, siteByCode } from "@/components/ward-management/ward-sites";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { preloadWhenIdle } from "@/components/ward-management/preload-when-idle";
import { useIsPhone, useIsTabletPortrait, useMediaQuery, useOptionalToast } from "@/components/wf";
import { EdElsewhereLinks, EdNeedsYou } from "./ed-needs-you";
import styles from "./ed.module.css";
import { EdOverview } from "./ed-overview";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { openReferralSheet } from "@/components/ward-management/shell/ward-drawer-bus";
import { patientHref, raiseReferralHref } from "@/components/ward-management/shell/ward-facade";
import { useRouter } from "next/navigation";
import { edScreenActions } from "./ed-screen-actions";
import { EdBoardSection } from "./ed-screen-board";
import { EdAccessRiskCard } from "@/components/ward-management/forecast/forecast-lazy";
import type { EndLegalForm } from "./ed-end-form";
import type { EdScreenContext } from "./ed-screen-context";
import { deriveEdScreen } from "./ed-screen-derivations";
import { EdMyList } from "./ed-my-list";
import {
  edStepSaid,
  edStepUndone,
  instantFromDateAndTimeInputs,
  type EdEndingStep,
  type EdStepEvent,
} from "./ed-screen-model";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { EdPatientDialog } from "./ed-screen-patient-dialog";
import { EdBoardTabs } from "./ed-screen-phone";
import { EdRaiseIntoMovementSection } from "./ed-screen-raise-section";
import { useEdInboxDecline } from "./use-ed-screen-decline";
import { useEdReferralSave } from "./use-ed-referral-save";
import {
  useEdBoardDrafts,
  useEdBoardView,
  useEdEscapeKey,
  useEdRaiseAnnouncement,
  useEdReferralDraft,
  useEdRowPanels,
} from "./use-ed-screen-state";
import { instantFromEstimatedTimeInputs } from "@/components/ward-management/ward-transport-checks";
import { useEdExpirySave } from "./use-ed-expiry-save";
import { useEdRecordSave } from "./use-ed-record-save";
import { useEdExaminationSave } from "./use-ed-examination-save";
import type { EdOutcome } from "@/components/ward-management/ward-model";
import { edOutcomeStep } from "./ed-outcome-step";

/*
 * Fix list 2.5 and 9.6 (15 Oct 2026): this screen was one 6,500 line file. It is now split into
 * sibling files with no change to behaviour, markup or appearance. This file keeps the records,
 * the hooks, the early return and the page's frame; the rest lives in:
 *
 *   ed-screen-model.ts           constants, draft shapes and pure helpers
 *   use-ed-screen-state.ts       the screen's state hooks (drafts, panels, board view)
 *   use-ed-screen-decline.ts     the inbox decline and its refusal check
 *   ed-screen-derivations.ts     who is on the board, the lists, counts and Needs you
 *   ed-screen-timeline.tsx       the department's recorded events
 *   ed-screen-actions.ts         the row panels' submit handlers
 *   ed-screen-context.ts         the one object every section reads
 *   ed-screen-raise-section.tsx  "Ask for a bed"
 *   ed-screen-board.tsx          the board, its filters and search
 *   ed-screen-board-row.tsx      one board row, put together
 *   ed-screen-desktop.tsx        a row of the board table (wider screens)
 *   ed-screen-phone.tsx          the phone panes switch and a phone list row
 *   ed-screen-row-*.tsx          a row's facts, menu and panels
 *   ed-screen-transport-dialog.tsx, ed-screen-person-sheet.tsx
 *   ed-screen-lists.tsx, ed-screen-inbox.tsx, ed-screen-referred.tsx   the Lists tabs
 *   ed-screen-patient-dialog.tsx the patient record dialog
 */
export { edReferralClockLines } from "./ed-screen-model";

// The arrival plan is closed until an ED reader opens it. Keep its read helpers in the board.
const loadArrivalTimeModal = () =>
  import("@/components/ward-management/referrals/arrival-time-modal").then((module) => module.ArrivalTimeModal);
const ArrivalTimeModal = dynamic(withLoadRetry(loadArrivalTimeModal, "Arrival plan did not load"));
preloadWhenIdle(loadArrivalTimeModal);

type EdScreenProps = {
  edId: string;
};

/**
 * Task 11: one emergency department's own view — its own patients, both clocks, the
 * departmental access target, and the single outstanding item for each. Never the coordinator's
 * statewide queue, shortlist or flow diagram filtered down (spec §7 says so explicitly).
 *
 * Resolved via `edById` (Task 9's addition to `ward-sites.ts`); an id that resolves to nothing
 * renders an explicit empty state naming the id (Global Constraint, addendum R40 — the same rule
 * `ward-screen.tsx` and `officer-screen.tsx`'s unit/department lookups already follow), never a
 * substituted department.
 */
export function EdScreen({ edId }: EdScreenProps) {
  const thresholds = useDueSoonThresholds();
  const {
    movements,
    units,
    referrals,
    rejections,
    dayZero,
    dispatch,
    configuration,
    patients: registryPatients,
    admissions,
  } = useWardFlowSelect(
    "movements",
    "units",
    "referrals",
    "rejections",
    "dayZero",
    "dispatch",
    "configuration",
    "patients",
    "admissions",
  );
  const now = useWardFlowClock();
  const raise = useWardRaise("ed");
  const { inboxSnoozes } = useWardFlowSelect("inboxSnoozes");
  // One index for the queue's 28 day readmission flags, built once per change of the records.
  const readmissionIndex = useMemo(
    () => createReadmissionIndex({ admissions, patients: registryPatients, referrals, movements, units }),
    [admissions, registryPatients, referrals, movements, units],
  );
  const accessTarget = configuration.edAccessTargetMinutes;
  // The configured pull hold; until 25 Sept 2026 the transit badges said "4h hold" whatever it was.
  const holdLabel = pullHoldText(configuration.pullHoldMinutes);
  const department = edById(edId);
  const departments = allEmergencyDepartments();

  // Declared unconditionally, before the early return below — React hooks must run in the same
  // order on every render, the same discipline `ward-screen.tsx` holds to for its own hooks.
  const referralDraft = useEdReferralDraft();
  const { draft, raisingFromReferralId } = referralDraft;
  const boardDrafts = useEdBoardDrafts();
  const rowPanels = useEdRowPanels();
  const recordSave = useEdRecordSave({ dispatch, now, panels: rowPanels });
  const { arrivalPlanOpenFor, setArrivalPlanOpenFor, transportOpenFor, closeTransportDialog, toggleBookTransport } =
    rowPanels;
  /**
   * v10 pass 3: a recorded decline shows a toast with Undo (`UNDO_REFERRAL_DECISION`, the ED's own
   * decision only, within the engine's undo window). `pendingDeclineRef` holds the referral just
   * declined until the rejection check says whether the reducer accepted it; the shared
   * `useUndoableStep` then offers Undo and says why a refused Undo was refused.
   */
  const toast = useOptionalToast();
  // v10 pass 3: an ED next step is recorded at once and Undo takes it back (UNDO_ED_STEP).
  const { run: runStep, offer: offerStep } = useUndoableStep({ dispatch, rejections, now, routeRole: "ed", toast });
  // Each step's toast names its person (surname first), so stacked toasts never Undo the wrong one.
  const patientOf = usePatientOf();
  // FE-33: a save with no Undo says it saved, in the words Forms and Transport use.
  const sayRecorded = (what: string) => (movementId: string) =>
    toast?.push({ tone: "success", title: `${what} recorded for ${patientOf({ movementId }).formalName}` });
  const referralSave = useEdReferralSave(referralDraft, edId);
  const expirySave = useEdExpirySave({ dispatch, now, dayZero, panels: rowPanels, offerStep });
  const examinationSave = useEdExaminationSave({ dispatch, movements, rejections, now, panels: rowPanels, offerStep });
  function recordEdStep(event: EdStepEvent) {
    const subject = "referralId" in event ? { referralId: event.referralId } : { movementId: event.movementId };
    const who = patientOf(subject).formalName;
    const arrivalSubject =
      event.type === "RECORD_ED_ARRIVAL_TIME" ? movements.find((m) => m.id === event.movementId) : undefined;
    const previousArrival = arrivalSubject?.openedAt;
    // Item 2c: undoing "Add ED arrival time" puts the row back to "not recorded", never the raise
    // time dressed as an arrival.
    const restoreNotRecorded = arrivalSubject?.edArrivalNotRecorded ? ({ restoreNotRecorded: true } as const) : {};
    runStep(event, {
      success: edStepSaid(event, who),
      // Audit 1 CS-07: a Form 1A receipt is taken back by the legal form undo, as on Legal forms.
      undo: (at) =>
        event.type === "RECORD_LEGAL_FORM_RECEIVED" || event.type === "RECORD_LEGAL_FORM_CODE"
          ? { type: "UNDO_LEGAL_FORM_RECORD", role: "ed", now: at, movementId: event.movementId }
          : event.type === "RECORD_ED_ARRIVAL_TIME" && previousArrival !== undefined
            ? // Item 2 (D-296): Undo sends the previous time back, kept in the history like any change.
              {
                ...event,
                now: at,
                arrivedAt: previousArrival,
                expectedArrivedAt: event.arrivedAt,
                ...restoreNotRecorded,
              }
            : { type: "UNDO_ED_STEP", role: "ed", now: at, ...subject },
      undone: edStepUndone(who, event),
    });
  }
  const ED_ROUTE_ROLE = "ed" as const;
  // Item 7 (D-330): these three are ED steps too, so their toast offers the standard Undo.
  function recordEdEnding(step: EdEndingStep) {
    recordEdStep({ ...step, role: ED_ROUTE_ROLE, now } as EdStepEvent);
  }
  // Item 94 (D-471): Record outcome, after its second question, with the standard Undo (`ed-outcome-step.ts`).
  function recordEdOutcome(movementId: string, outcome: EdOutcome) {
    const { event, step } = edOutcomeStep({
      movementId,
      outcome,
      now,
      who: patientOf({ movementId }).formalName,
      role: ED_ROUTE_ROLE,
    });
    runStep(event, step);
  }
  // Audit two #94: the table's Form cell opens the Forms page's "Record a form" sheet; its Save lands
  // here, records the form with its written time and offers the same Undo the Forms page does.
  function saveWrittenForm(input: Parameters<EdScreenContext["saveWrittenForm"]>[0]) {
    const who = patientOf({ movementId: input.movementId }).formalName;
    const completion = settledWardCommand(raise("RECORD_LEGAL_FORM_WRITTEN", input));
    const accepted = (outcome: Awaited<typeof completion>) => {
      offerStep(
        {
          success: `Form ${input.formCode} recorded for ${who}`,
          refusalAbout: legalFormStepAbout("written", input.movementId, input.formCode),
          undo: (at) => ({
            type: "UNDO_LEGAL_FORM_RECORD",
            role: ED_ROUTE_ROLE,
            now: at,
            movementId: input.movementId,
          }),
          undone: `Undone: Form ${input.formCode} record for ${who}`,
        },
        { completion: outcome },
      );
      if (outcome?.status === "accepted") return outcome.isCurrent?.() ?? true;
      return outcome?.status === "refused"
        ? `Not recorded: ${refusalReasonText(outcome.message ?? "The action was refused.")}`
        : (outcome?.message ?? SAVE_NOT_CONFIRMED);
    };
    const unconfirmed = () => accepted({ commandId: "", status: "failed", message: SAVE_NOT_CONFIRMED });
    return completion && "then" in completion ? completion.then(accepted, unconfirmed) : accepted(completion);
  }
  // REG-139 (sitting, 26 Dec 2026): End this form, and how an earlier form ended, with the same Undo.
  const endLegalForm: EndLegalForm = (input) => {
    const who = patientOf({ movementId: input.movementId }).formalName;
    const form = `${input.earlierFormIndex === undefined ? "" : "Earlier "}Form ${input.formCode}`;
    const completion = raise("RECORD_LEGAL_FORM_DETAILS", input);
    offerStep(
      {
        success: `${form} ended`,
        who,
        undo: (at) => ({
          type: "UNDO_LEGAL_FORM_RECORD",
          role: ED_ROUTE_ROLE,
          now: at,
          movementId: input.movementId,
        }),
        undone: `${form} no longer ended for ${who}`,
      },
      { completion },
    );
    return completion;
  };
  /** Phone: Board and My list are one tap apart (v10 ED page, phone; Lists joined My list 26 Nov 2026). */
  const isPhone = useIsPhone();
  // DA-09: an ED desk cannot open Capacity or Governance, so those links are offered only to a desk that can.
  const canOpen = useCanOpenHref();
  const elsewhereLinks = [
    {
      href: "/bedchart/capacity",
      title: "Statewide capacity",
      sub: "Every unit's beds, on the Capacity page",
    },
    {
      href: "/bedchart/governance",
      title: "Events in the last 24 hours",
      sub: "This department's recorded events, in the Governance audit",
    },
  ].filter((link) => canOpen(link.href));
  // ED desk redesign (Josh, 30 Oct 2026): no access forecast card on the ED desk. Worked out from the
  // records this desk can see, it disagreed with the coordinator's board for the same ED; the
  // coordinator's ED board keeps it. The hero's Raise referral and the department strip follow the
  // same role in `ed-overview.tsx`.
  const edDesk = useEffectiveWardAccess().role === "ed";
  // A12-04 (Josh, 13 Nov 2026): "Open patient" on this board opens the patient page, as on All EDs.
  // Optional, so the board still renders where no app router is mounted (the screen tests).
  const router = useOptionalEdRouter();
  // A4 is as wide as an iPad held upright; paper takes the full board table (P-157).
  const printing = usePrinting();
  const isTabletPortrait = useIsTabletPortrait() && !printing;
  /** Mockups: the board is list rows with one Next button on every width; edits live in the sheet. */
  /*
   * Device audit 11 Oct 2026, ED page (owner pick A2): phone reads the board as list rows; wider
   * screens read the full board table, read-only, with one Next button per row and every edit in
   * the person sheet. The Needs you rail sits beside the table only where all nine columns still
   * fit beside it; narrower, it opens from the board header as a slide-over.
   */
  const boardTable = !isPhone;
  const roomForRailBesideTable = useMediaQuery("(min-width: 100rem)");
  const needsRailSlides = isTabletPortrait || (boardTable && !roomForRailBesideTable);
  const boardView = useEdBoardView();
  const {
    phonePane,
    heroHighlight,
    setHeroHighlight,
    selectedPatientId,
    setSelectedPatientId,
    fullscreenBoard,
    setFullscreenBoard,
    setPhoneSheetFor,
  } = boardView;
  useEdEscapeKey({
    arrivalPlanOpenFor,
    setArrivalPlanOpenFor,
    transportOpenFor,
    closeTransportDialog,
    selectedPatientId,
    setSelectedPatientId,
    fullscreenBoard,
    setFullscreenBoard,
  });
  const inboxDecline = useEdInboxDecline({ rejections, raise, offerStep });
  useEdRaiseAnnouncement({
    accepted: referralSave.accepted,
    localBefore: referralSave.acceptedLocalBefore,
    movements,
    department,
    registryPatients,
    referrals,
    toast,
    setSelectedPatientId,
  });

  if (!department) {
    return (
      <div className={styles.screen} data-testid="ward-ed-screen">
        <main id="main-content" className={styles.main}>
          <WardNotFoundBody
            title="Emergency department not found"
            testId="ward-ed-unresolved"
            list={{ href: "/bedchart/ed", label: "All emergency departments" }}
          >
            No emergency department matches this link.
          </WardNotFoundBody>
        </main>
      </div>
    );
  }

  const site = siteByCode(department.siteCode);
  // TypeScript's narrowing of `department` above does not reach into `submitReferral`'s closure
  // further down (the same reason `ward-screen.tsx`'s `wardUnitId` exists) — this plain string is
  // what it closes over instead.
  const thisEdId = department.id;

  const derived = deriveEdScreen({
    movements,
    units,
    referrals,
    registryPatients,
    configuration,
    inboxSnoozes,
    admissions,
    now,
    dayZero,
    accessTarget,
    thisEdId,
    boardFilter: boardView.boardFilter,
    patientQuery: boardView.patientQuery,
    patientSort: boardView.patientSort,
    heroHighlight,
    selectedPatientId,
    arrivalPlanOpenFor,
    setSelectedPatientId,
    setPhoneSheetFor,
    setArrivalPlanOpenFor,
    toggleBookTransport,
    recordEdStep,
  });
  const {
    patients,
    heroHighlightMatch,
    sentForBed,
    inDepartment,
    selectedPatient,
    waitingForBed,
    longestHere,
    leavingForWard,
    heroChips,
    needsYouItems,
    formsPassed,
    activeHeroChip,
    arrivalPlanMovement,
  } = derived;
  const actions = edScreenActions({
    raise,
    now,
    dayZero,
    thisEdId,
    recordEdEnding,
    submitExamination: examinationSave.submitExamination,
    submitLegalFormExpiry: expirySave.submitLegalFormExpiry,
    recordSave,
    panels: rowPanels,
    onTransportBooked: sayRecorded("Transport booking"),
  });

  function submitReferral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Guards the same fields `referralDraftBlockedReason` names, and does so with direct
    // `=== undefined` checks — not a call to that function — so TypeScript narrows each local
    // binding to its real, answered type below. This is the raise-referral form's own version of
    // `submitDecline`'s `if (declineDraft === undefined) return;` a few lines up: the button
    // being `aria-disabled` stops a click, but this form (unlike the decline panel) IS a real
    // `<form>`, so pressing Enter inside a field submits it regardless of what the button
    // advertises. Without this guard that keystroke would file the same fabricated cohort,
    // security level, sex, legal status or urgency tier the whole fix exists to stop — and, since
    // T3, the same half-typed expiry `referralDraftBlockedReason`'s last check refuses.
    // The patient check (A2-1) has no field to narrow, so it is read from
    // `referralDraftBlockedReason` itself: Enter must not raise a referral for nobody.
    const { cohort, security, sex, gender, legalStatus, urgency, observation, highAcuity } = draft;
    // Item 2 (D-296): the typed ED arrival time, required here and never later than now.
    const arrival = readEdArrival(draft.edArrivalTime, draft.edArrivalDate, now, dayZero);
    if (
      arrival.kind !== "ok" ||
      referralDraftBlockedReason({ ...draft, patientFound: draft.patientId !== undefined, edArrival: arrival.kind }) !==
        undefined ||
      cohort === undefined ||
      security === undefined ||
      sex === undefined ||
      gender === undefined ||
      legalStatus === undefined ||
      urgency === undefined ||
      observation === undefined ||
      highAcuity === undefined ||
      (draft.legalFormDueAtDate !== "") !== (draft.legalFormDueAtTime !== "")
    ) {
      return;
    }
    referralSave.saveReferral(
      () =>
        raise("RAISE_REFERRAL", {
          edId: thisEdId,
          // Opus review round 2, 17 September 2026 (P2), item 6: `undefined` in the ordinary,
          // unlinked case (this form's existing behaviour) — set only when this form was opened via
          // the inbox row's own "Ask for a bed" button, which is also what supplied the
          // gender prefill in `draft.gender` above.
          referralId: raisingFromReferralId,
          ...(draft.patientId === undefined ? {} : { patientId: draft.patientId }),
          edArrivedAt: arrival.arrivedAt,
          draft: {
            cohort,
            security,
            sex,
            // T11 (item 8): widened from the three-state local draft — `"not_recorded"` becomes
            // `undefined` on the dispatched event, the model's own "not yet recorded" convention.
            gender: gender === "not_recorded" ? undefined : gender,
            // T15 (item 12): `"none"` becomes `undefined` on the dispatched event, the same widening
            // the gender field immediately above gets.
            tentativeDiagnosis: draft.tentativeDiagnosis === "none" ? undefined : draft.tentativeDiagnosis,
            observation: {
              level: observation,
              intervalMinutes: observation === "intermittent" ? draft.observationIntervalMinutes : null,
              reviewAt:
                draft.observationReviewTime.trim() === ""
                  ? null
                  : (instantFromEstimatedTimeInputs(draft.observationReviewTime, draft.observationReviewDay, now) ??
                    null),
            },
            highAcuity,
            legalStatus,
            urgency,
            legalFormCode: draft.legalFormCode,
            // `undefined` when the clinician typed nothing (or the guard above already refused
            // something incomplete) — the reducer then writes no deadline at all, which is the state
            // every ward surface already renders explicitly as absent.
            legalFormDueAt: instantFromDateAndTimeInputs(draft.legalFormDueAtDate, draft.legalFormDueAtTime, dayZero),
          },
        }),
      now,
      new Set(movements.map((movement) => movement.id)),
    );
  }

  const ctx: EdScreenContext = {
    thresholds,
    movements,
    units,
    referrals,
    dayZero,
    dispatch,
    raise,
    registryPatients,
    now,
    readmissionIndex,
    accessTarget,
    holdLabel,
    department,
    site,
    thisEdId,
    isPhone,
    isTabletPortrait,
    boardTable,
    needsRailSlides,
    recordEdStep,
    recordEdEnding,
    recordEdOutcome,
    saveWrittenForm,
    endLegalForm,
    openPatientPage: (patientId) => router?.push(patientHref(patientId)),
    submitReferral,
    referralFieldsDisabled: referralSave.referralFieldsDisabled,
    referralSaveMessage: referralSave.referralSaveMessage,
    ...referralDraft,
    ...boardDrafts,
    ...rowPanels,
    ...boardView,
    ...inboxDecline,
    ...derived,
    ...examinationSave,
    ...actions,
    ...expirySave,
    ...recordSave,
  };

  const boardSplit = waitingSplit(patients);
  // The overview adds the accepted ones itself (FLOW-1).
  const askedNotAccepted = sentForBed.filter((sent) => !sent.accepted).length;
  // Audit two #115: the hero act opens the longest-waiting person over the access target.
  const nextOverTarget = patients
    .filter(heroHighlightMatch.past)
    .sort((a, b) => a.openedAt - b.openedAt || byRecordOrder(a, b))[0];

  return (
    <div
      className={styles.screen}
      data-testid="ward-ed-screen"
      data-ward-design="third-edition"
      data-ward-rebuilt-screen="emergency-department"
    >
      <main
        id="main-content"
        className={styles.main}
        data-phone-pane={isPhone ? phonePane : undefined}
        data-layout={boardTable && !needsRailSlides && !fullscreenBoard && phonePane !== "needs" ? "rail" : undefined}
        data-handover-view={boardTable && fullscreenBoard ? "true" : undefined}
      >
        <EdOverview
          key={department.id}
          departmentId={department.id}
          departments={departments.map((candidate) => {
            const candidateSite = siteByCode(candidate.siteCode);
            const candidateMovements = movements.filter(
              (movement) => movement.originEdId === candidate.id && isWaitingInEd(movement),
            );
            // Item 2c (D-296): a person with no recorded ED arrival is left out of the longest wait.
            const candidateLongest = longestInEd(candidateMovements, now);
            return {
              id: candidate.id,
              name: candidate.name,
              code: candidateSite?.code ?? candidate.siteCode,
              service: candidateSite?.service ?? "Service not identified",
              waiting: candidateMovements.length,
              longestMinutes: candidateLongest ?? 0,
              longest: candidateLongest === undefined ? "—" : splitDuration(candidateLongest),
              // At or over: the one ED long-wait rule (ward-pressure.ts, ops-16) counts a wait that reaches the target.
              // Item 2 (30 Nov 2026 rulings): no recorded ED arrival is never past the target.
              breaches: candidateMovements.filter((movement) => edWaitPast(movement, now, accessTarget)).length,
            };
          })}
          onBoard={patients.length + inDepartment.length + askedNotAccepted}
          onBoardBreakdown={{
            rows: () =>
              movementBreakdownRows(
                patients,
                (movement) => {
                  const person = resolveSubjectPatient(movement, { patients: registryPatients, referrals, movements });
                  return person.patient
                    ? { name: person.formalName, umrn: person.umrn, href: patientHref(person.patient.id) }
                    : { name: "Name not recorded" };
                },
                now,
                canOpen,
              ),
            waiting: boardSplit.waiting,
            inTransit: boardSplit.notWaiting.in_transit,
            noRequest: inDepartment.length,
            asked: askedNotAccepted,
          }}
          onOpenNext={nextOverTarget ? () => setPhoneSheetFor(nextOverTarget.id) : undefined}
          formsPassed={formsPassed.length}
          onOpenPassedForm={formsPassed[0] ? () => setPhoneSheetFor(formsPassed[0]!.id) : undefined}
          chips={heroChips}
          // Page tops (Josh, 9 Nov 2026): Board, My list (and Lists on a phone) are the page tabs.
          tabs={<EdBoardTabs ctx={ctx} />}
          highlight={heroHighlight}
          onHighlight={setHeroHighlight}
          highlightNote={
            activeHeroChip ? (
              <>
                <b>{activeHeroChip.value}</b> of{" "}
                {patients.length +
                  (activeHeroChip.value - patients.filter(heroHighlightMatch[activeHeroChip.id]).length)}{" "}
                {activeHeroChip.word}, everyone stays on the board
              </>
            ) : undefined
          }
          checks={[
            {
              id: "longest",
              label: "Longest here",
              value: longestHere === undefined ? "—" : splitDuration(longestHere),
            },
            { id: "held", label: "Accepted", value: waitingForBed },
            { id: "leaving", label: "Leaving for a ward", value: leavingForWard },
            { id: "target", label: "Access target", value: targetHoursText(accessTarget) },
          ]}
          // Option B (Josh, 13 Oct 2026): one referral flow. Raise referral opens the referral
          // slide-out from this department; the inline form below now only raises a movement from a
          // referral already in this department's inbox.
          onRaiseReferral={() =>
            openReferralSheet(raiseReferralHref({ source: "ed_medical", originEdId: thisEdId, refer: "ward" }))
          }
        />

        <EdRaiseIntoMovementSection ctx={ctx} />

        {/* Forecasting build (Josh, 23 Oct 2026, screen 4), loaded lazily for the phone budget. It stays a
            direct child here, outside the My list switch below, so hydration never remounts it and the
            board does not jump as the page loads (release gate layout shift, 9 Nov 2026). */}
        {/* Sweep fix (26 Nov 2026): My list never shows it, on a phone as at 820; it stays on the Board. */}
        {edDesk || phonePane === "needs" ? null : <EdAccessRiskCard edId={thisEdId} now={now} />}

        {/* Wider screens: My list shows the one My list card in the board's place (page tops, 9 Nov
            2026; batch 1 item 14, 26 Nov 2026: the Lists card's parts joined it). */}
        {!isPhone && phonePane === "needs" ? (
          <EdMyList ctx={ctx} />
        ) : (
          <>
            <EdBoardSection ctx={ctx} />

            {isPhone ? (
              <EdMyList ctx={ctx} />
            ) : !needsRailSlides && !fullscreenBoard ? (
              <EdNeedsYou items={needsYouItems} data-pane="needs" data-rail="" />
            ) : null}
          </>
        )}
        {/* Device audit 11 Oct 2026: the Statewide capacity table and the 24 hour timeline left the
            page; each is one link to the page that owns it. */}
        {fullscreenBoard || elsewhereLinks.length === 0 ? null : <EdElsewhereLinks links={elsewhereLinks} />}

        {selectedPatient ? <EdPatientDialog ctx={ctx} selectedPatient={selectedPatient} /> : null}

        <WardPrototypeFooter
          testId="ward-ed-governance"
          note="Emergency department census · Not approved for clinical use"
        />
      </main>
      {arrivalPlanMovement ? (
        <ArrivalTimeModal
          isOpen
          onClose={() => {
            setArrivalPlanOpenFor(undefined);
            // Back to the patient record only when that record opened the plan.
            if (rowPanels.arrivalPlanFromRecord) setSelectedPatientId(arrivalPlanMovement.id);
          }}
          movement={arrivalPlanMovement}
          role="ed"
        />
      ) : null}
    </div>
  );
}

/**
 * The app router, or null where none is mounted (the screen tests and previews). Kept here rather
 * than importing the ward screens' helper, so the ED screen's bundle takes nothing new (A12-04).
 */
function useOptionalEdRouter(): ReturnType<typeof useRouter> | null {
  try {
    return useRouter();
  } catch {
    return null;
  }
}
