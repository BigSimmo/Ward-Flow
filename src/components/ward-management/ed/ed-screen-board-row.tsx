"use client";

// One board row: what the row knows about its person, and how it is put together as a board table
// row (wider screens) or a phone list row. Split out of `ed-screen.tsx` unchanged (fix list 2.5 and
// 9.6, 15 Oct 2026).
import {
  awaitingAfterExaminationDecision,
  canDecideAfterExamination,
} from "@/components/ward-management/ward-after-examination";
import { examinationOutcomeShort } from "@/components/ward-management/ward-legal-forms";
import { transportCancelledAwaitingRebook } from "./ed-referral-status";
import { Fragment, type ReactNode } from "react";
import { communityTeamOptionsForSuburb } from "@/components/ward-management/referrals/referral-destination-options";
import { openReferralSheet } from "@/components/ward-management/shell/ward-drawer-bus";
import { currentLegalDueAt, currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { ED_OUTCOME_LABELS, type Movement } from "@/components/ward-management/ward-model";
import { communityPurposeOf } from "@/components/ward-management/ward-referrals";
import { minutesInEdToDeparture } from "@/components/ward-management/ward-shared-figures";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { transportAnswersBlockedReason } from "@/components/ward-management/ward-transport-checks";
import { pullLapsedBeforeBooking } from "@/components/ward-management/ward-bed-hold";
import { edReferralSheetHref } from "../referrals/open-referral-sheet";
import { edBedSearchStep, edJourneyState, openWardReferralFor, referredToLabel } from "./ed-bed-search-step";
import {
  bookTransportBlockedReason,
  communityReferralBlockedReason,
  dischargeChoiceBlockedReason,
  edOutcomeBlockedReason,
  examinationBlockedReason,
  handoverBlockedReason,
  transportLegalFormNotice,
  withdrawReferralBlockedReason,
} from "./ed-blocked-reasons";
import { edStanding } from "@/components/ward-management/ward-still-listed";
import type { EdScreenContext } from "./ed-screen-context";
import { EdActionList } from "./ed-board-controls";
import { renderEdBoardTableRow } from "./ed-screen-desktop";
import {
  formExpiryLevel,
  formExpiryLine,
  formExpiryWarning,
  instantFromDateAndTimeInputs,
  isEdInitiatedWithdrawal,
  movementMedicalClearance,
  outstandingItem,
} from "./ed-screen-model";
import { renderEdPersonSheet } from "./ed-screen-person-sheet";
import { EdArrivalCorrection } from "./ed-arrival-correction";
import { renderEdBoardPhoneRow } from "./ed-screen-phone";
import { renderEdRowControls, renderEdRowExpandedCards, renderEdRowFacts } from "./ed-screen-row-facts";
import { renderEdRowForms } from "./ed-screen-row-forms";
import { isEdTransportDialogOpen } from "./ed-screen-transport-dialog";
import {
  EdHandoverCheck,
  pressEdHandoverReady,
  renderEdRowMenuItems,
  renderEdRowNextGroup,
} from "./ed-screen-row-menu";

/** What one board row knows about its person: clocks, blocked reasons, open panels and its next step. */
function edBoardRowModel(movement: Movement, ctx: EdScreenContext) {
  const {
    now,
    thresholds,
    dayZero,
    movements,
    units,
    referrals,
    registryPatients,
    thisEdId,
    examinationOpenFor,
    edOutcomeOpenFor,
    setEdOutcomeOpenFor,
    urgencyChangeOpenFor,
    legalStatusChangeOpenFor,
    transportOpenFor,
    transportDraft,
    withdrawOpenFor,
    legalFormExpiryOpenFor,
    legalFormExpiryDraft,
    receiptCorrectionOpenFor,
    formReceivedOpenFor,
    toggleExamination,
    toggleBookTransport,
  } = ctx;
  // Item 2c (D-296): undefined when no ED arrival time is recorded; the row shows
  // ED_ARRIVAL_NOT_RECORDED with no tone, step or target words.
  const minutesInDepartment = minutesInEdToDeparture(movement, now);
  const medicalClearance = movementMedicalClearance(movement, referrals);
  const formExpiryText = movement.legalForm ? formExpiryLine(movement.legalForm, now, dayZero) : undefined;
  const formExpiryWarningText = movement.legalForm ? formExpiryWarning(movement.legalForm, now, thresholds) : undefined;
  const formExpiryTone = movement.legalForm ? formExpiryLevel(movement.legalForm, now, thresholds) : undefined;
  const item = outstandingItem(movement);
  // Owner, 26 Sept 2026: resolved early so the blocked-reason sentences below can
  // name the patient instead of the WF journey number. Surname first (D-83, ED board redesign 31 Oct
  // 2026), as the board's own name column reads.
  const patientInfo = resolveSubjectPatient(movement, {
    patients: registryPatients,
    referrals,
    movements,
  });
  const examBlocked = examinationBlockedReason(movement, patientInfo.formalName);
  const handoverBlocked = handoverBlockedReason(movement, patientInfo.formalName);
  const transportBlocked = bookTransportBlockedReason(movement, patientInfo.formalName);
  const transportLegalFormWarning = transportLegalFormNotice(movement, units);
  const transportOpen = transportOpenFor === movement.id;
  const withdrawBlocked = withdrawReferralBlockedReason(movement, patientInfo.formalName);
  const withdrawOpen = withdrawOpenFor === movement.id;
  const transportAnswersBlocked = transportAnswersBlockedReason(transportDraft, now);
  const examOpen = examinationOpenFor === movement.id;
  const edOutcomeOpen = edOutcomeOpenFor === movement.id;
  const edOutcomeBlocked = edOutcomeBlockedReason(movement);
  const dischargeBlocked = dischargeChoiceBlockedReason(movement);
  const cmhtBlocked = communityReferralBlockedReason(movement);
  const linkedReferral = movement.referralId ? referrals.find((r) => r.id === movement.referralId) : undefined;
  // Archived D-14 (default-deny on the patient link): this used to fall back to
  // `allPatients.find(...).suburb` via `linkedReferral.patientId`, which put
  // `.patientId` in a file `tests/ward-patient-link-default-deny.test.ts`'s
  // ALLOWLIST does not name — and item 14 never asked for that fallback.
  // RB4's own wording is "a linked suburb lists that team first" — the suburb
  // RECORDED ON THE REFERRAL, which every referral already carries (`RECEIVE_
  // REFERRAL` refuses one with no suburb answer). No patient lookup is needed
  // to satisfy it.
  const recordedSuburb = linkedReferral?.suburb?.kind === "named" ? linkedReferral.suburb.name : null;
  const teamOptions = communityTeamOptionsForSuburb(recordedSuburb);
  const urgencyChangeOpen = urgencyChangeOpenFor === movement.id;
  const legalStatusChangeOpen = legalStatusChangeOpenFor === movement.id;
  // T3: "Record expiry from the form" once `legalForm` carries no `dueAt` yet,
  // "Record an extension" once it does — read from the movement itself, never
  // from a flag the draft carries (`toggleLegalFormExpiry`'s own comment).
  // Hidden entirely, rather than disabled, when there is no legal form at all:
  // the reducer's own refusal for that case ("There is no legal form on this
  // record to add an expiry to.") is then structurally unreachable from here,
  // the same reasoning `isForm1A`'s "Mark Form 1A received" button above follows.
  const legalFormExpiryOpen = legalFormExpiryOpenFor === movement.id;
  // Audit H4 (14 Nov 2026): the typed expiry still in force, read through the one legal position.
  const legalFormDueAt = currentLegalDueAt(movement);
  const legalFormExpiryIsExtension = legalFormDueAt !== undefined;
  const legalFormExpiryDraftInstant = legalFormExpiryOpen
    ? instantFromDateAndTimeInputs(legalFormExpiryDraft.date, legalFormExpiryDraft.time, dayZero)
    : undefined;
  // Why Save is unavailable, worded for the reason: a missing date or time, or an extension that is
  // not later than the expiry already recorded.
  const legalFormExpirySaveBlockedReason =
    legalFormExpiryDraftInstant === undefined
      ? "Enter both date and time from the paper record."
      : legalFormDueAt !== undefined && legalFormExpiryDraftInstant <= legalFormDueAt
        ? "The extension must be later than the end time already recorded."
        : undefined;
  const legalFormExpirySaveBlocked = legalFormExpirySaveBlockedReason !== undefined;
  // T4: offered only once a receipt is actually recorded — the reducer's own
  // "no recorded legal form receipt to correct" refusal is then structurally
  // unreachable from here, the same reasoning `isForm1A`'s "Mark Form 1A
  // received" button below follows for its own precondition.
  const receiptCorrectionOpen = receiptCorrectionOpenFor === movement.id;
  const formReceivedOpen = formReceivedOpenFor === movement.id && movement.legalFormReceivedAt === undefined;
  // Whole-branch review Critical 1: resolved from the live `units`, not `unitById`.
  const acceptedUnit = movement.acceptedUnitId ? units.find((unit) => unit.id === movement.acceptedUnitId) : undefined;
  // The three disjuncts this dropped never fired: `LegalForm` has no `form`
  // field (only `code`) and `LegalStatus` is a closed union of four clinical
  // sentences ("Voluntary" | "Referred for psychiatric examination" |
  // "Detained awaiting examination" | "Involuntary inpatient") that never
  // includes "1A"/"form_1a"/"3D"/"form_3d" — both facts checked against the
  // real types, not assumed. Each `as any`/`as string` cast existed only to get
  // past the compiler correctly reporting those comparisons as impossible.
  const isForm1A = currentLegalPosition(movement).form?.code === "1A";

  // S-7 (audit 13 Oct 2026): after an inpatient order the bed search carries on.
  // "Record outcome" (discharge or community follow-up, which withdraws requests and
  // releases beds) stays in the menu but is no longer the primary.
  const openWardReferral = openWardReferralFor(patientInfo.patient?.id, referrals);
  const referredTo = openWardReferral
    ? referredToLabel(openWardReferral.unitIds, (unitId) => units.find((unit) => unit.id === unitId)?.name)
    : undefined;
  const bedSearch = edBedSearchStep(movement, openWardReferral !== undefined);
  // L11-4 (approved 1 Dec 2026): once every ward asked has declined, the coordinator decides; the
  // ED can still refer again, from the row menu rather than as the row's button.
  const referAgain = edJourneyState(movement, openWardReferral !== undefined) === "declined";
  const openWardReferralSheet = () => openReferralSheet(edReferralSheetHref(patientInfo.patient?.id, thisEdId));
  // H-0974 (workflow-speed audit, 26 Oct 2026): once a bed is pulled and no transport is logged,
  // logging the booking is the row's main button, ahead of a still-missing examination. Booking
  // does not wait on the examination (`bookTransportBlockedReason`), and Record examination stays
  // in the row's actions.
  const pullExpired = pullLapsedBeforeBooking(movement, now);
  // Clinical sitting 26 Dec 2026, Q13: a person who has left has no step here, and one still here
  // after the search ended has only Close.
  const standing = edStanding(movement);
  const primaryAction =
    standing !== undefined
      ? standing === "left"
        ? undefined
        : "close"
      : movement.edOutcome !== undefined && !movement.leftDepartmentAt
        ? "left"
        : movement.closure
          ? "closure"
          : awaitingAfterExaminationDecision(movement)
            ? "after_exam"
            : // Live ED review (20 Dec 2026): a pull past its limit is the row's fact, not Record booking.
              pullExpired
              ? "pull_expired"
              : (movement.stage === "pulled" || transportCancelledAwaitingRebook(movement)) &&
                  movement.transport === undefined
                ? "transport"
                : movement.examination === undefined
                  ? "exam"
                  : movement.stage === "pulled" && movement.transport !== undefined
                    ? "handover"
                    : bedSearch === "refer"
                      ? "refer"
                      : bedSearch === "underway"
                        ? undefined
                        : movement.edOutcome === undefined
                          ? "outcome"
                          : undefined;
  const nextAction:
    | {
        label: string;
        blocked: string | undefined;
        describedBy: string;
        expanded?: boolean;
        run: () => void;
      }
    | undefined =
    primaryAction === "exam"
      ? {
          label: "Record exam",
          blocked: examBlocked,
          describedBy: `ward-ed-examine-unavailable-${movement.id}`,
          expanded: examOpen,
          run: () => toggleExamination(movement.id),
        }
      : primaryAction === "after_exam"
        ? {
            label: "Record decision",
            blocked: undefined,
            describedBy: `ward-ed-after-exam-${movement.id}`,
            expanded: examOpen,
            run: () => toggleExamination(movement.id),
          }
        : primaryAction === "refer"
          ? {
              label: "Refer to a ward",
              blocked: undefined,
              describedBy: `ward-ed-refer-ward-${movement.id}`,
              run: openWardReferralSheet,
            }
          : primaryAction === "outcome"
            ? {
                label: "Record outcome",
                blocked: edOutcomeBlocked,
                describedBy: `ward-ed-outcome-unavailable-${movement.id}`,
                expanded: edOutcomeOpen,
                run: () => setEdOutcomeOpenFor((current) => (current === movement.id ? undefined : movement.id)),
              }
            : primaryAction === "transport"
              ? {
                  // Worded apart from the row menu's Transport booked, like Record exam beside
                  // Record examination, so the sheet never shows two buttons with one name.
                  label: "Record booking",
                  blocked: transportBlocked,
                  describedBy: `ward-ed-book-transport-unavailable-${movement.id}`,
                  expanded: transportOpen,
                  run: () => toggleBookTransport(movement.id),
                }
              : primaryAction === "handover"
                ? {
                    label: "Ready to move",
                    blocked: handoverBlocked,
                    describedBy: `ward-ed-handover-unavailable-${movement.id}`,
                    // D-187 item 10: asks for a reason first when fit to travel is not recorded.
                    run: () => pressEdHandoverReady({ movement, medicalClearance }, ctx),
                  }
                : undefined;

  // PJ-14 (26 Dec 2026): with transport booked, the crew waits on "Ready to move" while the exam may
  // still be due, so the row shows both steps. Neither waits on the other in the engine.
  const readyAction =
    primaryAction === "exam" && movement.stage === "pulled" && movement.transport !== undefined
      ? {
          label: "Ready to move",
          blocked: handoverBlocked,
          run: () => pressEdHandoverReady({ movement, medicalClearance }, ctx),
        }
      : undefined;

  const destinationLabel =
    standing !== undefined && movement.closure
      ? standing === "no_order"
        ? examinationOutcomeShort("revoked")
        : standing === "community_order"
          ? "Community order made"
          : "Back in ED after transport"
      : isEdInitiatedWithdrawal(movement)
        ? // Ward Lead audit (2026-09-17): `WITHDRAW_REFERRAL`'s
          // post-acceptance branch does not clear `acceptedUnitId`
          // (`ward-flow-reducer.ts` — a separate defect, out of this
          // fix's scope), so `acceptedUnit` below can still resolve for a
          // withdrawn movement. Checked first so this column never shows a
          // ward name beside "Withdrawn: ..." in the actions column on the
          // same row.
          "Withdrawn"
        : movement.edOutcome === "for_community_follow_up"
          ? communityPurposeOf({ purpose: movement.communityPurpose }) === "assess_for_admission"
            ? "For community assessment for admission"
            : "For community follow-up"
          : movement.edOutcome !== undefined
            ? // Q3 (D-330): every other ending prints its label from the one map.
              ED_OUTCOME_LABELS[movement.edOutcome]
            : acceptedUnit
              ? acceptedUnit.name
              : movement.referredUnitIds.length > 0
                ? "Awaiting bed placement"
                : (referredTo ?? "In department");
  return {
    movement,
    minutesInDepartment,
    medicalClearance,
    formExpiryText,
    formExpiryWarningText,
    formExpiryTone,
    item,
    patientInfo,
    examBlocked,
    handoverBlocked,
    transportBlocked,
    transportLegalFormWarning,
    transportOpen,
    withdrawBlocked,
    withdrawOpen,
    transportAnswersBlocked,
    examOpen,
    edOutcomeOpen,
    edOutcomeBlocked,
    dischargeBlocked,
    cmhtBlocked,
    recordedSuburb,
    teamOptions,
    urgencyChangeOpen,
    legalStatusChangeOpen,
    legalFormExpiryOpen,
    legalFormExpiryIsExtension,
    legalFormExpirySaveBlocked,
    legalFormExpirySaveBlockedReason,
    receiptCorrectionOpen,
    formReceivedOpen,
    acceptedUnit,
    isForm1A,
    openWardReferral,
    referredTo,
    bedSearch,
    referAgain,
    openWardReferralSheet,
    primaryAction,
    standing,
    pullExpired,
    nextAction,
    readyAction,
    destinationLabel,
  };
}

export type EdBoardRowModel = ReturnType<typeof edBoardRowModel>;

/**
 * One board row. On the board table it returns the table row and hands an open person sheet to
 * `onTableSheet`, because A2's sheet renders after the table, never inside a table row; on a phone
 * it returns the list row with its sheet after it.
 */
export function renderEdBoardRow(
  movement: Movement,
  ctx: EdScreenContext,
  onTableSheet: (sheet: ReactNode) => void,
): ReactNode {
  const row = edBoardRowModel(movement, ctx);
  const {
    withdrawOpen,
    withdrawBlocked,
    examOpen,
    examBlocked,
    edOutcomeOpen,
    edOutcomeBlocked,
    cmhtBlocked,
    urgencyChangeOpen,
    legalStatusChangeOpen,
    legalFormExpiryOpen,
    receiptCorrectionOpen,
    formReceivedOpen,
  } = row;
  const {
    boardTable,
    patientBay,
    phoneSheetFor,
    setPhoneSheetFor,
    setPhoneSheetReason,
    setExaminationOpenFor,
    setEdOutcomeOpenFor,
    setUrgencyChangeOpenFor,
    setLegalStatusChangeOpenFor,
    setTransportOpenFor,
    setWithdrawOpenFor,
    setLegalFormExpiryOpenFor,
    setReceiptCorrectionOpenFor,
    setFormReceivedOpenFor,
    communityReferralOpenFor,
    setCommunityReferralOpenFor,
  } = ctx;
  const menuItems = renderEdRowMenuItems(row, ctx);
  const facts = renderEdRowFacts(row, ctx);
  const controls = renderEdRowControls(row, ctx, facts);
  // Josh (31 Oct 2026): the phone person sheet's actions take the desktop menu's groups and fold.
  const nextGroupBody = renderEdRowNextGroup(row, ctx, menuItems, facts, (parts) => (
    // Controls 4 (26 Nov 2026): only the sheet lists these, under its pinned next step.
    <EdActionList menu={false} dropNextStep testId={`ward-ed-phone-actions-${movement.id}`} {...parts} />
  ));
  const expandedCards = renderEdRowExpandedCards(row, ctx);
  const subFormContent = renderEdRowForms(row, ctx);
  const subFormOpen =
    (communityReferralOpenFor === movement.id && !cmhtBlocked) ||
    (withdrawOpen && !withdrawBlocked) ||
    isEdTransportDialogOpen(row) ||
    (examOpen && (!examBlocked || canDecideAfterExamination(movement))) ||
    (edOutcomeOpen && !edOutcomeBlocked) ||
    urgencyChangeOpen ||
    legalStatusChangeOpen ||
    legalFormExpiryOpen ||
    receiptCorrectionOpen ||
    formReceivedOpen;
  const phoneBay = patientBay(movement.id);
  // An action that opens a form opens the person sheet, so edits happen there.
  const sheetOpen = phoneSheetFor === movement.id || subFormOpen;
  const closeSheet = () => {
    setPhoneSheetFor(undefined);
    setPhoneSheetReason(undefined);
    if (!subFormOpen) return;
    setExaminationOpenFor(undefined);
    setEdOutcomeOpenFor(undefined);
    setUrgencyChangeOpenFor(undefined);
    setLegalStatusChangeOpenFor(undefined);
    setTransportOpenFor(undefined);
    setWithdrawOpenFor(undefined);
    setLegalFormExpiryOpenFor(undefined);
    setReceiptCorrectionOpenFor(undefined);
    setFormReceivedOpenFor(undefined);
    setCommunityReferralOpenFor(undefined);
  };
  const personSheet = sheetOpen
    ? renderEdPersonSheet(row, ctx, {
        closeSheet,
        phoneBay,
        subFormOpen,
        subFormContent,
        nextGroupBody,
        expandedCards,
        controls,
      })
    : null;
  // D-187 item 10: the row's Mark ready to move reason dialog. It renders nothing until asked, and
  // then into the page's overlay layer, so it may sit beside a table row.
  // Item 2 (D-296): the row's "Change ED arrival time" dialog sits beside it the same way.
  const handoverCheck = (
    <>
      <EdHandoverCheck row={row} ctx={ctx} />
      <EdArrivalCorrection movement={movement} who={row.patientInfo.formalName} umrn={row.patientInfo.umrn} ctx={ctx} />
    </>
  );
  if (boardTable) {
    if (sheetOpen) onTableSheet(personSheet);
    return (
      <Fragment key={movement.id}>
        {renderEdBoardTableRow(row, ctx, { facts, menuItems, nextGroupBody, sheetOpen, phoneBay })}
        {handoverCheck}
      </Fragment>
    );
  }
  return (
    <Fragment key={movement.id}>
      {renderEdBoardPhoneRow(row, ctx, { personSheet })}
      {handoverCheck}
    </Fragment>
  );
}
