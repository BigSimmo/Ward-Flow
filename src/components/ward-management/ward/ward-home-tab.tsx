"use client";

import { confirmedByText } from "@/components/ward-management/capacity/capacity-confirmer";
import type { ArrivalTimes } from "@/components/ward-management/arrival-identity-dialog";
import { crewArrivalTime } from "@/components/ward-management/ward-crew-arrival-time";
import { arrivedEvent } from "@/components/ward-management/ward-entered-late";
import { ReleasePulledBedSheet } from "@/components/ward-management/release-pulled-bed-sheet-lazy";

import { fieldsMatchEveryWord } from "@/components/ward-management/search/search-text";
import {
  bedsPendingPreparation,
  openBedReleases,
  stalePreparingReleases,
} from "@/components/ward-management/ward-bed-availability";
import { useDueSoonThresholds, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import Link from "next/link";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { originPlaceLabel } from "@/components/ward-management/ward-movement-origin";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { arrivalGaps } from "@/components/ward-management/ward-arrival-gaps";
import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import styles from "./ward-home-tab.module.css";
import { pendingDepartureLogRows, type WardShiftLogRow } from "./ward-departure-log";
import { wardSafeRejectionReason } from "./ward-rejection-text";
import type { Movement } from "@/components/ward-management/ward-model";
import { EXTRA_TRAVEL_HOLD_MINUTES } from "@/components/ward-management/ward-model";
import { withdrawalReasonLabels } from "@/components/ward-management/ward-change-reasons";
import { formatInstantWithDay, workingDayOf, type Instant } from "@/components/ward-management/ward-clock";
import { overduePullNowActNowForWard } from "@/components/ward-management/ward-act-now-items";
import { currentShiftStartInstant, releasesDueByShiftEnd } from "@/components/ward-management/ward-board-time-features";
import { pullHoldText } from "@/components/ward-management/ward-bed-hold";
import { heldUpDueByTomorrow } from "@/components/ward-management/ward-held-up";
import {
  BED_RELEASE_BLOCKED_FIGURE_LABEL,
  deriveAfternoonDischarges,
  closureAwareVerdict,
  restrictionNotice,
} from "@/components/ward-management/ward-derivations";
import { eligibility } from "@/components/ward-management/ward-eligibility";
import { referralFit, wardStateLine } from "./ward-referral-fit";
import { AwaitingFitLines, AwaitingIdentity, WardReferralDetailDrawer } from "./ward-awaiting-referral";
import { OverrideRegister, WardAcceptDialog, WardDeclineReasons } from "./ward-on-demand";
import { ignoreUnavailableActivation } from "@/components/ui-primitives";
import { useAddressTab } from "@/components/ward-management/ward-url-state";
import { useAlsoOnWardFigures, type AlsoOnWardFigure } from "../board/ward-board-also-on-ward";
import { waitingForTransport } from "@/components/ward-management/ward-left-ward";
import { collectedStep } from "../board/ward-board-collected-step";
import type { GridBed } from "../board/ward-board-grid-beds";
import { patientHref } from "../shell/ward-patient-href";
import { lookAlikeKeys, nameParts } from "./ward-bed-board-logic";
import { WardPlaceOrMove } from "./ward-place-or-move";
import { pulledTileNote, tileShortNote, tileStateLine, WardHomeTileText } from "./ward-home-tab-today";
import { BedGridKeys, notYetSaid } from "./ward-bed-tile-words";
import { WardComingAndGoing } from "./ward-coming-and-going";
import { arrivalRecordedWords } from "./ward-coming-and-going-rows";
import {
  arrivalRows,
  arrivalsExpectedToday,
  dischargeTodayRows,
  lastFreedToday,
  leaveRows as comingLeaveRows,
  leavingTomorrow,
  needsALookRows,
  shortDateLabel,
  type ComingRow,
} from "./ward-coming-and-going-rows";
import { WardBedKey } from "./ward-bed-key";
import { bedRowNote, bedStateWord } from "./ward-bed-row-words";
import { WardMakeReadyList } from "./ward-make-ready-list";
import { WardDeskChecks } from "./ward-desk-checks";
import { makeReadyListProps } from "./ward-make-ready-model";
import { useMakeReadyFilter } from "./ward-make-ready-print";
import {
  PHONE_BED_CHIPS,
  WardEverySquares,
  type PhoneBedChip,
  bedSquareFor,
  squareCounts,
} from "./ward-every-bed-squares";
import { BedSquare, BedSquaresStrip, bedSquaresNotes, bedSquaresTag } from "@/components/ward-management/bed-squares";
import { useWardTomorrowOutlook } from "./ward-home-outlook";
import {
  Button,
  buttonClass,
  Card,
  CardHead,
  ChipGroup,
  Count,
  Drawer,
  FilterChip,
  durMinutes,
  PhoneSheet,
  Segmented,
  SrOnly,
  StateLine,
  StatusGlyph,
  useIsPhone,
  useMediaQuery,
  type WfTone,
} from "@/components/wf";
import { MissingValue } from "@/components/wf/missing-value";
import { WardRequestLeftNotice } from "./ward-request-left-notice";
import { bedGlyphTone, DATE_MOVED, eddMovedBadge, namedBedWord, stayWord, type BedItem } from "./ward-bed-tone";
import { CriteriaLedTag, DateMovedTag } from "./ward-criteria-led-tag";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { useWalkRound, WardWalkRound, bedStripWord, walkRoundBeds, type WalkRoundMark } from "./ward-walk-round";
import type { WardBedFilter } from "./ward-telemetry-ribbon";
import { declineTargetLeftNote } from "./decline-target-left";
import { WardPhoneRoundList } from "./ward-phone-round-list";
import { NOT_CONFIRMED_SINCE_OUTAGE, OutageMeta, useWardOutageCatchUp } from "./ward-outage-tags";
import {
  declineReasonText,
  referralAnswerBlocked,
  WARD_ACTION_REJECTION_LABELS,
  wardDischargesDueToday,
  type WardFlowTab,
  type WardShiftView,
} from "./ward-home-tab-model";
import { referralsAreClear, referralsEmptyLine, referralsLinkText, type WardHomeTabProps } from "./ward-home-tab-props";
import { useAcceptPullOffer } from "./use-accept-pull-offer";
import { useRovingTileGrid } from "./use-roving-tile-grid";

export {
  canSubmitDecline,
  canSubmitOverride,
  OVERRIDE_SUBMIT_UNAVAILABLE_REASON,
  wardActNowCount,
  type WardFlowTab,
  type WardShiftView,
} from "./ward-home-tab-model";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { isSecondRowTap, onRowTap } from "@/components/ward-management/row-tap-guard";
import { FROM_EARLIER_SHIFT } from "./ward-shift-decisions";

// The arrival identity check loads on first use, so it adds nothing to the ward page's first load.
/** One column below this width (`.homeTop` in the CSS module repeats it). */
const WARD_HOME_STACKED_QUERY = "(max-width: 70rem)";

// Fold the Bed board into Ward (Josh's approved version, item 13): the board's dense grid is Every
// bed's Grid view, loaded when first chosen.
const WardBoardGrid = dynamic(
  withLoadRetry(() => import("@/components/ward-management/board/ward-board").then((m) => m.WardBoard)),
  { ssr: false, loading: () => <StateLine kind="empty" compact title="Loading the grid" /> },
);

/** Every bed's views: the bed picture (default) and the Bed board's dense grid ("Full bed list" covers a list). */
const BED_VIEWS = ["picture", "grid"] as const;
type BedView = (typeof BED_VIEWS)[number];
/** The "Also on this ward" chips under the bed picture's key, each lighting its beds. */
type AlsoKey = Extract<AlsoOnWardFigure["key"], "awayAtEd" | "onLeave" | "overThreeMonths">;
const ALSO_CHIPS: readonly AlsoKey[] = ["awayAtEd", "onLeave", "overThreeMonths"];

const ArrivalIdentityDialog = dynamic(
  withLoadRetry(() =>
    import("@/components/ward-management/arrival-identity-dialog").then((m) => m.ArrivalIdentityDialog),
  ),
  { ssr: false },
);

export function WardHomeTab({
  unit,
  capacity,
  units,
  accepted,
  heldAfterStop = [],
  incoming,
  inboxWaiting = 0,
  withdrawn,
  overridesHere,
  now,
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
  resolvePatientIdentity,
  lastActionRejection,
  overrideReasonForm,
  onAcceptInPrinciple,
  onAcceptAndPull,
  answerBlockedReason,
  liveFormAlerts,
  morningRollupConfirmed = false,
  morningRollupTimeLabel = "9:30 am",
  onConfirmMorningRollup,
  onConfirmBedsAndMorningRollup,
  onOpenConfirmNumbers,
  onOpenArrival,
  onPullPatient,
  onOpenDischarges,
  onOpenDecisions,
  bedsList,
  absencesOnOrder = [],
  onSelectBed,
  squaresAfter,
  refreshMark,
  undoPullFor,
  onPullThenArrive,
  bedFilter: bedFilterProp,
  onBedFilterChange,
  bedQuery = "",
  onFlowTabChange,
  shiftView: shiftViewProp,
  onShiftViewChange,
  morningRollupOverdue = false,
  morningRollupEarlier = false,
  onOpenArrivals,
  onOpenBeds,
  registerBedTrigger,
  bedArea,
  phonePanel,
  onPhonePanelChange,
  shiftSheetOpen: shiftSheetOpenProp,
  onShiftSheetOpenChange,
  phoneHeroFoot,
  phoneFiguresSummary,
  checksSummary,
  phoneShiftLabel,
  onWalkingChange,
  onOpenBoard,
  boardWaitingCount = 0,
  onConfirmRelease,
}: WardHomeTabProps) {
  const [, startTransition] = useTransition();
  const phoneSheets = phonePanel !== undefined;
  // The page goes to one column at 70rem (`.homeTop` in the CSS module); the checks card folds there (D-276).
  const stackedLayout = useMediaQuery(WARD_HOME_STACKED_QUERY);
  const {
    bedReleases,
    leaveBeds = [],
    admissions = [],
    configuration,
    dayZero,
    broadcastAlerts,
    movements,
  } = useWardFlowSelect(
    "bedReleases",
    "leaveBeds",
    "admissions",
    "configuration",
    "dayZero",
    "broadcastAlerts",
    "movements",
  );
  const acceptPullOffer = useAcceptPullOffer(unit, onAcceptAndPull); // Q4 (D-330)
  const thresholds = useDueSoonThresholds();
  const outlook = useWardTomorrowOutlook(unit, accepted, now); // WH3: tomorrow for this ward alone
  const pendingPreparation = bedsPendingPreparation(unit.id, bedReleases);
  const [localChecks, setLocalChecks] = useState<Record<string, Instant | null>>({
    drugs: null,
    seclusion: null,
    afternoon: null,
  });

  // Derived real ward activity events for overhauled Shift Coordinator Log
  const pendingBedReleases = useMemo(() => openBedReleases(bedReleases, unit.id), [bedReleases, unit.id]);
  const dischargedBedReleases = useMemo(
    () => bedReleases.filter((release) => release.unitId === unit.id && release.state === "discharged"),
    [bedReleases, unit.id],
  );
  const unitLeaveBeds = useMemo(() => (leaveBeds ?? []).filter((bed) => bed.unitId === unit.id), [leaveBeds, unit.id]);

  // D-332 item 10: the squares' "on leave" note leaves out people absent without leave, as Capacity does.
  const approvedLeaveBeds = unitLeaveBeds.filter((bed) => !bed.absentWithoutLeave);

  function toggleLocalCheck(id: string) {
    setLocalChecks((current) => ({ ...current, [id]: current[id] === null ? now : null }));
  }

  const [referralDetailFor, setReferralDetailFor] = useState<string | null>(null);

  // Q93 (Josh, 1 Nov 2026): no referral is accepted in one tap. Accept opens the named accept
  // dialog, with its pull time limit, and nothing is recorded until it is confirmed.
  const [acceptFor, setAcceptFor] = useState<string | null>(null);
  const [acceptExtended, setAcceptExtended] = useState(false);
  const acceptDialogRef = useRef<HTMLDivElement | null>(null);

  function acceptIncoming(movementId: string) {
    setAcceptExtended(false);
    setAcceptFor(movementId);
  }

  function recordAccept(movementId: string, extendedHold: boolean) {
    if (onAcceptInPrinciple) {
      onAcceptInPrinciple(movementId, unit.id, extendedHold);
    } else {
      priorRejectionCountRef.current = rejections.length;
      setCheckToken((token) => token + 1);
    }
  }

  // Wave 4: Ward flow's list switch is gone, so a "referrals" pick only scrolls to the part.
  const setFlowTab = (next: WardFlowTab) => {
    startTransition(() => {
      onFlowTabChange?.(next);
    });
  };
  const [innerShiftView, setInnerShiftView] = useState<WardShiftView>("todo");
  const shiftView = shiftViewProp ?? innerShiftView;
  const setShiftView = (next: WardShiftView) => startTransition(() => (onShiftViewChange ?? setInnerShiftView)(next));
  const [innerShiftSheetOpen, setInnerShiftSheetOpen] = useState(false);
  const shiftSheetOpen = shiftSheetOpenProp ?? innerShiftSheetOpen;
  const setShiftSheetOpen = onShiftSheetOpenChange ?? setInnerShiftSheetOpen;
  const [bedView, setBedView] = useAddressTab<BedView>("view", BED_VIEWS, "picture");
  // The Grid view's Show, Order and Narrow controls sit in the card head, drawn there by the grid.
  const [gridControls, setGridControls] = useState<HTMLElement | null>(null);
  const [alsoOn, setAlsoOn] = useState<AlsoKey | null>(null);
  const alsoFigures = useAlsoOnWardFigures(unit);
  // Grid takes the card's full width, as the board did, so the checks card folds under it.
  const checksFolded = stackedLayout || bedView === "grid";
  const isPhone = useIsPhone();
  // Site bed manager (approved 31 Oct 2026): it looks after the site's beds, not the ward's own round
  // and reminder ticks, so those are left out for it and Morning bed numbers leads This shift.
  const isSiteBedManager = useEffectiveWardAccess().role === "bed_manager";
  // Audit V5-4 (13 Dec 2026): a Ready tile invites a placement, for a desk that may ever place one (D-192).
  const placeHint = useRoleGate()("PLACE_IN_BED").never ? "" : "Place someone";

  function focusAwaiting() {
    setFlowTab("referrals");
    window.requestAnimationFrame(() => {
      const target = document.getElementById("ward-awaiting-answer");
      target?.scrollIntoView({ block: "nearest" });
      target?.focus();
    });
  }
  // Wave 4: Coming and going sits in the page on a phone too, so a request to open the old Ward flow
  // sheet (the Referrals tab's "Answer on Ward home") moves to the waiting referrals instead.
  const flowAsked = phonePanel === "flow";
  useEffect(() => {
    if (!flowAsked) return;
    onPhonePanelChange?.(null);
    window.requestAnimationFrame(() => {
      const target = document.getElementById("ward-awaiting-answer");
      target?.scrollIntoView({ block: "nearest" });
      target?.focus();
    });
  }, [flowAsked, onPhonePanelChange]);

  function runAlert(alert: (typeof liveFormAlerts)[number]) {
    if (alert.actionTarget === "answer") return focusAwaiting();
    if (alert.actionTarget === "arrival" && alert.movementId) onOpenArrival?.(alert.movementId);
    if (alert.actionTarget === "discharges") onOpenDischarges?.();
  }

  const capacityConfirmed = unit.allocatable.confirmedAt !== undefined;
  // Done only when the figures were confirmed during this shift; an older confirmation is not.
  const capacityConfirmedThisShift = capacityConfirmed && unit.allocatable.confirmedAt >= currentShiftStartInstant(now);
  const referralsClear = referralsAreClear(incoming.length, inboxWaiting);
  // UX audit 21 Oct 2026: the three local ticks are reminders kept on this screen only, so they are
  // not counted as shift checks done. Only recorded facts count.
  const shiftChecks = [capacityConfirmedThisShift, morningRollupConfirmed, referralsClear];
  const checksDone = shiftChecks.filter(Boolean).length;

  const logRows: WardShiftLogRow[] = [];
  if (capacityConfirmed && unit.allocatable.confirmedAt !== undefined) {
    logRows.push({
      key: "capacity",
      at: unit.allocatable.confirmedAt,
      timeLabel: formatInstantWithDay(unit.allocatable.confirmedAt, now),
      title: "Capacity confirmed",
      detail: `${capacity.available} ready now`,
      status: `Confirmed${confirmedByText(unit)}`,
    });
  }
  logRows.push(...pendingDepartureLogRows(pendingBedReleases, admissions, now));
  for (const release of dischargedBedReleases) {
    logRows.push({
      key: `clean-${release.id}`,
      at: release.confirmedAt,
      timeLabel: formatInstantWithDay(release.confirmedAt, now),
      title: "Discharge completed",
      detail: release.preparationNote ?? (release.preparing ? "Being made ready" : "Clean not recorded"),
      status: "Clean",
    });
  }
  for (const leaveBed of unitLeaveBeds) {
    logRows.push({
      key: `leave-${leaveBed.id}`,
      at: leaveBed.confirmedAt,
      timeLabel: formatInstantWithDay(leaveBed.confirmedAt, now),
      title: leaveBed.absentWithoutLeave ? "Absent without leave" : "Approved leave",
      detail: leaveBed.absentWithoutLeave
        ? `Since ${formatInstantWithDay(leaveBed.absentWithoutLeave.since, now)}`
        : `Expected back ${formatInstantWithDay(leaveBed.expectedReturn, now)}`,
      status: "Leave",
    });
  }
  if (accepted.length > 0) {
    logRows.push({
      key: "inbound",
      at: now,
      timeLabel: "Now",
      title: "Accepted, bed not pulled",
      detail: `${resolvePatientIdentity(accepted[0]).formalName}${accepted.length > 1 ? ` and ${accepted.length - 1} more` : ""}`,
      status: "En route",
    });
  }
  logRows.sort((left, right) => right.at - left.at);

  // Every bed: one tile per bed from the same list the bed board draws, so both always agree.
  // The same releases the hero's "Ready by" figure counts, so its pill shows the beds it counted.
  const freeingByShiftEnd = new Set(
    releasesDueByShiftEnd(bedReleases, unit.id, now).map((release) => release.admissionId),
  );
  // REG2-8, R-FIGS-12 (Josh, 14 Nov 2026): the "Expected to leave today" filter lights the beds the
  // Expected to leave card, Capacity and the TV count (`wardDischargesDueToday`, planned for today),
  // never a past date or a confirmed discharge on a later day.
  const leavingToday = new Set(wardDischargesDueToday(pendingBedReleases, now).map((release) => release.admissionId));
  // H-23: people on this ward who share a surname, by the Bed board's own rule (`lookAlikeKeys`).
  const lookAlikes = lookAlikeKeys(bedsList ?? []);
  const bedRows = (bedsList ?? []).map((bed) => {
    // A bed still being made ready is not free to offer, matching the Bed Board.
    const preparing = bed.status === "ready" && bed.preparing === true;
    // REG-22: a bed named for someone names them, and is never drawn as free.
    const held = bed.status === "ready" && bed.heldFor !== undefined;
    const free = bed.status === "ready" && !preparing && !held;
    const readyByShiftEnd =
      bed.status === "ready" || (bed.admissionId !== undefined && freeingByShiftEnd.has(bed.admissionId));
    const leaving = !free && bed.admissionId !== undefined && leavingToday.has(bed.admissionId);
    const awayAtEd = bed.awayAtEdHours != null;
    // WT-07: the officer recorded Delivered, so the pull clock has stopped and the ward confirms.
    const delivered = bed.status === "incoming" && typeof bed.deliveredAt === "number";
    const look =
      !free && (bed.pastDate === true || awayAtEd || Boolean(bed.dischargeBarrier) || Boolean(bed.blockReason));
    const stateWord = held ? namedBedWord(bed)! : bedStateWord(bed, { preparing, delivered });
    const days = stayWord(bed) ?? "";
    // Audit A1-3: every pulled bed shows its hold time, from the one bed-hold rule.
    const hold = bed.status === "incoming" ? (bed.bedHold ?? null) : null;
    const note = bedRowNote(bed, { hold, delivered, awayAtEd, leaving, free, stateWord, now });
    // U1 (site review, 12 Oct 2026): the tile's status word is short so it never truncates
    // ("Discharge confir…", "Held up, Awaiti…"). The full note stays in the accessible name, the
    // list view and the bed panel.
    // FM-11 (Ward notes item 9): a pulled tile says "Pulled" and the journey's stage, then the hold.
    const pulledNote =
      bed.status === "incoming" && !delivered ? pulledTileNote(bed.pulledStage, hold?.short, bed.pulledDiverted) : null;
    const tileNote = pulledNote ?? tileShortNote(bed, { hold, delivered, awayAtEd, leaving, note });
    const glyph = bedGlyphTone(bed);
    // C3 (phone simplification, 19 Oct 2026): one word for the phone bed strip, from the same state.
    const stripWord = bedStripWord(bed, { free, preparing, awayAtEd, leaving });
    // D-64: when a higher note takes the tile (Past date, Due out), the CLD state still shows as a tag.
    const criteriaTag = bed.criteriaLedChip && note !== bed.criteriaLedChip.label ? bed.criteriaLedChip : null;
    // R2-3-18 (D-703): a date the ward keeps moving shows on the tile, by the same rule as the bed card.
    const dateMoved =
      bed.patientAlias && bed.status !== "ready" ? eddMovedBadge(bed.dischargeDateMoves, bed.eddDriftDays) : null;
    const number = String(bed.bedNumber).padStart(2, "0");
    const person = bed.patientAlias ?? (held ? bed.heldFor : undefined);
    const name = free ? "Ready" : (person ?? stateWord);
    const split = bed.status === "occupied" || bed.status === "leave" ? nameParts(bed.patientAlias ?? "") : null;
    const sameNameUmrn =
      split && lookAlikes.has(`${split.last.toLowerCase()}|${split.given.toLowerCase()}`)
        ? (bed.umrn ?? "UMRN not recorded")
        : undefined;
    // The occupant's name is shown on the tile, so a screen reader hears it too.
    const spokenState = [
      stateWord,
      days,
      // A tile showing the short CLD chip is read out in full; otherwise the CLD state is added.
      bed.criteriaLedChip && note === bed.criteriaLedChip.label ? bed.criteriaLedChip.phrase : note,
      bed.criteriaLedChip && note !== bed.criteriaLedChip.label ? bed.criteriaLedChip.phrase : "",
    ];
    const accessibleName = [bed.bedLabel, free ? "" : (person ?? ""), ...spokenState, dateMoved ?? ""]
      .filter(Boolean)
      .join(", ");
    // CB-3 (axe 4.14 label-content-name-mismatch): the tile's name reads its own words first, in order.
    const shownNote = free ? (stateWord !== name ? stateWord : placeHint) : note === name ? "" : tileNote;
    // FM-11: a pulled bed names who it is for ("For Marrowvale, Gianna"), shown and spoken.
    const pulledFor = held || (bed.status === "incoming" && bed.patientAlias !== undefined);
    // Fable fix C: beside a status glyph a ready tag shows "CLD" alone, so the name reads that word in
    // its place and says the full words at the end (axe label-content-name-mismatch keeps the order).
    // Beside the "Date moved" mark the tag is short too, so both fit the tile.
    const bareTag = criteriaTag !== null && ((glyph != null && criteriaTag.tone === "success") || dateMoved !== null);
    const stateLine = tileStateLine(shownNote, days);
    const tileName = [
      bed.bedLabel,
      bareTag ? (criteriaTag?.short.split(" ")[0] ?? "") : (criteriaTag?.label ?? ""),
      sameNameUmrn ? "Same name" : "",
      dateMoved ? DATE_MOVED : "",
      pulledFor ? `For ${name}` : sameNameUmrn ? `${name} · ${sameNameUmrn}` : name,
      stateLine,
      // A pulled tile's shown line already says "Pulled · …": don't read the state twice.
      ...(pulledFor ? [] : notYetSaid(stateLine, spokenState)),
      bareTag ? (criteriaTag?.label ?? "") : "",
      dateMoved ?? "",
    ]
      .filter(Boolean)
      .join(", ");
    return {
      bed,
      free,
      shownNote,
      pulledFor,
      sameNameUmrn,
      tileName,
      bareTag,
      // Q7 (4 Nov 2026): the Ready chip and hero pill count as the hero and board do (`boardReadyCounts`).
      // D-179 item 8: a bed still being made ready is not Ready.
      readyNow: bed.status === "ready" && bed.heldFor === undefined && bed.preparing !== true,
      leaving,
      look,
      readyByShiftEnd,
      stateWord,
      days,
      note,
      tileNote,
      stripWord,
      criteriaTag,
      dateMoved,
      glyph,
      number,
      name,
      accessibleName,
    };
  });
  // Batch 4 item 25 (D-142): each bed says so in full until the ward confirms after a recorded outage.
  const outageTags = useWardOutageCatchUp(unit, now)?.caughtUp === false;
  const [innerBedFilter, setInnerBedFilter] = useState<WardBedFilter>("all");
  const bedFilter = bedFilterProp ?? innerBedFilter;
  const setBedFilter = onBedFilterChange ?? setInnerBedFilter;
  // v10: a filter or a search highlights the beds it matches and dims the rest by colour. No bed
  // is ever hidden, so the board keeps its shape and every tile stays focusable.
  const matchesFilter = (row: (typeof bedRows)[number]) => {
    switch (bedFilter) {
      case "look":
        return row.look;
      case "leaving":
        return row.leaving;
      case "free":
        return row.readyNow;
      case "occupied":
        // The ruled Occupied state, as the hero and the bed figures count it (leave holds inside).
        return row.bed.status === "occupied" || row.bed.status === "leave";
      case "shift-end":
        return row.readyByShiftEnd;
      case "making":
        // Item 123 (mock-up): beds being made ready, the list below shows only these.
        return row.bed.preparing === true;
      default:
        return true;
    }
  };
  // Search audit, 8 Nov 2026: "bed" (or "beds") alone names no bed, so it lights nothing and dims nothing.
  const typedBedQuery = bedQuery.trim().toLowerCase();
  const query = /^beds?$/.test(typedBedQuery) ? "" : typedBedQuery;
  // Every word, folded, in any order: "bed 4" or a name typed without its apostrophe (31 Oct 2026).
  const matchesQuery = (row: (typeof bedRows)[number]) =>
    query === "" ||
    fieldsMatchEveryWord(query, [`bed ${row.number}`, row.bed.bedLabel, String(row.bed.patientAlias ?? "")], ["bed"]) ||
    row.number === query;
  const alsoIds = alsoOn ? alsoFigures.find((figure) => figure.key === alsoOn)?.ids : undefined;
  const matchesAlso = (row: (typeof bedRows)[number]) =>
    !alsoIds || (row.bed.admissionId !== undefined && alsoIds.has(row.bed.admissionId));
  // D-191 item 5 (Josh, 13 Nov 2026): held up is due by tomorrow, as everywhere but Discharges.
  const heldUp = heldUpDueByTomorrow(pendingBedReleases, now);
  // Phone: each count under the squares (Held up, Closed, On leave) shows just its own beds in the list.
  const [phoneChip, setPhoneChip] = useState<PhoneBedChip | null>(null);
  const heldUpStays = new Set(heldUp.map((release) => release.admissionId));
  const leaveStays = new Set(approvedLeaveBeds.map((leaveBed) => leaveBed.admissionId));
  const matchesChip = (row: (typeof bedRows)[number], chip: PhoneBedChip) =>
    chip === "closed"
      ? row.bed.status === "closed"
      : row.bed.admissionId !== undefined && (chip === "heldUp" ? heldUpStays : leaveStays).has(row.bed.admissionId);
  const listOnly = phoneSheets && bedFilter === "all" ? phoneChip : null;
  const highlighting = bedFilter !== "all" || query !== "" || alsoOn !== null;
  const isLit = (row: (typeof bedRows)[number]) => matchesFilter(row) && matchesQuery(row) && matchesAlso(row);
  const litCount = bedRows.filter(isLit).length;
  const makeReady = makeReadyListProps(unit.name, bedRows, bedReleases, now);
  // Item 123 (mock-up): `?beds=making` opens on this filter; the printed bed list follows it.
  useMakeReadyFilter(bedFilter === "making" ? makeReady.rows : undefined, setBedFilter);
  const makingReady = bedRows.filter(
    (row) => row.bed.status === "ready" && row.bed.heldFor === undefined && row.bed.preparing === true,
  ).length;
  // K3: the tile grid is one Tab stop; the arrow keys move between beds.
  const bedGrid = useRovingTileGrid(bedRows.map((row) => String(row.bed.bedNumber)));
  // One partition, the ruled four bed states, so this key, the hero and the bed figures agree.
  const bedTally = {
    occupied: bedRows.filter((row) => row.bed.status === "occupied" || row.bed.status === "leave").length,
    free: bedRows.filter((row) => row.free).length,
    pulled: bedRows.filter((row) => row.bed.status === "incoming").length,
    closed: bedRows.filter((row) => row.bed.status === "closed").length,
  };
  // Option B (Josh, 20 Oct 2026): Ward home is the run-through, one bed at a time in bed order;
  // Bed board is the map. The round's list is plain bed order, never grouped or re-sorted.
  // Item 23: the walk round's state sits here, above the phone and desktop branch, so turning the
  // phone to landscape and back keeps the round.
  const walkBeds = walkRoundBeds(bedRows, pendingBedReleases);
  const [walkRound, setWalkRound] = useWalkRound(unit.id, walkBeds);
  const walkRowLabel = (name: string, marks: WalkRoundMark) =>
    [
      name,
      marks.changed ? "changed this round" : "",
      marks.reviewed ? "reviewed" : "",
      // The site bed manager has no round, so a row opens the bed.
      isSiteBedManager ? "open the bed" : "open in the round",
    ]
      .filter(Boolean)
      .join(", ");
  const walkingOnPhone = isPhone && phoneSheets && walkRound.walking !== null;
  // On a phone with Grid on, or while walking the round, the bed list's own head is not drawn.
  const phoneBedsHeadShown = phoneSheets && !bedArea && !walkingOnPhone && bedView !== "grid";
  useEffect(() => {
    onWalkingChange?.(walkingOnPhone);
  }, [onWalkingChange, walkingOnPhone]);
  const phoneRoundList = (mark: (bedNumber: number) => WalkRoundMark, walkFrom: (bedNumber: number) => void) => (
    <WardPhoneRoundList
      rows={bedRows}
      unitName={unit.name}
      mark={mark}
      walkFrom={walkFrom}
      isLit={isLit}
      only={listOnly ? (row) => matchesChip(row, listOnly) : undefined}
      onOpenBed={onSelectBed}
      registerTrigger={registerBedTrigger}
      rowLabel={walkRowLabel}
      outage={outageTags}
    />
  );

  const bedByAdmission = (admissionId: string | undefined) =>
    admissionId === undefined ? undefined : (bedsList ?? []).find((item) => item.admissionId === admissionId);

  // Wave 4 (D-191): Coming and going, one list in place of Ward flow's three-way switch. Every row
  // names the person and the bed; the counts use the selectors this page already had.
  const deskRole = useEffectiveWardAccess().role;
  const nameOf = (movement: Movement) => resolvePatientIdentity(movement).formalName;
  // Accepted referrals with no movement yet stay off this page: the shared pull step needs the full
  // referral, which FD-23 keeps from ward-only modules (tests/ward-referral-screen-boundary.test.ts).
  // Review F-3: "Arrivals · today" lists only people expected today, by the hero's own rule.
  // Review P4-4: the rest of the accepted list is due on a later day, said under the group.
  const arrivingToday = arrivalsExpectedToday(accepted, now);
  const laterArrivals = accepted.length - arrivingToday.length;
  const comingArrivals = arrivalRows({
    accepted: arrivingToday,
    beds: bedsList ?? [],
    unit,
    now,
    nameOf,
    hrefOf: (movement) => {
      const person = resolvePatientIdentity(movement).patient;
      return person ? patientHref(person.id) : undefined;
    },
    desk: deskRole,
    thresholds,
    dayZero,
  });
  const comingLeave = comingLeaveRows(unitLeaveBeds, bedsList ?? [], now);
  // Review FS-9: the time column says the date ("14 Nov"), as Capacity's held-up rail does.
  const rowDate = shortDateLabel(dayZero, now);
  const needsALook = needsALookRows(pendingBedReleases, bedsList ?? [], now, rowDate);
  const dischargesToday = dischargeTodayRows(pendingBedReleases, bedsList ?? [], now, rowDate);

  // This shift: one to do list, sorted into act now, later today and done. Every row is a recorded
  // fact or one of the ward's own reminder ticks, which are listed but never counted as to do.
  type TodoRow = {
    key: string;
    title: string;
    detail: string;
    meta?: string;
    tone: WfTone;
    action?: { label: string; run: () => void };
    secondaryAction?: { label: string; run: () => void };
    tick?: keyof typeof localChecks;
  };
  const actNow: TodoRow[] = [
    // Audit A3-1: absent without leave on an order is the most urgent row, as on the task list.
    ...absencesOnOrder.map(({ leaveBed, admission }): TodoRow => {
      const bed = bedByAdmission(admission.id);
      return {
        key: `absent-${admission.id}`,
        title: "Absent without leave on an order",
        detail: `${bed?.bedLabel ?? "A bed"} missing since ${formatInstantWithDay(leaveBed.absentWithoutLeave.since, now)}`,
        tone: "danger",
        action: bed ? { label: "Open bed", run: () => onSelectBed?.(Number(bed.bedNumber)) } : undefined,
      };
    }),
    ...liveFormAlerts.map((alert): TodoRow => ({
      key: alert.key,
      title: alert.title,
      detail: alert.text,
      meta: alert.countdown,
      tone: alert.tone === "critical" ? "danger" : alert.tone === "warning" ? "warning" : "info",
      action: alert.actionLabel
        ? {
            label: alert.actionLabel,
            run: () => {
              runAlert(alert);
            },
          }
        : undefined,
    })),
  ];
  // Audit M2, D-210 (Josh, 14 Nov 2026): an unanswered Pull now asking this ward is act now here.
  actNow.push(...overduePullNowActNowForWard({ movements, broadcastAlerts }, unit, now));
  if (incoming.length > 0) {
    actNow.push({
      key: "referrals",
      title: "Referrals waiting",
      // Polish (1 Nov 2026): no count under these rows; the detail already names each bed or count.
      detail: `${incoming.length} waiting for this ward's answer`,
      tone: "danger",
      action: { label: "Answer", run: focusAwaiting },
    });
  }
  if (heldUp.length > 0) {
    actNow.push({
      key: "held",
      title: BED_RELEASE_BLOCKED_FIGURE_LABEL,
      detail: heldUp
        .map((release) => `${bedByAdmission(release.admissionId)?.bedLabel ?? "A bed"} ${release.blocker}`)
        .join(", "),
      tone: "danger",
      action: { label: "Review", run: () => onOpenDischarges?.() },
    });
  }
  // Audit A1-3: a lapsed bed hold is act now on its ward, the same rule Handover and Tasks use.
  const lapsedHolds = (bedsList ?? []).filter((bed) => bed.status === "incoming" && bed.bedHold?.state === "lapsed");
  if (lapsedHolds.length > 0) {
    actNow.push({
      key: "holds",
      title: lapsedHolds.length === 1 ? "Pull expired, bed still pulled" : "Pulls expired, beds still pulled",
      detail: lapsedHolds
        .map(
          (bed) =>
            `${bed.bedLabel}${bed.patientAlias ? ` ${bed.patientAlias}` : ""}, ${bed.bedHold!.short.toLowerCase()}`,
        )
        .join("; "),
      tone: "danger",
      action: { label: "Move or release", run: () => onSelectBed?.(Number(lapsedHolds[0]!.bedNumber)) },
    });
  }
  if (heldAfterStop.length > 0) {
    actNow.push({
      key: "stopped-holds",
      title:
        heldAfterStop.length === 1 ? "Stopped transport, bed still pulled" : "Stopped transports, beds still pulled",
      detail: heldAfterStop
        .map((movement) => `${resolvePatientIdentity(movement).formalName}, transport stopped after collection`)
        .join("; "),
      tone: "warning",
      action: onOpenArrivals ? { label: "Release pulled bed", run: onOpenArrivals } : undefined,
    });
  }
  if (morningRollupOverdue && !morningRollupConfirmed) {
    actNow.push({
      key: "rollup",
      // Overall review (20 Oct 2026): "morning rollup" and "allocatable" were project jargon; these
      // match the ward decisions list ("Morning bed numbers not confirmed, due 09:30").
      title: "Morning discharge and bed numbers",
      detail: `Not confirmed, due ${morningRollupTimeLabel}`,
      tone: "danger",
      action: { label: "Confirm numbers", run: () => onConfirmMorningRollup?.() },
      secondaryAction:
        !capacityConfirmedThisShift && onConfirmBedsAndMorningRollup
          ? {
              label: `Confirm beds and morning numbers (due ${morningRollupTimeLabel})`,
              run: () => onConfirmBedsAndMorningRollup(),
            }
          : onOpenDischarges
            ? {
                label: "Review today's expected discharges",
                run: () => onOpenDischarges(),
              }
            : undefined,
    });
  }
  const laterToday: TodoRow[] = [];
  const doneRows: TodoRow[] = [];
  if (capacityConfirmedThisShift) {
    doneRows.push({
      key: "capacity",
      title: "Capacity numbers",
      detail: `Confirmed ${formatInstantWithDay(unit.allocatable.confirmedAt, now)}${confirmedByText(unit)}`,
      tone: "success",
    });
  } else {
    laterToday.push({
      key: "capacity",
      title: "Capacity numbers",
      detail: "Not confirmed this shift",
      tone: "neutral",
      action: { label: "Confirm numbers", run: () => onOpenConfirmNumbers?.() },
      secondaryAction:
        !morningRollupConfirmed && onConfirmBedsAndMorningRollup
          ? {
              label: `Confirm beds and morning numbers (due ${morningRollupTimeLabel})`,
              run: () => onConfirmBedsAndMorningRollup(),
            }
          : onOpenDischarges
            ? {
                label: "Review today's expected discharges",
                run: () => onOpenDischarges(),
              }
            : undefined,
    });
  }
  if (morningRollupConfirmed) {
    doneRows.push({
      key: "rollup",
      title: "Morning discharge and bed numbers",
      detail: "Confirmed today",
      tone: "success",
      secondaryAction: onOpenDischarges
        ? {
            label: "Review today's expected discharges",
            run: () => onOpenDischarges(),
          }
        : undefined,
    });
  } else if (!morningRollupOverdue) {
    laterToday.push({
      key: "rollup",
      title: "Morning discharge and bed numbers",
      detail: morningRollupEarlier
        ? `Not confirmed, due ${morningRollupTimeLabel} · ${FROM_EARLIER_SHIFT}`
        : "Still due",
      tone: "neutral",
      action: { label: "Confirm numbers", run: () => onConfirmMorningRollup?.() },
      secondaryAction:
        !capacityConfirmedThisShift && onConfirmBedsAndMorningRollup
          ? {
              label: `Confirm beds and morning numbers (due ${morningRollupTimeLabel})`,
              run: () => onConfirmBedsAndMorningRollup(),
            }
          : onOpenDischarges
            ? {
                label: "Review today's expected discharges",
                run: () => onOpenDischarges(),
              }
            : undefined,
    });
  }
  if (referralsClear) {
    doneRows.push({ key: "referrals", title: "Unanswered referrals", detail: "None waiting", tone: "success" });
  }
  const signOff = pendingBedReleases.length - heldUp.length;
  if (signOff > 0) {
    laterToday.push({
      key: "departures",
      title: "Discharges to sign off",
      // Same population as the Discharges tab: every open release, held up ones counted apart.
      // Every figure names its noun (audit 11 Oct 2026): the bare "12" beside "14 open" read as a
      // third discharge count.
      detail: `${signOff} ready · ${heldUp.length} held up · ${pendingBedReleases.length} open`,
      tone: "neutral",
      action: { label: "Open", run: () => onOpenDecisions?.() },
      secondaryAction: onOpenDischarges
        ? {
            label: "Review today's expected discharges",
            run: () => onOpenDischarges(),
          }
        : undefined,
    });
  }
  // Top 25 item 5: each stay due out within the discharge prep window, with its barrier, so the
  // barrier is recorded before the day. Named by bed, like every discharge row on this list.
  const dueSoon = deriveAfternoonDischarges(
    admissions.filter((admission) => admission.unitId === unit.id && admission.state === "occupied"),
    now,
  );
  for (const admission of dueSoon) {
    const bed = bedByAdmission(admission.id);
    if (!bed || admission.expectedDischargeAt === null) continue;
    const holdUp = admission.blockReason ?? admission.dischargeBarrier;
    laterToday.push({
      key: `prep-${admission.id}`,
      title: `${bed.bedLabel} discharge due ${formatInstantWithDay(admission.expectedDischargeAt, now)}`,
      detail: holdUp ? `Held up: ${holdUp}` : "Hold-up not recorded",
      tone: holdUp ? "warning" : "neutral",
      action: { label: "Open bed", run: () => onSelectBed?.(Number(bed.bedNumber)) },
    });
  }
  // Top 25 item 4: a bed still being made ready past the set time asks the ward to confirm it is
  // ready. The row only opens the bed; Ready in the bed panel is what offers it again.
  for (const { release, minutes } of stalePreparingReleases(unit.id, bedReleases, now)) {
    const bed = (bedsList ?? []).find((item) => item.preparingReleaseId === release.id);
    if (!bed) continue;
    laterToday.push({
      key: `preparing-${release.id}`,
      title: `${bed.bedLabel} still being made ready`,
      detail: `For ${durMinutes(minutes)}. Is it ready now?`,
      tone: "warning",
      action: { label: "Check bed", run: () => onSelectBed?.(Number(bed.bedNumber)) },
    });
  }
  // The ward's own reminder ticks are not offered to the site bed manager.
  for (const [id, label, hint, at] of isSiteBedManager
    ? []
    : ([
        ["drugs", "Controlled drug count", "Check the register.", localChecks.drugs],
        ["seclusion", "Seclusion check", "Check the suite and duress alarm.", localChecks.seclusion],
        ["afternoon", "Afternoon sign-off", "Sign the midday numbers.", localChecks.afternoon],
      ] as const)) {
    const row: TodoRow = {
      key: id,
      title: label,
      detail: at === null ? hint : "Ticked here only.",
      meta: at === null ? undefined : formatInstantWithDay(at, now),
      tone: at === null ? "neutral" : "success",
      tick: id,
    };
    (at === null ? laterToday : doneRows).push(row);
  }
  // Site bed manager: Morning bed numbers, with its Confirm, leads its column of This shift.
  if (isSiteBedManager) {
    for (const rows of [actNow, laterToday])
      rows.sort((a, b) => Number(b.key === "rollup") - Number(a.key === "rollup"));
  }
  // Polish (1 Nov 2026): several rows offer the same "Review today's expected discharges" link; it
  // shows once, on the first row that carries it, so the columns do not repeat it.
  {
    let reviewShown = false;
    for (const row of [...actNow, ...laterToday, ...doneRows]) {
      if (row.secondaryAction?.label !== "Review today's expected discharges") continue;
      if (reviewShown) row.secondaryAction = undefined;
      reviewShown = true;
    }
  }
  const todoOpen = actNow.length + laterToday.filter((row) => !row.tick).length;

  // Polish (1 Nov 2026): three columns, each a quiet head with its count, then one row a task with
  // its action on the right and any time or count under the detail.
  function renderTodoColumn(id: string, title: string, tone: WfTone, rows: TodoRow[]) {
    const items = rows.filter((row) => !row.tick);
    const reminders = rows.filter((row) => row.tick);
    return (
      <section className={styles.todoCol} data-tone={tone} aria-labelledby={`ward-todo-${id}`}>
        <div className={styles.groupHead}>
          <StatusGlyph tone={tone} size={9} />
          <h3 id={`ward-todo-${id}`} className={styles.groupTitle}>
            {title}
          </h3>
          <Count n={items.length} />
        </div>
        {items.length === 0 ? <p className={styles.groupEmpty}>Nothing here.</p> : renderTodoList(items)}
        {reminders.length > 0 ? (
          <>
            <h4 className={styles.groupHead}>Reminders, not saved</h4>
            {renderTodoList(reminders)}
          </>
        ) : null}
      </section>
    );
  }

  // The This shift sheet steps aside when a task opens a bed, a dialog or another view (WH2).
  function runFromSheet(run: () => void) {
    if (!phoneSheets) setShiftSheetOpen(false);
    run();
  }

  function renderTodoList(rows: TodoRow[]) {
    return (
      <ul className={styles.todoList}>
        {rows.map((row) => (
          <li key={row.key} className={styles.todoItem}>
            <div className={styles.todoRow}>
              <StatusGlyph tone={row.tone} size={9} />
              {row.tick ? (
                <label className={styles.todoMain}>
                  <input
                    type="checkbox"
                    className={styles.todoTick}
                    checked={localChecks[row.tick] !== null}
                    onChange={() => {
                      if (row.tick) toggleLocalCheck(row.tick);
                    }}
                    aria-label={row.title}
                  />
                  <span className={styles.todoTitle}>{row.title}</span>
                  <span className={styles.todoDetail}>{row.detail}</span>
                </label>
              ) : (
                <span className={styles.todoMain}>
                  <span className={styles.todoTitle}>{row.title}</span>
                  <span className={styles.todoDetail} title={row.detail}>
                    {row.detail}
                  </span>
                </span>
              )}
              {row.meta ? <span className={styles.todoMeta}>{row.meta}</span> : null}
              {row.action ? (
                <button
                  type="button"
                  className={buttonClass({ variant: "sec", size: "sm" })}
                  onClick={() => onRowTap(() => runFromSheet(row.action!.run))}
                >
                  {row.action.label}
                  <SrOnly> {row.title}</SrOnly>
                </button>
              ) : null}
            </div>
            {row.secondaryAction ? (
              <button
                type="button"
                className={`${buttonClass({ variant: "ghost", size: "sm" })} ${styles.todoSecondary}`}
                onClick={() => onRowTap(() => runFromSheet(row.secondaryAction!.run))}
              >
                {row.secondaryAction.label}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }

  const declineLeftNote = declineTargetLeftNote(declineOpenFor, incoming, recentAnswers, (id) =>
    withdrawn.some((movement) => movement.id === id),
  );

  // Wave 4 (D-191): the squares, from the same bed rows as the tiles, so a tile's mark matches its square.
  const freeingToday = new Set(wardDischargesDueToday(pendingBedReleases, now).map((release) => release.admissionId));
  const squareOf = (bed: BedItem) =>
    bedSquareFor(bed, bed.admissionId !== undefined && freeingToday.has(bed.admissionId));
  const everySquares = (
    <WardEverySquares
      unit={unit}
      squares={bedRows.map((row) => squareOf(row.bed))}
      leavingToday={dischargesToday.length}
      pulled={bedTally.pulled}
      onLeave={approvedLeaveBeds}
      after={squaresAfter}
      chips={PHONE_BED_CHIPS.map((chip) => ({
        ...chip,
        count: bedRows.filter((row) => matchesChip(row, chip.id)).length,
        pressed: listOnly === chip.id,
        onPressedChange: (on: boolean) => {
          setBedFilter("all");
          setPhoneChip(on ? chip.id : null);
        },
      }))}
    />
  );

  // Simplification 26 Nov 2026 (item 6): off the phone the squares strip is gone (the hero has Ready
  // and Occupied, the filter counts the rest); what only it said stays as a quiet Every bed line.
  const squareTally = squareCounts(bedRows.map((row) => squareOf(row.bed)));
  const bedsNotesLine = bedSquaresNotes({
    heldUp: heldUp.length,
    pulled: bedTally.pulled,
    prep: squareTally.prep,
    closed: squareTally.closed,
    onLeave: approvedLeaveBeds,
  })
    .map((note) => note.text)
    .join(" · ");

  const bedKeyBlock = <WardBedKey />;

  function refusalUnder(movementId: string) {
    return lastActionRejection?.movementId === movementId ? (
      <span className={styles.noticeProminent} role="alert">
        {WARD_ACTION_REJECTION_LABELS[lastActionRejection.attempted] ?? lastActionRejection.attempted} not recorded:{" "}
        {wardSafeRejectionReason(lastActionRejection.reason)}
      </span>
    ) : null;
  }

  function confirmArrival(row: ComingRow) {
    // Ruling 11 (D-191): with no pulled bed the pull step comes first, then the arrival.
    if (!row.movementId) return;
    // Only a row still waiting for its bed: the engine pulls at that stage alone (PULL_PATIENT).
    if (row.action === "pull" && !row.hasPulledBed && onPullThenArrive) {
      onPullThenArrive(row.movementId);
      return;
    }
    // R-MOVE-11: the identity check opens here, in place. A row that cannot record arrival, or one
    // that needs the transport-gap check, opens its card instead.
    const movement = movements.find((item) => item.id === row.movementId);
    if (row.action === "confirm-arrival" && !row.arriveReason && movement && arrivalGaps(movement).length === 0) {
      setArriveRowId(row.movementId);
      return;
    }
    onOpenArrival?.(row.movementId);
  }
  const [arriveRowId, setArriveRowId] = useState<string | null>(null);
  // R-MOVE-1: the diverted person's pulled bed, released from the home row after one check.
  const [releaseDivertedId, setReleaseDivertedId] = useState<string | null>(null);
  const releaseDivertedMovement = movements.find((item) => item.id === releaseDivertedId);
  const routeRole = useRouteRole();
  const { run: runStep } = useUndoableStep({ dispatch, rejections, now, routeRole });
  const arriveRowMovement = movements.find((item) => item.id === arriveRowId);
  function recordRowArrival(movement: Movement, late: ArrivalTimes) {
    setArriveRowId(null);
    priorRejectionCountRef.current = rejections.length;
    const who = resolvePatientIdentity(movement).formalName;
    runStep(
      // Screens send the route's role; the shell's desk stamp decides (D-222).
      arrivedEvent({ role: routeRole, now, movementId: movement.id, actingUnitId: unit.id }, late),
      {
        success: arrivalRecordedWords(who, movement, bedsList ?? []),
        who,
        undo: (at) => ({
          type: "UNDO_TRANSPORT_STEP",
          role: routeRole,
          now: at,
          movementId: movement.id,
          actingUnitId: unit.id,
        }),
        // The row has no inline line for a refused arrival, so the refusal shows on the toast (review: Codex).
      },
    );
    setCheckToken((token) => token + 1);
  }

  function renderFlowCard() {
    return (
      <WardComingAndGoing
        phone={phoneSheets}
        arrivals={comingArrivals}
        laterArrivals={laterArrivals}
        backFromLeave={comingLeave}
        referralsWaiting={incoming.length + inboxWaiting}
        // D-338 item 3: the ward's day runs 07:00 to 07:00. An answer with no recorded time is not counted.
        answeredToday={
          recentAnswers.filter((answer) => answer.at !== undefined && workingDayOf(answer.at) === workingDayOf(now))
            .length
        }
        referrals={
          <>
            <section
              id="ward-awaiting-answer"
              aria-label="Awaiting your answer"
              tabIndex={-1}
              className={styles.awaitingCard}
            >
              {declineLeftNote ? (
                <p className={styles.noticeProminent} role="status" data-testid="ward-decline-target-left">
                  {declineLeftNote}
                </p>
              ) : null}
              {incoming.length === 0 ? (
                <p className={styles.groupEmpty}>{referralsEmptyLine(inboxWaiting)}</p>
              ) : (
                <ul className={styles.awaitingList}>
                  {visibleIncoming.map((movement) => {
                    const blocked = answerBlockedReason ?? referralAnswerBlocked(movement, unit);
                    const notice = restrictionNotice(movement, unit);
                    // M14(c) (D-210 (Josh, 14 Nov 2026)): a ward closed to admissions reads as such.
                    const fit = referralFit(
                      closureAwareVerdict(unit, eligibility(movement, unit, now)).gates,
                      unit,
                      now,
                    );
                    const wardLine = wardStateLine(fit, now, unit);
                    const declineOpen = declineOpenFor === movement.id;

                    return (
                      <li
                        key={movement.id}
                        className={styles.awaitingRow}
                        data-testid={`ward-incoming-${movement.id}`}
                        data-held-form={`movement:${movement.id}`}
                      >
                        <AwaitingIdentity
                          movement={movement}
                          person={resolvePatientIdentity(movement)}
                          now={now}
                          onOpen={() => setReferralDetailFor(movement.id)}
                        />

                        {notice ? (
                          <span
                            className={notice.level === "voluntary_on_locked" ? styles.noticeProminent : styles.notice}
                            data-testid={`ward-restriction-notice-${movement.id}`}
                            data-level={notice.level}
                          >
                            {notice.text}
                          </span>
                        ) : null}

                        <AwaitingFitLines
                          movementId={movement.id}
                          fit={fit}
                          wardLine={wardLine}
                          onUpdateBeds={onOpenConfirmNumbers}
                        />

                        <div className={styles.awaitingActions}>
                          <Button
                            variant="sec"
                            size="md"
                            data-placement-action
                            disabledReason={blocked}
                            reasonDisplay="tooltip"
                            type="button"
                            data-testid={`ward-decline-toggle-${movement.id}`}
                            aria-expanded={declineOpen}
                            onClick={
                              blocked
                                ? ignoreUnavailableActivation
                                : () => {
                                    if (!isSecondRowTap()) toggleDecline(movement.id);
                                  }
                            }
                          >
                            Decline
                          </Button>
                          <Button
                            // Quiet while the decline reasons are open, so Accept is not the brightest thing.
                            variant={declineOpen ? "sec" : "pri"}
                            size="md"
                            data-placement-action
                            disabledReason={blocked}
                            reasonDisplay="tooltip"
                            type="button"
                            data-testid={`ward-accept-${movement.id}`}
                            onClick={blocked ? ignoreUnavailableActivation : () => acceptIncoming(movement.id)}
                          >
                            Accept
                          </Button>
                        </div>

                        {blocked ? (
                          <>
                            <span id={`ward-accept-unavailable-${movement.id}`} className="sr-only">
                              {blocked}
                            </span>
                            <span id={`ward-decline-unavailable-${movement.id}`} className="sr-only">
                              {blocked}
                            </span>
                          </>
                        ) : null}

                        {lastActionRejection?.movementId === movement.id ? (
                          <p
                            className={styles.noticeProminent}
                            role="alert"
                            data-testid={`ward-action-rejection-${movement.id}`}
                          >
                            {WARD_ACTION_REJECTION_LABELS[lastActionRejection.attempted] ??
                              lastActionRejection.attempted}{" "}
                            not recorded: {wardSafeRejectionReason(lastActionRejection.reason)}
                          </p>
                        ) : null}

                        {overrideReasonForm(movement.id)}

                        {declineOpen && !blocked ? (
                          <WardDeclineReasons
                            movementId={movement.id}
                            declineReason={declineReason}
                            onReason={(reason) => setDeclineReason(reason)}
                            onSubmit={(event) => submitDecline(event, movement.id)}
                            className={styles.declineForm}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            {incoming.length > 1 || (incoming.length > 0 && inboxWaiting > 0) ? (
              <Link
                className={`${styles.keyLink} ${styles.answerEach}`}
                href={`/bedchart/ward/${encodeURIComponent(unit.id)}?tab=referrals`}
              >
                {referralsLinkText(inboxWaiting)}
              </Link>
            ) : null}
          </>
        }
        needsALook={needsALook}
        dischargesToday={dischargesToday}
        leavingTomorrow={leavingTomorrow(pendingBedReleases, admissions, bedsList ?? [], now)}
        lastFreed={lastFreedToday(dischargedBedReleases, bedsList ?? [], now)}
        outlook={outlook}
        openReleases={pendingBedReleases.length}
        undoFor={(movementId) => undoPullFor?.(movementId) ?? null}
        refusalFor={refusalUnder}
        onPull={(row) => row.movementId && onPullPatient?.(row.movementId, unit.id)}
        onConfirmArrival={confirmArrival}
        onReleaseDiverted={(row) => row.movementId && setReleaseDivertedId(row.movementId)}
        waitingForTransport={waitingForTransport(admissions, unit.id).map((entry) => {
          const subject = admissions.find((admission) => admission.id === entry.admissionId) ?? {
            id: entry.admissionId,
          };
          const resolved = resolvePatientIdentity(subject);
          const name = resolved.patient ? resolved.formalName : "Name not recorded";
          return {
            key: entry.admissionId,
            name,
            since: formatInstantWithDay(entry.since, now),
            // The Bed board's Collected step, with its Undo (item 18).
            onCollected: () =>
              runStep(
                {
                  type: "MARK_TRANSPORT_COLLECTED",
                  role: routeRole,
                  now,
                  admissionId: entry.admissionId,
                  actingUnitId: unit.id,
                },
                collectedStep(entry.admissionId, unit.id, name),
              ),
          };
        })}
        onOpenArrival={(movementId) => onOpenArrival?.(movementId)}
        onOpenBed={(bedNumber) => onSelectBed?.(bedNumber)}
        onOpenArrivals={onOpenArrivals}
        onOpenDischarges={onOpenDischarges}
        onOpenShift={() => (phoneSheets ? onPhonePanelChange?.("shift") : setShiftSheetOpen(true))}
      />
    );
  }

  // WH2 (Josh, 3 Nov 2026): This shift is one summary line that opens a sheet. The sheet holds the
  // To do list and the shift's history (the old Log). Length of stay moved to Statistics, Wards.
  const shiftSummary = `${checksDone} of ${shiftChecks.length} checks done, ${todoOpen} to do`;
  const shiftSwitch = (
    <Segmented
      label="This shift view"
      items={[
        { id: "todo", label: "To do", count: todoOpen },
        { id: "log", label: "History", count: logRows.length },
      ]}
      value={shiftView}
      onChange={setShiftView}
    />
  );
  function renderShiftBody() {
    return (
      <div className={styles.shiftBody} id="ward-this-shift-body">
        <div className={styles.phoneShiftSwitch}>{shiftSwitch}</div>
        <div className={styles.shiftPane} data-active={shiftView === "todo"}>
          <div className={styles.todoGrid}>
            {renderTodoColumn("now", "Act now", "danger", actNow)}
            {renderTodoColumn("later", "Later today", "neutral", laterToday)}
            {renderTodoColumn("done", "Done", "success", doneRows)}
          </div>
        </div>
        <div className={styles.shiftPane} data-active={shiftView === "log"}>
          <h3 className={styles.paneHead}>Shift history</h3>
          <div className={styles.logBody}>
            {logRows.length === 0 ? (
              <p className={styles.timelineEmpty}>No shift activity recorded yet.</p>
            ) : (
              <ol className={styles.timelineStream}>
                {logRows.map((row) => (
                  <li key={row.key} className={styles.timelineEntry}>
                    <span className={styles.timelineTime}>{row.timeLabel}</span>
                    <span className={styles.timelineDot} aria-hidden="true" />
                    <span className={styles.timelineBody}>
                      <strong>{row.title}</strong>
                      <span className={styles.timelineDetail}>{row.detail}</span>
                      {row.nested ? (
                        <details className={styles.timelineMore}>
                          <summary>Times ({row.nested.length})</summary>
                          <ul className={styles.timelineNested}>
                            {row.nested.map((item) => (
                              <li key={item.key}>{item.detail}</li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </span>
                    <span className={styles.statusWord}>{row.status}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
        <div className={styles.shiftFoot}>
          <span>
            <b>{checksDone}</b> of {shiftChecks.length} checks done
          </span>
        </div>
      </div>
    );
  }

  // Every bed as the Grid draws it: the Picture's own rows, so the two views always say the same.
  const gridBeds = bedRows.map((row): GridBed => ({
    bedNumber: Number(row.bed.bedNumber),
    number: row.number,
    status: row.bed.status as GridBed["status"],
    stayId: row.bed.stayAdmissionId ?? row.bed.admissionId,
    preparing: row.bed.preparing === true,
    named: row.bed.heldFor !== undefined,
    square: squareOf(row.bed),
    glyph: row.glyph,
    criteriaTag: row.criteriaTag,
    bareTag: row.bareTag,
    note: row.free || row.shownNote === BED_STATE_LABELS.occupied ? "" : row.shownNote,
    look: row.look,
    pulledFor: row.pulledFor ? row.name : undefined,
    sameNameUmrn: row.sameNameUmrn,
  }));
  const gridEmbed = { beds: gridBeds, onOpenBed: onSelectBed };

  // Phone: the place or move line sits above the round while someone is waiting for a bed.
  const phoneBoardHint =
    phoneSheets && !bedArea && !walkingOnPhone && onOpenBoard ? (
      <WardPlaceOrMove variant="phone" waiting={boardWaitingCount} onOpen={onOpenBoard} />
    ) : null;
  // Item 103 (Josh, 19 Dec 2026): beside the beds (not stacked, no grid or board) the checks card sits
  // under the beds so the two columns end together; stacked, it comes first, folded.
  const checksUnderBeds = !bedArea && bedView !== "grid" && !phoneSheets && !stackedLayout;
  const deskChecksCard =
    !phoneSheets && phoneHeroFoot ? (
      <WardDeskChecks
        key={checksFolded ? "stacked" : "side"}
        folded={checksFolded}
        line={checksFolded ? checksSummary : phoneFiguresSummary}
        foot={phoneHeroFoot}
        refreshMark={refreshMark}
      />
    ) : null;

  return (
    <div className={styles.homeWrap}>
      {/* Visual desk, 22 Oct 2026: an absence is silence, never "0 being made ready". */}
      {pendingPreparation > 0 ? <span className="sr-only">{pendingPreparation} being made ready</span> : null}

      {/* Wave 4 (D-191): on a phone the squares, then the round, then Movements (V5-9, D-436). */}
      {phoneSheets && !bedArea && !walkingOnPhone ? (
        <>
          {/* Final look (26 Nov 2026): Picture or Grid on a phone too, above the fold, and ?view=grid
              opens the grid straight away, as the old phone Bed board did. The grid brings its own
              squares, Show chips and sort, so it takes the squares card's place. */}
          <div className={styles.phoneViewRow}>
            {/* Item 185 (mock-up): no find icon here. The ward page header already has Search at phone
                width, so a second icon only repeated it; the Round heading no longer takes a row either,
                so the first bed row clears the bottom bar. */}
            <Segmented<BedView>
              size="sm"
              label="Bed view"
              items={[
                { id: "picture", label: "Picture" },
                { id: "grid", label: "Grid" },
              ]}
              value={bedView}
              onChange={setBedView}
            />
          </div>
          {bedView === "grid" ? (
            <section className={styles.phoneGrid} aria-label={`Beds at ${unit.name}, in a grid`}>
              <WardBoardGrid unitId={unit.id} embedded={{ controlsSlot: null, ...gridEmbed }} />
            </section>
          ) : (
            <section className={styles.phoneSquares} aria-label={`Beds at ${unit.name}, in squares`}>
              {everySquares}
            </section>
          )}
        </>
      ) : null}

      <div
        className={styles.homeTop}
        data-board={bedArea ? "true" : undefined}
        data-view={bedView === "grid" ? "grid" : undefined}
        data-layout={checksUnderBeds ? "checks-under-beds" : undefined}
      >
        {bedArea ? <div className={styles.boardArea}>{bedArea}</div> : null}
        {/* Final look (26 Nov 2026): on a phone with Grid on, the grid above stands for every bed, so
            the round list (and its head) is not drawn a second time. */}
        {phoneBedsHeadShown ? (
          <div className={styles.phoneBedsHead}>
            <h2 className={styles.phoneSectionHead}>
              <span id="ward-home-every-bed">Round</span>
              <Count n={bedRows.length} />
            </h2>
          </div>
        ) : null}
        {phoneBoardHint !== null && boardWaitingCount > 0 ? phoneBoardHint : null}
        {/* UX review (D-270, pattern D; placement D-276): what left the hero. Once the page is one
            column it comes first, folded, with its counts on one line, so it is not a scroll below the
            whole bed grid. Item 103 (19 Dec 2026): beside the beds it sits open under them instead. */}
        {checksUnderBeds ? null : deskChecksCard}
        <Card
          hidden={bedArea || (phoneSheets && !walkingOnPhone && bedView === "grid") ? true : undefined}
          className={`${styles.areaBeds} ${styles.v6Card}`}
          data-walking={walkingOnPhone ? "true" : undefined}
          id="bed-capacity"
          tabIndex={-1}
          // F24: named by its heading only while that heading is drawn.
          aria-labelledby={!phoneSheets || phoneBedsHeadShown ? "ward-home-every-bed" : undefined}
          aria-label={!phoneSheets || phoneBedsHeadShown ? undefined : "Round"}
        >
          {phoneSheets ? null : (
            <CardHead
              id="ward-home-every-bed"
              className={styles.bedsHead}
              title="Every bed"
              meta={
                <OutageMeta on={outageTags}>
                  {/* Fix 7 (audit three): no "Updated" stamp; the header clock governs the counts. */}
                  <span className={styles.bedsNotes}>{bedSquaresTag(unit)}</span>
                  {bedsNotesLine ? <span className={styles.bedsNotes}> · {bedsNotesLine}</span> : null}
                </OutageMeta>
              }
              action={
                <span className={styles.headTools}>
                  <WardPlaceOrMove variant="head" waiting={boardWaitingCount} onOpen={onOpenBoard} />
                  {/* Audit V5-5 (13 Dec 2026): Full bed list sits with the other views, not in the key. */}
                  {onOpenBeds && bedView !== "grid" ? (
                    <button type="button" className={styles.keyLink} onClick={onOpenBeds}>
                      Full bed list
                    </button>
                  ) : null}
                  <Segmented<BedView>
                    label="Bed view"
                    items={[
                      { id: "picture", label: "Picture" },
                      { id: "grid", label: "Grid" },
                    ]}
                    value={bedView}
                    onChange={setBedView}
                  />
                </span>
              }
            />
          )}
          {/* Two tidy rows: the title with its buttons, then the filters under the ward's strip of squares. */}
          {phoneSheets || bedView === "grid" ? null : (
            <div className={styles.bedFilterRow}>
              <BedSquaresStrip counts={squareTally} className={styles.deskStrip} />
              <Segmented
                className={styles.bedHighlight}
                label="Highlight beds"
                items={[
                  { id: "all", label: "All", count: bedRows.length },
                  { id: "look", label: "To check", count: bedRows.filter((row) => row.look).length },
                  {
                    id: "leaving",
                    // Clearer label, no longer than the old (controls document, 26 Nov 2026).
                    label: "Due out today",
                    count: bedRows.filter((row) => row.leaving).length,
                  },
                  { id: "free", label: "Ready", count: bedRows.filter((row) => row.readyNow).length },
                  { id: "making", label: "Being made ready", count: makeReady.rows.length },
                  // The hero's Occupied figure sets a filter this group does not list, so it joins
                  // the group while on and a radio is always checked.
                  ...(bedFilter === "occupied"
                    ? [{ id: "occupied" as const, label: "Occupied", count: bedTally.occupied }]
                    : []),
                ]}
                value={bedFilter}
                onChange={(next) => {
                  setAlsoOn(null);
                  setBedFilter(next);
                }}
              />
            </div>
          )}
          {/* Fable re-review: in Grid, Place or move and Picture/Grid share the title row, and the
              grid's Show and Order controls take the row under it. */}
          {bedView === "grid" && !phoneSheets ? (
            <div className={styles.gridControlsRow}>
              <span ref={setGridControls} className={styles.gridControls} data-testid="ward-grid-controls" />
            </div>
          ) : null}
          {highlighting && bedRows.length > 0 && bedView !== "grid" && bedFilter !== "making" ? (
            <p className={styles.highlightNote} data-testid="ward-bed-highlight-note">
              <span>
                <b>{litCount}</b> of <b>{bedRows.length}</b> beds highlighted.
              </span>
              {litCount === 0 ? <span>No bed matches this choice.</span> : null}
              {bedFilter === "free" && makingReady > 0 ? (
                <span>{makingReady} more being made ready, not counted as ready.</span>
              ) : null}
              {bedFilter === "all" && alsoOn === null ? null : (
                <button
                  type="button"
                  className={styles.keyLink}
                  onClick={() => {
                    setAlsoOn(null);
                    setBedFilter("all");
                  }}
                >
                  Clear highlight
                </button>
              )}
            </p>
          ) : null}
          {listOnly ? (
            <p className={styles.highlightNote} data-testid="ward-phone-bed-filter-note">
              <span>
                Showing <b>{bedRows.filter((row) => matchesChip(row, listOnly)).length}</b> of <b>{bedRows.length}</b>{" "}
                beds.
              </span>
              <button type="button" className={styles.keyLink} onClick={() => setPhoneChip(null)}>
                Show all beds
              </button>
            </p>
          ) : null}
          {bedRows.length === 0 ? (
            <p className={styles.v6Empty}>No beds are recorded for {unit.name}.</p>
          ) : bedFilter === "making" && bedView !== "grid" ? (
            <WardMakeReadyList {...makeReady} onShowAll={phoneSheets ? setBedFilter : undefined} />
          ) : isPhone && isSiteBedManager ? (
            // Site bed manager: the bed list without Start the round; a row opens the bed.
            phoneRoundList(
              () => ({ reviewed: false, changed: false }),
              (bedNumber) => onSelectBed?.(bedNumber),
            )
          ) : isPhone ? (
            <WardWalkRound
              beds={walkBeds}
              round={walkRound}
              setRound={setWalkRound}
              registerTrigger={registerBedTrigger}
              onOpenBed={(bedNumber) => onSelectBed?.(bedNumber)}
              onConfirmRelease={onConfirmRelease}
              renderList={phoneRoundList}
            />
          ) : bedView === "grid" ? (
            <WardBoardGrid unitId={unit.id} embedded={{ controlsSlot: gridControls, ...gridEmbed }} />
          ) : (
            <BedGridKeys id={`ward-bed-tiles-keys-${unit.id}`}>
              <ul
                className={styles.bedTiles}
                aria-label={`Beds at ${unit.name}`}
                aria-describedby={`ward-bed-tiles-keys-${unit.id}`}
                {...bedGrid.listProps}
              >
                {bedRows.map((row) => (
                  <li key={row.bed.bedNumber}>
                    <button
                      type="button"
                      ref={(element) => registerBedTrigger?.(Number(row.bed.bedNumber), element)}
                      className={styles.bedTile}
                      {...bedGrid.tileProps(String(row.bed.bedNumber))}
                      data-status={String(row.bed.status)}
                      data-look={row.look ? "true" : undefined}
                      data-act={row.glyph === "danger" ? "true" : undefined}
                      data-lit={highlighting && isLit(row) ? "true" : undefined}
                      data-dim={isLit(row) ? undefined : "true"}
                      aria-haspopup="dialog"
                      aria-label={outageTags ? `${row.tileName}, ${NOT_CONFIRMED_SINCE_OUTAGE}` : row.tileName}
                      title={row.accessibleName}
                      onClick={() => onSelectBed?.(Number(row.bed.bedNumber))}
                    >
                      <span className={styles.bedTileTop} aria-hidden="true">
                        <span className={styles.bedTileNum}>
                          <BedSquare state={squareOf(row.bed)} className={styles.bedTileSquare} />
                          <b>{row.number}</b>
                        </span>
                        {row.criteriaTag ? " " : null}
                        {row.criteriaTag ? (
                          <CriteriaLedTag
                            chip={row.criteriaTag}
                            // Fable fix C (30 Nov 2026): beside a status glyph a ready tag reads
                            // "CLD" with its tick, so it fits whole; the title keeps the words and the count.
                            bare={row.bareTag}
                            title={`${row.criteriaTag.label} (${row.criteriaTag.short})`}
                            className={styles.bedTileTag}
                          />
                        ) : null}
                        {row.sameNameUmrn ? <span className={styles.sameName}>Same name</span> : null}
                        {row.dateMoved ? " " : null}
                        {row.dateMoved ? <DateMovedTag badge={row.dateMoved} className={styles.bedTileTag} /> : null}
                        {row.glyph ? <StatusGlyph tone={row.glyph} size={10} /> : null}
                      </span>{" "}
                      <WardHomeTileText
                        name={row.bed.patientAlias || row.pulledFor ? row.name : null}
                        label={row.name}
                        note={row.shownNote}
                        days={row.days}
                        outage={outageTags}
                        pulledFor={row.pulledFor}
                        umrn={row.sameNameUmrn}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </BedGridKeys>
          )}
          {phoneSheets || bedView === "grid" ? null : bedKeyBlock}
          {phoneSheets || bedView === "grid" ? null : (
            // Fold the Bed board into Ward (item 13): the board's "Also on this ward" figures with no
            // other home, as one line of chips under the key; each lights its beds in the picture.
            <ChipGroup label="Also on this ward" className={styles.alsoBand}>
              <span className={styles.alsoTitle} aria-hidden="true">
                Also on this ward
              </span>
              {ALSO_CHIPS.map((key) => {
                const figure = alsoFigures.find((candidate) => candidate.key === key);
                if (!figure) return null;
                return (
                  <FilterChip
                    key={key}
                    pressed={alsoOn === key}
                    count={figure.value}
                    onPressedChange={(on) => {
                      setBedFilter("all");
                      setAlsoOn(on ? key : null);
                    }}
                  >
                    {figure.word}
                  </FilterChip>
                );
              })}
            </ChipGroup>
          )}
        </Card>
        {/* Item 103: beside the beds, the checks card sits under them. */}
        {checksUnderBeds ? deskChecksCard : null}
        {/* V5-9 (D-436): on a phone the beds come first; Movements follows the round. */}
        {phoneSheets && !bedArea && !walkingOnPhone ? renderFlowCard() : null}
        {phoneBoardHint !== null && boardWaitingCount === 0 ? phoneBoardHint : null}
        {phoneSheets && !bedArea && !walkingOnPhone ? (
          <details className={styles.phoneFigures} data-testid="ward-phone-figures">
            <summary>
              {/* Audit 11 Oct 2026: the bed counts here repeated the hero and the group headings, so
                  the fold keeps only the ward's details and what is not checked. */}
              <span className={styles.phoneFiguresTitle}>Checks and ward details</span>
              {phoneFiguresSummary ? <span className={styles.phoneFiguresLine}>{phoneFiguresSummary}</span> : null}
            </summary>
            <div className={styles.phoneFiguresBody}>
              {phoneHeroFoot ? <div className={styles.phoneFiguresFoot}>{phoneHeroFoot}</div> : null}
            </div>
          </details>
        ) : null}

        {phoneSheets ? null : <div className={styles.flowWrap}>{renderFlowCard()}</div>}
      </div>

      {phoneSheets ? (
        <PhoneSheet
          open={phonePanel === "shift"}
          onClose={() => onPhonePanelChange?.(null)}
          title="This shift"
          description={phoneShiftLabel ?? "This shift"}
          height="tall"
          className={styles.phoneSheetBody}
          data-testid="ward-phone-shift-sheet"
        >
          {renderShiftBody()}
        </PhoneSheet>
      ) : (
        <>
          <Drawer
            open={shiftSheetOpen}
            onClose={() => setShiftSheetOpen(false)}
            title="This shift"
            description={shiftSummary}
            closeLabel="Close This shift"
            testId="ward-shift-sheet"
            bodyClassName={styles.shiftSheetBody}
          >
            {renderShiftBody()}
          </Drawer>
        </>
      )}

      {(() => {
        const detailMovement = visibleIncoming.find((movement) => movement.id === referralDetailFor);
        if (!detailMovement) return null;
        return (
          <WardReferralDetailDrawer
            movement={detailMovement}
            unit={unit}
            now={now}
            identity={resolvePatientIdentity(detailMovement)}
            onClose={() => setReferralDetailFor(null)}
            onUpdateBeds={onOpenConfirmNumbers}
            blocked={answerBlockedReason ?? referralAnswerBlocked(detailMovement, unit)}
            onDecline={() => {
              setReferralDetailFor(null);
              if (declineOpenFor !== detailMovement.id) toggleDecline(detailMovement.id);
            }}
            onAccept={() => {
              setReferralDetailFor(null);
              acceptIncoming(detailMovement.id);
            }}
          />
        );
      })()}

      {/* Simplification R1 (mock-up): the one shared "Release pulled bed" sheet. */}
      <ReleasePulledBedSheet
        target={
          releaseDivertedMovement
            ? {
                movementId: releaseDivertedMovement.id,
                kind: "diverted",
                displayName: resolvePatientIdentity(releaseDivertedMovement).displayName,
                umrn: resolvePatientIdentity(releaseDivertedMovement).umrn,
                context: `Bed pulled at ${unit.name}.`,
              }
            : undefined
        }
        role={deskRole === "coordinator" ? "coordinator" : "ward"}
        actingUnitId={unit.id}
        onClose={() => setReleaseDivertedId(null)}
        testId="ward-home-release-diverted-sheet"
      />

      {arriveRowMovement ? (
        <ArrivalIdentityDialog
          open
          person={arriveRowMovement ? resolvePatientIdentity(arriveRowMovement).patient : undefined}
          identity={arriveRowMovement ? patientIdentityLine(resolvePatientIdentity(arriveRowMovement)) : ""}
          wardName={unit.name}
          comingFrom={arriveRowMovement ? originPlaceLabel(arriveRowMovement) : undefined}
          onClose={() => setArriveRowId(null)}
          enteredLate={arriveRowMovement}
          crewArrivedAt={crewArrivalTime(arriveRowMovement)}
          onConfirm={(late) => recordRowArrival(arriveRowMovement, late)}
        />
      ) : null}

      {(() => {
        // The referral the accept dialog was opened for, while it is still waiting here (CS-08).
        const acceptMovement = visibleIncoming.find((movement) => movement.id === acceptFor);
        if (!acceptMovement) return acceptFor ? <WardRequestLeftNotice onClose={() => setAcceptFor(null)} /> : null;
        const acceptIdentity = resolvePatientIdentity(acceptMovement);
        return (
          <WardAcceptDialog
            movement={acceptMovement}
            patientName={acceptIdentity.formalName}
            patientUmrn={acceptIdentity.umrn.trim() || undefined}
            unitName={unit.name}
            now={now}
            extended={acceptExtended}
            holdChoices={[
              { extended: false, label: `${pullHoldText(configuration.pullHoldMinutes)} standard` },
              {
                extended: true,
                label: `${pullHoldText(configuration.pullHoldMinutes + EXTRA_TRAVEL_HOLD_MINUTES)} with extra travel`,
              },
            ]}
            dialogRef={acceptDialogRef}
            onChooseHold={setAcceptExtended}
            onCancel={() => {
              setAcceptFor(null);
            }}
            onConfirm={() => {
              setAcceptFor(null);
              recordAccept(acceptMovement.id, acceptExtended);
            }}
            {...acceptPullOffer(
              acceptMovement,
              acceptExtended,
              answerBlockedReason ?? referralAnswerBlocked(acceptMovement, unit),
              lastActionRejection?.movementId === acceptMovement.id,
              () => setAcceptFor(null),
            )}
          />
        );
      })()}

      {/* Preserved test contracts for withdrawn referrals, overrides and answer history. */}
      <div className={styles.visuallyHidden}>
        <section aria-labelledby="ward-withdrawn-heading">
          <h2 id="ward-withdrawn-heading">Withdrawn from {unit.name}</h2>
          {withdrawn.length === 0 ? (
            <p>No referral to {unit.name} has been withdrawn.</p>
          ) : (
            <ul>
              {withdrawn.map((movement) => {
                const entry = movement.withdrawnReferrals.find((c) => c.unitId === unit.id);
                const patientInfo = resolvePatientIdentity(movement);
                return (
                  <li key={movement.id} data-testid={`ward-withdrawn-${movement.id}`}>
                    <strong>{patientInfo.formalName}</strong>
                    <span data-testid={`ward-withdrawn-reason-${movement.id}`}>
                      {entry ? withdrawalReasonLabels[entry.reason] : "Withdrawn — reason unresolved"}
                    </span>
                    {entry ? <span>{formatInstantWithDay(entry.at, now)}</span> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="ward-overrides-heading">
          <h2 id="ward-overrides-heading">Overrides recorded against {unit.name}</h2>
          <OverrideRegister entries={overridesHere} units={units} now={now} />
        </section>

        {recentAnswers.length > 0 ? (
          <div data-testid="ward-answer-history">
            <h2 id="ward-answer-history-heading">Recent answers</h2>
            <ul>
              {recentAnswers.map((answer) => (
                <li key={answer.key} data-testid={`ward-answer-history-${answer.key}`}>
                  <strong>{resolvePatientIdentity({ movementId: answer.movementId }).formalName}</strong>
                  {answer.at === undefined ? (
                    <MissingValue reason="not_recorded" />
                  ) : (
                    <time>{formatInstantWithDay(answer.at, now)}</time>
                  )}
                  <span>
                    {resolvePatientIdentity({ movementId: answer.movementId }).umrn} · {answer.outcome}
                    {answer.reason ? ` · ${declineReasonText(answer.reason)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
