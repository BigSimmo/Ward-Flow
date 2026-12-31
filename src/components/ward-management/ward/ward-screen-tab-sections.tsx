"use client";

// The ward screen's Decisions, Coming in, On the way out and Beds tab sections. Split out of
// `ward-screen.tsx` (18 October 2026) to keep that file under the line cap.

import { ChevronLeft } from "lucide-react";
import type { FormEvent } from "react";
import { confirmedByText } from "@/components/ward-management/ward-capacity-confirmer";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { unitCapacity } from "@/components/ward-management/ward-derivations";
import type { ReleasePullReason } from "@/components/ward-management/ward-change-reasons";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import type { Rejection } from "@/components/ward-management/ward-model";
import { buttonClass } from "@/components/wf";
import styles from "./ward.module.css";
import {
  WardArrivalsCorridor,
  WardBedsMatrix,
  WardBoardPart,
  WardDecisionsCockpit,
  WardDischargesMatrix,
} from "./ward-screen-lazy";
import { useCallback, useState, type Dispatch, type ReactElement, type RefObject, type SetStateAction } from "react";
import type { JoinedRowSlots } from "@/components/ward-management/board/ward-board-model";
import type { BedRelease, LeaveBed, Movement, Unit } from "@/components/ward-management/ward-model";
import type { PatientResolutionSubject, ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { WardScreenBed } from "./ward-screen-derivations";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { DepartureDecision, IntakeDecision } from "./ward-decisions-cockpit";
import type { MorningNumbersState } from "./ward-shift-decisions";

/** The Decisions, Coming in, On the way out and Beds tab sections, drawn from the ward screen's state. */
type WardScreenTabSectionsProps = {
  activeTab: "attn" | "board" | "coming" | "out" | "beds" | "referrals" | "return";
  unit: Unit;
  isRollupConfirmedToday: boolean;
  morningNumbers: MorningNumbersState;
  morningRollupTimeLabel: string;
  rollupConfirmation: { confirmedAt: number; confirmedByRole: string; expectedDischarges: number };
  releasesCountedToday: BedRelease[];
  dischargesDueToday: number;
  handleConfirmMorningRollup: () => void;
  intakeDecisions: (IntakeDecision & { id: `WF-${string}` })[];
  departureDecisions: (DepartureDecision & { badge: "Ready" | "Blocked" })[];
  leaveDecisions: { id: string; title: string }[];
  /** `available` is the shared Ready (`useWardScreenFigures`); beds being made ready sit beside it. */
  capacity: ReturnType<typeof unitCapacity> & { beingMadeReady: number };
  now: number;
  setActiveTab: Dispatch<SetStateAction<"attn" | "board" | "coming" | "out" | "beds" | "referrals" | "return">>;
  handlePullPatient: (movementId: string, unitId: string) => void;
  accepted: Movement[];
  /** D-704: every stay and journey, so Coming in can name people waiting with no journey. */
  admissions: Admission[];
  movements: Movement[];
  heldAfterStop: Movement[];
  resolvePatientIdentity: (subject: PatientResolutionSubject) => ResolvedPatientInfo;
  releaseOpenFor: string | undefined;
  toggleRelease: (movementId: string) => void;
  releaseReason: ReleasePullReason | undefined;
  setReleaseReason: Dispatch<SetStateAction<ReleasePullReason | undefined>>;
  submitRelease: (event: FormEvent<HTMLFormElement>, movementId: string) => void;
  lastActionRejection: Rejection | undefined;
  dispatch: WardCommandDispatch;
  setCheckToken: Dispatch<SetStateAction<number>>;
  priorRejectionCountRef: RefObject<number>;
  rejections: Rejection[];
  overrideReasonForm: (movementId: string) => ReactElement | null;
  unitLeaveBeds: LeaveBed[];
  blockedReleases: BedRelease[];
  confirmBedRelease: (releaseId: string) => void;
  clearBedReleaseBlock: (releaseId: string) => void;
  dischargePersonOf: (admissionId: string) => { label: string; umrn?: string };
  endLeaveBed: (leaveBedId: string) => void;
  bedsList: WardScreenBed[];
  selectedBed: number | null;
  setSelectedBed: Dispatch<SetStateAction<number | null>>;
  selectedPod: string;
  setSelectedPod: Dispatch<SetStateAction<string>>;
  isMixed: boolean;
};

export function WardScreenTabSections({
  activeTab,
  unit,
  isRollupConfirmedToday,
  morningNumbers,
  morningRollupTimeLabel,
  rollupConfirmation,
  releasesCountedToday,
  dischargesDueToday,
  handleConfirmMorningRollup,
  intakeDecisions,
  departureDecisions,
  leaveDecisions,
  capacity,
  now,
  setActiveTab,
  handlePullPatient,
  accepted,
  admissions,
  movements,
  heldAfterStop,
  resolvePatientIdentity,
  releaseOpenFor,
  toggleRelease,
  releaseReason,
  setReleaseReason,
  submitRelease,
  lastActionRejection,
  dispatch,
  setCheckToken,
  priorRejectionCountRef,
  rejections,
  overrideReasonForm,
  unitLeaveBeds,
  blockedReleases,
  confirmBedRelease,
  clearBedReleaseBlock,
  dischargePersonOf,
  endLeaveBed,
  bedsList,
  selectedBed,
  setSelectedBed,
  selectedPod,
  setSelectedPod,
  isMixed,
}: WardScreenTabSectionsProps) {
  // Opted out of the React Compiler: before the 18 Oct 2026 file split this code ran unmemoised
  // inside WardScreen, which the compiler skips. Memoising it changed nothing visible but added
  // several KB to the phone download (script-budget.json).
  "use no memo";
  // Decisions names each person once: a Before handover line and its buttons are drawn on the person's
  // Discharges row while that row is on screen, and in the Before handover list otherwise.
  const [joinedRows, setJoinedRows] = useState<JoinedRowSlots>(() => new Map());
  const onJoinSlot = useCallback((admissionId: string, slot: { line: HTMLElement; acts: HTMLElement } | null) => {
    setJoinedRows((current) => {
      const next = new Map(current);
      if (slot) next.set(admissionId, slot);
      else next.delete(admissionId);
      return next;
    });
  }, []);
  // A person named in the board's lists opens their bed in the Ward drawer.
  const openStay = (admissionId: string) => {
    const bed = bedsList.find((item) => item.admissionId === admissionId);
    if (!bed) return false;
    setSelectedBed(Number(bed.bedNumber));
    return true;
  };
  return (
    <>
      <section
        className={styles.tabPanel}
        id="tab-return"
        role="tabpanel"
        aria-labelledby="tabBtn-return"
        data-active={activeTab === "return"}
      >
        <WardDecisionsCockpit
          unit={unit}
          now={now}
          rollupOverdue={morningNumbers === "overdue"}
          rollupEarlier={morningNumbers === "earlier" || morningNumbers === "missed"}
          rollupConfirmed={isRollupConfirmedToday}
          rollupTimeLabel={morningRollupTimeLabel}
          rollupConfirmedAtLabel={
            rollupConfirmation ? formatInstantWithDay(rollupConfirmation.confirmedAt, now) : undefined
          }
          plannedDischarges={rollupConfirmation?.expectedDischarges ?? dischargesDueToday}
          onConfirmRollup={
            morningNumbers === "missed" || morningNumbers === "later" ? undefined : handleConfirmMorningRollup
          }
          staffingFact={`${capacity.available} ready now · last bed count ${formatInstantWithDay(
            unit.allocatable.confirmedAt,
            now,
          )}${confirmedByText(unit)}${isBedCountStale(unit.allocatable.confirmedAt, now) ? " · count is stale" : ""}`}
          intakes={intakeDecisions}
          departures={departureDecisions}
          leaves={leaveDecisions}
          onJoinSlot={onJoinSlot}
        />
        {/* Fold the Bed board into Ward (design plan 26 Nov 2026): the ward's part in tomorrow's
            expected beds sits under the decisions due. */}
        {activeTab === "return" ? (
          <div className={styles.decisionBoardPart} data-testid="ward-decisions-forecast">
            <WardBoardPart unitId={unit.id} embedded={{ part: "forecast", onOpenStay: openStay }} />
          </div>
        ) : null}
        {/* The board's Before handover list is Decisions' last group. */}
        {activeTab === "return" ? (
          <div className={styles.decisionBoardPart} data-testid="ward-decisions-before-handover">
            <WardBoardPart unitId={unit.id} embedded={{ part: "handover", onOpenStay: openStay, joinedRows }} />
          </div>
        ) : null}
        {/* U3: the page's prototype footer below carries this safety line; it is not repeated here. */}
      </section>

      {/* ───────── TAB 2: COMING IN ───────── */}
      <section
        className={styles.tabPanel}
        id="tab-coming"
        role="tabpanel"
        aria-label="All arrivals"
        data-active={activeTab === "coming"}
      >
        <div className={styles.subViewBar} data-testid="ward-subview-bar-coming">
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "sm" })}
            data-testid="ward-subview-back-btn"
            onClick={() => {
              setActiveTab("attn");
            }}
          >
            <ChevronLeft strokeWidth={1.75} size={16} aria-hidden="true" />
            Back to Ward home
          </button>
          <h2 className={styles.subViewTitle}>All arrivals</h2>
          <button
            type="button"
            className={buttonClass({ variant: "sec", size: "sm" })}
            data-testid="ward-subview-open-board-btn"
            onClick={() => {
              setActiveTab("board");
            }}
          >
            {/* Simplification 26 Nov 2026 (REPAIR 3): it opens placement, not the Bed board page. */}
            {/* D-705: the page also lists referrals not yet decided. */}
            Bed placement board
          </button>
        </div>
        <WardArrivalsCorridor
          unit={unit}
          onPullPatient={handlePullPatient}
          accepted={accepted}
          admissions={admissions}
          movements={movements}
          heldAfterStop={heldAfterStop}
          now={now}
          resolvePatientIdentity={resolvePatientIdentity}
          releaseOpenFor={releaseOpenFor}
          toggleRelease={toggleRelease}
          releaseReason={releaseReason}
          setReleaseReason={setReleaseReason}
          submitRelease={submitRelease}
          lastActionRejection={lastActionRejection}
          dispatch={dispatch}
          setCheckToken={setCheckToken}
          priorRejectionCountRef={priorRejectionCountRef}
          rejections={rejections}
          overrideReasonForm={overrideReasonForm}
          beds={bedsList}
        />
      </section>

      {/* ───────── TAB 3: ON THE WAY OUT ───────── */}
      <section
        className={styles.tabPanel}
        id="tab-out"
        role="tabpanel"
        aria-label="All discharges"
        data-active={activeTab === "out"}
      >
        <div className={styles.subViewBar} data-testid="ward-subview-bar-out">
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "sm" })}
            data-testid="ward-subview-back-btn"
            onClick={() => {
              setActiveTab("attn");
            }}
          >
            <ChevronLeft strokeWidth={1.75} size={16} aria-hidden="true" />
            Back to Ward home
          </button>
          <h2 className={styles.subViewTitle}>All discharges</h2>
        </div>
        <WardDischargesMatrix
          unit={unit}
          releasesCountedToday={releasesCountedToday}
          unitLeaveBeds={unitLeaveBeds}
          bedsList={bedsList}
          blockedReleases={blockedReleases}
          now={now}
          confirmBedRelease={confirmBedRelease}
          clearBedReleaseBlock={clearBedReleaseBlock}
          endLeaveBed={endLeaveBed}
          personOf={dischargePersonOf}
        />
      </section>

      {/* ───────── TAB 4: BED BOARD & ROSTER ───────── */}
      <section
        className={styles.tabPanel}
        id="tab-beds"
        role="tabpanel"
        aria-label="Full bed list"
        data-active={activeTab === "beds"}
      >
        <div className={styles.subViewBar} data-testid="ward-subview-bar-beds">
          <button
            type="button"
            className={buttonClass({ variant: "ghost", size: "sm" })}
            data-testid="ward-subview-back-btn"
            onClick={() => {
              setActiveTab("attn");
            }}
          >
            <ChevronLeft strokeWidth={1.75} size={16} aria-hidden="true" />
            Back to Ward home
          </button>
          <h2 className={styles.subViewTitle}>Full bed list</h2>
          <button
            type="button"
            className={buttonClass({ variant: "sec", size: "sm" })}
            data-testid="ward-subview-open-board-btn"
            onClick={() => {
              setActiveTab("board");
            }}
          >
            {/* Simplification 26 Nov 2026 (REPAIR 3): it opens placement, not the Bed board page. */}
            {/* D-705: the page also lists referrals not yet decided. */}
            Bed placement board
          </button>
        </div>
        <WardBedsMatrix
          unit={unit}
          bedsList={bedsList}
          selectedBed={selectedBed}
          setSelectedBed={setSelectedBed}
          selectedPod={selectedPod}
          setSelectedPod={setSelectedPod}
          isMixed={isMixed}
          onOpenDecisions={() => setActiveTab("return")}
        />
      </section>
    </>
  );
}
