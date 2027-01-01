"use client";

import { withWardRang } from "@/components/ward-management/ward-rang";
import { placementFit, wardAddressing, type ReadyBedsLookup } from "@/components/ward-management/ward-eligibility";
import { ORIGIN_NOT_RECORDED } from "@/components/ward-management/ward-model";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { readyBedsNow, type ReservationReferral } from "@/components/ward-management/ward-bed-states";
import { readyBedKinds } from "@/components/ward-management/ward-shared-ready";
import type { Admission } from "@/components/ward-management/ward-admissions";
import Link from "next/link";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Referral, Unit } from "@/components/ward-management/ward-model";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { OVERDUE_AFTER_ANY_TIER_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import {
  COMMUNITY_DECLINE_REASON_LABELS,
  DECLINE_REASON_LABELS,
  candidateAccepts,
  referralCandidates,
  referralClocks,
  referralDestinationLabel,
} from "@/components/ward-management/ward-referrals";
import { StatusGlyph, cx, durMinutes, Units } from "@/components/wf";

import { getReferralPriority } from "./referral-priority";
import { dueWords, referralDue, type ReplyRules } from "@/components/ward-management/ward-referral-due";
import { useReplyRules } from "@/components/ward-management/use-ward-reply-rules";
import { referralInformationNeedLabel } from "./referral-information-needs";
import { referralContactOutcomeLabel } from "./referral-owner-and-calls";
import { referralContactTargetLabel, referralOwnerLabel } from "./referral-owner-and-calls-model";
import { referralCommitmentStepLabel } from "./referral-commitments";
import { communityTeamById } from "../community/community-derivations";
import styles from "./referral-board.module.css";
import { useSenderPresentation } from "../ward-sender-presentation";
import { referralPresentation, type SenderReferralPresentation } from "../ward-partial-view-presenters";
import { isCommunitySenderCopy } from "@/components/ward-management/ward-referral-visibility";

/** The page's one link for counts that open the bed picture. Places lists every ward's ready beds. */
const REFERRAL_BEDS_HREF = "/bedchart/hub";

export const REFERRAL_SOURCE_WORDS: Record<Referral["source"], string> = {
  community: "Community team",
  crisis_service: "Crisis service",
  ambulance: "Ambulance",
  inter_hospital: "Inter-hospital",
  ed_medical: "ED medical staff",
  gp: "GP",
  psychiatric_ward: "Psychiatric ward",
};

const KIND_SHORT: Record<Referral["destinations"][number]["destination"]["kind"], string> = {
  psychiatric_ward: "Ward bed",
  emergency_department: "ED review",
  community_team: "Community",
};

/** An answer still open: queued and not withdrawn by the referrer. */
export function openArms(referral: Referral) {
  return referral.destinations.filter((arm) => arm.state === "queued" && arm.withdrawnAt === undefined);
}

/** The live ward request, or the first recorded one when all are answered (`wardAddressing`). */
export function wardArm(referral: Referral) {
  const arm = wardAddressing(referral);
  return arm ? { arm, destination: arm.destination } : undefined;
}

/** What the referral still asks for, in a few words ("Ward bed and ED review"). */
export function askingForShort(referral: Referral): string {
  const open = openArms(referral);
  // Several wards asked at once are still one need, so each kind is named once.
  const kinds = [...new Set(open.map((arm) => KIND_SHORT[arm.destination.kind]))];
  return kinds.length > 0 ? kinds.join(" and ") : "Nothing open";
}

/** The bed needs the referrer ticked, as words. Only what the record holds. */
export function needWords(referral: Referral): string[] {
  const ward = wardArm(referral)?.destination;
  const words: string[] = [];
  if (ward) words.push(ward.secureBedNeeded ? "Locked bed" : "Open bed");
  if (ward?.involuntaryBedNeeded) words.push("involuntary bed requested");
  if (ward?.highAcuityNursingNeeded) words.push("high acuity");
  if (referral.transportNeeded) words.push("transport");
  return words;
}

/**
 * How many units accept a ward request still waiting right now, or undefined when no ward bed is
 * still asked for. Ask more wards (D-76) can leave several named wards waiting, so a ward counts
 * when any waiting request to it accepts, each ward once.
 */
export function readyUnitCount(
  referral: Referral,
  units: Unit[],
  now: Instant,
  /** H7 (D-210 (Josh, 14 Nov 2026)): the shared Ready, as the Place tab reads it. */
  readyLookup?: ReadyBedsLookup,
): number | undefined {
  const waiting = openArms(referral).flatMap((arm) =>
    arm.destination.kind === "psychiatric_ward" ? [arm.destination] : [],
  );
  if (waiting.length === 0) return undefined;
  const ready = new Set(
    waiting.flatMap((ward) =>
      referralCandidates(referral, ward, units, now, readyLookup)
        .filter(candidateAccepts)
        .map((candidate) => candidate.unit.id),
    ),
  );
  return ready.size;
}

/**
 * WF-04 (live test, 5 Nov 2026): why the Fit column reads 0 while beds show ready. Counts the
 * wards that would accept but for `capacity_freshness` alone (their bed count was last confirmed
 * too long ago), each ward once. The fit figure itself stays strict; this only explains a gap.
 */
export function staleOnlyUnitCount(
  referral: Referral,
  units: Unit[],
  now: Instant,
  readyLookup?: ReadyBedsLookup,
): number {
  const waiting = openArms(referral).flatMap((arm) =>
    arm.destination.kind === "psychiatric_ward" ? [arm.destination] : [],
  );
  const ready = new Set<string>();
  const stale = new Set<string>();
  for (const ward of waiting) {
    for (const candidate of referralCandidates(referral, ward, units, now, readyLookup)) {
      if (candidateAccepts(candidate)) {
        ready.add(candidate.unit.id);
        continue;
      }
      // H8: the shared classifier's own "old bed count only" state.
      if (placementFit(candidate.verdict).kind === "stale_count") {
        stale.add(candidate.unit.id);
      }
    }
  }
  for (const id of ready) stale.delete(id);
  return stale.size;
}

/** NEW-30: said to a community team, which is never sent the reason (D-657). */
export const REASON_NOT_SHOWN = "Reason not shown to community teams";

export function declineReasonWords(reason: string | undefined, hiddenFromDesk = false): string {
  if (!reason) return hiddenFromDesk ? REASON_NOT_SHOWN : "Reason not recorded";
  return (
    (DECLINE_REASON_LABELS as Record<string, string>)[reason] ??
    (COMMUNITY_DECLINE_REASON_LABELS as Record<string, string>)[reason] ??
    reason
  );
}

export function isOverdue(referral: Referral, now: Instant, rules: ReplyRules): boolean {
  const priority = getReferralPriority(referral, now, rules);
  return priority === "overdue" || priority === "needs_decision";
}

/**
 * How late an overdue referral is, counted the way its limit is. One that needs a decision while its
 * community team is closed is late only past the 72 hours.
 */
export function overdueByMinutes(referral: Referral, now: Instant, rules: ReplyRules): number | undefined {
  const due = referralDue(referral, now, rules);
  return due.overdue ? due.overdueMinutes : Math.max(0, now - referral.raisedAt - OVERDUE_AFTER_ANY_TIER_MINUTES);
}

/* ─── Hero band: the waiting runway ─────────────────────────────────────────────────────────── */

/** Centre-to-centre room two markers need on one lane, in px: a "T2" pill is about 23px wide, plus
 *  the 3px highlight ring on each side, so neighbours never touch. */
export const RUNWAY_MARKER_GAP_PX = 28;

/** The lane gap as a share of the track. A fixed percentage overlapped on narrow tracks (4% of a
 *  270px tablet track is 11px, under half a marker), so the gap follows the measured width. Before
 *  the track is measured it keeps the old percentage, which matches a standard desktop track. */
export function runwayGapPercent(trackPx: number | undefined, compact: boolean): number {
  if (trackPx === undefined || trackPx <= 0) return compact ? 8 : 4;
  return (RUNWAY_MARKER_GAP_PX / trackPx) * 100;
}

/** Half the widest marker ("T2" pill), in px. A marker is centred on its wait, so one at the 72h
 *  end stuck out of the track by this much until it was held inside (13 Oct 2026). */
export const RUNWAY_MARKER_HALF_PX = 12;

/** A marker's left edge as a share of the track, held so the whole marker stays inside the track.
 *  Before the track is measured it uses the same fallback width as `runwayGapPercent`. */
export function runwayMarkerPercent(x: number, trackPx: number | undefined, compact: boolean): number {
  const edge = runwayGapPercent(trackPx, compact) * (RUNWAY_MARKER_HALF_PX / RUNWAY_MARKER_GAP_PX);
  if (edge >= 50) return 50;
  return Math.min(100 - edge, Math.max(edge, x));
}

/* ─── Hero band: beds ready statewide ───────────────────────────────────────────────────────── */

export type BedsReadySummary = {
  cells: { label: string; value: number }[];
  /**
   * L1 (review 12 Oct 2026): the one statewide "beds ready" figure. NA2-06 and NA3-01 (audits 24 and
   * 26 Oct 2026): it is `readyBedsNow` per ward, the figure Home, Capacity, the rail, Handover and
   * Statistics print (`totalReadyBedsNow`), so a bed pulled for an incoming patient is not offered
   * twice. Admissions are required: the old fallback to `capacityBreakdown(...).availableNow` was the
   * one the screen took, and it read one more than every other screen after a ward confirmed fewer
   * beds than it had pulled. Locked is a part of the cohort cells, never added on top: summing every
   * cell read 33 against 26.
   */
  total: number;
  /** Beds counted as ready that are still being made ready, so a pull would be refused today. */
  preparing: number;
  oldestUpdateMinutes: number | undefined;
};

export function bedsReadySummary(
  units: Unit[],
  admissions: readonly Admission[],
  bedReleases: BedRelease[],
  now: Instant,
  holds: readonly ReservationReferral[] = [],
): BedsReadySummary {
  const totals = { Adult: 0, "Older adult": 0, Youth: 0, Locked: 0 };
  let total = 0;
  let oldest: number | undefined;
  let preparing = 0;
  for (const unit of units) {
    // Every unit counts: a unit without authorisation still takes voluntary admissions. The shared
    // per-unit ready figure, so the cohort cells add up to the same total every other page shows.
    const ready = readyBedsNow(unit, admissions, bedReleases, holds);
    total += ready;
    totals[unit.cohort] += ready;
    // Locked is the ready locked portion of any ward, mixed wards included.
    // D-115: a locked bed named for an incoming patient is not a ready locked bed.
    totals.Locked += readyBedKinds(unit, admissions, holds, ready).locked;
    preparing += bedsPendingPreparationToOffer(unit, bedReleases);
    const age = Math.max(0, now - unit.allocatable.confirmedAt);
    oldest = oldest === undefined ? age : Math.max(oldest, age);
  }
  return {
    cells: (Object.keys(totals) as (keyof typeof totals)[]).map((label) => ({ label, value: totals[label] })),
    total,
    preparing,
    oldestUpdateMinutes: oldest,
  };
}

export function BedsReady({ summary, compact = false }: { summary: BedsReadySummary; compact?: boolean }) {
  return (
    <div className={cx(styles.beds, compact && styles.bedsCompact)} data-testid="ward-referral-beds-ready">
      <div className={styles.bandHead}>
        <span className={styles.bandEyebrow}>Beds ready statewide (your desk&apos;s admissions): {summary.total}</span>
        {summary.preparing > 0 ? (
          <span className={styles.bandKey} data-testid="ward-referral-beds-preparing">
            <span className={styles.mono}>{summary.preparing}</span> still being made ready
          </span>
        ) : null}
        {summary.oldestUpdateMinutes !== undefined ? (
          <span className={styles.bandKey} title="Oldest ward bed confirmation">
            oldest update{" "}
            <span className={styles.mono}>
              <Units>{durMinutes(summary.oldestUpdateMinutes)}</Units>
            </span>
          </span>
        ) : null}
      </div>
      <div className={styles.bedCells}>
        {/* P101 (audit 27 Oct 2026): the cohort cells add up to the total; locked is a part of them. */}
        {summary.cells.map((cell) => (
          <Link
            key={cell.label}
            href={REFERRAL_BEDS_HREF}
            className={cx(styles.bedCell, cell.label === "Locked" && styles.bedCellPart)}
            aria-label={
              cell.label === "Locked"
                ? `${cell.value} of these beds are locked`
                : `${cell.value} ${cell.label.toLowerCase()} ${cell.value === 1 ? "bed" : "beds"} ready. Open Places`
            }
          >
            {cell.label === "Locked" ? <span>of which </span> : null}
            <b>{cell.value}</b> <span>{cell.label === "Locked" ? "locked" : cell.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/* ─── Bed meeting list ──────────────────────────────────────────────────────────────────────── */

function presentationClocks(referral: Referral, now: Instant, summary?: SenderReferralPresentation) {
  const presentation = referralPresentation(referral, summary);
  if (presentation.kind === "unavailable") return undefined;
  const settled =
    summary !== undefined && (presentation.state !== "queued" || presentation.withdrawn || presentation.closed);
  const clocks = referralClocks(
    referral,
    settled ? (presentation.decidedAt ?? referral.triagedAt ?? referral.raisedAt) : now,
  );
  return { ...clocks, sinceReferralRunning: clocks.sinceReferralRunning && !settled };
}

export function waitWords(
  referral: Referral,
  now: Instant,
  rules: ReplyRules,
  summary: SenderReferralPresentation = rules.senderFor?.(referral),
): { waited: string; due: string; overdue: boolean } {
  const clocks = presentationClocks(referral, now, summary);
  if (!clocks) return { waited: "Progress unavailable", due: "", overdue: false };
  const overdue = isOverdue(referral, now, rules);
  const late = overdue ? overdueByMinutes(referral, now, rules) : undefined;
  if (!clocks.sinceReferralRunning) return { waited: durMinutes(clocks.sinceReferral), due: "clock stopped", overdue };
  return {
    waited: durMinutes(clocks.sinceReferral),
    due: overdue
      ? late === undefined
        ? "overdue"
        : `${durMinutes(late)} overdue`
      : dueWords(referralDue(referral, now, rules), now),
    overdue,
  };
}

export function WaitCell({ referral, now }: { referral: Referral; now: Instant }) {
  const sender = useSenderPresentation();
  const rules = useReplyRules();
  const { waited, due, overdue } = waitWords(referral, now, rules, sender.referralFor(referral));
  return (
    <span className={cx(styles.wait, overdue && styles.waitOver)}>
      <b>
        <Units>{waited}</Units>
      </b>
      <span>
        {overdue ? <StatusGlyph tone="danger" size={12} /> : null}
        {/* D-338 item 4: past 72 hours the row says what it needs, not only how late it is. */}
        {getReferralPriority(referral, now, rules) === "needs_decision" ? "Needs a decision" : <Units>{due}</Units>}
      </span>
    </span>
  );
}

/* ─── Selected referral: Timeline tab ───────────────────────────────────────────────────────── */

type TimelineEntry = { at: Instant; tone: "success" | "closed" | "info" | "neutral" | "danger"; text: string };

export function referralTimeline(
  referral: Referral,
  units: Unit[],
  summary?: SenderReferralPresentation,
  /** Dates a promised or callback time on another day; left out, it reads against its own entry. */
  now?: Instant,
): TimelineEntry[] {
  const presentation = referralPresentation(referral, summary);
  if (presentation.kind === "unavailable") return [];
  const entries: TimelineEntry[] = [
    {
      at: referral.raisedAt,
      tone: "success",
      text: `Raised by ${REFERRAL_SOURCE_WORDS[referral.source]}, ${siteByCode(referral.originSiteCode)?.name ?? referral.originSiteCode ?? ORIGIN_NOT_RECORDED}`,
    },
  ];
  // A16-11: the referring service's triage time, named so it never reads against the ATS category
  // or the patient record's own signed triages, which are separate records.
  if (referral.triagedAt !== undefined)
    entries.push({ at: referral.triagedAt, tone: "info", text: "Triaged at the referring service" });
  if (summary !== undefined) {
    if (
      presentation.decidedAt !== null &&
      (presentation.state !== "queued" || presentation.withdrawn || presentation.closed)
    )
      entries.push({
        at: presentation.decidedAt,
        tone: presentation.state === "accepted" ? "success" : "closed",
        text: presentation.withdrawn
          ? "Referral withdrawn"
          : presentation.state === "accepted"
            ? "Referral accepted"
            : presentation.closed
              ? "Referral closed by the emergency department"
              : "Referral declined",
      });
    return entries.sort((a, b) => a.at - b.at);
  }
  for (const arm of referral.destinations) {
    const where = referralDestinationLabel(arm.destination);
    if (arm.waitlistedAt !== undefined)
      entries.push({ at: arm.waitlistedAt, tone: "neutral", text: `${where} put it on the waiting list` });
    if (arm.withdrawnAt !== undefined)
      entries.push({ at: arm.withdrawnAt, tone: "closed", text: `${where} withdrawn by the referrer` });
    // Smart features ideas 3 and 4: a receipt and the ward's asks. None of them is an answer.
    if (arm.openedAt !== undefined) entries.push({ at: arm.openedAt, tone: "info", text: `Opened by ${where}` });
    for (const entry of arm.informationNeeds ?? []) {
      const item = referralInformationNeedLabel(entry.need);
      entries.push({ at: entry.at, tone: "neutral", text: `${where} asked for: ${item}` });
      if (entry.metAt !== undefined) entries.push({ at: entry.metAt, tone: "success", text: `${item} provided` });
    }
    // Closing-the-loop package A: commitment steps and callbacks. Never an answer.
    for (const entry of arm.commitments ?? []) {
      const ward = units.find((unit) => unit.id === entry.unitId)?.name ?? "Ward not recorded";
      const what = entry.step ? referralCommitmentStepLabel(entry.step) : "Next callback booked";
      // FE-15: the next shift sees the time itself, not only that one was promised.
      const time = (at: Instant) => formatInstantWithDay(at, now ?? entry.at);
      const promised = entry.promisedFor === undefined ? "" : ` by ${time(entry.promisedFor)}`;
      const callback =
        entry.nextCallbackAt === undefined
          ? ""
          : `${entry.step ? ", next callback booked" : ""} for ${time(entry.nextCallbackAt)}`;
      entries.push({ at: entry.at, tone: "neutral", text: `${ward}: ${what}${promised}${callback} (${entry.by})` });
    }
    if (arm.decidedAt === undefined) continue;
    if (arm.state === "accepted") {
      const unit = units.find((candidate) => candidate.id === arm.acceptedUnitId);
      entries.push({
        at: arm.decidedAt,
        tone: "success",
        text: withWardRang(`${where} accepted${unit ? ` at ${unit.name}` : ""}`, arm.wardRang),
      });
    } else if (arm.state === "declined") {
      entries.push({
        at: arm.decidedAt,
        tone: "closed",
        text: withWardRang(
          `${where} refused: ${declineReasonWords(arm.declineReason, isCommunitySenderCopy(referral))}`,
          arm.wardRang,
        ),
      });
    } else if (arm.state === "cancelled") {
      entries.push({
        at: arm.decidedAt,
        tone: "closed",
        text:
          arm.closedByEd === "arrived"
            ? `${where} closed, patient arrived in the department`
            : arm.closedByEd === "bed_request"
              ? `${where} closed, department asked for a ward bed`
              : `${where} cancelled, accepted elsewhere`,
      });
    }
  }
  for (const correction of referral.corrections ?? []) {
    entries.push({ at: correction.at, tone: "info", text: "Correction note added" });
  }
  // Fix plan item 4: assignments and calls. A call is never an answer, so it is never "success".
  for (const assignment of referral.ownerHistory ?? []) {
    entries.push({
      at: assignment.at,
      tone: "info",
      text: `Assigned to ${referralOwnerLabel(assignment.owner)} by ${assignment.by}`,
    });
  }
  const places = { units, teamName: (teamId: string) => communityTeamById(teamId)?.name };
  for (const call of referral.contactLog ?? []) {
    entries.push({
      at: call.at,
      tone: "neutral",
      text: `${call.by} rang ${referralContactTargetLabel(call.contact, places)}: ${referralContactOutcomeLabel(call.outcome)}`,
    });
  }
  return entries.sort((a, b) => a.at - b.at);
}
