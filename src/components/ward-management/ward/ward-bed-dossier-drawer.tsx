"use client";

import type { DepartureEntry } from "@/components/ward-management/ward-discharge-records";
import { SeclusionInUseLine } from "../seclusion-in-use-line";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { holdUpEntry } from "@/components/ward-management/ward-colleague-entry";
import type { WardCommandDispatch } from "../ward-shared-client";

import React, { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { leftWardAllowedFor, transportPendingFor } from "@/components/ward-management/ward-left-ward";
import Link from "next/link";
import { History as HistoryIcon, MapPin, UserRound } from "lucide-react";
import styles from "./ward-bed-dossier-drawer.module.css";
import type { Unit } from "@/components/ward-management/ward-model";
import type { EventLogEntry } from "@/components/ward-management/ward-event-log";
import { bedGlyphTone, eddMovedBadge, type BedItem } from "./ward-bed-tone";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import {
  LEAVING_DESTINATIONS,
  stayDayNumber,
  type DelayOwner,
  type LeavingDestination,
} from "@/components/ward-management/ward-admissions";
import { WardLastDayReminder, lastDayReminder } from "@/components/ward-management/ward/ward-last-day-reminder";
import { stalePreparingReleases } from "@/components/ward-management/ward-bed-availability";
import { useBlockerSave, type SetBarrier, type UpdateBlocker } from "./ward-bed-blocker-editor";
import { clinicallyReadyOf } from "@/components/ward-management/ward-delayed-discharge";
import {
  readyLinkedReason,
  whyNotLeavingAnswer,
  whyNotLeavingShown,
} from "@/components/ward-management/ward-why-not-leaving";
import { WhyNotLeavingPicker } from "./ward-why-not-leaving-picker";
import { WardBedBoardTool, type WardBedBoardTools } from "./ward-bed-board-tools";
import { BedClosureControls, closedBedWords, type BedClosureActions } from "./ward-bed-closure-controls";
import { wardClosureReasonLabel } from "../ward-bed-closure-reason";
import {
  openJourneyFromStay,
  SentJourneyChanges,
  useStayJourneyIsMine,
} from "@/components/ward-management/movements/sent-journey-changes";
import { WardDischargeCriteriaCard, type DischargeCriteriaUpdate } from "./ward-discharge-criteria-card";
import { DischargeDateMoves, expectedDischargeWords } from "./ward-discharge-date-lines";
import { WardDischargeChecklistCard } from "./ward-discharge-checklist-card";
import {
  dischargeChecklist,
  outstandingDischargeChecks,
  type DischargeCheckItem,
  type DischargeCheckState,
} from "@/components/ward-management/ward-discharge-checklist";
import {
  criteriaLedDepartureNote,
  dischargeCriteriaStatus,
  type CriteriaEligibility,
} from "@/components/ward-management/ward-discharge-criteria";
import { LEGAL_STATUS_CHANGED_BED, LEGAL_STATUS_CHANGED_CHIP } from "@/components/ward-management/ward-stay-legal";
import { HoldUpChaseForm } from "@/components/ward-management/board/ward-hold-up-chase";
import { delayChaseText, holdUpChaseOf } from "@/components/ward-management/ward-delayed-discharge";
import { hasHoldUp } from "@/components/ward-management/ward-hold-up";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { dayOf, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { departureFloor } from "@/components/ward-management/ward-entered-late";
import { useEnteredLateField } from "@/components/ward-management/ward-entered-late-field";
import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  Icon,
  PanelDrawer,
  Segmented,
  StatusGlyph,
  StatusPill,
  Umrn,
  buttonClass,
  cx,
  durMinutes,
  useIsPhone,
  type WfTone,
} from "@/components/wf";
import { MissingValue } from "@/components/wf/missing-value";
import {
  observationLevelName,
  observationRatio,
  type Observation,
} from "@/components/ward-management/ward-observation";
import { WardObservationControl, observationWithReview } from "./ward-observation-control";
import { askBeforeLosingObservation } from "./observation-discard";
import { WardLeavePaperAuthority } from "./ward-leave-paper-authority";
import { paperFirstWords } from "../ward-already-left-choice";
import { useDepartureChoice } from "../ward-departure-choice";
import {
  BedActions,
  ChoiceChips,
  Row,
  StaySteps,
  focusChoice,
  mainActionId,
  LegalDiffersLine,
  shortLegal,
  hasNoLeavingDate,
  stayStatus,
  type BedAction,
} from "./ward-bed-dossier-bits";
import { PhoneBedChip, PhoneBedSheet } from "./ward-bed-dossier-phone";
import { WardDrawerDischargeDate } from "./ward-drawer-discharge-date";
import { observationEditingToken } from "@/components/ward-management/ward-flow-observation-events";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { BedConfirmedValue } from "./ward-bed-confirm-date";
import { WardUnder18Notice } from "./ward-under-18-notice";

const roleLabel = (role: keyof typeof WARD_FLOW_ROLE_LABELS) => WARD_FLOW_ROLE_LABELS[role];

/** The one desk whose accepted bed step on this ward landed at `at`, or undefined when none or several did. */
export function reopenedByRole(
  log: readonly EventLogEntry[],
  unitId: string,
  at: number,
): keyof typeof WARD_FLOW_ROLE_LABELS | undefined {
  const roles = new Set(
    log
      .filter(
        (entry) => entry.accepted && entry.type === "SET_BED_CLOSED" && entry.unitId === unitId && entry.now === at,
      )
      .map((entry) => entry.role),
  );
  const [only] = roles;
  return roles.size === 1 && only !== undefined ? only : undefined;
}

interface WardBedDossierDrawerProps {
  selectedBed: number;
  bedItem: BedItem | undefined;
  unit: Unit;
  onClose: () => void;
  drawerLeavingDestination: LeavingDestination | "";
  setDrawerLeavingDestination: (dest: LeavingDestination) => void;
  /** FE-30: confirms this bed's discharge date; given only while it is expected and not held up. */
  onConfirmDate?: () => void;
  onRecordLeft: (
    admissionId: string,
    who: string,
    destination: LeavingDestination | "",
    /** One bed record (batch 3, A): left the ward, still waiting for transport (the board's item 18). */
    awaitingTransport?: boolean,
    /** D-339 item 3: the typed real time of a discharge, when one was typed. */
    late?: DepartureEntry,
    /** Q5 (D-330): "Bed ready now" was ticked, so the bed skips Being made ready. */
    bedReadyNow?: boolean,
  ) => void;
  /** Records or clears the stay's discharge blocker. Absent where this desk may not: the blocker
   *  controls are then not offered, rather than a Save that does nothing. */
  onUpdateBlocker?: UpdateBlocker;
  /** Records a new observation level for the stay (fix plan item 10). Absent where this desk may not. */
  onSetObservation?: (
    admissionId: string,
    observation: Observation,
    expected?: string,
    /** Who the level is for, so the message can name them. */
    who?: string,
  ) => ReturnType<WardCommandDispatch>;
  onMarkAtEd?: (bedNumber: number) => void;
  onMarkBack?: (bedNumber: number) => void;
  /** Item 161: records the return of a person whose bed is held for leave. Absent where this desk may not. */
  onRecordReturn?: (admissionId: string, who: string) => void;
  /** Steps to the bed before this one. The arrow shows only when the parent passes it. */
  onPrevBed?: () => void;
  /** Steps to the bed after this one. The arrow shows only when the parent passes it. */
  onNextBed?: () => void;
  /** Audit four #31: where this bed sits in the ward's list, for the head pager's "3 of 12". */
  bedPosition?: { index: number; total: number };
  bedDrawerRef: React.RefObject<HTMLElement | null>;
  /** Was the phone sheet's own key handler; audit four #98 left the phone on the kit drawer, so it is unread. */
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  /** Bed board (v10 pass 3): picks this stay up on the board, to place in another bed. */
  onMove?: () => void;
  /** Bed board (v10 pass 3): opens the board, where a waiting referral can be placed here. */
  onOpenBoard?: () => void;
  /** A4-24: one tap marks a vacated bed being made ready as Ready, so it is offered again. */
  onMarkReady?: () => void;
  bedClosure?: BedClosureActions; // H-0978 / WS-15: close or reopen this exact bed (`SET_BED_CLOSED`).
  /** Item #6: raises a pre-filled ward referral from the selected patient's bed dossier. */
  onRaiseReferral?: () => void;
  /** Item #6: deep-link to the full referral drawer pre-filled with this patient and sending site. */
  fullReferralHref?: string;
  /** Item #5a: role-locked notice with 1-click Switch to Ward desk action when not on Ward desk. */
  roleLockNote?: React.ReactNode;
  /** Top 25 item 5: records the stay's discharge barrier (`SET_DISCHARGE_BARRIER`). Absent when the role cannot. */
  onSetBarrier?: SetBarrier;
  /** FR-18 (D-708): who chases the recorded hold-up and by when (`SET_HOLD_UP_CHASE`). Absent when the role cannot. */
  onSetHoldUpChase?: (admissionId: string, owner: DelayOwner | null, chaseBy: Instant | null) => void;
  /** Top 25 item 9 (D-60): set when the criteria led discharge flag is on. */
  criteriaEligibility?: CriteriaEligibility;
  /** Records the stay's discharge criteria (`SET_DISCHARGE_CRITERIA`). Absent when the role cannot. */
  onSetCriteria?: (admissionId: string, update: DischargeCriteriaUpdate) => ReturnType<WardCommandDispatch>;
  /** Feature 37: ticks one discharge checklist item (`RECORD_DISCHARGE_CHECK`). Absent when the role cannot. */
  onRecordDischargeCheck?: (admissionId: string, item: DischargeCheckItem, state: DischargeCheckState) => void;
  /** Simplification 26 Nov 2026 (area 3, item 3): the Bed board's clinically ready and ward diagnosis tools. */
  boardTools?: WardBedBoardTools;
}

// WH1 (Josh, 3 Nov 2026): two tabs, Now and Leaving. The stay's recorded events moved from a third
// tab to History, a quiet button beside them.
type DrawerTab = "now" | "leave";
type TabButtons = Map<number, HTMLButtonElement | null>;
const DRAWER_TABS: { id: DrawerTab; label: string }[] = [
  { id: "now", label: "Now" },
  { id: "leave", label: "Leaving" },
];
const LEAVING_CHOICES = LEAVING_DESTINATIONS.map(({ id, label }) => ({ id, label }));
/** WH1 appraisal: the first places in the list cover most departures; the rest fold behind one button. */
const COMMON_DESTINATIONS = 3;
/** The hero's step track for a stay: each step is a fact the ward recorded, never a time worked out. */
const STAY_STEPS = ["On the ward", "Date set", "Confirmed", "Left"] as const;
const TAB_PREFIX = "bed-drawer";

/** The same shape the Every bed tile shows, so the badge and the tile always agree. */
function bedTone(bedItem: BedItem | undefined, isReady: boolean): WfTone | null {
  if (isReady && !bedItem?.preparing) return "success";
  return bedItem ? bedGlyphTone(bedItem) : null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.card}>
      <h3 className={styles.cardTitle}>{title}</h3>
      {children}
    </section>
  );
}

