import { movementNextStep } from "./movements/movement-next-step";
import { REFERRAL_INFORMATION_NEED_IDS, openInformationNeeds } from "./referrals/referral-information-needs";
import { scopeWorkspace, type ScopableWorkspace, type ScopeOptions } from "./ward-access-scope";
import { nextOpening } from "./community-team-hours";
import { asksOnlyCommunity, referralNoReplyWaits, type NoReplyRules } from "./ward-referral-no-reply";
import { referralSentByDesk } from "./ward-referral-sender";
import {
  referralClosedByEd,
  referralDecidedAt,
  referralDestinationLabel,
  referralState,
  referralWithdrawable,
  referralWithdrawn,
} from "./ward-referrals";
import type { Instant } from "./ward-clock";
import type { Movement, Referral } from "./ward-model";
import { edInScope, isTvAccess, unitInScope, type WardAccess } from "./ward-role-access";
import { CLINICAL_VALUES } from "./ward-clinical-values";
import { MINUTES_PER_DAY } from "./ward-clock";
import type {
  SenderMovementPartialView,
  SenderReferralPartialView,
  WardPartialView,
} from "./ward-partial-view-contract";

/**
 * D-567: what the sending desk is told about a community referral still waiting, worked out from the
 * full record: the time its answer is due, whether only open
 * hours count, and when it turns late: the next opening where the limit runs out just as the team shuts. Never the team or its
 * hours (FD-23). Left out where the desk can work it out itself: no team has hours
 * entered, and the form says community. One an ED sent on has no form, so its desk is always told.
 */
function communityReplyForSender(referral: Referral, now: Instant, rules: NoReplyRules, dayZero?: Date) {
  if (!asksOnlyCommunity(referral)) return undefined;
  const deskCanTell =
    Object.keys(rules.communityTeamHours ?? {}).length === 0 && referral.intake?.needs?.kind === "community";
  if (deskCanTell) return undefined;
  const waits = referralNoReplyWaits(referral, now, rules, [], dayZero);
  if (waits.length === 0) return undefined;
  const first = waits.reduce((a, b) => (b.dueAt < a.dueAt ? b : a));
  const arm = referral.destinations.find((line) => referralDestinationLabel(line.destination) === first.place);
  const team = arm?.destination.kind === "community_team" ? arm.destination.teamName : undefined;
  const hours = team !== undefined && first.openHoursOnly ? rules.communityTeamHours?.[team] : undefined;
  const opening = hours && dayZero ? nextOpening(hours, first.dueAt, dayZero) : undefined;
  return {
    dueAt: first.dueAt,
    lateFrom: opening === undefined ? first.dueAt : opening,
    openHoursOnly: first.openHoursOnly === true,
  };
}

/** `replyRules`: the limits a waiting community referral's due time is read against (D-567). */
type PartialViewOptions = ScopeOptions & { readonly replyRules?: NoReplyRules & { readonly dayZero?: Date } };

function senderReferral(
  referral: Referral,
  workspace: ScopableWorkspace,
  access: WardAccess,
  visibleUntil: number | null,
  { now, replyRules }: PartialViewOptions,
): SenderReferralPartialView {
  const state = referralState(referral);
  const withdrawn = referralWithdrawn(referral);
  const waiting = state === "queued" && !withdrawn && !referralClosedByEd(referral);
  const communityReply =
    waiting && replyRules ? communityReplyForSender(referral, now, replyRules, replyRules.dayZero) : undefined;
  const needs = new Set(
    referral.destinations.flatMap((line) =>
      line.destination.kind === "psychiatric_ward" && line.state === "queued" && line.withdrawnAt === undefined
        ? openInformationNeeds(line.informationNeeds).map((entry) => entry.need)
        : [],
    ),
  );
  return {
    id: referral.id,
    kind: "sender",
    state,
    withdrawn,
    decidedAt: waiting ? null : (referralDecidedAt(referral) ?? null),
    visibleUntil,
    canWithdraw: access.role === "ward" && referralWithdrawable(referral, [...workspace.movements]),
    informationNeeds: REFERRAL_INFORMATION_NEED_IDS.filter((need) => needs.has(need)),
    ...(communityReply && { communityReply }),
  };
}

