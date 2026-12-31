"use client";

// The ward screen's Home tab section. Split out of `ward-screen.tsx` (18 October 2026) to keep that
// file under the line cap.

import { WardIntakeWindowControl } from "./ward-intake-window-control";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useAcceptThenPull } from "./use-accept-pull-offer";
import { useRecordLeaveReturn } from "./use-record-leave-return";
import type { FormEvent } from "react";
import { absentOnOrder } from "@/components/ward-management/ward-absence-tasks";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { unitCapacity } from "@/components/ward-management/ward-derivations";
import type { DeclineReason, Rejection } from "@/components/ward-management/ward-model";
import { WardPhoneFind } from "./ward-phone-find";
import styles from "./ward.module.css";
import type { WaitingReferral } from "./ward-bed-board";
import type { BoardPick } from "./ward-bed-board-logic";
import type { BedItem } from "./ward-beds-matrix";
import { type WardFlowTab, WardHomeTab, type WardShiftView } from "./ward-home-tab";
import type { WardBedFilter } from "./ward-bed-filter";
import type { MorningNumbersState } from "./ward-shift-decisions";
import { shiftLine } from "./ward-screen-helpers";
import { askedByLabel } from "./ward-buzz-keys";
import { WardBedBoard, WardOutageCatchUpCard } from "./ward-screen-lazy";
import type { Dispatch, ReactElement, RefObject, SetStateAction } from "react";
import type {
  BedRelease,
  CapacityRefreshRequest,
  LeaveBed,
  Movement,
  Unit,
} from "@/components/ward-management/ward-model";
import type { BedStateCounts } from "@/components/ward-management/ward-bed-states";
import type { PatientResolutionSubject, ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import type { OverrideEntry } from "@/components/ward-management/ward-derivations";
import type { ReferralOverrideEntry } from "@/components/ward-management/ward-referral-overrides";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { CapacityBreakdown } from "@/components/ward-management/ward-bed-availability";
import { wardLiveFormAlerts, type WardScreenBed } from "./ward-screen-derivations";
import type { ComingRowUndo } from "./ward-coming-and-going";
import { acceptedNeedsBedCount } from "./ward-home-tab-props";
import { ReturnEarlyAlerts } from "@/components/ward-management/out-of-area/return-early-alerts";

/** The Home tab section (Worth your attention), drawn from the ward screen's own state. */
type WardScreenHomeSectionProps = {
  activeTab: "attn" | "board" | "coming" | "out" | "beds" | "referrals" | "return";
  absencesOnOrder: ReturnType<typeof absentOnOrder>;
  isPhone: boolean;
  phonePanel: "shift" | "flow" | null;
  setPhonePanel: Dispatch<SetStateAction<"shift" | "flow" | null>>;
  /** Phone: a bed's card is open in the round, so the ward card and view tabs step aside. */
  setPhoneWalking: Dispatch<SetStateAction<boolean>>;
  now: number;
  wardHeroFoot: ReactElement;
  /** The checks card's counts on one line, shown while it is folded (D-276). */
  wardChecksSummary: string;
  wardHeroFootAside: ReactElement;
  bedQuery: string;
  setBedQuery: Dispatch<SetStateAction<string>>;
  unit: Unit;
  handleAcceptInPrinciple: (
    movementId: string,
    unitId: string,
    extendedHold?: boolean,
    report?: (recorded?: boolean) => void,
    bedFromAt?: number,
  ) => void;
  answerBlockedReason?: string;
  units: Unit[];
  capacity: ReturnType<typeof unitCapacity>;
  accepted: Movement[];
  heldAfterStop: Movement[];
  incoming: Movement[];
  withdrawn: Movement[];
  overridesHere: (OverrideEntry | ReferralOverrideEntry)[];
  visibleIncoming: Movement[];
  declineOpenFor: string | undefined;
  toggleDecline: (movementId: string) => void;
  declineReason: DeclineReason | undefined;
  setDeclineReason: Dispatch<SetStateAction<DeclineReason | undefined>>;
  submitDecline: (event: FormEvent<HTMLFormElement>, movementId: string) => void;
  priorRejectionCountRef: RefObject<number>;
  rejections: Rejection[];
  dispatch: WardCommandDispatch;
  setCheckToken: Dispatch<SetStateAction<number>>;
  recentAnswers: {
    key: string;
    movementId: string;
    outcome: "Accepted" | "Declined" | "Waitlisted" | "No bed yet";
    at?: number | undefined;
    reason?: DeclineReason | undefined;
  }[];
  breakdown: CapacityBreakdown;
  /** Not drawn here: Confirm capacity figures is its own dialog (31 Oct 2026). Optional until the ward screen stops passing it. */
  capacityConfirmationForm?: () => ReactElement;
  pendingBedReleases: BedRelease[];
  unitLeaveBeds: LeaveBed[];
  resolvePatientIdentity: (subject: PatientResolutionSubject) => ResolvedPatientInfo;
  lastActionRejection: Rejection | undefined;
  overrideReasonForm: (movementId: string) => ReactElement | null;
  liveFormAlerts: ReturnType<typeof wardLiveFormAlerts>["liveFormAlerts"];
  selectActiveTab: (next: "attn" | "board" | "coming" | "out" | "beds" | "referrals" | "return") => void;
  isRollupConfirmedToday: boolean;
  morningRollupTimeLabel: string;
  handleConfirmMorningRollup: () => void;
  handleConfirmBedsAndMorningRollup: () => void;
  openCapacityModal: () => void;
  openArrival: (movementId: string) => void;
  handlePullPatient: (movementId: string, unitId: string) => void;
  openDischargesTab: () => void;
  bedsList: WardScreenBed[];
  setSelectedBed: Dispatch<SetStateAction<number | null>>;
  bedFilter: WardBedFilter;
  selectBedFilter: (next: WardBedFilter) => void;
  deferredBedQuery: string;
  flowTab: WardFlowTab;
  selectFlowTab: (next: WardFlowTab) => void;
  shiftView: WardShiftView;
  selectShiftView: (next: WardShiftView) => void;
  morningNumbers: MorningNumbersState;
  bedTriggerRefs: RefObject<Map<number, HTMLButtonElement>>;
  isMixed: boolean;
  boardWaiting: WaitingReferral[];
  boardPick: BoardPick | null;
  pickOnBoard: (pick: BoardPick | null) => void;
  boardSay: string;
  /** Audit CS3-12: the reason form for a move to an open bed, under the board. */
  boardReasonForm?: ReactElement | null;
  pressBoardBed: (bed: BedItem) => void;
  placedBed: number | null;
  latestRefreshRequest: CapacityRefreshRequest | undefined;
  states: BedStateCounts;
  blockedReleases: BedRelease[];
  pendingPreparation: number;
  /** WH4: the ward's own confirm, for the phone round's Confirm discharge. */
  confirmBedRelease: (releaseId: string) => void;
  /** Wave 4 (W7, ruling 3): the inline Undo on an arrival row just pulled ("Undo pull · until HH:MM"). */
  undoPullFor?: (movementId: string) => ComingRowUndo | null;
  /** Ruling 11 (D-191): Confirm arrival with no pulled bed opens the pull step (which bed) first. */
  onPullThenArrive?: (movementId: string) => void;
};

/** The control that opened or closed placing hides with it, so focus follows to its partner. */
function focusWhenShown(selector: string, triesLeft = 10): void {
  window.setTimeout(() => {
    // The page may be gone by now (a route change or a test that ended).
    if (typeof document === "undefined") return;
    const target = document.querySelector<HTMLElement>(selector);
    if (target && target.offsetParent !== null) target.focus({ preventScroll: true });
    else if (triesLeft > 0) focusWhenShown(selector, triesLeft - 1);
  }, 30);
}

export function WardScreenHomeSection({
  activeTab,
  absencesOnOrder,
  isPhone,
  phonePanel,
  setPhonePanel,
  setPhoneWalking,
  now,
  wardHeroFoot,
  wardChecksSummary,
  wardHeroFootAside,
  bedQuery,
  setBedQuery,
  unit,
  handleAcceptInPrinciple,
  answerBlockedReason,
  units,
  capacity,
  accepted,
  heldAfterStop,
  incoming,
  withdrawn,
  overridesHere,
  visibleIncoming,
  declineOpenFor,
  toggleDecline,
  declineReason,
  setDeclineReason,
  submitDecline,
  priorRejectionCountRef,
  rejections,
  dispatch,
  setCheckToken,
  recentAnswers,
  breakdown,
  capacityConfirmationForm,
  pendingBedReleases,
  unitLeaveBeds,
  resolvePatientIdentity,
  lastActionRejection,
  overrideReasonForm,
  liveFormAlerts,
  selectActiveTab,
  isRollupConfirmedToday,
  morningRollupTimeLabel,
  handleConfirmMorningRollup,
  handleConfirmBedsAndMorningRollup,
  openCapacityModal,
  openArrival,
  handlePullPatient,
  openDischargesTab,
  bedsList,
  setSelectedBed,
  bedFilter,
  selectBedFilter,
  deferredBedQuery,
  flowTab,
  selectFlowTab,
  shiftView,
  selectShiftView,
  morningNumbers,
  bedTriggerRefs,
  isMixed,
  boardWaiting,
  boardPick,
  pickOnBoard,
  boardSay,
  boardReasonForm,
  pressBoardBed,
  placedBed,
  latestRefreshRequest,
  confirmBedRelease,
  undoPullFor,
  onPullThenArrive,
}: WardScreenHomeSectionProps) {
  // Opted out of the React Compiler: before the 18 Oct 2026 file split this code ran unmemoised
  // inside WardScreen, which the compiler skips. Memoising it changed nothing visible but added
  // several KB to the phone download (script-budget.json).
  "use no memo";
  // Q4 (D-330): "Accept and pull bed" records the accept, then the existing pull once it has landed.
  const { movements, wardReferralInbox } = useWardFlowSelect("movements", "wardReferralInbox");
  // FLOW-2 (7 Dec 2026): the Coming and going card counts the ward's referral inbox too, as the Referrals tab does.
  const inboxWaiting = (wardReferralInbox?.(unit.id) ?? []).filter(
    (entry) => entry.state === "queued" && entry.withdrawnAt === undefined,
  ).length;
  // REG-99 (D-497 item 1; clinical sitting 26 Dec 2026, Q14): accepted here, no bed pulled, move not started.
  const acceptedNeedsBed = acceptedNeedsBedCount(wardReferralInbox?.(unit.id) ?? [], movements);
  const onRecordReturn = useRecordLeaveReturn({
    leaveBeds: unitLeaveBeds,
    unitId: unit.id,
    dispatch,
    rejections,
    now,
  });
  const handleAcceptAndPull = useAcceptThenPull(
    movements,
    (movementId) => handlePullPatient(movementId, unit.id),
    (movementId, unitId, extendedHold, report) => handleAcceptInPrinciple(movementId, unitId, extendedHold, report),
  );
  return (
    <section
      className={styles.tabPanel}
      id="tab-attn"
      role="tabpanel"
      aria-labelledby="tabBtn-attn"
      data-active={activeTab === "attn" || activeTab === "board"}
    >
      {/* Batch 4 item 25 (D-142): after a recorded outage, until this ward has caught up. Each
          row opens the ward's existing place for that work. */}
      <WardOutageCatchUpCard
        unit={unit}
        now={now}
        actions={{
          onAdmissions: () => {
            setPhonePanel(null);
            selectActiveTab("coming");
          },
          onDischarges: openDischargesTab,
          onMoves: () => {
            selectActiveTab("board");
            focusWhenShown('[aria-labelledby="ward-bed-board-title"] button');
          },
          onBedChanges: () => selectActiveTab("beds"),
        }}
      />
      {/* Out of area "Flag early" (3 Nov 2026): this ward's site is the home hospital. In-app only. */}
      <ReturnEarlyAlerts desk={{ role: "ward", siteCode: unit.siteCode }} now={now} />
      <WardHomeTab
        absencesOnOrder={absencesOnOrder}
        phonePanel={isPhone ? phonePanel : undefined}
        onPhonePanelChange={setPhonePanel}
        shiftSheetOpen={isPhone ? undefined : phonePanel === "shift"}
        onShiftSheetOpenChange={(open) => setPhonePanel(open ? "shift" : null)}
        onWalkingChange={isPhone ? setPhoneWalking : undefined}
        onOpenBoard={() => {
          selectActiveTab("board");
          focusWhenShown('[aria-labelledby="ward-bed-board-title"] button');
        }}
        boardWaitingCount={boardWaiting.length}
        phoneShiftLabel={shiftLine(now)}
        phoneHeroFoot={
          <>
            {wardHeroFoot}
            {/* Feature item 13: tonight's intake hours, information only. */}
            <WardIntakeWindowControl unit={unit} now={now} />
            {wardHeroFootAside}
          </>
        }
        phoneFiguresSummary="Shift, roster, legal status and feeds"
        checksSummary={wardChecksSummary}
        phoneFind={isPhone ? <WardPhoneFind value={bedQuery} onChange={setBedQuery} /> : undefined}
        unit={unit}
        onAcceptInPrinciple={(movementId, unitId, extendedHold, bedFromAt) =>
          handleAcceptInPrinciple(movementId, unitId, extendedHold, undefined, bedFromAt)
        }
        onAcceptAndPull={handleAcceptAndPull}
        answerBlockedReason={answerBlockedReason}
        units={units}
        capacity={capacity}
        accepted={accepted}
        heldAfterStop={heldAfterStop}
        incoming={incoming}
        inboxWaiting={inboxWaiting}
        acceptedNeedsBed={acceptedNeedsBed}
        withdrawn={withdrawn}
        overridesHere={overridesHere}
        now={now}
        visibleIncoming={visibleIncoming}
        declineOpenFor={declineOpenFor}
        toggleDecline={toggleDecline}
        declineReason={declineReason}
        setDeclineReason={setDeclineReason}
        submitDecline={submitDecline}
        priorRejectionCountRef={priorRejectionCountRef}
        rejections={rejections}
        dispatch={dispatch}
        setCheckToken={setCheckToken}
        recentAnswers={recentAnswers}
        breakdown={breakdown}
        capacityConfirmationForm={capacityConfirmationForm}
        pendingBedReleasesCount={pendingBedReleases.length}
        unitLeaveBedsCount={unitLeaveBeds.length}
        resolvePatientIdentity={resolvePatientIdentity}
        lastActionRejection={lastActionRejection}
        overrideReasonForm={overrideReasonForm}
        liveFormAlerts={liveFormAlerts}
        onOpenDecisions={() => {
          selectActiveTab("return");
        }}
        morningRollupConfirmed={isRollupConfirmedToday}
        morningRollupTimeLabel={morningRollupTimeLabel}
        onConfirmMorningRollup={handleConfirmMorningRollup}
        onConfirmBedsAndMorningRollup={handleConfirmBedsAndMorningRollup}
        onOpenConfirmNumbers={() => {
          openCapacityModal();
        }}
        onOpenArrival={openArrival}
        onPullPatient={handlePullPatient}
        onOpenDischarges={openDischargesTab}
        onConfirmRelease={(releaseId) => confirmBedRelease(releaseId)}
        bedsList={bedsList}
        onSelectBed={(bedNumber) => {
          setSelectedBed(bedNumber);
        }}
        bedFilter={bedFilter}
        onBedFilterChange={selectBedFilter}
        bedQuery={deferredBedQuery}
        flowTab={flowTab}
        onFlowTabChange={selectFlowTab}
        shiftView={shiftView}
        onShiftViewChange={selectShiftView}
        morningRollupOverdue={morningNumbers === "overdue"}
        morningRollupEarlier={morningNumbers === "earlier"}
        onOpenArrivals={() => {
          setPhonePanel(null);
          selectActiveTab("coming");
        }}
        onOpenBeds={() => {
          selectActiveTab("beds");
        }}
        registerBedTrigger={(bedNumber, element) => {
          if (element) bedTriggerRefs.current.set(bedNumber, element);
          else bedTriggerRefs.current.delete(bedNumber);
        }}
        bedArea={
          activeTab === "board" ? (
            <>
              <WardBedBoard
                unit={unit}
                beds={bedsList}
                isMixed={isMixed}
                waiting={boardWaiting}
                picked={boardPick}
                onPick={pickOnBoard}
                say={boardSay}
                onBedPress={pressBoardBed}
                placedBed={placedBed}
                query={deferredBedQuery}
                onOpenList={() => {
                  selectActiveTab("attn");
                  focusWhenShown('[data-testid="ward-open-bed-board"]');
                }}
              />
              {boardReasonForm}
            </>
          ) : undefined
        }
        refreshMark={
          latestRefreshRequest ? (
            <p className={styles.refreshRequestMark} data-testid="ward-refresh-request-mark">
              Asked to refresh at {formatInstant(latestRefreshRequest.at)} by the{" "}
              {askedByLabel(latestRefreshRequest.byRole).toLowerCase()}
            </p>
          ) : null
        }
        squaresAfter={
          <>
            {latestRefreshRequest ? (
              <p className={styles.refreshRequestMark} data-testid="ward-refresh-request-mark">
                Asked to refresh at {formatInstant(latestRefreshRequest.at)} by the{" "}
                {askedByLabel(latestRefreshRequest.byRole).toLowerCase()}
              </p>
            ) : null}
            {/* Wave 4 (D-191): the mock's "What the squares mean", keeping the old figures' explanation.
                Drawn as the mock-up's right-aligned link, not a "▸" row; it still opens in place. */}
            <details className={styles.squaresMeaning}>
              <summary>What the squares mean</summary>
              <p className={styles.bedNote}>
                Each square is one bed, {unit.beds} in all. A ready square is free now and named for no one; a bed being
                made ready has its own square. Closed means empty but not offered; pulled means allocated to a patient
                who has not arrived yet. Discharge and leave counts are not added to the total.
              </p>
            </details>
          </>
        }
        undoPullFor={undoPullFor}
        onRecordReturn={onRecordReturn}
        // Ruling 11 (D-191, review F-2): the ward screen's pull step asks which ready bed, pulls, then
        // opens the arrival. Without it, Confirm arrival opens the arrival as before.
        onPullThenArrive={onPullThenArrive}
      />
    </section>
  );
}
