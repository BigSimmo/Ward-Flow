"use client";

// The ward screen's bed drawer. Split out of `ward-screen.tsx` (18 October 2026) to keep that file under
// the line cap. Confirm capacity figures is `ward-confirm-beds-dialog.tsx` (31 October 2026).

import { heldBedLabel } from "@/components/ward-management/ward-model-leave";
import type { DepartureEntry } from "@/components/ward-management/ward-discharge-records";
import type { LeavingDestination } from "@/components/ward-management/ward-admissions";
import { activeClosedBeds } from "@/components/ward-management/ward-ready-beds";
import { bedReviewLine } from "../ward-bed-closure-review";
import { reviewAtFrom } from "../ward-closure-choice";
import { admissionCriteriaEligibility } from "@/components/ward-management/ward-flow-reducer";
import { useWardCommandCompletion, wardCommandFailure } from "./use-ward-command-completion";
import { useUndoableStep } from "../use-undoable-step";
import { clearedReadyStep, returnFromLeaveUndo } from "../use-stay-step-undo";
import { bedLabel, wardClosureReasonLabel, type WardClosureReason } from "../ward-bed-closure-reason";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { WardBedDossierDrawer } from "./ward-screen-lazy";
import { notRecordedMessage } from "./ward-screen-messages";
import type { Dispatch, KeyboardEvent, ReactElement, RefObject, SetStateAction } from "react";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease, LeaveBed, Unit } from "@/components/ward-management/ward-model";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useRoleGate, type RoleGate } from "@/components/ward-management/ward-role-gate";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { WardScreenBed } from "./ward-screen-derivations";
import { observationSummary } from "@/components/ward-management/ward-observation";
import type { ActionToast } from "@/components/ward-management/ward-action-toast";

/** The selected bed's dossier drawer, drawn from the ward screen's own state. */
type WardScreenBedDrawerProps = {
  selectedBed: number | null;
  bedsList: WardScreenBed[];
  admissions: Admission[];
  unit: Unit;
  closeBedDrawer: (returnToCensus?: boolean) => void;
  setSelectedBed: Dispatch<SetStateAction<number | null>>;
  drawerLeavingDestination: LeavingDestination | "";
  setDrawerLeavingDestination: Dispatch<SetStateAction<LeavingDestination | "">>;
  handleDrawerRecordLeft: (
    admissionId: string,
    who: string,
    awaitingTransport?: boolean,
    late?: DepartureEntry,
    bedReadyNow?: boolean,
  ) => void;
  pathname: string;
  routeRole: WardChromeRole;
  /** FE-30: the walk-round's Confirm discharge date, for this bed's own release. */
  confirmBedRelease: (releaseId: string) => void;
  pendingBedReleases: BedRelease[];
  raise: WardRaise;
  unitId: string;
  setToastMessage: Dispatch<SetStateAction<ActionToast | null>>;
  leaveBeds: LeaveBed[];
  bedDrawerRef: RefObject<HTMLElement | null>;
  handleBedDrawerKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  moveStayOnBoard: (bedNumber: number) => void;
  setActiveTab: Dispatch<SetStateAction<"attn" | "board" | "coming" | "out" | "beds" | "referrals" | "return">>;
  raiseReferralGate: RoleGate;
  handleRaiseWardReferral: (bedOverride?: unknown) => void;
  fullWardReferralHref: (patientId?: string | undefined) => string;
  wardRoleLockNote: ReactElement | null;
  barrierGate: RoleGate;
  dispatch: WardCommandDispatch;
  now: number;
  criteriaLedOn: boolean;
  criteriaGate: RoleGate;
  raiseAsRouteRole: WardRaise;
};

export { namedNotRecordedMessage, notRecordedMessage } from "./ward-screen-messages";