/** Exactly the sender READ branches' time span. Receiver fallback does not extend this hint.
 * Membership still comes from ordinary scopeWorkspace, with grants excluded. */
function senderReferralDeadline(
  referral: Referral,
  own: ScopableWorkspace,
  access: WardAccess,
  options: ScopeOptions,
): number | null {
  if (referral.destinations.some((line) => line.state === "queued" && line.withdrawnAt === undefined)) return null;
  const window = CLINICAL_VALUES.wardHandoffWindow.value * MINUTES_PER_DAY;
  let until = Math.max(referral.raisedAt, referralDecidedAt(referral) ?? referral.raisedAt) + window;
  for (const movement of own.movements) {
    if (movement.referralId !== referral.id) continue;
    if (access.role === "bed_manager" || movement.closure === undefined) return null;
    until = Math.max(until, movement.closure.at + window);
  }
  if (access.role === "ward") {
    for (const admission of own.admissions) {
      if (admission.referralId !== referral.id || !unitInScope(access.scope, admission.unitId, options.places))
        continue;
      if (admission.leftAt === null) return null;
      until = Math.max(until, admission.leftAt + window);
    }
  }
  return until;
}

/** Ward sender READ evidence is an OR: an own retained source stay or an own-sent referral.
 * The record's closure window separately caps both paths. Undefined means no sender evidence. */
function wardSenderMovementDeadline(
  movement: Movement,
  own: ScopableWorkspace,
  access: WardAccess,
  options: ScopeOptions,
  sentReferrals: ReadonlySet<string>,
): number | null | undefined {
  const window = CLINICAL_VALUES.wardHandoffWindow.value * MINUTES_PER_DAY;
  const admission = own.admissions.find(
    (row) => row.id === movement.sourceAdmissionId && unitInScope(access.scope, row.unitId, options.places),
  );
  let evidence = admission ? (admission.leftAt === null ? null : admission.leftAt + window) : undefined;
  if (movement.referralId !== undefined && sentReferrals.has(movement.referralId)) evidence = null;
  if (evidence === undefined) return undefined;
  const record = movement.closure === undefined ? null : movement.closure.at + window;
  if (evidence === null) return record;
  return record === null ? evidence : Math.min(record, evidence);
}

function senderMovement(movement: Movement, visibleUntil: number | null, now: number): SenderMovementPartialView {
  const destinationStatus: SenderMovementPartialView["destinationStatus"] =
    movement.acceptedUnitId !== undefined
      ? "accepted"
      : movement.referredUnitIds.length > 0
        ? "awaiting_answer"
        : movement.declines.length > 0
          ? "none_found"
          : movement.withdrawnReferrals.length > 0 ||
              movement.unwinds.some((entry) => entry.kind === "acceptance_withdrawn")
            ? "withdrawn"
            : "not_requested";
  return {
    id: movement.id,
    kind: "sender",
    visibleUntil,
    destinationStatus,
    nextStep: movementNextStep(movement, now)?.kind ?? "none",
    progress:
      movement.closure === undefined &&
      movement.stage === "destination_review" &&
      movement.escalation !== undefined &&
      destinationStatus !== "accepted"
        ? "escalated"
        : destinationStatus,
  };
}

/** Mirrors the bed-manager sender READ population in scopeWorkspace. It is deliberately
 * separate from referralSentByDesk, the existing sender command-authorisation predicate. */
