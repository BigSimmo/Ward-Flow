import { EVENT_ROLE } from "@/components/ward-management/ward-flow-events";
import type { AuditDecision } from "../ward-audit";
import { enumValue, finiteInstant } from "../ward-audit";
import type { Instant } from "../ward-clock";
import type { WardFlowEvent } from "../ward-flow-events";
import type { WardFlowState } from "../ward-flow-reducer";
import { REFERRAL_DECLINE_REASONS, type Unit } from "../ward-model";
import { edById } from "../ward-sites";
import {
  PULL_NOW_ANSWER_MINUTES,
  PULL_NOW_LIVE_MINUTES,
  READY_AT_AHEAD_LIMIT_MINUTES,
} from "../ward-operational-defaults";
import {
  BED_CALL_ANSWERS,
  BED_CALL_MAX_BEDS,
  BROADCAST_CATEGORIES,
  DEFAULT_BROADCAST_DURATION_MINUTES,
  DEFAULT_BROADCAST_EXTENSION_MINUTES,
  DISPATCHABLE_BROADCAST_KINDS,
  PULL_NOW_ANSWERS,
  broadcastKind,
  BROADCAST_SEVERITIES,
  BROADCAST_TARGET_SCOPES,
  COORDINATOR_DESK_ACKNOWLEDGER_ID,
  CRITICAL_REASON_MAX,
  isAlertActive,
  latestReplies,
  PULL_NOW_LIVE_STAGES,
  pullNowWards,
  pullNowStillWaiting,
  type BroadcastAlert,
  type BroadcastReply,
  type BroadcastSeverity,
  type WardBroadcastAlert,
} from "./ward-broadcast-model";
import { askedDesks, wardsInBroadcastScope } from "./global-alert-view";

