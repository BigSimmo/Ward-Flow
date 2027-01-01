"use client";
// Copied from src/components/ward-management/referrals/referral-match.tsx (Referrals redesign).
// Final round (31 Oct 2026): reason and recipient choices use the kit Select, same options, nothing pre-chosen (D-71).

import { LegalNotRecordedNote } from "./legal-not-recorded-note";
import { withWardRang } from "@/components/ward-management/ward-rang";
import { WardRangTick } from "@/components/ward-management/ward-rang-tick";
import {
  acceptedReferralIdsAt,
  readyBedsAllPromised,
  readyBedsPromisedSentence,
} from "@/components/ward-management/ward-ready-bed-promises";
import { ReferralIntakeSummary } from "./referral-intake-summary";
import { ReferralAlternativesFacts } from "./referral-alternatives-facts";
import Link from "next/link";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  WARD_REQUEST_WITHDRAWAL_REASONS,
  wardRequestWithdrawalReasonLabels,
  type GenderPlacementReason,
  type OverrideReason,
  type WardRequestWithdrawalReason,
} from "@/components/ward-management/ward-change-reasons";
import {
  bedCountAgeWords,
  formatInstant,
  formatInstantWithDay,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { wardIsLocal } from "@/components/ward-management/ward-local";
import { NOT_RECORDED_LABEL, SYNTHETIC_TRAVEL_TIMES_NOTICE } from "@/components/ward-management/ward-distance";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import {
  COMMUNITY_DECLINE_REASONS,
  ED_DECLINE_REASONS,
  REFERRAL_DECLINE_REASONS,
  genderReviewNeeded,
  sexNotRecordedOnly,
  type CommunityDeclineReason,
  type Referral,
  type ReferralDeclineReason,
  type ReferralDestinationKind,
  type Rejection,
  type Unit,
} from "@/components/ward-management/ward-model";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { formatUmrn } from "@/components/ward-management/ward-patients";
import { unitHasLockedBeds } from "@/components/ward-management/ward-bed-designation";
import {
  candidateAccepts,
  COMMUNITY_DECLINE_REASON_LABELS,
  DECLINE_REASON_LABELS,
  groupCandidatesByTravelBand,
  aFreeBedCouldChangeThis,
  matchReason,
  networkHasCohort,
  noBedBreakdown,
  referralCandidates,
  travelBandGroupCounts,
  travelBandGroupLabel,
  isAwaitingAnswer,
  type ReferralCandidate,
  referralPersonFacts,
  referralAddressingStateLabel,
  referralDestinationKindLabel,
  referralSuburbLabel,
  wardTransferNeedsCoordinator,
} from "@/components/ward-management/ward-referrals";
import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import { useReplyRules } from "@/components/ward-management/use-ward-reply-rules";
import { getReferralPriority, referralPriorityLabel, PriorityGlyph } from "./referral-priority";
import { referralWaitLine } from "./referral-wait";
import styles from "./referrals.module.css";
import ph from "./referral-match-phone.module.css";
import notes from "./referral-match-notes.module.css";
// Final round: the kit Select box sizing for this panel (see the file).
import rs from "./referral-match.module.css";
import tabs from "./referral-tabs.module.css";
import { Check, Info, X } from "lucide-react";
import {
  ignoreUnavailableActivation,
  Badge,
  Button,
  RadioGroup,
  Select,
  ShowMoreRow,
  StatusGlyph,
  buttonClass,
} from "@/components/wf";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import {
  GATE_LABELS,
  DECLINE_REASON_UNCHOSEN,
  DECLINE_REASON_UNCHOSEN_ED,
  DECLINE_REASON_UNCHOSEN_COMMUNITY,
  MATCH_VIEW_DECISION_EVENTS,
  REJECTED_DECISION_LABELS,
} from "./referral-match-model";
import { ReferralHistoryAndCorrections } from "./referral-history-corrections";
import { WardIntakeNote } from "@/components/ward-management/ward-intake-note";
import { AskMoreWardsFoot, useAskMoreWards } from "./referral-ask-more-wards";
// D-91: the card's open list is the one Find a ward list, shared with the patient record.
import { homeCatchment } from "./referral-home-catchment";
import { AskMoreWardsCard } from "./ask-more-wards-card";
import { MatchRow } from "./referral-match-rows";
import { useReferralMatchState } from "./use-referral-match-state";
import { renderNotABedPhoneReview, renderNotABedPanel } from "./referral-match-not-a-bed";
import { Disclosure, FoldedHistory, ReviewAndCorrections } from "./folded-history";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import {
  movementHasOpenTurnaroundRequest,
  referralHasOpenTurnaroundRequest,
  turnaroundEligibilityAllows,
  unitTurnaroundSource,
} from "@/components/ward-management/ward-turnaround-priority";
import {
  acceptsWaitingForBed,
  eligibility,
  candidateReason,
  placementFit,
  readyBedsFor,
  staleCountWords,
} from "@/components/ward-management/ward-eligibility";
import { useSharedReadyLookup } from "@/components/ward-management/use-shared-ready";
import { readyPartition } from "@/components/ward-management/ward-shared-ready";
import { wardRaise } from "@/components/ward-management/ward-flow-raise";
import { UNDER_18_ADULT_WARD_NOTICE } from "@/components/ward-management/ward-under-18-adult-ward";
import { outcomeLabel } from "./referral-board-model";
import { communityReferralSide, referralWaitsOn, useCommunityTeamDesk } from "./referral-community-desk";
import { openArms, REASON_NOT_SHOWN } from "./referral-board-parts";
import { destinationWords, outcomeDetail } from "./referral-ward-names";
import { ReferralInformationNeedsPanel } from "./referral-information-needs-lazy";
import { LOCKED_WARD_LABEL, readsLocked } from "@/components/ward-management/ward-choice-checks";
import { isCommunitySenderCopy } from "@/components/ward-management/ward-referral-visibility";

type ReferralMatchViewProps = {
  referral: Referral;
  units: Unit[];
  now: Instant;
  dispatch: WardCommandDispatch;
  rejections: Rejection[];
  patientInfo?: { displayName: string; umrn: string };
  hideDossierHeader?: boolean;
  /**
   * Carries the decision's completion so the board offers Undo only after acceptance.
   */
  onDecision?: (title: string, completion: ReturnType<WardCommandDispatch>) => void;
  /**
   * v10 phone only. When set, the ward decision renders as the phone's one scrolling sheet: the
   * candidate lists ("Fits, bed ready", "Fits, no bed now", "Needs review") with Decline and Accept
   * pinned at the bottom. The node is the board's own extras (claim, timeline, patient details),
   * rendered under the lists. Same handlers, same dispatches as the desktop view.
   */
  phone?: ReactNode;
  /**
   * Drawer review (6 Nov 2026): the board's drawer foot. When given, the ward decision's Accept and
   * Decline render there (one foot band, Accept first) instead of pinned at the foot of this view.
   * A desk that does not answer the ward keeps them here, greyed inside its fieldset.
   */
  footSlot?: HTMLElement | null;
};

/** Moved to `./referral-history-corrections`; re-exported so imports keep working. */
export { ReferralHistoryAndCorrections };

/** Not suitable opens on this many wards, as the Find a ward list does. */
const UNSUITABLE_FIRST_ROWS = 3;

/**
 * Task 5 (Phase 7, "The front door", spec D10): the match view. One referral, every unit in the
 * network — `referralCandidates` (`ward-referrals.ts`) never truncates, sorts or ranks it, so
 * this component must not either. Every unit renders in the exact order `units` arrives in (the
 * site table's own order, the same fixed order the morning page uses) — a table row NEVER moves
 * because it accepts the referral, because that would read as a recommendation, and D10 is
 * explicit that this view shows candidates and a human decides.
 *
 * The parent (`ReferralBoard`) mounts this keyed on `referral.id`, so switching which referral is
 * selected always remounts fresh local state here (the decline-reason draft, the rejection banner)
 * rather than carrying one referral's leftover UI state onto the next.
 */
export function ReferralMatchView({
  referral,
  units,
  now,
  dispatch,
  rejections,
  patientInfo,
  hideDossierHeader = false,
  onDecision,
  phone,
  footSlot,
}: ReferralMatchViewProps) {
  // Keep every hook above the destination-specific early returns.
  const rules = useReplyRules();
  // #794: only the coordinator or the desk a destination belongs to may answer it.
  const deskRole = useRouteRole();
  const access = useEffectiveWardAccess();
  const answers = (desk: string) =>
    deskRole === "coordinator" || (deskRole === desk && (desk !== "ward" || access.scope.kind === "ward"));
  // Josh, 31 Oct 2026 (answer 33) and FE-37 (D-686): the community desk answers nothing in this
  // view, so it gets no Accept or Decline here. Its team page answers what was asked of it.
  const community = useCommunityTeamDesk();
  // M4 (strict): a ward always names itself. A demonstration ward desk with no ward scope names the
  // ward it answers for; the shared server checks that claim against the desk's scope.
  const actingUnitId = (unitId: string | undefined) =>
    deskRole !== "ward"
      ? undefined
      : access.scope.kind === "ward"
        ? unitId && access.scope.unitIds.includes(unitId)
          ? unitId
          : access.scope.unitIds[0]
        : unitId;
  const s = useReferralMatchState({ referral, rejections, dispatch, now });
  const localBedFocus = useRef(false);
  // FE-66: which answer the coordinator ticked "Ward rang" on: a ward's id, or the decline step.
  const [wardRangOn, setWardRangOn] = useState<string>();
  const wardRangTick = (answer: string) =>
    deskRole === "coordinator" ? (
      <WardRangTick
        checked={wardRangOn === answer}
        onChange={(on) => setWardRangOn(on ? answer : undefined)}
        testId="ward-referral-match-ward-rang"
      />
    ) : null;
  // F-57 (A9-28): where focus goes once Decline opens its reasons ("reasons") or Back closes them ("open").
  const declineFocus = useRef<"reasons" | "open" | null>(null);
  // Fix plan item 16 (D-76): asking more wards about an open community referral.
  const askMore = useAskMoreWards({ referral, units, now, dispatch, rejections });
  const turnaroundState = useOptionalWardFlowSelect(
    "admissions",
    "patients",
    "movements",
    "bedReleases",
    "referrals",
    "plannedAdmissions",
  );
  // H7: the shared Ready, the figure Capacity prints and the pull gate refuses on.
  const ready = useSharedReadyLookup();
  const cldEnabled = useWardFeatureFlag("top25-criteria-led-discharge");
  const [turnaroundRejectionStart, setTurnaroundRejectionStart] = useState<number | null>(null);
  /* D-77: the ward whose Clinical override form is open. A new pick closes it. */
  const [overrideUnitId, setOverrideUnitId] = useState<string | undefined>(undefined);
  const [showAllUnsuitable, setShowAllUnsuitable] = useState(false);
  const turnaroundRejection =
    turnaroundRejectionStart !== null && rejections.length > turnaroundRejectionStart
      ? rejections
          .slice(turnaroundRejectionStart)
          .findLast(
            (rejection) =>
              (rejection.attempted === "FLAG_MOVEMENT_TURNAROUND_PRIORITY" ||
                rejection.attempted === "FLAG_REFERRAL_TURNAROUND_PRIORITY") &&
              (rejection.movementId === referral.id ||
                turnaroundState?.movements.some(
                  (movement) => movement.referralId === referral.id && movement.id === rejection.movementId,
                )),
          )
      : undefined;
  const {
    declineReason,
    setDeclineReason,
    edDeclineReason,
    setEdDeclineReason,
    communityDeclineReason,
    setCommunityDeclineReason,
    communityWithdrawReason,
    setCommunityWithdrawReason,
    edAcceptConfirmOpen,
    setEdAcceptConfirmOpen,
    edAcceptConfirmJustOpened,
    lastRejection,
    priorRejectionCountRef,
    setCheckToken,
    phonePick,
    setPhonePick,
    phoneDeclining,
    setPhoneDeclining,
    setReviewUnitId,
    wardArms,
    ward,
    gpSourceNotice,
    edAddressing,
    communityAddressing,
    wholeWithdrawControl: withdrawDetails,
  } = s;
  // Redesign (Josh, 30 Oct 2026): the pane's three show-more controls are one chevron row.
  const wholeWithdrawControl = <Disclosure>{withdrawDetails}</Disclosure>;
  if (s.senderSummary !== undefined) {
    return (
      <section className={styles.matchSummary} data-testid="ward-referral-sender-progress">
        <h3>{outcomeLabel(referral, s.senderSummary)}</h3>
        {s.presentation.kind !== "unavailable" && s.presentation.state === "accepted" ? (
          <p>{outcomeDetail(referral, units, s.senderSummary).outcome}</p>
        ) : null}
        <ReferralInformationNeedsPanel referral={referral} now={now} />
        {wholeWithdrawControl}
        {phone}
      </section>
    );
  }
  const rejectionLine = lastRejection ? (
    <p className={styles.rejection} data-testid="ward-referral-match-rejection" role="alert">
      {REJECTED_DECISION_LABELS[lastRejection.attempted as (typeof MATCH_VIEW_DECISION_EVENTS)[number]]} not recorded:{" "}
      {refusalReasonText(lastRejection.reason)}
    </p>
  ) : null;
  if (community && openArms(referral).length > 0) {
    const asked = communityReferralSide(referral, community) === "asked";
    return (
      <section className={styles.matchPanel} data-testid="ward-referral-match-waits-on">
        <p className={ph.ch}>{asked ? "Asked of us" : "Sent by us"}</p>
        <p className={styles.matchSummary}>
          <b>Waiting on {referralWaitsOn(referral, units)}.</b>{" "}
          {asked ? "Your team answers it on the team page." : "They answer it, not your team."}
        </p>
        {asked ? (
          <Link className={buttonClass({ variant: "pri", size: "md" })} href={community.teamHref}>
            Open team page
          </Link>
        ) : null}
        {rejectionLine}
        {wholeWithdrawControl}
        <FoldedHistory referral={referral} now={now} dispatch={dispatch} />
        {phone}
      </section>
    );
  }
  // Round 4 (Josh, 31 Oct 2026): the desktop panel uses the same ED review, so Decline and Accept
  // presentation are anchored at the bottom there too rather than sitting mid-pane.
  if (!ward && edAddressing?.state === "queued" && communityAddressing?.state !== "queued") {
    /* v10 phone, ED review: one scrolling sheet with Decline and Accept presentation pinned in the
       foot, as the ward sheet does. Decline opens the reasons as radio rows; Accept asks once. */
    const allowed = answers("ed");
    const review = (
      <DecidedBy allowed={allowed} who="the emergency department">
        {renderNotABedPhoneReview({
          s: allowed ? s : { ...s, wholeWithdrawControl: null },
          referral,
          patientInfo,
          phone,
          handleDecline,
          handleEdAccept,
          footSlot: allowed ? footSlot : undefined,
        })}
      </DecidedBy>
    );
    // PJ-22 (Q25): the desk that sent it cannot answer it, but can always take it back.
    return allowed ? (
      review
    ) : (
      <>
        {review}
        {wholeWithdrawControl}
      </>
    );
  }
  if (!ward) {
    const allowed = answers("ed") || answers("community");
    const panel = renderNotABedPanel({
      s: allowed ? s : { ...s, wholeWithdrawControl: null },
      referral,
      now,
      dispatch,
      patientInfo,
      phone,
      handleDecline,
      handleEdAccept,
      handleCommunityDecline,
      handleCommunityAccept,
    });
    return (
      <>
        <DecidedBy allowed={allowed} who="the receiving team">
          {panel}
        </DecidedBy>
        {allowed ? null : wholeWithdrawControl}
      </>
    );
  }
  // H7 (D-210 (Josh, 14 Nov 2026)): the fit checks read the shared Ready Capacity prints.
  const candidates = referralCandidates(referral, ward.destination, units, now, ready);
  const accepting = candidates.filter(candidateAccepts);
  const hasCohort = networkHasCohort(referral, units);
  /* Why nobody can take this patient, as three counts. `undefined` whenever somebody can. */
  const noBed = noBedBreakdown(candidates, now);
  /*
   * Phase 8, Task 4. The grouping is asked for ONCE and everything on this screen below reads that
   * one answer — the group headings, their two counts, each row's own band, and the
   * every-candidate-unrecorded sentence. A second lookup into the fixture for any of those is how
   * one screen ends up giving two answers about the same pair, which is the defect Phase 5 shipped.
   */
  const bandGroups = groupCandidatesByTravelBand(referral, candidates);
  const bandGroupCounts = bandGroups.map(travelBandGroupCounts);
  const groupedUnitCount = bandGroupCounts.reduce((total, counts) => total + counts.units, 0);
  const notRecordedIndex = bandGroups.findIndex((group) => group.band === "not_recorded");
  /* Derived from the grouping's OWN output, never from a second read of the travel-band table. */
  const everyCandidateUnrecorded =
    groupedUnitCount > 0 && notRecordedIndex >= 0 && bandGroupCounts[notRecordedIndex].units === groupedUnitCount;

  const tier1Candidates = candidates.filter(candidateAccepts);
  const linkedMovements = turnaroundState?.movements.filter((movement) => movement.referralId === referral.id) ?? [];
  const linkedMovement =
    linkedMovements.find((movement) => !movement.closure && movement.stage !== "arrived" && !movement.acceptedUnitId) ??
    linkedMovements[0];
  const turnaroundForUnit = (unitId: string) => {
    if (!turnaroundState) return { disabledReason: "Live referral and movement records are unavailable." };
    if (
      linkedMovements.filter(
        (movement) => !movement.closure && movement.stage !== "arrived" && !movement.acceptedUnitId,
      ).length > 1
    )
      return { disabledReason: "Multiple linked movements require coordinator review." };
    if (
      linkedMovement &&
      (linkedMovement.closure || linkedMovement.stage === "arrived" || linkedMovement.acceptedUnitId)
    )
      return { disabledReason: "Turnaround preference requires a waiting, unplaced movement." };
    const targetUnit = units.find((unit) => unit.id === unitId);
    const openRequest = linkedMovement
      ? movementHasOpenTurnaroundRequest(turnaroundState, linkedMovement, unitId)
      : referralHasOpenTurnaroundRequest(referral, unitId);
    if (!openRequest)
      return { disabledReason: "Turnaround preference requires an open request for this receiving unit." };
    if (linkedMovement) {
      if (targetUnit) {
        const movementVerdict = eligibility(linkedMovement, targetUnit, now);
        if (!turnaroundEligibilityAllows(movementVerdict, targetUnit)) {
          const blockedGate = movementVerdict.gates.find(
            (gate) =>
              !gate.pass &&
              gate.gate !== "allocatable_bed" &&
              gate.gate !== "capacity_freshness" &&
              !(gate.gate === "security" && unitHasLockedBeds(targetUnit)),
          );
          return {
            disabledReason:
              blockedGate?.detail ?? "The receiving unit's clinical and legal gates must allow this movement.",
          };
        }
      } else {
        return { disabledReason: "The receiving unit is unavailable." };
      }
    }
    const source = unitTurnaroundSource(turnaroundState, unitId, now, cldEnabled);
    if (!source)
      return { disabledReason: "No current CLD-ready admission or unblocked confirmed departure on this unit." };
    const preference = linkedMovement?.turnaroundPriority ?? (linkedMovement ? undefined : referral.turnaroundPriority);
    if (preference?.unitId === unitId && preference.source === source)
      return {
        disabledReason: "Turnaround preference already recorded for this unit.",
        recordedSource: source,
        source,
      };
    return { source };
  };
  const raise = wardRaise(dispatch, "coordinator", now);
  const handleFlagTurnaround = (unitId: string) => {
    const { disabledReason, source } = turnaroundForUnit(unitId);
    if (disabledReason || !source) return;
    setTurnaroundRejectionStart(rejections.length);
    if (linkedMovement) {
      raise("FLAG_MOVEMENT_TURNAROUND_PRIORITY", { movementId: linkedMovement.id, unitId, source });
    } else {
      raise("FLAG_REFERRAL_TURNAROUND_PRIORITY", { referralId: referral.id, unitId, source });
    }
  };
  /*
   * H8 and H9 (D-210 (Josh, 14 Nov 2026)): the groups come from the one shared classifier. A ward
   * whose only failing check is an old bed count has its own group and stays askable; a full locked
   * side, or a bay-mix check that only lacks Ready beds, is "no bed now", never "needs review".
   */
  const fitKindOf = (c: ReferralCandidate) => placementFit(c.verdict).kind;
  const tier2Candidates = candidates.filter((c) => !candidateAccepts(c) && fitKindOf(c) === "no_bed");
  const staleCandidates = candidates.filter((c) => !candidateAccepts(c) && fitKindOf(c) === "stale_count");
  const tier3Candidates = candidates.filter(
    (c) => !candidateAccepts(c) && !tier2Candidates.includes(c) && !staleCandidates.includes(c),
  );
  // R-BEDS-10 (Josh, 14 Nov 2026): the engine's own split. Display only; nobody becomes placeable.
  const unsuitableCandidates = tier3Candidates.filter((c) => fitKindOf(c) === "not_suitable");
  const reasonCandidates = tier3Candidates.filter((c) => fitKindOf(c) !== "not_suitable");

  /**
   * T12 (item 9, owner answer 9, 17 September 2026), the front door's own half of the same check
   * `shortlist-panel.tsx`'s own `needsGenderPlacement` already applies on the movement path. Read
   * straight off `referral.genderPlacements`, the reducer's own record — never a second,
   * screen-side copy of the rule — so this can never disagree with what `ACCEPT_REFERRAL` will
   * actually accept. `ward.destination.gender` is this referral's own ward-arm gender, never the
   * movement's — a referral is not yet a movement (see this file's own comment on `ward`, above).
   */
  const needsGenderPlacement = (unitId: string) =>
    // R7 (25 September 2026): any gender or recorded sex other than female or male, not only non-binary.
    genderReviewNeeded(ward.destination.gender, ward.destination.sex) &&
    !(referral.genderPlacements ?? []).some((record) => record.unitIds.includes(unitId));

  /**
   * ⚠️ `overrideReason` IS SENT ONLY WHEN A WARD ACTUALLY FAILED A GATE, AND THAT IS A RULE, NOT
   * AN ACCIDENT OF THE CALLERS.
   *
   * The eligible arm below calls this with one argument, so a clean acceptance can never carry a
   * reason. The reducer discards an override that overrode nothing anyway — but relying on it to
   * clean up after this screen would be the wrong shape: a record saying a clinical rule was bent,
   * on an acceptance where none was, is a false entry in the one place anyone would later go
   * looking for the real ones.
   *
   * T12 (item 9): the two gender-placement fields follow the identical discipline — sent only by
   * the gender-placement form below, when `needsGenderPlacement(unitId)` is true, never by the
   * plain "Accept at X" button.
   */
  function handleAccept(
    unitId: string,
    overrideReason?: OverrideReason,
    genderPlacementReason?: GenderPlacementReason,
    genderPlacementChecked?: true,
  ) {
    priorRejectionCountRef.current = rejections.length;
    // RR-13: the first yes closes an ED review still waiting, so the coordinator is told. Never said on a
    // ward's own desk, which does not see where else the person was referred (FD-23).
    const edReviewClosed =
      deskRole === "coordinator" &&
      referral.destinations.some((arm) => arm.destination.kind === "emergency_department" && isAwaitingAnswer(arm));
    const completion = dispatch({
      type: "ACCEPT_REFERRAL",
      role: deskRole,
      now,
      referralId: referral.id,
      destinationKind: "psychiatric_ward",
      unitId,
      actingUnitId: actingUnitId(unitId),
      overrideReason,
      genderPlacementReason,
      genderPlacementChecked,
      ...(deskRole === "coordinator" && wardRangOn === unitId ? { wardRang: true as const } : {}),
    });
    setCheckToken((token) => token + 1);
    onDecision?.(
      `Accepted at ${units.find((unit) => unit.id === unitId)?.name ?? "the ward"}${edReviewClosed ? ", ED review request closed" : ""}`,
      completion,
    );
  }

  /*
   * The optional local-bed step (spec D8-6). One control, on this screen, creating a record only
   * when it is taken — never a field on the intake form, because a form field is the one shape
   * guaranteed to read as owed. It is offered on EVERY referral, not only country ones: offering
   * it only on country referrals would assert that looking closer to home first is a country
   * practice, which is precisely the question nobody has answered.
   */
  function handleLocalBedSought() {
    priorRejectionCountRef.current = rejections.length;
    localBedFocus.current = true;
    dispatch({ type: "RECORD_LOCAL_BED_SOUGHT", role: "coordinator", now, referralId: referral.id });
    setCheckToken((token) => token + 1);
  }

  /**
   * Parameterised on `destinationKind` (ward audit 2026-09-16, fix 4) so the same control, the
   * same draft state and the same rejection banner serve both the ward shortlist's own decline
   * button below and the emergency-department decline control the `!ward` branch above now
   * renders — never a second, independently-typed copy of this dispatch that could drift from it.
   * Every caller names its own destinationKind rather than defaulting it, so the reducer is never
   * left to guess which destination replied.
   */
  function handleDecline(destinationKind: ReferralDestinationKind, reason: ReferralDeclineReason = declineReason!) {
    priorRejectionCountRef.current = rejections.length;
    // ⚠️ GUARDED HERE TOO, NOT ONLY ON THE BUTTON. `aria-disabled` keeps the control focusable on
    // purpose, so it can still be activated — and an unstated reason must never reach the record
    // by that route. Belt and braces, because the thing being prevented is a fabricated clinical
    // judgement rather than an inconvenience.
    if (reason === undefined) return;
    const completion = dispatch({
      type: "DECLINE_REFERRAL",
      role: deskRole,
      now,
      referralId: referral.id,
      destinationKind,
      unitId: destinationKind === "psychiatric_ward" ? ward?.destination.unitId : undefined,
      actingUnitId: actingUnitId(ward?.destination.unitId),
      reason,
      ...(deskRole === "coordinator" && destinationKind === "psychiatric_ward" && wardRangOn === "decline"
        ? { wardRang: true as const }
        : {}),
    });
    setCheckToken((token) => token + 1);
    // F-109 (A14-18): one destination said no, and the referral's other destinations may still be
    // waiting, so the toast names the destination that declined rather than the whole referral.
    const declined = destinationKind === "psychiatric_ward" ? ward : edAddressing;
    const where = declined
      ? destinationWords(declined.destination, units)
      : referralDestinationKindLabel(destinationKind);
    onDecision?.(`${where} declined`, completion);
  }

  /**
   * The community decline's own dispatch, kept separate from `handleDecline` above rather than
   * parameterised alongside it — `handleDecline` reads `declineReason` (`ReferralDeclineReason`),
   * and a community decline's reason is a `CommunityDeclineReason`, a genuinely different
   * vocabulary (O-16.6) with its own draft state (`communityDeclineReason`) for the reason that
   * state's own doc comment gives. Only ever called for a `community_team` destination, so
   * `destinationKind` is not a parameter here the way it is on `handleDecline`.
   */
  function handleCommunityDecline() {
    priorRejectionCountRef.current = rejections.length;
    // ⚠️ GUARDED HERE TOO, NOT ONLY ON THE BUTTON — same reasoning as `handleDecline` above.
    if (communityDeclineReason === undefined) return;
    const completion = dispatch({
      type: "DECLINE_REFERRAL",
      role: "coordinator",
      now,
      referralId: referral.id,
      destinationKind: "community_team",
      reason: communityDeclineReason,
    });
    setCheckToken((token) => token + 1);
    onDecision?.("Community referral declined", completion);
  }

  /**
   * RB5 (item 16, 2026-09-17) — "a community team may accept, for follow-up only", and the
   * missing half of this screen's own community control: `handleCommunityDecline` above existed,
   * `handleCommunityAccept` did not, because `EVENT_ROLE.ACCEPT_REFERRAL` did not yet permit
   * `community`. It now does.
   *
   * Dispatched as `role: "coordinator"`, the same as `handleCommunityDecline` and every other
   * decision this coordinator-facing shortlist screen makes on a destination's behalf (`CO-D2`) —
   * this is not the community team's own screen, and a community team acting for itself dispatches
   * as `role: "community"` from `community-screen.tsx` instead. No reason and no unit accompany a
   * community acceptance (`ward-flow-reducer.ts`'s `ACCEPT_REFERRAL` case never asks either of a
   * `community_team` destination), so there is no draft state to gate this button on, unlike the
   * decline control beside it.
   */
  function handleCommunityAccept() {
    priorRejectionCountRef.current = rejections.length;
    const completion = dispatch({
      type: "ACCEPT_REFERRAL",
      role: "coordinator",
      now,
      referralId: referral.id,
      destinationKind: "community_team",
    });
    setCheckToken((token) => token + 1);
    onDecision?.("Accepted for community follow-up", completion);
  }

  function handleEdAccept() {
    if (edAcceptConfirmJustOpened()) return;
    priorRejectionCountRef.current = rejections.length;
    const completion = dispatch({
      type: "ACCEPT_REFERRAL",
      role: deskRole,
      now,
      referralId: referral.id,
      destinationKind: "emergency_department",
    });
    setEdAcceptConfirmOpen(false);
    setCheckToken((token) => token + 1);
    onDecision?.("Accepted by the emergency department", completion);
  }

  /**
   * Owner ruling 11 (2026-09-17): the referrer may withdraw JUST a live community-team arm — this
   * screen's own `handleAccept`/`handleDecline` precedent for dispatching a referral-scoped act as
   * `role: "coordinator"` on the referrer's behalf, same as every other control here. Guarded here
   * too, not only by the button's `aria-disabled`, for the same belt-and-braces reason
   * `handleDecline` gives.
   */
  function handleCommunityWithdraw() {
    priorRejectionCountRef.current = rejections.length;
    if (communityWithdrawReason === undefined) return;
    dispatch({
      type: "RECORD_REFERRER_WITHDRAWAL",
      role: "coordinator",
      now,
      referralId: referral.id,
      destinationKind: "community_team",
      reason: communityWithdrawReason,
    });
    setCheckToken((token) => token + 1);
  }

  // NEW-30: a sending community team's copy holds no reason or ward name, so it says they are withheld.
  const senderCopy = isCommunitySenderCopy(referral);
  const armStateWords = (arm: (typeof wardArms)[number]) =>
    senderCopy && arm.state === "declined" && !arm.declineReason
      ? `Declined. ${REASON_NOT_SHOWN}.`
      : referralAddressingStateLabel(arm);

  // This panel answers "what happened to the WARD ask", not "what happened to the referral" —
  // the ward declining leaves the other destinations live (FD-24), so the referral itself may
  // still be queued while this screen has nothing left to offer.
  if (ward.state !== "queued") {
    const acceptedUnit = units.find((unit) => unit.id === ward.acceptedUnitId);
    /*
     * Owner ruling 11 (2026-09-17): the one case this event's own doc comment names — a ward
     * already decided (this branch's whole reason for existing) while a community-team arm the
     * same referral also carries is still live. `RECEIVE_REFERRAL` refuses two destinations of the
     * same kind, so `.find` is exact, the same discipline the `!ward` branch's own community lookup
     * above already holds to.
     */
    const communityAddressing = referral.destinations.find(
      (candidate) => candidate.destination.kind === "community_team",
    );
    const communityArmLive = communityAddressing?.state === "queued" && communityAddressing.withdrawnAt === undefined;
    return (
      <section className={styles.matchPanel} data-testid="ward-referral-match-panel">
        <Disclosure>
          <ReferralIntakeSummary intake={referral.intake} />
        </Disclosure>
        <ReferralAlternativesFacts list={referral.alternativesConsidered} />
        {wardArms.length > 1 && !senderCopy && (
          <label className={styles.fieldLabel}>
            Review recipient ward
            <Select
              boxClassName={rs.reasonSelect}
              value={ward?.destination.unitId ?? ""}
              onChange={(event) => setReviewUnitId(event.target.value)}
            >
              {wardArms.map(
                (arm) =>
                  arm.destination.kind === "psychiatric_ward" && (
                    <option key={arm.destination.unitId} value={arm.destination.unitId}>
                      {units.find((unit) => unit.id === arm.destination.unitId)?.name ?? arm.destination.unitId} ·{" "}
                      {armStateWords(arm).replace(/\.$/u, "")}
                    </option>
                  ),
              )}
            </Select>
          </label>
        )}
        {/*
         * ⚠️ **THE HEADING CARRIES NO STATE WORD, AND THAT IS DELIBERATE.** It used to render
         * `{referral.id} — {ward.state}`, which put the RAW UNION MEMBER on screen, lowercase and
         * unmapped: a clinician read "RF-006 — cancelled" in an `<h2>`. `.matchHeading` applies no
         * `text-transform`, so that was the literal token. It was a FOURTH spelling of the state
         * word and the only one bypassing `referralAddressingStateLabel`, whose entire purpose is
         * to be the one home — and `cancelled` is the one state whose whole point is that nobody
         * decided it, so a bare token is the worst possible place to lose the sentence.
         * The paragraph below carries the proper wording, from the one home. Do not reintroduce a
         * short state word here: a second, shorter spelling is how the first one got in.
         */}
        {/* Round 5 (Josh, 31 Oct 2026): the panel header already names the person, so the
            heading is for screen readers only and the outcome reads as one card. */}
        <h2 className="sr-only">
          {patientInfo ? `${formatUmrn(patientInfo.umrn)} ${patientInfo.displayName}` : "This referral"}
        </h2>
        <div className={tabs.outcome} data-tone={ward.state === "accepted" ? "success" : "closed"}>
          <span className={tabs.outcomeIcon} aria-hidden="true">
            {ward.state === "accepted" ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
          </span>
          <div className={tabs.outcomeText}>
            <b data-testid="ward-referral-match-decided">
              {" "}
              {ward.state === "accepted"
                ? acceptedUnit
                  ? `Accepted at ${acceptedUnit.name}.`
                  : // The board's own spelling of this identical gap (`outcomeDetail`, "Unit not
                    // recorded") rather than a second one. The previous text — `Accepted, but no
                    // synthetic unit matches "<id>"` — was developer prose on a clinical screen: it
                    // named an internal id and the word "synthetic" to somebody deciding about a bed.
                    senderCopy
                    ? "Accepted. Ward not shown to community teams."
                    : "Accepted — unit not recorded."
                : armStateWords(ward)}
            </b>
            {ward.decidedAt !== undefined ? (
              <span>{withWardRang(`Recorded ${formatInstantWithDay(ward.decidedAt, now)}`, ward.wardRang)}</span>
            ) : null}
          </div>
        </div>
        {/* Every ward declining leaves a community referral open, so the coordinator can still ask more (D-76). */}
        <AskMoreWardsCard ask={askMore} />
        {askMore.open ? (
          <div className={ph.foot}>
            <AskMoreWardsFoot ask={askMore} />
          </div>
        ) : null}
        {renderEdControls()}
        {communityArmLive ? (
          <div className={styles.declineControls} data-testid="ward-referral-match-withdraw-controls-community_team">
            <label className={styles.fieldLegend} htmlFor="ward-referral-match-withdraw-reason-community_team">
              Withdraw reason (community team)
            </label>
            <Select
              id="ward-referral-match-withdraw-reason-community_team"
              data-testid="ward-referral-match-withdraw-reason-community_team"
              boxClassName={rs.reasonSelect}
              value={communityWithdrawReason ?? ""}
              onChange={(event) => {
                const chosen = event.target.value;
                setCommunityWithdrawReason(
                  WARD_REQUEST_WITHDRAWAL_REASONS.includes(chosen as WardRequestWithdrawalReason)
                    ? (chosen as WardRequestWithdrawalReason)
                    : undefined,
                );
              }}
            >
              <option value="">Choose a reason…</option>
              {WARD_REQUEST_WITHDRAWAL_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {wardRequestWithdrawalReasonLabels[reason]}
                </option>
              ))}
            </Select>
            <button
              type="button"
              className={styles.declineButton}
              data-testid="ward-referral-match-withdraw-community_team"
              aria-disabled={communityWithdrawReason === undefined ? "true" : undefined}
              aria-describedby={
                communityWithdrawReason === undefined
                  ? "ward-referral-match-withdraw-blocked-community_team"
                  : undefined
              }
              title={
                communityWithdrawReason === undefined
                  ? "Choose a reason before withdrawing the community team's part of this referral."
                  : undefined
              }
              onClick={communityWithdrawReason === undefined ? ignoreUnavailableActivation : handleCommunityWithdraw}
            >
              Withdraw referral to community team
            </button>
            {communityWithdrawReason === undefined ? (
              <span id="ward-referral-match-withdraw-blocked-community_team" className="sr-only">
                Choose a reason before withdrawing the community team&apos;s part of this referral.
              </span>
            ) : null}
          </div>
        ) : null}
        {wholeWithdrawControl}
        {rejectionLine}
        <FoldedHistory referral={referral} now={now} dispatch={dispatch} />
        {phone}
      </section>
    );
  }

  const communityControls =
    communityAddressing && communityAddressing.state === "queued" && communityAddressing.withdrawnAt === undefined ? (
      <>
        <div className={styles.matchRowTop} data-testid="ward-referral-match-accept-controls-community_team">
          <Button
            variant="pri"
            size="md"
            data-placement-action
            type="button"
            data-testid="ward-referral-match-accept-community_team"
            onClick={handleCommunityAccept}
          >
            Accept
          </Button>
        </div>
        <div className={styles.declineControls} data-testid="ward-referral-match-decline-controls-community_team">
          <label className={styles.fieldLegend} htmlFor="ward-referral-match-decline-reason-community_team">
            Decline reason (community team)
          </label>
          <Select
            id="ward-referral-match-decline-reason-community_team"
            data-testid="ward-referral-match-decline-reason-community_team"
            boxClassName={rs.reasonSelect}
            value={communityDeclineReason ?? ""}
            onChange={(event) => {
              const chosen = event.target.value;
              setCommunityDeclineReason(
                COMMUNITY_DECLINE_REASONS.includes(chosen as CommunityDeclineReason)
                  ? (chosen as CommunityDeclineReason)
                  : undefined,
              );
            }}
          >
            <option value="">Choose a reason…</option>
            {COMMUNITY_DECLINE_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {COMMUNITY_DECLINE_REASON_LABELS[reason]}
              </option>
            ))}
          </Select>
          <Button
            variant="pri"
            size="md"
            data-placement-action="decline"
            disabledReason={communityDeclineReason === undefined ? DECLINE_REASON_UNCHOSEN_COMMUNITY : undefined}
            reasonDisplay="tooltip"
            type="button"
            data-testid="ward-referral-match-decline-community_team"
            onClick={communityDeclineReason === undefined ? ignoreUnavailableActivation : handleCommunityDecline}
          >
            Decline referral
          </Button>
        </div>
      </>
    ) : null;

  function renderEdControls() {
    return edAddressing && edAddressing.state === "queued" && edAddressing.withdrawnAt === undefined ? (
      <>
        <div
          className={styles.matchRowTop}
          data-confirming={edAcceptConfirmOpen ? "true" : undefined}
          data-testid="ward-referral-match-accept-controls-emergency_department"
        >
          {!edAcceptConfirmOpen ? (
            <Button
              variant="pri"
              size="md"
              data-placement-action
              type="button"
              data-testid="ward-referral-match-accept-emergency_department"
              onClick={() => setEdAcceptConfirmOpen(true)}
            >
              <Check size={15} strokeWidth={1.75} aria-hidden="true" />
              {/* Item 16 (30 Nov 2026 rulings, psychology P3), words only: both steps name the ED
                  review, so they never read as the ward bed's Accept in the foot. */}
              <span>Accept ED review</span>
            </Button>
          ) : (
            <div className={styles.confirmActionRow}>
              <button
                type="button"
                className={styles.cancelBtn}
                data-testid="ward-referral-match-cancel-accept-emergency_department"
                onClick={() => setEdAcceptConfirmOpen(false)}
              >
                Cancel
              </button>
              <Button
                variant="pri"
                size="md"
                data-placement-action
                type="button"
                data-testid="ward-referral-match-confirm-accept-emergency_department"
                onClick={handleEdAccept}
              >
                Confirm: accept ED review
              </Button>
            </div>
          )}
        </div>
        <div className={styles.declineControls} data-testid="ward-referral-match-decline-controls-emergency_department">
          <label className={styles.fieldLegend} htmlFor="ward-referral-match-decline-reason-emergency_department">
            Decline reason (emergency department)
          </label>
          <div className={styles.selectWithActionRow}>
            <Select
              id="ward-referral-match-decline-reason-emergency_department"
              data-testid="ward-referral-match-decline-reason-emergency_department"
              boxClassName={rs.reasonSelect}
              value={edDeclineReason ?? ""}
              onChange={(event) => {
                const chosen = event.target.value;
                setEdDeclineReason(
                  ED_DECLINE_REASONS.includes(chosen as ReferralDeclineReason)
                    ? (chosen as ReferralDeclineReason)
                    : undefined,
                );
              }}
            >
              <option value="">Choose a reason…</option>
              {ED_DECLINE_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {DECLINE_REASON_LABELS[reason] ?? reason}
                </option>
              ))}
            </Select>
            <Button
              variant="pri"
              size="md"
              data-placement-action="decline"
              disabledReason={edDeclineReason === undefined ? DECLINE_REASON_UNCHOSEN_ED : undefined}
              reasonDisplay="tooltip"
              type="button"
              data-testid="ward-referral-match-decline-emergency_department"
              onClick={
                edDeclineReason === undefined
                  ? ignoreUnavailableActivation
                  : () => handleDecline("emergency_department", edDeclineReason)
              }
            >
              Decline referral
            </Button>
          </div>
        </div>
      </>
    ) : null;
  }

  const edControls = renderEdControls();

  /*
   * The decision reads as ONE list on every width (D-77, change 3, Josh 21 Oct 2026): three groups
   * in the network's fixed order, one radio per ward, and Decline and Accept pinned at the bottom.
   * Desktop used to add tier blocks, a second travel-band list of the same units and an Accept on
   * every row; it now uses the phone's own list. Nothing is ranked or pre-selected (D-71). Every
   * dispatch below is one of this view's own handlers above.
   */
  const home = homeCatchment(referral.homeRegion, referral);
  const bandOf = new Map<string, string>();
  bandGroups.forEach((group) =>
    group.candidates.forEach((candidate) => bandOf.set(candidate.unit.id, travelBandGroupLabel(group.band))),
  );
  // Audit 1, Josh 20 Oct (CS-03, WP-05): no ward starts picked. Accept waits for the coordinator's tap.
  const pick = phonePick === undefined ? undefined : candidates.find((c) => c.unit.id === phonePick);
  const acceptUnavailable = candidates.length === 0 ? "No unit to accept at in this network." : "Choose a ward first.";
  // D-328 (Josh, 1 Dec 2026): a ward the person fits with no bed now accepts plainly, waiting for a bed.
  const pickAccepts = pick !== undefined && (candidateAccepts(pick) || acceptsWaitingForBed(pick.verdict));
  const pickPlain = pick !== undefined && pickAccepts && !needsGenderPlacement(pick.unit.id);
  /* Audit 2 E-07: says when this ward's Ready beds are all promised to earlier yeses. Refuses nothing. */
  const pickPromised =
    pick !== undefined && turnaroundState
      ? readyBedsAllPromised(
          {
            movements: turnaroundState.movements,
            acceptedReferralIds: acceptedReferralIdsAt(turnaroundState.referrals, pick.unit.id),
          },
          pick.unit,
          { referralId: referral.id },
          readyPartition(
            pick.unit,
            turnaroundState.admissions,
            turnaroundState.bedReleases,
            [...turnaroundState.movements, ...turnaroundState.referrals],
            { referralId: referral.id },
          ),
        )
      : undefined;
  /* A ward that fits, or fails only its gender designation, and still needs the gender placement
     check accepts through that one form (the same test `MatchRow` applies). */
  const pickGenderForm =
    pick !== undefined &&
    needsGenderPlacement(pick.unit.id) &&
    (pickAccepts ||
      (pick.verdict.gates.some((gate) => gate.gate === "gender_designation" && !gate.pass) &&
        pick.verdict.gates.filter((gate) => !gate.pass).length === 1));
  /* D-77: a ward that does not fit is accepted only through Clinical override, behind the one button. */
  const pickNeedsOverride = pick !== undefined && !pickAccepts && !pickGenderForm;
  /* M14(a) (D-210 (Josh, 14 Nov 2026)): Clinical override is offered only when every failing check is
     one a recorded reason can answer, the engine's own rule (`SUITABILITY_GATES`). */
  const pickOverrideRefused = pickNeedsOverride && !placementFit(pick.verdict).overridable;
  // NEW-37 (D-30): a ward is not offered an accept that is always refused; it is told who decides.
  const acceptUnitId = pick?.unit.id ?? ward?.destination.unitId;
  const coordinatorDecides =
    acceptUnitId !== undefined && deskRole === "ward" && wardTransferNeedsCoordinator(referral, acceptUnitId, units);
  const overrideOpen = pickNeedsOverride && overrideUnitId === pick.unit.id;
  // A ward with an old count is offered turnaround as before H8 split it out of "no bed now".
  const pickTurnaround =
    pick && (tier2Candidates.includes(pick) || staleCandidates.includes(pick))
      ? turnaroundForUnit(pick.unit.id)
      : undefined;
  // P16: the flag is one of the rare actions folded into "Review and corrections".
  const flagShown = answers("ward") && pick !== undefined && pickTurnaround !== undefined;
  // R-BEDS-9 (AK-P-10): every fitting ward, never a shortlist, in the network's fixed order.
  const fitsShown = tier1Candidates;

  const candRow = (c: ReferralCandidate, kind: "yes" | "nobed" | "stale" | "review") => {
    // The shared classifier's deciding check names the constraint (H8, H9).
    const fitNow = placementFit(c.verdict);
    const decided = fitNow.gate;
    const label =
      kind === "yes"
        ? "Fits"
        : kind === "nobed"
          ? decided?.gate === "locked_bed_free"
            ? "No locked bed free now"
            : "No bed now"
          : kind === "stale"
            ? "Count not current"
            : decided
              ? GATE_LABELS[decided.gate]
              : "Review";
    const tone = kind === "yes" ? "success" : kind === "nobed" || kind === "stale" ? "warning" : "neutral";
    const checked = pick?.unit.id === c.unit.id;
    const recordable = kind === "review" && fitNow.kind !== "not_suitable" && fitNow.overridable;
    return (
      <button
        key={c.unit.id}
        type="button"
        role="radio"
        aria-checked={checked}
        className={ph.cand}
        data-kind={kind}
        data-testid={`ward-referral-match-phone-cand-${c.unit.id}`}
        onClick={() => {
          setPhonePick(c.unit.id);
          // P17: choosing a ward that needs a reason opens its reason form at once.
          if (recordable) setOverrideUnitId(c.unit.id);
        }}
      >
        <span className={checked ? `${ph.rad} ${ph.radOn}` : ph.rad} aria-hidden="true" />
        <span className={ph.who}>
          <span className={ph.nm}>
            {c.unit.name}
            {wardIsLocal(c.unit.siteCode, home) ? (
              <>
                {" "}
                <Badge size="sm">Local</Badge>
              </>
            ) : null}
          </span>
          <span className={ph.sub}>
            {/* When no ward has a travel time, "Travel time not recorded" is said once above the list instead. */}
            {everyCandidateUnrecorded ? "" : `${bandOf.get(c.unit.id) ?? NOT_RECORDED_LABEL} · `}
            {kind === "stale"
              ? staleCountWords(c.unit, now)
              : fitNow.kind === "not_suitable"
                ? // REG-242: the same check the label names, never another that also fails.
                  (decided?.detail ?? candidateReason(c.verdict))
                : `${readyBedsFor(c.unit, ready)} ready`}
            {/* Q27d (clinical sitting 26 Dec 2026): the same "Locked" label as the patient page. */}
            {readsLocked(
              {
                security: ward?.destination.secureBedNeeded ? "Secure" : "Open",
                legalStatus: referral.intake?.legalStatus,
              },
              c.unit,
            )
              ? ` · ${LOCKED_WARD_LABEL}`
              : ""}
          </span>
          <WardIntakeNote unit={c.unit} now={now} className={ph.sub} />
        </span>
        <span className={ph.lab}>
          <StatusGlyph tone={tone} size={9} />
          {label}
          {/* P17 (D-373): a ward that needs a recorded reason says how to give one: choose it. */}
          {recordable ? (
            <span className={ph.recordReason} data-testid={`ward-referral-match-record-reason-${c.unit.id}`}>
              Record reason
            </span>
          ) : null}
        </span>
      </button>
    );
  };

  // REG-26, Q27c (clinical sitting 26 Dec 2026): the approved under 18 notice, before the choice.
  const under18Notice =
    pick && referral.ageBand === "Youth" && pick.unit.cohort !== "Youth" ? (
      <p className={ph.note} data-testid="ward-referral-match-under-18">
        {UNDER_18_ADULT_WARD_NOTICE}
      </p>
    ) : null;
  const pickForm =
    pick && !coordinatorDecides && (pickGenderForm || overrideOpen) ? (
      <ul className={ph.pickForm}>
        <MatchRow
          key={pick.unit.id}
          candidate={pick}
          bandText={bandOf.get(pick.unit.id) ?? NOT_RECORDED_LABEL}
          onAccept={handleAccept}
          needsGenderPlacement={needsGenderPlacement(pick.unit.id)}
          now={now}
        />
      </ul>
    ) : null;

  const group = (
    title: string,
    list: ReferralCandidate[],
    kind: "yes" | "nobed" | "stale" | "review",
    /** REG-242: a long run opens on this many, then Show all N. A picked ward always stays in view. */
    firstRows = Number.POSITIVE_INFINITY,
  ) => {
    const rows = showAllUnsuitable ? list : list.filter((c, index) => index < firstRows || c === pick);
    return list.length > 0 ? (
      <>
        <p className={ph.ch}>
          {title} <span className={ph.k}>{list.length}</span>
        </p>
        <RadioGroup className={ph.cands} aria-label={title}>
          {(kind === "yes" ? fitsShown : rows).map((c) => (
            <Fragment key={c.unit.id}>
              {candRow(c, kind)}
              {/* The reason form sits under the ward it is for, as in Home's placement sheet. */}
              {c === pick ? under18Notice : null}
              {c === pick ? pickForm : null}
            </Fragment>
          ))}
        </RadioGroup>
        {list.length > firstRows ? (
          <ShowMoreRow onClick={() => setShowAllUnsuitable((all) => !all)} expanded={showAllUnsuitable}>
            {showAllUnsuitable ? "Show fewer" : `Show all ${list.length}`}
          </ShowMoreRow>
        ) : null}
      </>
    ) : null;
  };

  /* The one button on a pick that needs a reason opens the form `MatchRow` owns and moves focus to it. */
  const revealPickForm = () => {
    if (!pick) return;
    if (pickNeedsOverride) setOverrideUnitId(pick.unit.id);
    requestAnimationFrame(() => {
      const field =
        document.getElementById(`ward-referral-match-gender-placement-reason-${pick.unit.id}`) ??
        document.getElementById(`ward-referral-match-override-reason-${pick.unit.id}`);
      field?.scrollIntoView?.({ block: "center" });
      field?.focus();
    });
  };

  // Desk and phone both choose which asked ward to answer for, since Ask more wards (D-76) can leave several waiting.
  const recipientSelect =
    wardArms.length > 1 && !senderCopy ? (
      <label className={styles.fieldLabel}>
        Review recipient ward
        <Select
          boxClassName={rs.reasonSelect}
          value={ward?.destination.unitId ?? ""}
          onChange={(event) => setReviewUnitId(event.target.value)}
        >
          {wardArms.map(
            (arm) =>
              arm.destination.kind === "psychiatric_ward" && (
                <option key={arm.destination.unitId} value={arm.destination.unitId}>
                  {units.find((unit) => unit.id === arm.destination.unitId)?.name ?? arm.destination.unitId} ·{" "}
                  {armStateWords(arm).replace(/\.$/u, "")}
                </option>
              ),
          )}
        </Select>
      </label>
    ) : null;

  return (
    <section
      className={`${styles.matchPanel} ${ph.sheet}`}
      data-testid="ward-referral-match-panel"
      data-phone={phone !== undefined ? "true" : undefined}
    >
      {phone === undefined ? (
        <>
          <Disclosure>
            <ReferralIntakeSummary intake={referral.intake} />
          </Disclosure>
          <ReferralAlternativesFacts list={referral.alternativesConsidered} />
          {recipientSelect}
          {!hideDossierHeader ? (
            <div className={styles.matchDossierHeader}>
              <div className={styles.matchDossierTop}>
                <div className={styles.matchIdCluster}>
                  <h2 className={styles.matchHeading}>
                    {patientInfo ? (
                      <>
                        <span className={styles.matchHeadingUmrn}>{formatUmrn(patientInfo.umrn)}</span>
                        <span className={styles.matchHeadingName}>{patientInfo.displayName}</span>
                      </>
                    ) : (
                      "This referral"
                    )}
                  </h2>
                  <div className={styles.matchTierRow}>
                    <span
                      className={styles.priorityBadge}
                      data-priority={getReferralPriority(referral, now, rules)}
                      data-testid="ward-referral-match-priority"
                    >
                      <PriorityGlyph priority={getReferralPriority(referral, now, rules)} />
                      <span className={styles.priorityText}>
                        {referralPriorityLabel(getReferralPriority(referral, now, rules))}
                      </span>
                    </span>
                    <p className={styles.matchTier} data-testid="ward-referral-match-tier" data-tier={referral.urgency}>
                      {urgencyTierLabel(referral.urgency)}
                    </p>
                  </div>
                </div>
                <p className={styles.waitBadge} data-testid="ward-referral-match-wait">
                  {referralWaitLine(referral, now)}
                </p>
              </div>

              <div className={styles.matchDemographicsStrip}>
                <p className={styles.matchSummary} data-testid="ward-referral-match-summary">
                  {referralPersonFacts(referral).join(" · ")}
                </p>
                <p className={styles.matchSummary} data-testid="ward-referral-match-suburb">
                  {referral.suburb.kind === "named"
                    ? `From ${referral.suburb.name}`
                    : referralSuburbLabel(referral.suburb)}
                </p>
              </div>

              {gpSourceNotice}
            </div>
          ) : (
            <div className={styles.matchCompactNoticeWrap}>
              <div className="sr-only">
                <span>{patientInfo ? formatUmrn(patientInfo.umrn) : "This referral"}</span>
                <span data-testid="ward-referral-match-tier" data-tier={referral.urgency}>
                  {urgencyTierLabel(referral.urgency)}
                </span>
                <span data-testid="ward-referral-match-wait">{referralWaitLine(referral, now)}</span>
                <span data-testid="ward-referral-match-summary">{referralPersonFacts(referral).join(" · ")}</span>
                <span data-testid="ward-referral-match-suburb">
                  {referral.suburb.kind === "named"
                    ? `From ${referral.suburb.name}`
                    : referralSuburbLabel(referral.suburb)}
                </span>
              </div>
              {gpSourceNotice}
            </div>
          )}
        </>
      ) : (
        <div className="sr-only">
          <span>{patientInfo ? formatUmrn(patientInfo.umrn) : "This referral"}</span>
          <span data-testid="ward-referral-match-tier" data-tier={referral.urgency}>
            {urgencyTierLabel(referral.urgency)}
          </span>
        </div>
      )}
      {/* I3: never "right now" beside a structural gap, where no bed could ever change it. */}
      {hasCohort ? (
        <span className="sr-only" data-testid="ward-referral-match-accepting-count">
          {accepting.length} of {candidates.length} wards fit this referral and have a bed ready now.
        </span>
      ) : null}
      {lastRejection ? (
        <p className={styles.rejection} data-testid="ward-referral-match-rejection" role="alert">
          {REJECTED_DECISION_LABELS[lastRejection.attempted as (typeof MATCH_VIEW_DECISION_EVENTS)[number]]} not
          recorded: {refusalReasonText(lastRejection.reason)}
        </p>
      ) : null}

      {turnaroundRejection ? (
        <p role="alert" className={styles.unitNoticeMuted} data-testid="ward-turnaround-rejection">
          Turnaround preference not recorded: {refusalReasonText(turnaroundRejection.reason)}
        </p>
      ) : null}
      {phoneDeclining ? (
        <>
          <p className={ph.ch}>Why decline?</p>
          <RadioGroup className={ph.cands} aria-label="Why decline?">
            {REFERRAL_DECLINE_REASONS.map((reason, index) => (
              <button
                key={reason}
                type="button"
                role="radio"
                aria-checked={declineReason === reason}
                className={ph.cand}
                data-testid={`ward-referral-match-phone-decline-${reason}`}
                onClick={() => setDeclineReason(reason)}
                // F-57 (A9-28): Decline puts focus on the reason (the chosen one, else the first), not
                // on Back nine Tab presses away.
                ref={(node) => {
                  if (!node || declineFocus.current !== "reasons") return;
                  if (declineReason === undefined ? index !== 0 : declineReason !== reason) return;
                  declineFocus.current = null;
                  node.focus();
                }}
              >
                <span className={declineReason === reason ? `${ph.rad} ${ph.radOn}` : ph.rad} aria-hidden="true" />
                <span className={ph.nm}>{DECLINE_REASON_LABELS[reason] ?? reason}</span>
              </button>
            ))}
          </RadioGroup>
          {wardRangTick("decline")}
          <p className={ph.matchHint} id="ward-referral-match-decline-blocked">
            {declineReason === undefined ? "Choose a reason to decline." : "Decline records this reason."}
          </p>
        </>
      ) : (
        <>
          {phone !== undefined ? (
            <>
              <ReferralAlternativesFacts list={referral.alternativesConsidered} />
              {gpSourceNotice}
              {recipientSelect}
            </>
          ) : null}
          {!hasCohort ? (
            <p className={styles.structuralGap} role="alert" data-testid="ward-referral-match-structural-gap">
              <StatusGlyph tone="warning" size={9} />
              <span>No {referral.ageBand.toLowerCase()} unit exists in this network.</span>
            </p>
          ) : noBed ? (
            <p className={ph.matchHint} role="alert" data-testid="ward-referral-match-no-bed">
              {/* D-328 (Josh, 1 Dec 2026): wards run near full, so a ward with no bed now that the
                  person fits is a yes waiting for a bed, not a dead end. */}
              {tier2Candidates.some((candidate) => acceptsWaitingForBed(candidate.verdict))
                ? "No ward has a ready bed right now. A ward that fits can still accept and wait for a bed."
                : phone !== undefined
                  ? "No ward that fits has a bed ready now."
                  : !aFreeBedCouldChangeThis(noBed)
                    ? `No unit in this network can take this patient. All ${noBed.total} are ruled out for clinical, legal or cohort reasons, not for want of a bed.`
                    : noBed.notSuitable === 0
                      ? `No ward that fits has a bed ready now. ${noBed.noBedFree > 0 ? `${noBed.noBedFree} of ${noBed.total} have no free bed` : `${noBed.total} of ${noBed.total} ${staleCountClause(noBed.staleSinceMinutes)}`}${noBed.noBedFree > 0 && noBed.capacityUnknown > 0 ? ` and ${noBed.capacityUnknown} ${staleCountClause(noBed.staleSinceMinutes)}` : ""}, so this may change.`
                      : `No ward that fits has a bed ready now. ${noBed.notSuitable} of ${noBed.total} are ruled out for reasons a free bed alone will not change. The remaining ${noBed.total - noBed.notSuitable} turn on a bed.`}
            </p>
          ) : null}
          {phone === undefined && everyCandidateUnrecorded ? (
            <p className={ph.matchHint} data-testid="ward-referral-match-all-not-recorded">
              <strong>{NOT_RECORDED_LABEL}.</strong> This prototype holds no travel time between this person&apos;s home
              region and these sites.
            </p>
          ) : null}
          <DecidedBy allowed={answers("ward")} who="the receiving ward">
            {/* Spec D8-6: absence renders as nothing at all. Only the offer, or the record once taken.
                R3 (Josh, 3 Nov 2026): it sits at the top of the options, beside the ward list it answers,
                as one small control; once recorded it becomes a quiet line with its time. */}
            <div className={notes.localBed} data-testid="ward-referral-match-local-bed">
              {referral.localBedSought ? (
                <p
                  className={notes.localBedRecord}
                  data-testid="ward-referral-match-local-bed-sought-record"
                  // Stress test (3 Nov 2026): the button goes away, so focus lands on the line that replaced it.
                  tabIndex={-1}
                  ref={(node) => {
                    if (node && localBedFocus.current) {
                      localBedFocus.current = false;
                      node.focus();
                    }
                  }}
                >
                  Local bed sought, none suitable · {formatInstant(referral.localBedSought.at)}
                </p>
              ) : (
                <Button
                  variant="sec"
                  size="sm"
                  data-testid="ward-referral-match-local-bed-sought"
                  onClick={handleLocalBedSought}
                >
                  {/* 16 Nov walk: an action, so it is not read as the answer when wards fit. */}
                  Record: no local bed suits
                </Button>
              )}
            </div>
            {phone !== undefined && everyCandidateUnrecorded ? (
              <p className={ph.matchHint}>
                <strong>{NOT_RECORDED_LABEL}.</strong>
              </p>
            ) : null}
            {/* Psychology audit P18 (group B, 30 Nov 2026 mock-up): with every ward reading "Fits", the
                line that says the order means nothing sits where the eye is, above the first group,
                not at the panel's foot. No sort is offered (D-110: neutral order, no best match). */}
            {tier1Candidates.length +
              tier2Candidates.length +
              staleCandidates.length +
              reasonCandidates.length +
              unsuitableCandidates.length >
            0 ? (
              <p className={ph.matchHint} data-testid="ward-referral-match-order">
                Wards are in fixed network order in each group, not ranked.
              </p>
            ) : null}
            {group("Fits, bed ready", tier1Candidates, "yes")}
            {group("Fits, no bed now", tier2Candidates, "nobed")}
            {group("Fits, bed count old", staleCandidates, "stale")}
            {group("Does not fit: ask only with a reason", reasonCandidates, "review")}
            {group("Not suitable", unsuitableCandidates, "review", UNSUITABLE_FIRST_ROWS)}
            <AskMoreWardsCard ask={askMore} />
            {pick && !pickOverrideRefused ? wardRangTick(pick.unit.id) : null}
            {pickPromised && pick ? (
              <p className={ph.note} role="status" data-testid="ward-referral-match-ready-promised">
                {readyBedsPromisedSentence(pick.unit.name, pickPromised)}
              </p>
            ) : null}
            {/* Q2 (D-330): said beside the accept, never a block. */}
            {sexNotRecordedOnly(ward.destination.gender, ward.destination.sex) ? (
              <p className={ph.note} data-testid="ward-referral-match-sex-not-recorded">
                Sex not recorded. Add it to the patient&apos;s details when known.
              </p>
            ) : null}
            {/* R2 (Josh, 3 Nov 2026): one quiet line. The reasons open on a tap, so the safeguard words
                stay on the panel where the decision is taken without filling it. */}
            <details className={notes.governance} data-testid="ward-referral-match-governance">
              <summary>
                <Info size={14} aria-hidden="true" />
                <strong>Not approved for clinical use.</strong> Why?
              </summary>
              <p>This view places nobody: a coordinator decides each placement, one at a time.</p>
            </details>
            {/* The invented-travel-times sentence stays visible wherever a band is shown, never folded. */}
            <p className={notes.travelNote} data-testid="ward-referral-match-synthetic-notice">
              {SYNTHETIC_TRAVEL_TIMES_NOTICE}
            </p>
            {phone}
          </DecidedBy>
          <DecidedBy allowed={answers("community")} who="the community team">
            {communityControls}
          </DecidedBy>
          <DecidedBy allowed={answers("ed")} who="the emergency department">
            {edControls}
          </DecidedBy>
          <ReviewAndCorrections count={(flagShown ? 1 : 0) + (withdrawDetails ? 1 : 0)}>
            {flagShown && pick && pickTurnaround ? (
              <div className={styles.unitActionStatusWrap}>
                <Button
                  variant="sec"
                  size="md"
                  disabledReason={pickTurnaround.disabledReason}
                  onClick={() => handleFlagTurnaround(pick.unit.id)}
                >
                  Flag turnaround priority
                </Button>
                <p className={ph.matchHint}>
                  {pickTurnaround.recordedSource
                    ? `Turnaround preference recorded for ${pickTurnaround.recordedSource === "cld" ? "criteria led discharge" : "confirmed departure"}; placement still needs confirmation.`
                    : `Records a preference for ${pick.unit.name} only; placement and transport still need confirmation.`}
                </p>
              </div>
            ) : null}
            {wholeWithdrawControl}
          </ReviewAndCorrections>
        </>
      )}

      {(() => {
        const inDrawer = Boolean(footSlot) && answers("ward");
        const decisionFoot = (
          <div className={ph.foot} data-in-drawer={inDrawer ? "true" : undefined}>
            {askMore.open ? (
              <AskMoreWardsFoot ask={askMore} />
            ) : phoneDeclining ? (
              <>
                <button
                  type="button"
                  className={ph.sec}
                  onClick={() => {
                    declineFocus.current = "open";
                    setPhoneDeclining(false);
                  }}
                >
                  Cancel
                </button>
                <Button
                  variant="pri"
                  size="md"
                  data-placement-action="decline"
                  disabledReason={declineReason === undefined ? DECLINE_REASON_UNCHOSEN : undefined}
                  reasonDisplay="tooltip"
                  type="button"
                  data-tone="danger"
                  data-testid="ward-referral-match-decline"
                  onClick={
                    declineReason === undefined
                      ? ignoreUnavailableActivation
                      : () => {
                          handleDecline("psychiatric_ward");
                          setPhoneDeclining(false);
                        }
                  }
                >
                  <span className={ph.ell}>Decline referral</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="sec"
                  size="md"
                  data-placement-action
                  type="button"
                  data-testid="ward-referral-match-decline-open"
                  onClick={() => {
                    declineFocus.current = "reasons";
                    setPhoneDeclining(true);
                  }}
                  // F-57: Back from the reasons returns focus to Decline.
                  ref={(node: HTMLButtonElement | null) => {
                    if (!node || declineFocus.current !== "open") return;
                    declineFocus.current = null;
                    node.focus();
                  }}
                >
                  Decline
                </Button>
                {/* D-77: the one button. A ward that fits accepts; one that needs the gender placement
                check opens that form; one that does not fit opens Clinical override, which still
                needs a recorded reason before it accepts. */}
                <Button
                  variant={pickNeedsOverride || coordinatorDecides ? "sec" : "pri"}
                  size="md"
                  data-placement-action
                  disabledReason={
                    coordinatorDecides
                      ? "Coordinator accepts transfers from another hospital."
                      : pick === undefined
                        ? acceptUnavailable
                        : pickOverrideRefused
                          ? `${matchReason(pick, now)}. No recorded reason can override this.`
                          : undefined
                  }
                  // Live walk 16 Nov 2026: the label already says "Choose a ward first", so a phone does
                  // not draw the same words again under the button (the tip stays for a pointer).
                  reasonDisplay={
                    !coordinatorDecides && pick === undefined && candidates.length > 0 ? "page" : "tooltip"
                  }
                  type="button"
                  data-testid="ward-referral-match-phone-accept"
                  onClick={
                    coordinatorDecides || pick === undefined || pickOverrideRefused
                      ? ignoreUnavailableActivation
                      : pickPlain
                        ? () => handleAccept(pick.unit.id)
                        : revealPickForm
                  }
                >
                  <span className={ph.ell}>
                    {coordinatorDecides
                      ? "Coordinator accepts"
                      : pick === undefined
                        ? candidates.length === 0
                          ? "Accept"
                          : "Choose a ward first"
                        : pickOverrideRefused
                          ? `Cannot accept at ${pick.unit.name}`
                          : pickNeedsOverride
                            ? `Clinical override for ${pick.unit.name}`
                            : pickGenderForm
                              ? `Check placement at ${pick.unit.name}`
                              : candidateAccepts(pick)
                                ? `Accept at ${pick.unit.name}`
                                : // D-328: said on the button, so nobody thinks a bed is promised.
                                  `Accept at ${pick.unit.name}, wait for a bed`}
                  </span>
                </Button>
                <LegalNotRecordedNote legalStatus={referral.intake?.legalStatus} />
              </>
            )}
          </div>
        );
        return inDrawer && footSlot ? (
          createPortal(decisionFoot, footSlot)
        ) : (
          <DecidedBy allowed={answers("ward")} quiet>
            {decisionFoot}
          </DecidedBy>
        );
      })()}
      {phone === undefined && !hideDossierHeader ? (
        <ReferralHistoryAndCorrections referral={referral} now={now} dispatch={dispatch} />
      ) : null}
    </section>
  );
}

/** #794: a desk that does not answer this destination sees its controls greyed, with who does. */
/**
 * H8 (D-210 (Josh, 14 Nov 2026)): how the no-bed line names wards whose only failing check is an old
 * bed count. "Not confirmed a bed count in N min" is true of each of them (N is the newest); "never
 * confirmed" only when none has a time at all.
 */
function staleCountClause(staleSinceMinutes: number | undefined): string {
  return staleSinceMinutes === undefined
    ? "have never confirmed a bed count"
    : `have not confirmed a bed count in ${bedCountAgeWords(staleSinceMinutes)}`;
}

function DecidedBy({
  allowed,
  who,
  quiet,
  children,
}: {
  allowed: boolean;
  who?: string;
  quiet?: boolean;
  children: ReactNode;
}) {
  if (allowed) return <>{children}</>;
  return (
    <fieldset disabled className={ph.decidedBy} data-testid="ward-referral-match-not-your-decision">
      {quiet ? null : <p className={ph.note}>{`Only ${who} or the coordinator decides this.`}</p>}
      {children}
    </fieldset>
  );
}