function bedManagerSenders(workspace: ScopableWorkspace, access: WardAccess, options: ScopeOptions) {
  const { scope } = access;
  const unitIn = (unitId: string) => unitInScope(scope, unitId, options.places);
  const edIn = (edId: string | undefined) => edId !== undefined && edInScope(scope, edId, options.places);
  const sites = new Set(workspace.units.filter((unit) => unitIn(unit.id)).map((unit) => unit.siteCode));
  for (const ed of workspace.edDepartments ?? []) if (edIn(ed.id)) sites.add(ed.siteCode);
  if (scope.kind === "site") sites.add(scope.siteCode);
  if (scope.kind === "ed") {
    const site = options.places.edSiteCode(scope.edId);
    if (site) sites.add(site);
  }
  const siteIn = (site: string | undefined) =>
    site !== undefined &&
    (sites.has(site) || (scope.kind === "service" && options.places.siteService?.(site) === scope.service));
  const referrals = new Set(
    workspace.referrals
      .filter((referral) =>
        referral.source === "psychiatric_ward"
          ? referral.originUnitId !== undefined && unitIn(referral.originUnitId)
          : referral.source === "ed_medical" && siteIn(referral.originSiteCode),
      )
      .map((referral) => referral.id),
  );
  const admissions = new Set(workspace.admissions.filter((row) => unitIn(row.unitId)).map((row) => row.id));
  return {
    referral: (row: Referral) => referrals.has(row.id),
    movement: (row: Movement) =>
      edIn(row.originEdId) ||
      (row.originUnitId !== undefined && row.sourceAdmissionId === undefined && unitIn(row.originUnitId)) ||
      (row.sourceAdmissionId !== undefined && admissions.has(row.sourceAdmissionId)) ||
      (row.referralId !== undefined && referrals.has(row.referralId)),
  };
}

/** Private projection from the FULL source, before destination masking. The result is a separate
 * display value; this function neither redacts nor mutates domain records. Never call it with a
 * previously masked workspace to reconstruct unavailable outcomes. Hosts bind its display lifetime. */
export function projectWardPartialView(
  workspace: ScopableWorkspace,
  access: WardAccess,
  options: PartialViewOptions,
): WardPartialView {
  // Only the existing ward/bed-manager sender read populations receive summaries.
  // A ward TV shows no sender summary (D-772).
  if ((access.role !== "ward" && access.role !== "bed_manager") || isTvAccess(access))
    return { version: 1, referrals: [], movements: [] };
  const own = scopeWorkspace(workspace, access, { ...options, grants: undefined });
  const visible = options.grants?.some((grant) => grant.until > options.now)
    ? scopeWorkspace(workspace, access, options)
    : own;
  const ownReferrals = new Set(own.referrals.map((referral) => referral.id));
  const ownMovements = new Set(own.movements.map((movement) => movement.id));
  const sourceReferrals = new Map(workspace.referrals.map((referral) => [referral.id, referral]));
  const sourceMovements = new Map(workspace.movements.map((movement) => [movement.id, movement]));
  const manager = access.role === "bed_manager" ? bedManagerSenders(workspace, access, options) : undefined;
  // READ sender membership deliberately differs from journeySentByDesk's command predicate.
  // Match scopeWorkspace's OR rule and retained ward stays, so an expired stay cannot turn a
  // receiving journey into a sender summary, and repatriation keeps an own referral's summary.
  const wardReferrals = new Set(
    workspace.referrals
      .filter((referral) => referralSentByDesk(referral, access, options.places))
      .map((referral) => referral.id),
  );
  return {
    version: 1,
    referrals: visible.referrals.map((referral) => {
      if (!ownReferrals.has(referral.id)) return { id: referral.id, kind: "restricted", restriction: "grant" };
      const full = sourceReferrals.get(referral.id)!;
      const sent =
        manager?.referral(full) || (access.role === "ward" && referralSentByDesk(full, access, options.places));
      if (!sent) return { id: referral.id, kind: "restricted", restriction: "receiving" };
      const until = senderReferralDeadline(full, own, access, options);
      return until === null || options.now <= until
        ? senderReferral(full, workspace, access, until, options)
        : { id: referral.id, kind: "restricted", restriction: "receiving" };
    }),
    movements: visible.movements.map((movement) => {
      if (!ownMovements.has(movement.id)) return { id: movement.id, kind: "restricted", restriction: "grant" };
      const full = sourceMovements.get(movement.id)!;
      const until = manager?.movement(full)
        ? null
        : access.role === "ward"
          ? wardSenderMovementDeadline(full, own, access, options, wardReferrals)
          : undefined;
      return until === null || (until !== undefined && options.now <= until)
        ? senderMovement(full, until, options.now)
        : { id: movement.id, kind: "restricted", restriction: "receiving" };
    }),
  };
}