export function WardScreenBedDrawer({
  selectedBed,
  bedsList,
  admissions,
  unit,
  closeBedDrawer,
  setSelectedBed,
  drawerLeavingDestination,
  setDrawerLeavingDestination,
  handleDrawerRecordLeft,
  pathname,
  routeRole,
  confirmBedRelease,
  pendingBedReleases,
  raise,
  unitId,
  setToastMessage,
  leaveBeds,
  bedDrawerRef,
  handleBedDrawerKeyDown,
  moveStayOnBoard,
  setActiveTab,
  raiseReferralGate,
  handleRaiseWardReferral,
  fullWardReferralHref,
  wardRoleLockNote,
  barrierGate,
  dispatch,
  now,
  criteriaLedOn,
  criteriaGate,
  raiseAsRouteRole,
}: WardScreenBedDrawerProps) {
  // Opted out of the React Compiler, like the component above.
  "use no memo";
  // The legal-status helpers read the arrived booking too (review: CodeRabbit).
  const legalRecords = useWardFlowSelect("movements", "patients", "plannedAdmissions");
  const completeCommand = useWardCommandCompletion();
  const { rejections } = useWardFlowSelect("rejections");
  // Feature 37 (9 Nov 2026): the discharge checklist is ticked by whoever may record the discharge.
  const dischargeCheckGate = useRoleGate()("RECORD_DISCHARGE_CHECK");
  // INV-ACTION-067 (14 Nov 2026): "Move to another bed" is offered only to a desk that may place a
  // stay (D-192), so the site bed manager is not refused after pressing it.
  const moveGate = useRoleGate()("PLACE_IN_BED");
  const endLeaveGate = useRoleGate()("END_LEAVE_BED");
  // FE-30 (questions page no. 97, 26 Dec 2026): this bed's date can be confirmed here while it is not held up.
  const selectedStayId = bedsList.find((bed) => bed.bedNumber === selectedBed)?.admissionId;
  const unconfirmedRelease = pendingBedReleases.find(
    (release) => release.admissionId === selectedStayId && release.state === "expected" && release.blocker === null,
  );
  const { run: runBedStep, runRecorded: runBedRecorded } = useUndoableStep({
    dispatch,
    rejections,
    now,
    routeRole: !pathname || routeRole === "ward" ? "ward" : routeRole,
  });
  function recordFeedback(record: () => ReturnType<WardCommandDispatch>, success: string) {
    completeCommand(`bed:${selectedBed}`, record, (outcome) => {
      // A refusal says what was refused and that nothing changed; a failed save stays unconfirmed.
      // Walk-through WT-10: a refusal or a save not confirmed shows as a warning.
      const failure = outcome?.status === "refused" ? notRecordedMessage(outcome.message) : wardCommandFailure(outcome);
      setToastMessage(failure ? { warning: failure } : success);
      // Audit 24-3 SV-7: a Retry that saves replaces this save's "not confirmed" message, not a newer one.
      const unconfirmed = outcome?.status === "failed" ? wardCommandFailure(outcome) : undefined;
      void outcome?.confirmation?.then(
        (later) => {
          if (unconfirmed && later.status === "accepted" && later.isCurrent?.() !== false)
            setToastMessage((shown) => (typeof shown !== "string" && shown?.warning === unconfirmed ? success : shown));
        },
        () => {},
      );
    });
  }
  // H-0978 / WS-15: `SET_BED_CLOSED` allows the ward, bed manager and coordinator desks, the same
  // three the blocker handler names. A ward route (or no route) sends as the ward screen does.
  const bedClosureAllowed =
    !pathname || routeRole === "ward" || routeRole === "bed_manager" || routeRole === "coordinator";
  // Tier 1 item 6 (Josh, 4 Nov 2026): closing or reopening a bed offers Undo on its toast.
  const bedClosureRole: WardFlowRole = !pathname || routeRole === "ward" ? "ward" : routeRole;
  const setBedClosed = (
    bedNumber: number,
    closed: boolean,
    reviewAfter = "",
    // R-BEDS-4: a reason added from the drawer to a bed already closed, written in place.
    again?: { reason: string },
    // A14-19: the reason chosen as the bed closes; "" (Not given) leaves it out.
    closeReason = "",
  ) => {
    // Item 6: "Review in" read to a time at the tap; "Not known" leaves it out.
    const reviewAt = closed && !again ? reviewAtFrom(reviewAfter, now) : undefined;
    const reason = (again?.reason ?? (closed ? closeReason : "")) as WardClosureReason | "";
    return runBedStep(
      {
        type: "SET_BED_CLOSED",
        role: bedClosureRole,
        now,
        unitId: unit.id,
        actingUnitId: unitId,
        bedNumber,
        closed,
        ...(reviewAt !== undefined ? { reviewAt } : {}),
        ...(reason ? { reason } : {}),
      },
      {
        success: closed
          ? reason
            ? `${bedLabel(bedNumber)} closed: ${wardClosureReasonLabel(reason)}. It is not offered until it is reopened.`
            : `${bedLabel(bedNumber)} closed. It is not offered until it is reopened.`
          : `${bedLabel(bedNumber)} reopened.`,
        undo: (at) => ({
          type: "UNDO_BED_STEP",
          role: bedClosureRole,
          now: at,
          unitId: unit.id,
          bedNumber,
          ...(bedClosureRole === "ward" ? { actingUnitId: unitId } : {}),
        }),
        undone: again
          ? `Undone: ${bedLabel(bedNumber)} has no reason recorded`
          : closed
            ? `Undone: ${bedLabel(bedNumber)} is open again`
            : `Undone: ${bedLabel(bedNumber)} is closed again`,
      },
    );
  };
  // R-BEDS-4: the drawer's "Add a reason" writes the reason onto the closed bed in one step; the bed is
  // never reopened on the way, so leaving the page mid-save cannot leave it open (review: Codex).
  const addBedClosureReason = (bedNumber: number, reasonId: string) =>
    setBedClosed(bedNumber, true, "", { reason: reasonId });
  // Bug-hunt card 4 (Josh, 7 Dec 2026): a hold-up or long-stay reason set or cleared comes back from its toast.
  const holdUpStep = (admissionId: string, success: string, undone: string) => ({
    success,
    who: bedsList.find((bed) => bed.admissionId === admissionId)?.patientAlias,
    undo: (at: number) =>
      ({
        type: "UNDO_BED_STEP",
        role: bedClosureRole,
        now: at,
        admissionId,
        stayStep: "hold-up",
        ...(bedClosureRole === "ward" ? { actingUnitId: unitId } : {}),
      }) as const,
    undone,
  });
  return selectedBed !== null
    ? (() => {
        const selectedBedItem = bedsList.find((b) => b.bedNumber === selectedBed);
        const selectedAdmission = admissions.find((admission) => admission.id === selectedBedItem?.admissionId);
        const closedMark = activeClosedBeds(unit).find((mark) => mark.bedNumber === selectedBed);
        const closedByNumber = closedMark !== undefined;
        return (
          <WardBedDossierDrawer
            selectedBed={selectedBed}
            bedItem={selectedBedItem}
            unit={unit}
            onClose={closeBedDrawer}
            bedPosition={{
              index: Math.max(
                0,
                bedsList.findIndex((bed) => bed.bedNumber === selectedBed),
              ),
              total: bedsList.length,
            }}
            onPrevBed={() => {
              const index = bedsList.findIndex((bed) => bed.bedNumber === selectedBed);
              setSelectedBed(Number(bedsList[(index - 1 + bedsList.length) % bedsList.length].bedNumber));
            }}
            onNextBed={() => {
              const index = bedsList.findIndex((bed) => bed.bedNumber === selectedBed);
              setSelectedBed(Number(bedsList[(index + 1) % bedsList.length].bedNumber));
            }}
            drawerLeavingDestination={drawerLeavingDestination}
            setDrawerLeavingDestination={setDrawerLeavingDestination}
            onRecordLeft={(admissionId, who, _destination, awaitingTransport, late, bedReadyNow) => {
              handleDrawerRecordLeft(admissionId, who, awaitingTransport, late, bedReadyNow);
            }}
            onConfirmDate={
              unconfirmedRelease === undefined ? undefined : () => confirmBedRelease(unconfirmedRelease.id)
            }
            onUpdateBlocker={
              // The bed manager and coordinator record blockers from this drawer too (Josh, 26 Oct
              // 2026), each as their own role: every one of these events allows all three.
              !pathname || routeRole === "ward" || routeRole === "bed_manager" || routeRole === "coordinator"
                ? (admissionId, blocker, also) => {
                    const pendingRelease = pendingBedReleases.find((r) => r.admissionId === admissionId);
                    const stay = admissions.find((a) => a.id === admissionId);
                    // A ward route (or no route) keeps sending as the ward screen does.
                    const raiseBlocker = !pathname || routeRole === "ward" ? raise : raiseAsRouteRole;
                    const own = { admissionId, actingUnitId: unitId };
                    const heldRelease = pendingRelease && pendingRelease.blocker !== null ? pendingRelease : null;
                    // Audit 24-3 SV-1..4: the same answer keeps the blocker form open until accepted.
                    let completion: ReturnType<WardCommandDispatch> = undefined;
                    const record = () =>
                      (completion = (() => {
                        if (also) return raiseBlocker("SET_DISCHARGE_BARRIER", { ...own, ...also, blocker });
                        if (blocker !== null)
                          // The stay's own event also marks its open discharge, and it can be undone.
                          return stay
                            ? raiseBlocker("RECORD_STAY_DISCHARGE_BLOCKER", { ...own, blocker })
                            : raiseBlocker("BLOCK_BED_RELEASE", {
                                releaseId: pendingRelease?.id ?? "",
                                actingUnitId: unitId,
                                blocker,
                              });
                        if (heldRelease)
                          return raiseBlocker("CLEAR_BED_RELEASE_BLOCK", {
                            releaseId: heldRelease.id,
                            actingUnitId: unitId,
                            // FE-68 (D-707): the old delay reason goes too, as from Hold cleared.
                            endsDelay: true,
                          });
                        if (stay && stay.blockReason !== null) return raiseBlocker("CLEAR_STAY_DISCHARGE_BLOCKER", own);
                        return {
                          commandId: "",
                          status: "refused",
                          message: "Nothing is recorded holding this discharge up.",
                        };
                      })());
                    // FE-68 (D-707): a hold-up on an open discharge is cleared on the discharge, which
                    // ends the old delay reason too.
                    const clearedRelease = !also && blocker === null ? heldRelease : null;
                    if (stay && !clearedRelease)
                      runBedRecorded(
                        record,
                        holdUpStep(
                          admissionId,
                          blocker !== null
                            ? `Hold-up recorded: ${blocker}`
                            : also?.barrier
                              ? `Reason changed to ${also.barrier}`
                              : "Hold-up cleared",
                          "Hold-up change undone",
                        ),
                      );
                    else if (clearedRelease)
                      runBedRecorded(record, {
                        success: "Hold-up cleared",
                        who: bedsList.find((bed) => bed.admissionId === admissionId)?.patientAlias,
                        undo: (at) => ({
                          type: "UNDO_RELEASE_STEP",
                          role: bedClosureRole,
                          now: at,
                          releaseId: clearedRelease.id,
                          actingUnitId: unitId,
                        }),
                        undone: "Hold-up change undone",
                      });
                    else
                      recordFeedback(
                        record,
                        blocker === null
                          ? also?.barrier
                            ? `Reason changed to ${also.barrier}.`
                            : "Today's hold-up cleared."
                          : `Hold-up recorded: ${blocker}`,
                      );
                    return completion;
                  }
                : undefined
            }
            onSetHoldUpChase={
              !pathname || routeRole === "ward" || routeRole === "bed_manager" || routeRole === "coordinator"
                ? (admissionId, owner, chaseBy) => {
                    const raiseChase = !pathname || routeRole === "ward" ? raise : raiseAsRouteRole;
                    runBedRecorded(
                      () => raiseChase("SET_HOLD_UP_CHASE", { admissionId, actingUnitId: unitId, owner, chaseBy }),
                      holdUpStep(admissionId, "Who chases the hold-up saved", "Who chases the hold-up put back"),
                    );
                  }
                : undefined
            }
            onSetObservation={
              !pathname || routeRole === "ward" || routeRole === "coordinator"
                ? (admissionId, observation, expected, who) => {
                    // Audit 24-3 SV-4: the same answer also keeps the control open until accepted.
                    let completion: ReturnType<WardCommandDispatch> = undefined;
                    recordFeedback(
                      () =>
                        (completion = raise("RECORD_OBSERVATION_LEVEL", {
                          target: { kind: "admission", admissionId, actingUnitId: unitId },
                          observation,
                          expected,
                        })),
                      `Observation level recorded${who ? ` for ${who}` : ""}: ${observationSummary(observation)}.`,
                    );
                    return completion;
                  }
                : undefined
            }
            onMarkAtEd={(bedNum) => {
              if (!selectedBedItem?.admissionId) return;
              // The engine refuses ED while the stay is on leave or absent, so say so here
              // rather than report a change that did not happen.
              const heldBed = leaveBeds.find((bed) => bed.admissionId === selectedBedItem.admissionId);
              if (heldBed) {
                setToastMessage({
                  warning: `Not recorded: bed ${bedNum} patient is ${heldBedLabel(heldBed, selectedBedItem.leaveBack?.voluntary).toLowerCase()}. Record their return first.`,
                });
                return;
              }
              recordFeedback(
                () =>
                  raise("RECORD_AWAY_AT_EMERGENCY_DEPARTMENT", {
                    admissionId: selectedBedItem.admissionId!,
                    actingUnitId: unitId,
                  }),
                `Bed ${bedNum} patient marked away at ED.`,
              );
            }}
            onRecordReturn={
              endLeaveGate.allowed
                ? (admissionId, who) => {
                    const held = leaveBeds.find((bed) => bed.admissionId === admissionId);
                    if (!held) return;
                    // D-421 (as the patient page does): a return tapped by mistake comes back from its toast.
                    runBedRecorded(() => raise("END_LEAVE_BED", { leaveBedId: held.id, actingUnitId: unitId }), {
                      success: "Returned from leave",
                      who,
                      undo: (at) => returnFromLeaveUndo(bedClosureRole, at, held),
                      undone: "Undone: Back on leave",
                    });
                  }
                : undefined
            }
            onMarkBack={(bedNum) => {
              if (!selectedBedItem?.admissionId) return;
              recordFeedback(
                () =>
                  raise("RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT", {
                    admissionId: selectedBedItem.admissionId!,
                    actingUnitId: unitId,
                  }),
                `Bed ${bedNum} patient marked returned to ward.`,
              );
            }}
            onMarkReady={() => {
              const releaseId = selectedBedItem?.preparingReleaseId;
              if (!releaseId) return;
              recordFeedback(
                () =>
                  raise("SET_BED_PREPARATION", {
                    releaseId,
                    actingUnitId: unitId,
                    preparing: false,
                  }),
                "Bed marked Ready. It is offered again.",
              );
            }}
            bedClosure={{
              onCloseBed:
                bedClosureAllowed && selectedBedItem?.status === "ready" && !selectedBedItem.heldFor
                  ? (reviewAfter: string, reason: string) =>
                      setBedClosed(selectedBed, true, reviewAfter, undefined, reason)
                  : undefined,
              onReopenBed:
                bedClosureAllowed && selectedBedItem?.status === "closed" && closedByNumber
                  ? () => setBedClosed(selectedBed, false)
                  : undefined,
              reviewLine: closedMark ? bedReviewLine(closedMark, now) : null,
              onAddClosureReason:
                bedClosureAllowed && selectedBedItem?.status === "closed" && closedByNumber && !closedMark?.reason
                  ? (reasonId: string) => addBedClosureReason(selectedBed, reasonId)
                  : undefined,
            }}
            bedDrawerRef={bedDrawerRef}
            onKeyDown={handleBedDrawerKeyDown}
            onMove={
              selectedBedItem?.stayAdmissionId && moveGate.allowed ? () => moveStayOnBoard(selectedBed) : undefined
            }
            // Live walk 16 Nov 2026: "Place someone here" is hidden for a desk that can never place a
            // stay (D-192); a desk that may not for now still sees it.
            onOpenBoard={
              moveGate.never
                ? undefined
                : () => {
                    closeBedDrawer(false);
                    setActiveTab("board");
                  }
            }
            onRaiseReferral={raiseReferralGate.allowed ? () => handleRaiseWardReferral(selectedBedItem) : undefined}
            fullReferralHref={fullWardReferralHref(selectedBedItem?.patientInfo?.patient?.id)}
            roleLockNote={wardRoleLockNote}
            boardTools={{
              raise: raiseAsRouteRole,
              record: recordFeedback,
              clearReady: (record, admissionId, who) =>
                runBedRecorded(record, clearedReadyStep(routeRole, admissionId, unitId, who)),
            }}
            onSetBarrier={
              barrierGate.allowed
                ? (admissionId, barrier, readyReason) =>
                    runBedRecorded(
                      () =>
                        dispatch({
                          type: "SET_DISCHARGE_BARRIER",
                          role: routeRole,
                          now,
                          actingUnitId: unitId,
                          admissionId,
                          barrier,
                          ...(readyReason ? { readyReason } : {}),
                        }),
                      holdUpStep(
                        admissionId,
                        barrier ? `Long-stay reason recorded: ${barrier}` : "Long-stay reason cleared",
                        "Long-stay reason change undone",
                      ),
                    )
                : undefined
            }
            criteriaEligibility={
              criteriaLedOn && selectedAdmission
                ? admissionCriteriaEligibility(legalRecords, selectedAdmission)
                : undefined
            }
            onRecordDischargeCheck={
              dischargeCheckGate.allowed
                ? (admissionId, item, state) => {
                    recordFeedback(
                      () =>
                        raiseAsRouteRole("RECORD_DISCHARGE_CHECK", {
                          actingUnitId: unitId,
                          admissionId,
                          item,
                          state,
                        }),
                      "Discharge checklist updated.",
                    );
                  }
                : undefined
            }
            onSetCriteria={
              criteriaLedOn && criteriaGate.allowed
                ? (admissionId, update) => {
                    return raiseAsRouteRole("SET_DISCHARGE_CRITERIA", {
                      actingUnitId: unitId,
                      admissionId,
                      ...update,
                    });
                  }
                : undefined
            }
          />
        );
      })()
    : null;
}