export type RejectFn = (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState;

function findUnit(state: WardFlowState, unitId: string): Unit | undefined {
  return state.units.find((candidate: Unit) => candidate.id === unitId);
}

/** A desk that may answer: a real ward, or (10 Oct 2026) a real ED, which has no `Unit` row. */
function isRealDesk(state: WardFlowState, unitId: string): boolean {
  return Boolean(findUnit(state, unitId) || edById(unitId));
}

/** The wards a bed call's chosen target covers. ED liaison names no ward, so it asks none. */
function wardsInScope(state: WardFlowState, scope: BroadcastAlert["targetScope"]): string[] {
  return wardsInBroadcastScope(state.units, scope);
}

/**
 * Handles broadcast alert events:
 * - DISPATCH_BROADCAST_ALERT
 * - ACKNOWLEDGE_BROADCAST_ALERT
 * - STAND_DOWN_BROADCAST_ALERT
 * - EXTEND_BROADCAST_ALERT (Top 25 item 25)
 * - RAISE_PULL_NOW and REPLY_BROADCAST_ALERT (global alerts, 10 Oct 2026)
 */
export function reduceBroadcastAlertEvent(
  state: WardFlowState,
  event: WardFlowEvent,
  decision: AuditDecision,
  reject: RejectFn,
): WardFlowState | null {
  switch (event.type) {
    case "DISPATCH_BROADCAST_ALERT": {
      if (!event.title.trim() || !event.message.trim()) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT requires a non-empty title and message");
      }
      // Audit follow-up 2026-09-25: `severity`/`category`/`targetScope` are union-typed
      // (compile-time only), and `durationMinutes` used to silently fall back to 240 for any
      // value <= 0. Both shapes let an untyped or malformed dispatch through unchecked; refused
      // outright now, matching how the rest of this reducer treats a union-typed field.
      const severity = enumValue(BROADCAST_SEVERITIES, event.severity);
      if (severity === null) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT severity must be chosen from BROADCAST_SEVERITIES");
      }
      // D-320 (30 Nov 2026, Josh): a Critical broadcast says why. The composer already asks for the
      // one line; this refusal holds the rule for every save, local or hosted, whatever sends it.
      if (severity === "critical" && (typeof event.criticalReason !== "string" || !event.criticalReason.trim())) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT a Critical broadcast needs a reason");
      }
      const category = enumValue(BROADCAST_CATEGORIES, event.category);
      if (category === null) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT category must be chosen from BROADCAST_CATEGORIES");
      }
      const targetScope = enumValue(BROADCAST_TARGET_SCOPES, event.targetScope);
      if (targetScope === null) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT targetScope must be chosen from BROADCAST_TARGET_SCOPES");
      }
      // finiteInstant rejects NaN and +/-Infinity as well as the <= 0 case `> 0` alone already
      // caught -- a non-finite duration would otherwise reach `expiresAt` below.
      if (finiteInstant(event.durationMinutes) === null || event.durationMinutes <= 0) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT durationMinutes must be a finite positive number");
      }
      const kind = event.kind === undefined ? "directive" : enumValue(DISPATCHABLE_BROADCAST_KINDS, event.kind);
      if (kind === null) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT kind must be a directive or a bed call");
      }
      // Alerts redesign (1 Nov 2026): chosen desks, when sent, must each be a real ward or ED desk.
      const chosen = event.targetUnitIds === undefined ? undefined : [...new Set(event.targetUnitIds)];
      if (chosen !== undefined && (chosen.length === 0 || !chosen.every((id) => isRealDesk(state, id)))) {
        return reject(
          state,
          event,
          "DISPATCH_BROADCAST_ALERT targetUnitIds must name at least one real ward or ED desk",
        );
      }
      // A bed call asks only the wards its target covers (or the wards chosen), fixed when it is sent.
      const bedCallWards =
        kind !== "bed_call"
          ? []
          : chosen !== undefined
            ? chosen.filter((id) => findUnit(state, id) !== undefined)
            : wardsInScope(state, targetScope);
      if (kind === "bed_call" && bedCallWards.length === 0) {
        return reject(state, event, "DISPATCH_BROADCAST_ALERT a bed call needs a target that covers at least one ward");
      }
      // Engine audit item 4 (MECH-8): the identical broadcast sent again within two minutes (a second
      // tab) is the one already active, not a second alert for every desk.
      const sameTargets = (left: readonly string[] | undefined, right: readonly string[] | undefined) =>
        (left ?? []).length === (right ?? []).length && (left ?? []).every((id, index) => id === (right ?? [])[index]);
      const alreadySent = (Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : []).some(
        (prior: BroadcastAlert) =>
          prior.status === "active" &&
          event.now - prior.dispatchedAt >= 0 &&
          event.now - prior.dispatchedAt <= 2 &&
          prior.dispatchedByRole === event.role &&
          prior.title === event.title.trim() &&
          prior.message === event.message.trim() &&
          prior.severity === severity &&
          prior.category === category &&
          prior.targetScope === targetScope &&
          prior.durationMinutes === event.durationMinutes &&
          (prior.criticalReason ?? "") ===
            (severity === "critical" && typeof event.criticalReason === "string"
              ? event.criticalReason.trim().slice(0, CRITICAL_REASON_MAX)
              : "") &&
          (prior.kind ?? "directive") === kind &&
          sameTargets(prior.targetUnitIds, kind === "bed_call" ? bedCallWards : chosen),
      );
      if (alreadySent) return state;
      const nextSeq = (state.broadcastSequence ?? 0) + 1;
      const alertId = `BCAST-${nextSeq}`;
      const duration = event.durationMinutes;
      const newAlert: BroadcastAlert = {
        id: alertId,
        ...(kind === "bed_call"
          ? { kind, replies: [], targetUnitIds: bedCallWards }
          : chosen !== undefined
            ? { targetUnitIds: chosen }
            : {}),
        title: event.title.trim(),
        message: event.message.trim(),
        severity,
        // Item 22 (30 Nov 2026 rulings): the one-line reason travels with a Critical send only.
        ...(severity === "critical" && typeof event.criticalReason === "string" && event.criticalReason.trim()
          ? { criticalReason: event.criticalReason.trim().slice(0, CRITICAL_REASON_MAX) }
          : {}),
        category,
        targetScope,
        targetScopeLabel: event.targetScopeLabel,
        durationMinutes: duration,
        dispatchedAt: event.now,
        expiresAt: (event.now + duration) as Instant,
        dispatchedByRole: event.role,
        dispatchedByName: event.dispatchedByName?.trim() || "State Bed Desk",
        status: "active",
        acknowledgedUnits: [],
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      return {
        ...state,
        broadcastAlerts: [newAlert, ...existingAlerts],
        broadcastSequence: nextSeq,
      };
    }

    case "ACKNOWLEDGE_BROADCAST_ALERT": {
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      const target = existingAlerts.find((a: BroadcastAlert) => a.id === event.alertId);
      if (!target) {
        return reject(state, event, `ACKNOWLEDGE_BROADCAST_ALERT alertId ${event.alertId} not found`);
      }
      // Audit follow-up 2026-09-25: three gaps closed together, all refusals rather than a
      // silent no-op — `unitId` was never checked against `state.units`, an alert that had
      // already expired or been stood down could still collect acknowledgements, and a repeat
      // acknowledgement from the same unit silently returned the unchanged state instead of
      // telling the caller why nothing happened.
      //
      // Owner ruling 2026-09-25: `WardBroadcastBanner`'s only real mount
      // (`src/app/bedchart/layout.tsx`) passes no `currentUnitId`, so it always
      // acknowledges as `COORDINATOR_DESK_ACKNOWLEDGER_ID` — the one non-unit sender this
      // refusal exempts. Every other unrecognised unitId is still refused.
      if (event.unitId === COORDINATOR_DESK_ACKNOWLEDGER_ID && event.role !== "coordinator") {
        return reject(
          state,
          event,
          "ACKNOWLEDGE_BROADCAST_ALERT coordinator desk acknowledgement requires coordinator role",
        );
      }
      if (event.unitId !== COORDINATOR_DESK_ACKNOWLEDGER_ID && !isRealDesk(state, event.unitId)) {
        return reject(state, event, `ACKNOWLEDGE_BROADCAST_ALERT unitId ${event.unitId} does not name a real unit`);
      }
      if (!isAlertActive(target, event.now)) {
        return reject(state, event, `ACKNOWLEDGE_BROADCAST_ALERT alertId ${event.alertId} is no longer active`);
      }
      if (target.acknowledgedUnits.includes(event.unitId)) {
        return reject(
          state,
          event,
          `ACKNOWLEDGE_BROADCAST_ALERT unit ${event.unitId} has already acknowledged alert ${event.alertId}`,
        );
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const updatedAlerts = existingAlerts.map((a: BroadcastAlert) =>
        a.id === event.alertId ? { ...a, acknowledgedUnits: [...a.acknowledgedUnits, event.unitId] } : a,
      );
      return {
        ...state,
        broadcastAlerts: updatedAlerts,
      };
    }

    case "STAND_DOWN_BROADCAST_ALERT": {
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      const target = existingAlerts.find((a: BroadcastAlert) => a.id === event.alertId);
      if (!target) {
        return reject(state, event, `STAND_DOWN_BROADCAST_ALERT alertId ${event.alertId} not found`);
      }
      // Audit follow-up 2026-09-25: standing down an already-stood-down alert used to silently
      // overwrite `stoodDownAt`/`stoodDownBy` with the new caller's values, discarding the
      // record of who actually stood it down and when.
      if (target.status === "stood_down") {
        return reject(state, event, `STAND_DOWN_BROADCAST_ALERT alertId ${event.alertId} is already stood down`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const updatedAlerts = existingAlerts.map((a: BroadcastAlert) =>
        a.id === event.alertId
          ? {
              ...a,
              status: "stood_down" as const,
              stoodDownAt: event.now,
              stoodDownBy: event.role,
            }
          : a,
      );
      return {
        ...state,
        broadcastAlerts: updatedAlerts,
      };
    }

    case "EXTEND_BROADCAST_ALERT": {
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      const target = existingAlerts.find((a: BroadcastAlert) => a.id === event.alertId);
      if (!target) {
        return reject(state, event, `EXTEND_BROADCAST_ALERT alertId ${event.alertId} not found`);
      }
      // An ended alert stays ended: a stood down or lapsed alert is raised again, not extended.
      if (!isAlertActive(target, event.now)) {
        return reject(state, event, `EXTEND_BROADCAST_ALERT alertId ${event.alertId} is no longer active`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return extendBroadcastAlert(state, target.id, event.now, DEFAULT_BROADCAST_EXTENSION_MINUTES);
    }

    case "ADD_BROADCAST_ALERT_UNITS": {
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      const target = existingAlerts.find((a: BroadcastAlert) => a.id === event.alertId);
      if (!target) {
        return reject(state, event, `ADD_BROADCAST_ALERT_UNITS alertId ${event.alertId} not found`);
      }
      if (!isAlertActive(target, event.now)) {
        return reject(state, event, `ADD_BROADCAST_ALERT_UNITS alertId ${event.alertId} is no longer active`);
      }
      const kind = broadcastKind(target);
      if (kind === "pull_now") {
        return reject(state, event, "ADD_BROADCAST_ALERT_UNITS a Pull now asks the wards on its referral only");
      }
      const named: unknown[] = Array.isArray(event.unitIds) ? [...new Set(event.unitIds as unknown[])] : [];
      // A bed call asks wards only; a directive may also ask ED desks.
      const real = (id: unknown): id is string =>
        typeof id === "string" && (kind === "bed_call" ? findUnit(state, id) !== undefined : isRealDesk(state, id));
      if (named.length === 0 || !named.every(real)) {
        return reject(
          state,
          event,
          kind === "bed_call"
            ? "ADD_BROADCAST_ALERT_UNITS unitIds must name at least one real ward"
            : "ADD_BROADCAST_ALERT_UNITS unitIds must name at least one real ward or ED desk",
        );
      }
      const asked = askedDesks(target, state.units);
      const added = (named as string[]).filter((id) => !asked.includes(id));
      if (added.length === 0) {
        return reject(state, event, "ADD_BROADCAST_ALERT_UNITS this alert already asks every unit named");
      }
      const targetUnitIds = [...asked, ...added];
      const names = targetUnitIds.map((id) => findUnit(state, id)?.name ?? edById(id)?.name ?? id);
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return {
        ...state,
        broadcastAlerts: existingAlerts.map((a) =>
          a.id === target.id
            ? {
                ...a,
                targetUnitIds,
                targetScopeLabel:
                  names.length === 1 ? names[0] : `${names.length} ${kind === "bed_call" ? "wards" : "desks"}`,
              }
            : a,
        ),
      };
    }

    case "RAISE_PULL_NOW": {
      const movement = state.movements.find((candidate) => candidate.id === event.movementId);
      if (!movement) {
        return reject(state, event, `RAISE_PULL_NOW movementId ${event.movementId} not found`);
      }
      if (movement.closure || !PULL_NOW_LIVE_STAGES.includes(movement.stage)) {
        return reject(state, event, "RAISE_PULL_NOW needs a patient still waiting for a bed");
      }
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      if (
        existingAlerts.some(
          (alert) =>
            broadcastKind(alert) === "pull_now" &&
            alert.movementId === movement.id &&
            isAlertActive(alert, event.now) &&
            pullNowStillWaiting(alert, movement),
        )
      ) {
        return reject(state, event, "RAISE_PULL_NOW already live for this patient");
      }
      // The accepting ward, else every ward still considering the referral. D-30 is kept by the
      // role table: only the coordinator raises this, for any hospital's patient.
      const targetUnitIds = pullNowWards(movement, (unitId) => Boolean(findUnit(state, unitId)));
      if (targetUnitIds.length === 0) {
        return reject(state, event, "RAISE_PULL_NOW has no ward to ask, refer the patient to wards first");
      }
      const names = targetUnitIds.map((unitId) => findUnit(state, unitId)?.name ?? unitId);
      const nextSeq = (state.broadcastSequence ?? 0) + 1;
      const newAlert: BroadcastAlert = {
        id: `BCAST-${nextSeq}`,
        kind: "pull_now",
        title: "Pull now",
        message: "Pull this patient into a bed as soon as possible.",
        severity: "critical",
        category: "capacity_gridlock",
        targetScope: "all",
        targetScopeLabel: names.length === 1 ? names[0] : `${names.length} wards`,
        durationMinutes: PULL_NOW_LIVE_MINUTES,
        dispatchedAt: event.now,
        expiresAt: (event.now + PULL_NOW_LIVE_MINUTES) as Instant,
        dispatchedByRole: event.role,
        dispatchedByName: "Bed coordinator",
        status: "active",
        acknowledgedUnits: [],
        replies: [],
        movementId: movement.id,
        targetUnitIds,
        answerBy: (event.now + PULL_NOW_ANSWER_MINUTES) as Instant,
        stageChangesAtDispatch: movement.stageChanges.length,
      };
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      return { ...state, broadcastAlerts: [newAlert, ...existingAlerts], broadcastSequence: nextSeq };
    }

    case "REPLY_BROADCAST_ALERT": {
      const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
      const target = existingAlerts.find((alert) => alert.id === event.alertId);
      if (!target) {
        return reject(state, event, `REPLY_BROADCAST_ALERT alertId ${event.alertId} not found`);
      }
      const pullNowMovement = state.movements.find((candidate) => candidate.id === target.movementId);
      if (
        !isAlertActive(target, event.now) ||
        (broadcastKind(target) === "pull_now" && !pullNowStillWaiting(target, pullNowMovement))
      ) {
        return reject(state, event, `REPLY_BROADCAST_ALERT alertId ${event.alertId} is no longer active`);
      }
      const kind = broadcastKind(target);
      if (kind === "directive") {
        return reject(state, event, "REPLY_BROADCAST_ALERT a directive is acknowledged, not answered");
      }
      if (!isRealDesk(state, event.unitId)) {
        return reject(state, event, `REPLY_BROADCAST_ALERT unitId ${event.unitId} does not name a real unit`);
      }
      if (kind === "pull_now" && !(target.targetUnitIds ?? []).includes(event.unitId)) {
        return reject(state, event, "REPLY_BROADCAST_ALERT this Pull now did not ask that ward");
      }
      if (kind === "bed_call" && !findUnit(state, event.unitId)) {
        return reject(state, event, "REPLY_BROADCAST_ALERT only a ward answers a bed call");
      }
      if (kind === "bed_call" && target.targetUnitIds && !target.targetUnitIds.includes(event.unitId)) {
        return reject(state, event, "REPLY_BROADCAST_ALERT this bed call did not ask that ward");
      }
      const answer = enumValue<string>(kind === "pull_now" ? PULL_NOW_ANSWERS : BED_CALL_ANSWERS, event.answer);
      if (answer === null) {
        return reject(state, event, "REPLY_BROADCAST_ALERT answer must be chosen from this alert's answers");
      }
      const reply: BroadcastReply = { unitId: event.unitId, answer: event.answer, at: event.now, role: event.role };
      if (answer === "can_take") {
        if (!Number.isInteger(event.beds) || (event.beds ?? 0) < 1 || (event.beds ?? 0) > BED_CALL_MAX_BEDS) {
          return reject(
            state,
            event,
            `REPLY_BROADCAST_ALERT beds must be a whole number from 1 to ${BED_CALL_MAX_BEDS}`,
          );
        }
        reply.beds = event.beds;
      }
      if (answer === "after_discharge" || answer === "bed_ready_at") {
        const readyAt = finiteInstant(event.readyAt);
        if (readyAt === null || readyAt <= event.now || readyAt > event.now + READY_AT_AHEAD_LIMIT_MINUTES) {
          return reject(state, event, "REPLY_BROADCAST_ALERT readyAt must be later today or tomorrow");
        }
        reply.readyAt = readyAt as Instant;
      }
      if (answer === "cannot" && kind === "pull_now") {
        if (!event.reason || !REFERRAL_DECLINE_REASONS.includes(event.reason)) {
          return reject(state, event, "REPLY_BROADCAST_ALERT Can't needs a reason from the decline reasons");
        }
        reply.reason = event.reason;
      }
      const current = latestReplies(target).get(event.unitId);
      if (
        current &&
        current.answer === reply.answer &&
        current.beds === reply.beds &&
        current.readyAt === reply.readyAt &&
        current.reason === reply.reason
      ) {
        return reject(state, event, "REPLY_BROADCAST_ALERT that desk already gave this answer");
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const updatedAlerts = existingAlerts.map((alert) =>
        alert.id === target.id
          ? {
              ...alert,
              replies: [...(alert.replies ?? []), reply],
              // Answering is also receipt: the acknowledged count includes every desk that answered.
              acknowledgedUnits: alert.acknowledgedUnits.includes(event.unitId)
                ? alert.acknowledgedUnits
                : [...alert.acknowledgedUnits, event.unitId],
            }
          : alert,
      );
      return { ...state, broadcastAlerts: updatedAlerts };
    }

    default:
      return null;
  }
}

/**
 * Convenience wrapper for tests and direct callers.
 * Returns undefined if the event is rejected.
 */
export function reduceBroadcastEvent(state: WardFlowState, event: WardFlowEvent): WardFlowState | undefined {
  // Same role gate as normal dispatch, so a direct caller cannot skip it.
  if (!EVENT_ROLE[event.type]?.includes(event.role)) return undefined;
  let rejected = false;
  const decision: AuditDecision = { outcome: "accepted", reasonCode: "none" };
  const reject: RejectFn = () => {
    rejected = true;
    decision.outcome = "denied";
    return state;
  };
  const next = reduceBroadcastAlertEvent(state, event, decision, reject);
  if (rejected || decision.outcome === "denied" || !next) {
    return undefined;
  }
  return next;
}

/**
 * Extends an active broadcast alert's expiry by `extensionMinutes` (defaults to +2 hours / 120 minutes) (#25).
 */
function extendBroadcastAlert(
  state: WardFlowState,
  alertId: string,
  now: Instant,
  extensionMinutes: number = DEFAULT_BROADCAST_EXTENSION_MINUTES,
): WardFlowState {
  if (finiteInstant(extensionMinutes) === null || extensionMinutes <= 0) {
    return state;
  }
  const existingAlerts = Array.isArray(state.broadcastAlerts) ? state.broadcastAlerts : [];
  const target = existingAlerts.find((a) => a.id === alertId);
  if (!target || target.status !== "active" || target.expiresAt <= now) {
    return state;
  }
  const baseExpiry = target.expiresAt;
  return {
    ...state,
    broadcastAlerts: existingAlerts.map((a) =>
      a.id === alertId
        ? {
            ...a,
            durationMinutes: a.durationMinutes + extensionMinutes,
            expiresAt: (baseExpiry + extensionMinutes) as Instant,
          }
        : a,
    ),
  };
}

export interface WardBroadcastStandaloneState {
  activeAlert: WardBroadcastAlert | null;
}

export const initialWardBroadcastState: WardBroadcastStandaloneState = {
  activeAlert: null,
};

export type WardBroadcastStandaloneAction =
  | {
      type: "CREATE_BROADCAST_ALERT";
      id: string;
      title?: string;
      message: string;
      severity: BroadcastSeverity;
      author: string;
      now: string | Instant;
      durationMinutes?: number;
    }
  | {
      type: "EXTEND_BROADCAST_ALERT";
      /** The clock the banner reads, so an elapsed alert cannot be revived by extending it. */
      now: string | Instant;
      extensionMinutes?: number;
    }
  | {
      type: "CLEAR_BROADCAST_ALERT";
    };

export function wardBroadcastReducer(
  state: WardBroadcastStandaloneState,
  action: WardBroadcastStandaloneAction,
): WardBroadcastStandaloneState {
  switch (action.type) {
    case "CREATE_BROADCAST_ALERT": {
      if (!action.message.trim()) return state;
      const durationMinutes =
        action.durationMinutes && action.durationMinutes > 0
          ? action.durationMinutes
          : DEFAULT_BROADCAST_DURATION_MINUTES;
      const expiresAt =
        typeof action.now === "number"
          ? ((action.now + durationMinutes) as Instant)
          : new Date(Date.parse(action.now) + durationMinutes * 60_000).toISOString();
      return {
        activeAlert: {
          id: action.id,
          title: action.title ?? action.message.trim(),
          message: action.message.trim(),
          severity: action.severity,
          author: action.author,
          createdAt: action.now,
          expiresAt,
          status: "active",
        },
      };
    }
    case "EXTEND_BROADCAST_ALERT": {
      if (!state.activeAlert) return state;
      if (state.activeAlert.status !== "active") return state;
      const toMs = (value: string | Instant) => (typeof value === "number" ? value * 60_000 : Date.parse(value));
      const expiresMs = toMs(state.activeAlert.expiresAt);
      const nowMs = toMs(action.now);
      if (!Number.isFinite(expiresMs) || !Number.isFinite(nowMs) || expiresMs <= nowMs) return state;
      const ext =
        action.extensionMinutes && action.extensionMinutes > 0
          ? action.extensionMinutes
          : DEFAULT_BROADCAST_EXTENSION_MINUTES;
      const nextExpiresAt =
        typeof state.activeAlert.expiresAt === "number"
          ? ((state.activeAlert.expiresAt + ext) as Instant)
          : new Date(Date.parse(state.activeAlert.expiresAt) + ext * 60_000).toISOString();
      return {
        activeAlert: {
          ...state.activeAlert,
          expiresAt: nextExpiresAt,
        },
      };
    }
    case "CLEAR_BROADCAST_ALERT": {
      return { activeAlert: null };
    }
    default: {
      const _exhaustive: never = action;
      void _exhaustive;
      return state;
    }
  }
}