export function WardBedDossierDrawer({
  selectedBed,
  bedItem,
  unit,
  onClose: closeNow,
  drawerLeavingDestination,
  setDrawerLeavingDestination,
  onRecordLeft,
  onConfirmDate,
  onUpdateBlocker,
  onSetObservation,
  onMarkAtEd,
  onMove,
  onOpenBoard,
  onMarkReady,
  bedClosure,
  onMarkBack,
  onRecordReturn,
  onPrevBed,
  onNextBed,
  bedPosition,
  bedDrawerRef,
  onRaiseReferral,
  roleLockNote,
  onSetBarrier,
  onSetHoldUpChase,
  criteriaEligibility,
  onSetCriteria,
  onRecordDischargeCheck,
  boardTools,
}: WardBedDossierDrawerProps) {
  const {
    admissions,
    bedReleases,
    resolvePatientIdentity,
    movements,
    eventLog = [],
    dayZero,
  } = useWardFlowSelect("admissions", "bedReleases", "resolvePatientIdentity", "movements", "eventLog", "dayZero");
  const now = useWardFlowClock();
  // One bed record (batch 3, A): the Bed board's "Has their transport come?", asked under Going to
  // while this stay's transport is still pending and they are going somewhere on site to wait.
  const [transportAnswer, setTransportAnswer] = useState<{ id: string; waiting: boolean } | null>(null);
  // Demo-Actions-AC1-3: a desk that can never record a departure (the site bed manager) is not
  // offered "Record that they have left" (DESIGN-SYSTEM.md, Actions; F-54).
  const roleGate = useRoleGate();
  const leavingNever = roleGate("RECORD_LEAVING").never === true;
  const dateNever = roleGate("UPDATE_EXPECTED_DISCHARGE").never === true;
  const [tab, setTab] = useState<DrawerTab>("now");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [allDestinations, setAllDestinations] = useState(false);
  // Audit three #32: "Record that they have left" with no destination asks where in its own confirm.
  const [pickInConfirm, setPickInConfirm] = useState(false);
  // MR-25 (clinical sitting 26 Dec 2026): ask before a chosen observation level is lost.
  const onClose = () => void askBeforeLosingObservation(closeNow);
  const historyRef = useRef<HTMLElement | null>(null);
  const [quickBlockerOpen, setQuickBlockerOpen] = useState(false);
  const [chaseOpenFor, setChaseOpenFor] = useState<string | null>(null);
  const readyGate = useRoleGate()("SET_CLINICALLY_READY");
  // The delay-reason question is up in the picker: the ready form drops its "record why first" line.
  const [askingWhy, setAskingWhy] = useState(false);
  const [shownBed, setShownBed] = useState(selectedBed);
  // Audit 1, Josh 20 Oct (CS-07): leaving and going to an ED each ask once before they are recorded.
  const [confirmStep, setConfirmStep] = useState<"leave" | "ed" | null>(null);
  // Q5 (D-330): "Bed ready now", unticked until the ward ticks it and cleared with the confirm.
  const [bedReadyNow, setBedReadyNow] = useState(false);
  if (confirmStep === null && bedReadyNow) setBedReadyNow(false);
  // D-339 item 3: the discharge confirm offers "It happened at"; a new confirm or another bed clears it.
  const late = useEnteredLateField(
    "ward-drawer-confirm-happened-at",
    `${confirmStep ?? ""}:${selectedBed}`,
    departureFloor(admissions.find((stay) => stay.id === bedItem?.admissionId)),
  );
  const tabRefs = useRef<TabButtons>(new Map());
  const isPhone = useIsPhone();
  const blockerSelectRef = useRef<HTMLDivElement | null>(null);
  const blockerSave = useBlockerSave(
    bedItem?.stayAdmissionId ?? bedItem?.admissionId,
    bedItem?.admissionId,
    onUpdateBlocker,
    setQuickBlockerOpen,
    {
      open: quickBlockerOpen,
      now,
      entry: holdUpEntry(
        admissions.find((stay) => stay.id === bedItem?.admissionId),
        bedReleases.find((r) => r.admissionId === bedItem?.admissionId && r.state !== "discharged"),
      ),
    },
  );
  const saveBlocker = blockerSave.submit;
  const setBlockerOpen = blockerSave.setOpen;
  // Audit 24-1 B-04: the drawer follows the person it was opened for, not the bed number. A pulled
  // stay keeps the same admission when it arrives, so the stay's id is the key.
  const personKey = bedItem?.stayAdmissionId ?? bedItem?.admissionId;
  const [openedFor, setOpenedFor] = useState({ admissionId: personKey, alias: bedItem?.patientAlias });
  // The departure this drawer recorded itself, which closes it on success and is not a surprise.
  const [departedHere, setDepartedHere] = useState<string | null>(null);
  const goneCloseRef = useRef<HTMLButtonElement | null>(null);

  // Stepping to another bed keeps the open tab but drops anything half-done on the last bed.
  if (shownBed !== selectedBed) {
    setShownBed(selectedBed);
    setQuickBlockerOpen(false);
    setConfirmStep(null);
    setOpenedFor({ admissionId: personKey, alias: bedItem?.patientAlias });
  }

  // Another tab or a refresh moved the person out of this bed while the drawer was open. Their
  // actions must not carry over to whoever is there now, so any open confirm closes.
  const personGone =
    shownBed === selectedBed &&
    personKey !== openedFor.admissionId &&
    (openedFor.admissionId === undefined || departedHere !== openedFor.admissionId);
  if (personGone && (confirmStep !== null || quickBlockerOpen)) {
    setConfirmStep(null);
    setQuickBlockerOpen(false);
  }

  // Drawer review (6 Nov 2026), audit four #98: at every width the record is the kit PanelDrawer,
  // whose Sheet owns the focus trap, Escape, the outside click and the return of focus.
  useEffect(() => {
    if (personGone) goneCloseRef.current?.focus();
  }, [personGone]);

  const bedLabel = `Bed ${String(selectedBed).padStart(2, "0")}`;
  const isReady = bedItem?.status === "ready";
  // A4-24: vacated and still being made ready. Not offered until someone taps Ready.
  const isPreparing = isReady && bedItem?.preparing === true;
  const readyWord = isPreparing ? BED_STATE_LABELS.beingMadeReady : "Ready bed";
  const occupantAlias = bedItem?.patientAlias ?? "No occupant recorded";
  const isOccupied = Boolean(bedItem?.patientAlias);
  // C03: a closed bed with nobody in it shows the closure and its reason, in the empty-bed layout.
  const closedEmpty =
    bedItem?.status === "closed" && !isOccupied ? closedBedWords(unit, selectedBed, bedItem.closedReview) : null;
  const isAwayAtEd = bedItem?.awayAtEdHours !== null && bedItem?.awayAtEdHours !== undefined;
  const admission = bedItem?.admissionId ? admissions.find((a) => a.id === bedItem.admissionId) : undefined;
  // The panel names the person and shows their record, so opening it is a record view (Fix 48, D-80).
  // Logged on the server in the signed-in workspace only, once for each person opened.
  const session = useContext(SharedSessionContext);
  const openedPatientId = admission ? resolvePatientIdentity(admission).patient?.id : undefined;
  useEffect(() => {
    if (openedPatientId) void session?.logRecordView(openedPatientId, "patient");
  }, [session, openedPatientId]);
  // Both layouts send the same token, so a colleague's level change made while the form is open is refused.
  const observationChanges = admission?.observationChanges?.length ?? 0;
  const observationToken =
    admission && observationEditingToken("admission", admission.id, admission.observation, observationChanges);
  // Q27e (26 Dec 2026): the stop stays, and someone who has already left is recorded with a reason.
  const leaving = useDepartureChoice(admission, drawerLeavingDestination || null, "ward-drawer");
  const leavePaper =
    leaving.needsPaper && admission ? (
      <>
        <WardLeavePaperAuthority
          key={admission.id}
          admissionId={admission.id}
          who={occupantAlias}
          unitId={unit.id}
          againstAdvice={drawerLeavingDestination === "left-against-advice"}
        />
        {confirmStep === "leave" ? null : leaving.field}
      </>
    ) : null;
  // The paper is recorded in the Going to part, on a phone and on a computer.
  const paperFirst = leaving.held ? paperFirstWords("Going to") : undefined;
  // D-80: the open journey this ward sent for the person in this bed, with its own urgency and legal status controls.
  const sentJourney = admission ? openJourneyFromStay(movements, admission) : undefined;
  const sentJourneyControls = useStayJourneyIsMine(sentJourney) ? (
    <SentJourneyChanges key={sentJourney!.id} movement={sentJourney!} patientWho={occupantAlias} />
  ) : null;
  const tone = bedTone(bedItem, isReady);

  const stayDays = typeof bedItem?.stayDays === "number" ? bedItem.stayDays : null;
  const ageSex = [typeof bedItem?.age === "number" ? `Age ${bedItem.age}` : null, bedItem?.sex ?? null];
  // Item 178: a ready bed's hero already says "Empty bed", so the head does not say it again.
  const subline = isReady
    ? undefined
    : closedEmpty
      ? "Empty bed."
      : [
          ...ageSex,
          bedItem?.stayBand ??
            (bedItem?.status === "incoming"
              ? typeof bedItem?.deliveredAt === "number"
                ? "Arrived at ward, check in"
                : "Arriving"
              : null),
        ]
          .filter(Boolean)
          .join(" · ") || "On this ward";

  // F44: the expected date shows its day and time, then how far off it is.
  const expectedDay = (() => {
    const at = admission?.expectedDischargeAt;
    if (at == null || !Number.isFinite(at)) return bedItem?.expectedDischargeLabel ?? null;
    const days = dayOf(at) - dayOf(now);
    const words =
      days === 0
        ? "Today"
        : days === -1
          ? "Yesterday"
          : days === 1
            ? "Tomorrow"
            : days < 0
              ? `${-days} days ago`
              : `In ${days} days`;
    return expectedDischargeWords(at, dayZero, words);
  })();
  const expectedPlan = bedItem?.pastDate
    ? expectedDay
      ? `Past the ward's own date (${expectedDay})`
      : "Past the ward's own date"
    : (expectedDay ?? "No date set");

  const goingOut = (() => {
    if (bedItem?.pastDate) return "Past date";
    const at = admission?.expectedDischargeAt;
    if (at == null || !Number.isFinite(at)) return "No date";
    const days = dayOf(at) - dayOf(now);
    if (days <= 0) return "Today";
    if (days === 1) return "Tomorrow";
    return `In ${days} days`;
  })();

  const confirmation =
    bedItem?.dischargeConfirmed === true
      ? bedItem.dischargeConfirmedBy
        ? `Confirmed by ${bedItem.dischargeConfirmedBy}`
        : "Confirmed"
      : "Not yet confirmed";

  // Top 25 item 21: beside the discharge date when the ward has moved it several times.
  const eddMoved = eddMovedBadge(bedItem?.dischargeDateMoves, bedItem?.eddDriftDays);
  const expectedValue = eddMoved ? (
    <>
      {expectedPlan}{" "}
      <Badge tone="warning" size="sm">
        {eddMoved}
      </Badge>
    </>
  ) : (
    expectedPlan
  );
  // WT-16: the ward sets or changes the date here, not only the coordinator.
  const dateEditor =
    admission?.state === "occupied" && !dateNever ? (
      <WardDrawerDischargeDate
        key={`WardDrawerDischargeDate-${admission.id}`}
        admissionId={admission.id}
        unitId={unit.id}
        recordedAt={admission.expectedDischargeAt ?? null}
      />
    ) : null;

  // Polish (9 Nov 2026): once the Expected line carries the "Date moved N times" badge, the count
  // is said there once, not again as its own row.
  const moveCount =
    eddMoved === null && typeof bedItem?.dischargeDateMoves === "number"
      ? bedItem.dischargeDateMoves === 0
        ? "Not moved"
        : `Moved ${bedItem.dischargeDateMoves} time${bedItem.dischargeDateMoves === 1 ? "" : "s"}`
      : null;
  const dateMoves =
    admission && (moveCount !== null || eddMoved !== null) ? (
      <DischargeDateMoves count={moveCount} admission={admission} now={now} />
    ) : (
      moveCount
    );

  const observation = bedItem?.observation
    ? observationWithReview(bedItem.observation, now)
    : bedItem?.highAcuity
      ? "High acuity"
      : "Not recorded";
  // The fact tile is narrow: the ratio for a constant level, the name otherwise. The row below has it in full.
  const observationShort = bedItem?.observation
    ? (observationRatio(bedItem.observation.level) ?? observationLevelName(bedItem.observation.level))
    : observation;

  // Top 25 item 5: due out within the discharge prep window, the barrier is asked for here.
  // Clinical sitting 26 Dec 2026, Q24: it names what is still open, and a criteria review due first.
  const reminder =
    admission?.state === "occupied"
      ? lastDayReminder({
          admission,
          dependencies: bedReleases.find(
            (release) => release.admissionId === admission.id && release.state !== "discharged",
          )?.dependencies,
          eligibility: criteriaEligibility,
          now,
        })
      : null;
  // A2 / CP 23a (Josh, 5 Dec 2026, "Yes, one picker, mock-up first"): the hold-up and the long-stay
  // reason were two lists and two rows. Now one answer, from one list, in one picker; the stored
  // values keep their fields, and an old value off every list still shows as stored.
  const whyStored = {
    blockReason: bedItem?.blockReason ?? null,
    dischargeBarrier:
      admission && bedItem?.admissionId ? (admission.dischargeBarrier ?? null) : (bedItem?.dischargeBarrier ?? null),
  };
  const whyAnswer = whyNotLeavingAnswer(whyStored);
  // FE-40 (D-763): the clinically ready record's own reason, shown read only beside the answer.
  const readyDelayReason = admission ? (clinicallyReadyOf(admission, now)?.reason ?? null) : null;
  const whyShown = whyNotLeavingShown(whyStored, readyDelayReason);
  const whyPicker = bedItem?.admissionId ? (
    <WhyNotLeavingPicker
      open={quickBlockerOpen}
      setOpen={setQuickBlockerOpen}
      admissionId={bedItem.admissionId}
      admission={admission}
      stored={whyStored}
      blockerSave={blockerSave}
      onSetBarrier={admission && stayDays !== null ? onSetBarrier : undefined}
      groupRef={blockerSelectRef}
      onAsking={setAskingWhy}
    />
  ) : null;
  // The picker below already shows the answer while it is open, so the summary row steps aside
  // (the same fact once). Mirrors the picker's own "can it show" test.
  const whyPickerShown =
    quickBlockerOpen &&
    Boolean(bedItem?.admissionId) &&
    (Boolean(admission && stayDays !== null && onSetBarrier) || Boolean(blockerSave.submit));
  // FR-18 (D-708): who chases the hold-up and by when. The clinically ready form below already asks
  // both, so this row steps aside while that form is offered for a recorded ready day.
  const readyFormAsks =
    Boolean(boardTools) && readyGate.allowed && stayDays !== null && admission?.clinicallyReadySince != null;
  const chase = holdUpChaseOf(admission, now);
  const chaseText = chase ? delayChaseText(chase, dayZero) : null;
  const chaseSet = Boolean(chase?.owner) || chase?.chaseBy !== undefined; // FE-06: a chase time alone sets nobody
  const canSetChase = Boolean(onSetHoldUpChase) && admission?.state === "occupied" && hasHoldUp(admission);
  const chaseOpen = canSetChase && !readyFormAsks && admission !== undefined && chaseOpenFor === admission.id;
  const chaseRow =
    readyFormAsks || !(chaseText || canSetChase) ? null : (
      <Row label="Who chases it">
        <div className={styles.valueWithAction}>
          <span className={styles.valueMain} data-testid="ward-drawer-hold-up-chase">
            {chaseText && !chaseSet
              ? `Not set · ${chaseText.charAt(0).toLowerCase()}${chaseText.slice(1)}`
              : (chaseText ?? "Not set")}
          </span>
          {canSetChase && !chaseOpen ? (
            <Button
              variant="ghost"
              size="sm"
              className={styles.inlineChange}
              aria-label={chaseSet ? "Change who chases it" : "Set who chases it"}
              onClick={() => setChaseOpenFor(admission!.id)}
              data-testid="ward-drawer-hold-up-chase-open"
            >
              {chaseSet ? "Change" : "Set"}
            </Button>
          ) : null}
        </div>
      </Row>
    );
  const chaseForm =
    chaseOpen && admission ? (
      <div className={cx(styles.editor, styles.editorStack)}>
        <HoldUpChaseForm
          key={admission.id}
          recorded={chase}
          now={now}
          dayZero={dayZero}
          onSave={(owner, chaseBy) => {
            onSetHoldUpChase?.(admission.id, owner, chaseBy);
            setChaseOpenFor(null);
          }}
          onCancel={() => setChaseOpenFor(null)}
        />
      </div>
    ) : null;
  const holdUpRow = (
    <>
      {whyPickerShown ? null : (
        <Row label="Held-up reason">
          <div data-testid="ward-drawer-hold-up-today">
            {whyShown.length > 0 ? whyShown.join(" · ") : "None recorded"}
          </div>
        </Row>
      )}
      {chaseRow}
    </>
  );
  // Top 25 item 4: still being made ready past the set time. A question for the ward, never an
  // automatic opening: Ready below is the only way the bed is offered again.
  const staleFor =
    isPreparing && typeof bedItem?.preparingReleaseId === "string"
      ? stalePreparingReleases(unit.id, bedReleases, now).find(
          (entry) => entry.release.id === bedItem.preparingReleaseId,
        )?.minutes
      : undefined;
  const readyNote =
    staleFor !== undefined ? (
      <p className={styles.meta} data-testid="ward-drawer-cleaning-reminder">
        Being made ready for {durMinutes(staleFor)}. Tap Ready if it is ready.
      </p>
    ) : null;
  const prepNote = reminder ? <WardLastDayReminder reminder={reminder} now={now} /> : null;
  // Top 25 item 9 (D-60): criteria led discharge, on the Plan to leave tab and the phone sheet.
  const criteriaCard =
    criteriaEligibility !== undefined && admission?.state === "occupied" ? (
      <WardDischargeCriteriaCard
        key={`WardDischargeCriteriaCard-${admission.id}`}
        record={admission.dischargeCriteria}
        eligibility={criteriaEligibility}
        now={now}
        onChange={onSetCriteria ? (update) => onSetCriteria(admission.id, update) : undefined}
      />
    ) : null;
  // Feature 37 (9 Nov 2026): the discharge checklist, beside the criteria card. Advisory only: the
  // confirm step lists anything outstanding and records the discharge anyway.
  const checklistRows =
    admission?.state === "occupied"
      ? dischargeChecklist({
          dischargeChecks: admission.dischargeChecks,
          followUp: admission.followUp,
          followUpReply: admission.followUpReply,
          dependencies: bedReleases.find(
            (release) => release.admissionId === admission.id && release.state !== "discharged",
          )?.dependencies,
        })
      : null;
  const checklistCard =
    checklistRows && admission ? (
      <WardDischargeChecklistCard
        key={`WardDischargeChecklistCard-${admission.id}`}
        rows={checklistRows}
        onRecord={
          onRecordDischargeCheck ? (item, state) => onRecordDischargeCheck(admission.id, item, state) : undefined
        }
      />
    ) : null;
  const outstandingChecks = checklistRows ? outstandingDischargeChecks(checklistRows) : [];
  // D-64: the criteria state beside "Record that they have left". It warns and never blocks.
  const criteriaRecord = criteriaCard && admission ? admission.dischargeCriteria : null;
  const criteriaDepartureNote =
    criteriaRecord && criteriaEligibility !== undefined
      ? criteriaLedDepartureNote(dischargeCriteriaStatus(criteriaRecord, criteriaEligibility, now))
      : null;
  const admittedAt = admission?.arrivedAt ?? admission?.pulledAt ?? null;

  // Only what the stay itself recorded, newest first. Nothing here is inferred.
  const timeline: { at: number; tone: WfTone; label: string }[] = [];
  if (admission) {
    if (admission.pulledAt != null) timeline.push({ at: admission.pulledAt, tone: "info", label: "Bed given" });
    if (admission.arrivedAt != null)
      timeline.push({ at: admission.arrivedAt, tone: "info", label: `Arrived on ${unit.name}` });
    if (admission.dischargeDateSetAt != null)
      timeline.push({
        at: admission.dischargeDateSetAt,
        tone: "neutral",
        label: `Leaving date set${admission.dischargeDateSetBy ? ` by ${admission.dischargeDateSetBy}` : ""}`,
      });
    if (admission.awayAtEmergencyDepartmentSince != null)
      timeline.push({
        at: admission.awayAtEmergencyDepartmentSince,
        tone: "warning",
        label: "Went to an ED, bed held",
      });
    if (admission.dischargeConfirmedAt != null)
      timeline.push({
        at: admission.dischargeConfirmedAt,
        tone: "success",
        label: `Discharge confirmed${admission.dischargeConfirmedBy ? ` by ${admission.dischargeConfirmedBy}` : ""}`,
      });
    for (const change of admission.observationChanges ?? [])
      timeline.push({
        at: change.at,
        tone: "neutral",
        label: `Observation changed to ${observationWithReview(change.to, now)}`,
      });
    if (criteriaRecord && criteriaRecord.items.length > 0) {
      timeline.push({ at: criteriaRecord.setAt, tone: "neutral", label: "Discharge criteria set or reviewed" });
      const metTimes = criteriaRecord.items.map((item) => item.metAt);
      if (metTimes.every((at): at is number => at !== null))
        timeline.push({ at: Math.max(...metTimes), tone: "success", label: "All discharge criteria met" });
    }
    // every hold-up recorded and cleared, with who and when.
    for (const record of admission.stayBlockRecords ?? [])
      timeline.push({
        at: record.at,
        tone: "warning",
        label: `Hold-up: ${record.blocker}, by ${roleLabel(record.by)}`,
      });
    for (const cleared of admission.stayBlockClearances ?? [])
      timeline.push({
        at: cleared.at,
        tone: "success",
        label: `Hold-up cleared: ${cleared.blocker}, by ${roleLabel(cleared.by)}`,
      });
  }
  // Live audit item 13 (11 Nov 2026): this bed's own closures (`Unit.closedBeds`), closed and reopened,
  // with who and why. They belong to the bed, so they show with or without anyone in it.
  for (const mark of unit.closedBeds ?? []) {
    if (mark.bedNumber !== selectedBed) continue;
    timeline.push({
      at: mark.at,
      tone: "warning",
      label: `Bed closed${mark.reason ? `: ${wardClosureReasonLabel(mark.reason)}` : ""}, by ${mark.by}`,
    });
    if (mark.reopenedAt !== undefined) {
      // 16 Nov walk: name who reopened it, from the step's own log entry. The mark keeps no reopener,
      // so a reopen this session's log does not hold (or two desks in one minute) stays unnamed.
      const reopener = reopenedByRole(eventLog, unit.id, mark.reopenedAt);
      timeline.push({
        at: mark.reopenedAt,
        tone: "success",
        label: reopener ? `Bed reopened, by ${roleLabel(reopener)}` : "Bed reopened",
      });
    }
  }
  timeline.sort((left, right) => right.at - left.at);

  const openBlockerEditor = () => {
    const opening = !quickBlockerOpen;
    setBlockerOpen(opening);
    if (opening) {
      setTab("leave");
      setTimeout(() => focusChoice(blockerSelectRef.current), 0);
    }
  };
  const showDateControl = () => {
    setTab("leave");
    setTimeout(() => {
      // The kit drawer is portalled on tablet and desktop, so the phone ref is empty there.
      const scope = bedDrawerRef.current ?? document.querySelector('[data-testid="bed-telemetry-drawer"]');
      const open = scope?.querySelector<HTMLButtonElement>('[data-testid="ward-drawer-discharge-date-open"]');
      open?.scrollIntoView?.({ block: "center" });
      open?.focus();
    }, 0);
  };
  const toggleHistory = () => {
    const opening = !historyOpen;
    setHistoryOpen(opening);
    if (opening) setTimeout(() => historyRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }), 0);
  };

  const onTabKeyDown = (event: React.KeyboardEvent) => {
    const current = DRAWER_TABS.findIndex((item) => item.id === tab);
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (current + 1) % DRAWER_TABS.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + DRAWER_TABS.length) % DRAWER_TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = DRAWER_TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    tabRefs.current.get(next)?.focus();
    const nextTab = DRAWER_TABS.at(next);
    if (nextTab) setTab(nextTab.id);
  };

  const panel = (id: DrawerTab, children: ReactNode) => (
    <div
      role="tabpanel"
      id={`${TAB_PREFIX}-panel-${id}`}
      aria-labelledby={`${TAB_PREFIX}-tab-${id}`}
      hidden={tab !== id}
      className={styles.panel}
    >
      {children}
    </div>
  );

  // The person behind this stay, through the provider's ward-facing identity resolver (FD-23): it
  // reads no referral record, destination or history here. Missing or conflicting links stay
  // unknown, and an unknown person gets no link.
  const resolved = admission ? resolvePatientIdentity(admission) : undefined;
  const person = resolved?.patient;
  const personHref = person ? patientHref(person.id) : null;
  // Feature item 4: under 18 on an adult ward, read from the date of birth and this ward's cohort.
  // Keyed by the stay, so a typed time never carries over to the next bed (Codex, #1609).
  const under18Notice =
    !isReady && admission ? (
      <WardUnder18Notice key={`WardUnder18Notice-${admission.id}`} patient={person} unit={unit} admission={admission} />
    ) : null;

  // The ward board's departure check (`board/ward-board.tsx`): name · UMRN · bed, and here the destination.
  const leavingLabel = LEAVING_DESTINATIONS.find((destination) => destination.id === drawerLeavingDestination)?.label;
  const asksTransport =
    admission !== undefined &&
    transportPendingFor(admission, bedReleases) &&
    (drawerLeavingDestination === "" || leftWardAllowedFor(drawerLeavingDestination));
  const awaitingTransport =
    asksTransport && transportAnswer && transportAnswer.id === admission?.id ? transportAnswer.waiting : undefined;
  const transportQuestion = asksTransport ? (
    <div className={styles.transportRow} data-testid="ward-drawer-transport-wait">
      <span className={styles.meta}>Has their transport come?</span>
      <Segmented<"" | "waiting" | "collected">
        label="Has their transport come?"
        items={[
          { id: "waiting", label: "Still waiting" },
          { id: "collected", label: "Gone with transport" },
        ]}
        value={awaitingTransport === undefined ? "" : awaitingTransport ? "waiting" : "collected"}
        onChange={(choice) => admission && setTransportAnswer({ id: admission.id, waiting: choice === "waiting" })}
      />
    </div>
  ) : null;
  // Audit four item 17: "Going to" is said only once a destination is chosen, never "Not recorded".
  const goingTo = leavingLabel ? ` Going to ${leavingLabel}.` : "";
  const confirmDialog = (
    <Dialog
      open={confirmStep !== null && isOccupied && bedItem?.admissionId !== undefined}
      onClose={() => setConfirmStep(null)}
      size="sm"
      title={confirmStep === "ed" ? "Confirm away at an ED" : "Record discharge"}
      description={
        confirmStep === "ed"
          ? `Record that ${occupantAlias} has gone to an emergency department? The bed stays held while they are away.`
          : awaitingTransport
            ? `Record that ${occupantAlias} has left the ward and is waiting for transport? The bed is ready now.${goingTo}`
            : `Record that ${occupantAlias} has left the ward? ${bedReadyNow ? "The bed is ready." : "The bed goes to Being made ready."}${pickInConfirm ? "" : goingTo}`
      }
      secondary={[{ label: "Cancel", onAction: () => setConfirmStep(null) }]}
      primary={{
        label: confirmStep === "ed" ? "Record away at an ED" : "Record discharge",
        // Audit three #32 (D-192 item 5): until where they are going is answered here, the button
        // keeps its reason; nothing is recorded before it is pressed.
        disabledReason:
          confirmStep !== "leave"
            ? undefined
            : !drawerLeavingDestination
              ? "Choose where they are going"
              : asksTransport && awaitingTransport === undefined
                ? "Say whether their transport has come"
                : (paperFirst ?? late.block),
        onAction: () => {
          const step = confirmStep;
          setConfirmStep(null);
          if (step === "ed") onMarkAtEd?.(selectedBed);
          else if (bedItem?.admissionId) {
            setDepartedHere(personKey ?? null);
            onRecordLeft(
              bedItem.admissionId,
              occupantAlias,
              drawerLeavingDestination,
              awaitingTransport === true,
              { ...late.entry, ...leaving.entry },
              awaitingTransport !== true && bedReadyNow,
            );
          }
        },
      }}
      data-testid="ward-drawer-confirm"
    >
      {confirmStep === "leave" && pickInConfirm ? (
        <div data-testid="ward-drawer-confirm-destination">
          <p className={styles.meta}>Where are they going? Nothing is recorded until you press Record discharge.</p>
          <ChoiceChips
            label="Where are they going?"
            items={LEAVING_CHOICES}
            value={drawerLeavingDestination}
            onChange={setDrawerLeavingDestination}
            testId="drawer-confirm-leaving-dest"
          />
          {transportQuestion}
        </div>
      ) : null}
      {confirmStep === "leave" ? leaving.field : null}
      {confirmStep === "leave" && awaitingTransport !== true ? (
        <div>
          <Checkbox
            label="Bed ready now"
            aria-describedby="ward-drawer-confirm-bed-ready-hint"
            checked={bedReadyNow}
            onChange={(event) => setBedReadyNow(event.target.checked)}
          />
          <p id="ward-drawer-confirm-bed-ready-hint" className={cx(styles.meta, styles.confirmReadyHint)}>
            Leave unticked and the bed shows as Being made ready.
          </p>
        </div>
      ) : null}
      {confirmStep === "leave" ? late.field : null}
      {confirmStep === "leave" && outstandingChecks.length > 0 ? (
        <p className={styles.meta} role="note" data-testid="ward-drawer-confirm-checklist">
          Still outstanding: {outstandingChecks.join(", ")}. You can still record the discharge.
        </p>
      ) : null}
      <p className={styles.meta} data-testid="ward-drawer-confirm-identity">
        Check: {resolved ? patientIdentityLine(resolved) : `${occupantAlias} · ${bedItem?.umrn ?? "UMRN not recorded"}`}{" "}
        · {bedLabel}
      </p>
    </Dialog>
  );

  if (personGone) {
    const bedWords = `bed ${String(selectedBed).padStart(2, "0")}`;
    return (
      <PanelDrawer
        open
        onClose={onClose}
        title={bedLabel}
        titleId="drawer-bed-title"
        closeLabel="Close bed drawer"
        testId="bed-telemetry-drawer"
        className={styles.kitDrawer}
        bodyClassName={styles.kitBody}
        foot={
          <Button ref={goneCloseRef} variant="pri" className={styles.kitFootMain} onClick={onClose}>
            Close
          </Button>
        }
      >
        <p role="status" className={styles.goneNotice} data-testid="ward-drawer-person-gone">
          {openedFor.admissionId === undefined
            ? `Someone has been placed in ${bedWords}.`
            : `${openedFor.alias ?? "The person you opened"} is no longer in ${bedWords}.`}{" "}
          Close and reopen the bed to see who is there now.
        </p>
      </PanelDrawer>
    );
  }

  // Redesign (review notes): the steps once laid out as six buttons, in one list. `BedActions` draws
  // the filled step for this stay, one plain step and the rest under More; each does what it did.
  const hasStay = Boolean(bedItem?.admissionId);
  const bedActions: BedAction[] = [
    ...(isOccupied && hasStay && !leavingNever
      ? [
          {
            id: "leave" as const,
            label: "Record discharge",
            // A9-14: nothing is recorded as where they went until a person chooses it.
            // Audit three #32: with no destination (or transport answer) the button asks for it in
            // its confirm instead of sending the person to Leaving. The paper authority still waits.
            disabledReason: drawerLeavingDestination ? paperFirst : undefined,
            // Audit four #98: on a phone the step also names the "Going to" line at the end of the body.
            describedBy:
              [
                isPhone ? "drawer-leaving-summary-phone" : null,
                criteriaDepartureNote ? "drawer-leaving-criteria" : null,
              ]
                .filter(Boolean)
                .join(" ") || undefined,
            onAction: () => {
              setPickInConfirm(!drawerLeavingDestination || (asksTransport && awaitingTransport === undefined));
              setConfirmStep("leave");
            },
          },
        ]
      : []),
    // WH1 appraisal: no leaving date yet, so the filled step opens Leaving on the date control.
    ...(dateEditor && bedItem && hasNoLeavingDate(bedItem)
      ? [{ id: "plan" as const, label: "Set leaving date", onAction: showDateControl }]
      : []),
    // The picker is already open above, so its footer opener steps aside (the same control once).
    ...(hasStay && !whyPickerShown && (saveBlocker || (admission && onSetBarrier && stayDays !== null))
      ? [
          {
            id: "blocker" as const,
            // FLOW-18 (13 Dec 2026): the step says what it records.
            label: whyAnswer.length > 0 ? "Change held-up reason" : "Record held-up reason",
            expanded: quickBlockerOpen,
            onAction: openBlockerEditor,
          },
        ]
      : []),
    ...(hasStay
      ? [
          {
            id: "ed" as const,
            label: isAwayAtEd ? "Mark them back" : "Mark at an ED",
            out: isAwayAtEd,
            onAction: () => {
              if (isAwayAtEd) onMarkBack?.(selectedBed);
              else if (onMarkAtEd) setConfirmStep("ed");
            },
          },
        ]
      : []),
    // L11-3 (4 Dec 2026): leave can be started from the bed; it opens the Patient page's Start
    // leave form, so the leave flow is the one place that records it.
    // Item 161: a person already on leave is not offered Start leave; they are offered Record return.
    ...(isOccupied && hasStay && !isAwayAtEd && bedItem?.leaveBack && onRecordReturn && bedItem.admissionId
      ? [
          {
            id: "record-return" as const,
            label: "Record return",
            onAction: () => onRecordReturn(bedItem.admissionId!, occupantAlias),
            testId: "ward-dossier-record-return-btn",
          },
        ]
      : []),
    ...(isOccupied && hasStay && !isAwayAtEd && personHref && !bedItem?.leaveBack
      ? [
          {
            id: "start-leave" as const,
            // Clinical sitting 26 Dec 2026, Q27g: leave cannot start while seclusion is in use; leave
            // the person has already gone on is still recorded, on the same form with a reason.
            label: bedItem?.inUse ? "Already left" : "Start leave",
            href: `${personHref}?leave=1`,
          },
        ]
      : []),
    ...(onMove && bedItem?.stayAdmissionId
      ? [{ id: "move" as const, label: "Move to another bed", onAction: onMove }]
      : []),
    ...(isOccupied && onRaiseReferral
      ? [
          {
            id: "referral" as const,
            label: "Raise ward referral",
            onAction: onRaiseReferral,
            testId: "ward-dossier-raise-referral-btn",
          },
        ]
      : []),
    // Audit four item 36: one entry for a ward referral. Raise ward referral already opens the full
    // form with this person filled in, so the second "Open full referral form" entry went.
  ];
  // Mock-up U7 (30 Nov 2026): once a destination is chosen on Leaving, Record discharge is the filled
  // foot step, whatever the stay's usual next step is. The confirm, identity line, transport question
  // and paper authority all stay.
  const mainId =
    drawerLeavingDestination && bedActions.some((action) => action.id === "leave")
      ? "leave"
      : mainActionId(bedItem, isOccupied);

  // Audit two B5: the facts and the two board tools are built once, so the phone sheet and the
  // desktop drawer show the same rows in the same order.
  // Audit two #30: the level is the hero's Observation fact; its change control sits under it, and
  // "This shift" shows only for what differs from a settled shift.
  const observationControl =
    bedItem?.observation && bedItem.admissionId ? (
      <WardObservationControl
        key={bedItem.admissionId}
        observation={bedItem.observation}
        now={now}
        showCurrent={false}
        editingToken={observationToken}
        draftKey={`observation:${bedItem.admissionId}`}
        onSave={
          onSetObservation
            ? (next, expected) => onSetObservation(bedItem.admissionId!, next, expected, occupantAlias)
            : undefined
        }
      />
    ) : null;
  const shiftRows =
    isAwayAtEd || bedItem?.status === "incoming" || bedItem?.highAcuity ? (
      <>
        {/* WH1 appraisal: only what differs from a settled shift. On the ward and no high acuity
            request are the usual case, so they are not said. */}
        {isAwayAtEd || bedItem?.status === "incoming" ? (
          <Row label="Where">
            {/* WT-31: an incoming patient is not on the ward yet, so one location state. */}
            {isAwayAtEd
              ? `Away at an ED ${bedItem?.awayAtEdHours} h, bed held`
              : typeof bedItem?.deliveredAt === "number"
                ? "Arrived at ward, check in"
                : "Arriving"}
          </Row>
        ) : null}
        {bedItem?.highAcuity ? <Row label="High acuity">Requested</Row> : null}
      </>
    ) : null;
  const whyRows = (
    <>
      {/* WH1: the legal status and its form in full, exactly as recorded, when the hero shortens it.
          When it was admitted is under the hero's stay day. */}
      {bedItem?.legalStatusLabel && shortLegal(bedItem.legalStatusLabel) !== bedItem.legalStatusLabel ? (
        <Row label="Legal status">{bedItem.legalStatusLabel}</Row>
      ) : null}
      <Row label="Tentative diagnosis">{bedItem?.tentativeDiagnosis ?? <MissingValue reason="not_recorded" />}</Row>
    </>
  );
  const diagnosisTool =
    boardTools && isOccupied && bedItem?.admissionId ? (
      <WardBedBoardTool which="diagnosis" unit={unit} admissionId={bedItem.admissionId} tools={boardTools} />
    ) : null;
  const readyTool =
    boardTools && isOccupied && bedItem?.admissionId ? (
      <WardBedBoardTool
        which="ready"
        unit={unit}
        admissionId={bedItem.admissionId}
        tools={boardTools}
        linkedReason={readyLinkedReason(whyStored)}
        holdUp={whyAnswer[0]}
        askingWhy={askingWhy}
      />
    ) : null;
  const personRows = (
    <>
      {bedItem?.preferredName && bedItem.preferredName !== occupantAlias ? (
        <Row label="Known as">{bedItem.preferredName}</Row>
      ) : null}
      {bedItem?.umrn ? (
        <Row label="Record">
          <Umrn value={bedItem.umrn} className={styles.mono} />
        </Row>
      ) : null}
      {/* Redesign: only when it differs from the sex the head already shows. */}
      {bedItem?.gender && bedItem.gender !== bedItem.sex ? <Row label="Bed placement">{bedItem.gender}</Row> : null}
      {bedItem?.suburb || bedItem?.homeRegion ? (
        <Row label={bedItem.suburb ? "Suburb" : "Region"}>
          {[bedItem.suburb, bedItem.homeRegion].filter(Boolean).join(", ")}
        </Row>
      ) : null}
      {bedItem?.generalPractitioner ? <Row label="GP">{bedItem.generalPractitioner}</Row> : null}
      {bedItem?.catchmentCommunityTeam ? <Row label="Community team">{bedItem.catchmentCommunityTeam}</Row> : null}
    </>
  );
  const hasPersonRows = Boolean(
    (bedItem?.preferredName && bedItem.preferredName !== occupantAlias) ||
    bedItem?.umrn ||
    (bedItem?.gender && bedItem.gender !== bedItem.sex) ||
    bedItem?.suburb ||
    bedItem?.homeRegion ||
    bedItem?.generalPractitioner ||
    bedItem?.catchmentCommunityTeam,
  );

  const foot = (
    <>
      {isReady ? (
        // Audit two #7: one filled step on the right (Ready while the bed is made ready, else Place
        // someone here); Review current referrals is a quiet link on the left.
        <div className={styles.bandActions}>
          <div className={styles.bandSplit}>
            <Link
              className={buttonClass({ variant: "sec", size: "md", className: styles.bandLink })}
              href="/bedchart/referrals"
            >
              Review current referrals
            </Link>
            {isPreparing && onMarkReady ? (
              <Button variant="pri" className={styles.pill} onClick={onMarkReady}>
                Ready
              </Button>
            ) : onOpenBoard && !isPreparing ? (
              <Button variant="pri" className={styles.pill} onClick={onOpenBoard}>
                Place someone here
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {isOccupied && bedItem?.admissionId ? (
            <>
              {criteriaDepartureNote ? (
                <p
                  className={styles.footCriteria}
                  id="drawer-leaving-criteria"
                  data-testid="ward-drawer-leaving-criteria"
                >
                  {criteriaDepartureNote}
                </p>
              ) : null}
            </>
          ) : null}
          {/* Audit four #31: Patient page leaves the body for the foot's second line, a quiet link.
              WT-15: it does not close the drawer first; closing steps history back and cancelled the navigation. */}
          <BedActions
            band
            compact={isPhone}
            linkItem={personHref ? { label: "Patient page", href: personHref } : undefined}
            actions={bedActions}
            mainId={mainId}
            link={
              personHref && !isPhone ? (
                // Gate r10 (2 FIX 8): the kit secondary button with the person glyph, as the referral
                // drawer foot draws the same destination, one size with its neighbours.
                <Link className={buttonClass({ variant: "sec", size: "md", className: styles.pill })} href={personHref}>
                  <UserRound size={14} aria-hidden="true" />
                  Patient page
                </Link>
              ) : undefined
            }
          />
          {roleLockNote}
        </>
      )}
      <BedClosureControls {...bedClosure} />
    </>
  );

  // Item 189 (mock-up): on tablet and desktop an empty bed (ready, being made ready or closed) has no
  // foot. Its actions sit in one block directly under the status, so nothing floats 330 px away at the
  // bottom of an empty drawer, and the closing reasons open in place inside that block.
  const actionsUnderStatus =
    isReady || closedEmpty ? (
      <section className={styles.underStatus} aria-label="Bed actions" data-testid="bed-record-actions">
        {isReady ? (
          <div className={styles.underStatusMain}>
            {isPreparing && onMarkReady ? (
              <Button variant="pri" className={styles.pill} onClick={onMarkReady}>
                Ready
              </Button>
            ) : onOpenBoard && !isPreparing ? (
              <Button variant="pri" className={styles.pill} onClick={onOpenBoard}>
                Place someone here
              </Button>
            ) : null}
            <Link
              className={buttonClass({ variant: "sec", size: "md", className: styles.bandLink })}
              href="/bedchart/referrals"
            >
              Review current referrals
            </Link>
          </div>
        ) : null}
        <BedClosureControls {...bedClosure}>{closedEmpty ? roleLockNote : null}</BedClosureControls>
      </section>
    ) : null;

  // Drawer review (6 Nov 2026): the record opens in the kit PanelDrawer, as Transport, Discharges
  // and the bed board do. Head: the person (or the bed's state), one quiet line, and the bed as the
  // status tag. Foot: the light kit band, one filled step then equal quiet ones.
  // Audit four #31: the bed pager is the kit pager in the head ("3 of 12"), not a row in the body.
  const pager =
    onPrevBed && onNextBed && bedPosition && bedPosition.total > 1
      ? {
          index: bedPosition.index,
          total: bedPosition.total,
          noun: "bed",
          onStep: (delta: -1 | 1) => void askBeforeLosingObservation(delta < 0 ? onPrevBed : onNextBed),
        }
      : undefined;

  // Audit four #98: the phone opens the same kit PanelDrawer as tablet and desktop, with the same
  // head and foot; the kit Sheet owns focus, Escape and the return of focus at every width. The
  // bed pill and the phone's status chip lead the head's second line.
  if (isPhone) {
    return (
      <>
        <PanelDrawer
          open
          onClose={onClose}
          title={isReady ? readyWord : closedEmpty ? "Closed bed" : occupantAlias}
          titleId="drawer-bed-title"
          subtitle={subline}
          tag={
            <>
              <StatusPill tone={tone ?? undefined}>{bedLabel}</StatusPill>
              {isReady ? null : <PhoneBedChip tone={tone} />}
            </>
          }
          tagBelow
          closeLabel="Close bed drawer"
          pager={pager}
          testId="bed-telemetry-drawer"
          className={styles.kitDrawer}
          bodyClassName={styles.phoneBody}
          foot={foot}
        >
          <PhoneBedSheet
            bedItem={bedItem}
            readyDelayReason={readyDelayReason}
            isReady={isReady}
            closedEmpty={closedEmpty}
            isOccupied={isOccupied}
            stayDay={stayDays === null ? null : stayDayNumber(admission, now)}
            expectedPlan={
              <>
                {expectedValue}
                {dateEditor}
              </>
            }
            timeline={timeline}
            now={now}
            drawerLeavingDestination={drawerLeavingDestination}
            setDrawerLeavingDestination={setDrawerLeavingDestination}
            leavePaper={
              transportQuestion || leavePaper ? (
                <>
                  {transportQuestion}
                  {leavePaper}
                </>
              ) : null
            }
            whyPicker={
              <>
                {whyPicker}
                {chaseForm}
              </>
            }
            onSetObservation={onSetObservation}
            observationToken={observationToken}
            planRows={holdUpRow}
            planNote={prepNote}
            planCriteria={
              criteriaCard || checklistCard ? (
                <>
                  {criteriaCard}
                  {checklistCard}
                </>
              ) : null
            }
            sentJourney={sentJourneyControls}
            readyNote={readyNote}
            safetyNote={under18Notice}
            goingOut={goingOut}
            observationShort={observationShort}
            observationControl={observationControl}
            shiftRows={shiftRows}
            whyRows={whyRows}
            diagnosisTool={diagnosisTool}
            personRows={hasPersonRows ? personRows : null}
            confirmation={<BedConfirmedValue words={confirmation} onConfirm={onConfirmDate} />}
            dateMoves={dateMoves}
            readyTool={readyTool}
          />
        </PanelDrawer>
        {confirmDialog}
      </>
    );
  }

  // WH1 (Josh, 3 Nov 2026): a hero head in the Capacity drawer's style. One large figure (the stay
  // day), a soft pill for where the stay is, the three facts a nurse checks first, the reason they
  // have not left, and the plan to leave as recorded steps.
  const status = isOccupied ? stayStatus(bedItem, readyDelayReason) : null;
  const stayDay = stayDays === null ? null : stayDayNumber(admission, now);
  const stayFigure = stayDay === null ? "Not recorded" : `Day ${stayDay}`;
  const stepNow =
    admission?.state === "occupied"
      ? bedItem?.dischargeConfirmed === true
        ? 2
        : admission.expectedDischargeAt != null
          ? 1
          : 0
      : null;
  const hero = (
    <section className={styles.hero} aria-label="This stay" data-testid="bed-record-hero">
      <div className={styles.heroTop}>
        <span className={styles.heroWhen}>
          <span className={styles.heroFigure} title={stayFigure}>
            {stayFigure}
          </span>
          <span className={styles.heroSub}>
            {admittedAt != null ? `Admitted ${formatInstantWithDay(admittedAt, now)}` : "Stay day"}
          </span>
        </span>
        {status ? (
          <span className={styles.heroPill} data-tone={status.tone}>
            {status.word}
          </span>
        ) : null}
      </div>
      {status ? (
        <p className={styles.heroWhy} data-testid="bed-record-not-left">
          <StatusGlyph tone={status.tone} />
          <span>{status.text}</span>
        </p>
      ) : null}
      <dl className={styles.heroFacts}>
        <div>
          <dt>Legal</dt>
          <dd title={bedItem?.legalStatusLabel}>{shortLegal(bedItem?.legalStatusLabel)}</dd>
        </div>
        <div>
          <dt>Going out</dt>
          <dd>
            {/* Red is act now only (DESIGN-SYSTEM): a past date is amber, as on the bed tile. */}
            {bedItem?.pastDate ? <StatusGlyph tone="warning" /> : null}
            {goingOut}
          </dd>
        </div>
        <div>
          <dt>Observation</dt>
          <dd title={observation !== observationShort ? observation : undefined}>{observationShort}</dd>
        </div>
      </dl>
      <LegalDiffersLine bed={bedItem} />
      {observationControl}
    </section>
  );
  const historyToggle = (
    <button
      type="button"
      className={styles.historyButton}
      aria-expanded={historyOpen}
      aria-controls={`${TAB_PREFIX}-history`}
      data-testid="bed-drawer-history-toggle"
      onClick={toggleHistory}
    >
      <Icon icon={HistoryIcon} size={14} />
      History
      <span className={styles.historyCount}>{timeline.length}</span>
    </button>
  );
  const history = (
    <section
      ref={historyRef}
      id={`${TAB_PREFIX}-history`}
      className={styles.card}
      aria-labelledby={`${TAB_PREFIX}-history-title`}
      hidden={!historyOpen}
    >
      <h3 className={styles.cardTitle} id={`${TAB_PREFIX}-history-title`}>
        History
      </h3>
      {timeline.length > 0 ? (
        <ul className={styles.timeline}>
          {timeline.map((event) => (
            <li key={`${event.label}-${event.at}`}>
              <StatusGlyph tone={event.tone} />
              <span className={styles.timelineAt}>{formatInstantWithDay(event.at, now)}</span>
              <span className={styles.ell}>{event.label}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>Nothing recorded for this stay yet.</p>
      )}
    </section>
  );

  return (
    <>
      <PanelDrawer
        open
        onClose={onClose}
        title={isReady ? readyWord : closedEmpty ? "Closed bed" : occupantAlias}
        titleId="drawer-bed-title"
        subtitle={subline}
        tag={<StatusPill tone={tone ?? undefined}>{bedLabel}</StatusPill>}
        closeLabel="Close bed drawer"
        pager={pager}
        testId="bed-telemetry-drawer"
        className={styles.kitDrawer}
        bodyClassName={styles.kitBody}
        foot={isReady || closedEmpty ? undefined : foot}
      >
        {isReady || closedEmpty ? (
          <>
            <section className={styles.hero} aria-label="This bed" data-testid="bed-record-hero">
              <div className={styles.heroTop}>
                <span className={styles.heroWhen}>
                  <span className={styles.heroFigure}>
                    {closedEmpty ? "Closed" : isPreparing ? BED_STATE_LABELS.beingMadeReady : "Ready"}
                  </span>
                  <span className={styles.heroSub}>
                    {closedEmpty?.state ?? (bedItem?.designation ? `${bedItem.designation} bed` : "Empty bed")}
                  </span>
                </span>
                <span className={styles.heroPill} data-tone={closedEmpty || isPreparing ? "neutral" : "success"}>
                  {closedEmpty ? "Not offered" : isPreparing ? "Not offered yet" : "Offered"}
                </span>
              </div>
              {/* Audit two B4: a ready bed says who it is pulled for only when someone is, from the
                  same field the phone reads; no fixed "Nobody" or "None recorded" cells. */}
              {closedEmpty || bedItem?.heldFor ? (
                <dl className={styles.heroFacts}>
                  {closedEmpty ? (
                    <div data-testid="ward-drawer-closed-reason">
                      <dt>Reason</dt>
                      <dd>{closedEmpty.reason}</dd>
                    </div>
                  ) : (
                    <div>
                      <dt>{bedItem?.heldNotPulled ? "Held for, not yet pulled" : "Pulled for"}</dt>
                      <dd>
                        {bedItem?.heldFor}
                        {/* H-30 (5 Dec 2026): legal status changed after the bed was pulled. */}
                        {bedItem?.heldLegalChanged ? (
                          <Badge tone="warning" size="sm" title={LEGAL_STATUS_CHANGED_BED}>
                            {LEGAL_STATUS_CHANGED_CHIP}
                          </Badge>
                        ) : null}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : null}
              {readyNote}
            </section>
            {actionsUnderStatus}
            {/* Live audit item 13: an empty bed's History holds its closures, so it shows when there are any. */}
            {timeline.length > 0 ? (
              <>
                {historyToggle}
                {history}
              </>
            ) : null}
          </>
        ) : (
          <>
            <SeclusionInUseLine card inUse={bedItem?.inUse} now={now} />
            {hero}
            {under18Notice}
            <div className={styles.tabsWrap}>
              {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused tab, option or item */}
              <div role="tablist" aria-label="Bed details" className={styles.tabs} onKeyDown={onTabKeyDown}>
                {DRAWER_TABS.map((item, index) => {
                  const selected = item.id === tab;
                  return (
                    <button
                      key={item.id}
                      ref={(node) => {
                        tabRefs.current.set(index, node);
                      }}
                      type="button"
                      role="tab"
                      id={`${TAB_PREFIX}-tab-${item.id}`}
                      aria-controls={`${TAB_PREFIX}-panel-${item.id}`}
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      className={cx(styles.tab, selected && styles.tabOn)}
                      onClick={() => {
                        setTab(item.id);
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {historyToggle}
            </div>
            {panel(
              "now",
              <>
                {shiftRows ? (
                  <Section title="This shift">
                    <dl className={styles.kv}>{shiftRows}</dl>
                  </Section>
                ) : null}
                <Section title="Why they are here">
                  <dl className={styles.kv}>{whyRows}</dl>
                  {diagnosisTool}
                </Section>
                {hasPersonRows ? (
                  <Section title="This person">
                    <dl className={styles.kv}>{personRows}</dl>
                  </Section>
                ) : null}
              </>,
            )}
            {panel(
              "leave",
              <>
                <Section title="Plan to leave">
                  {stepNow !== null ? (
                    <div className={styles.cardInner}>
                      <StaySteps steps={STAY_STEPS} current={stepNow} />
                    </div>
                  ) : null}
                  <dl className={styles.kv}>
                    <Row label="Expected">
                      <div className={styles.valueWithAction}>
                        <span className={styles.valueMain}>{expectedValue}</span>
                        {dateEditor}
                      </div>
                    </Row>
                    <Row label="Confirmed">
                      <BedConfirmedValue words={confirmation} onConfirm={onConfirmDate} />
                    </Row>
                    {dateMoves ? <Row label="Date moves">{dateMoves}</Row> : null}
                    {holdUpRow}
                  </dl>
                  {prepNote ? <div className={styles.cardInner}>{prepNote}</div> : null}
                  {whyPicker}
                  {chaseForm}
                  {readyTool}
                </Section>
                {isOccupied && bedItem?.admissionId ? (
                  <Section title="Going to">
                    <div className={styles.cardInner}>
                      {/* WH1 (Josh, 3 Nov 2026): kit chips in place of the browser drop-down. */}
                      <ChoiceChips
                        label="Where are they going?"
                        items={
                          allDestinations
                            ? LEAVING_CHOICES
                            : LEAVING_CHOICES.filter(
                                (choice, index) =>
                                  index < COMMON_DESTINATIONS || choice.id === drawerLeavingDestination,
                              )
                        }
                        value={drawerLeavingDestination}
                        onChange={setDrawerLeavingDestination}
                        testId="drawer-leaving-dest"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        className={styles.quiet}
                        aria-expanded={allDestinations}
                        onClick={() => setAllDestinations((all) => !all)}
                      >
                        {allDestinations ? "Show fewer" : `Show all ${LEAVING_CHOICES.length}`}
                      </Button>
                      {bedItem.catchmentCommunityTeam ? (
                        <p className={styles.meta}>
                          <Icon icon={MapPin} size={14} />
                          <span className={styles.ell}>
                            Community team{bedItem.suburb ? ` for ${bedItem.suburb}` : ""}:{" "}
                            {bedItem.catchmentCommunityTeam}
                          </span>
                        </p>
                      ) : null}
                      {transportQuestion}
                      {leavePaper}
                    </div>
                  </Section>
                ) : null}
                {criteriaCard}
                {checklistCard}
                {sentJourneyControls ? (
                  <Section title="Movement this ward sent">
                    <div className={styles.cardInner}>{sentJourneyControls}</div>
                  </Section>
                ) : null}
              </>,
            )}
            {history}
          </>
        )}
      </PanelDrawer>
      {confirmDialog}
    </>
  );
}
