import { isAlertLive } from "./alerts/global-alert-view";
import { broadcastKind, latestReplies } from "./alerts/ward-broadcast-model";
import type { Instant } from "./ward-clock";
import type { WardFlowState } from "./ward-flow-reducer";
import type { UnwindRecord } from "./ward-model-movement-parts";

/**
 * PHONE ALERTS FOR THE OFFICER AND COMMUNITY DESKS (role access plan v2, D-80). Neither desk owns
 * act-now rows, so each hears the changes its own work turns on instead: an officer a job that is
 * new, changed or ended, a community team a referral it sent being answered and a client
 * being admitted or leaving a ward.
 *
 * The push service announces ids that were not there at the last evaluation, so each alert is an
 * id that holds while its condition does. A changed booking is a new id. Ended jobs and community
 * updates stay for `ROLE_ALERT_WINDOW_MINUTES`, long enough to retry delivery. Ids carry record
 * ids and fixed words only, never typed text.
 */
export const ROLE_ALERT_WINDOW_MINUTES = 12 * 60;

export type RoleAlertKind = "job" | "community" | "pull-now";

export type RoleAlert = {
  readonly id: string;
  readonly kind: RoleAlertKind;
  readonly movementId?: string;
  readonly ended?: true;
  /** Internal routing for this particular ended job. Always omitted from push payloads. */
  readonly destinationUnitId?: string;
};

/** FNV-1a, so a booking's typed CAD number shapes the id without ever appearing in it. */
function fingerprint(parts: readonly (string | number | boolean | undefined)[]): string {
  let hash = 0x811c9dc5;
  for (const char of parts.map((part) => String(part ?? "")).join("\u0000")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

const recent = (at: Instant | null | undefined, now: Instant) =>
  at !== null && at !== undefined && at <= now && now - at < ROLE_ALERT_WINDOW_MINUTES;

function endedJobAlert(
  movementId: string,
  jobId: string,
  at: Instant,
  destinationUnitId: string | undefined,
  stoppedAt?: Instant,
): RoleAlert {
  const ended = fingerprint([jobId, at, stoppedAt]);
  return { id: `job:${movementId}:ended:${ended}`, kind: "job", movementId, ended: true, destinationUnitId };
}

/** D-34 historically wrote the cancellation followed immediately by the matching ward withdrawal,
 * with a pull release in between if applicable. Only that operation can supply the old destination. */
function cancelledDestinationUnit(unwinds: readonly UnwindRecord[], index: number): string | undefined {
  const cancelled = unwinds[index];
  if (cancelled.unitId !== undefined) return cancelled.unitId;
  const matches = (entry: UnwindRecord | undefined) =>
    entry?.at === cancelled.at && entry.by === cancelled.by && entry.reason === cancelled.reason;
  const next = unwinds[index + 1];
  const withdrawal = next?.kind === "pull_released" && matches(next) ? unwinds[index + 2] : next;
  if (withdrawal?.kind === "acceptance_withdrawn" && matches(withdrawal)) return withdrawal.unitId;
  return undefined;
}

/**
 * L17-3: a cancellation or stop gets its own alert while recent. A movement can keep the job with a
 * cancellation timestamp or remove it and record the cancellation in its unwind history. A later
 * booking has its own alert, alongside any cancellations still in the alert window.
 */
export function jobAlerts(state: Pick<WardFlowState, "movements">, now?: Instant): RoleAlert[] {
  const alerts = new Map<string, RoleAlert>();
  for (const movement of state.movements) {
    const job = movement.transport;
    if (now !== undefined) {
      const unwinds = movement.unwinds ?? [];
      let retainedInHistory = false;
      for (const [index, unwind] of unwinds.entries()) {
        if (unwind.kind !== "transport_cancelled" || !unwind.transportId || !recent(unwind.at, now)) continue;
        // Some cancellations write both. Preserve the retained job's id, including any stop time.
        const retained = job?.id === unwind.transportId && job.cancelledAt === unwind.at;
        retainedInHistory ||= retained;
        const alert = endedJobAlert(
          movement.id,
          unwind.transportId,
          unwind.at,
          cancelledDestinationUnit(unwinds, index),
          retained ? job.stoppedAt : undefined,
        );
        alerts.set(alert.id, alert);
      }
      if (
        !retainedInHistory &&
        job?.cancelledAt !== undefined &&
        job.arrivedAt === undefined &&
        recent(job.cancelledAt, now)
      ) {
        // A closed journey with a retained job, such as STOP_TRANSPORT, cannot acquire a new destination.
        const destination = movement.closure ? movement.acceptedUnitId : undefined;
        const alert = endedJobAlert(movement.id, job.id, job.cancelledAt, destination, job.stoppedAt);
        alerts.set(alert.id, alert);
      }
    }
    if (
      job === undefined ||
      job.arrivedAt !== undefined ||
      job.cancelledAt !== undefined ||
      movement.closure !== undefined
    )
      continue;
    const booking = fingerprint([
      job.id,
      job.provider,
      job.escortRequired,
      job.estimatedAt,
      job.transportLegalStatus,
      job.formRequired,
      job.cadNumber,
    ]);
    const id = `job:${movement.id}:${booking}`;
    alerts.set(id, { id, kind: "job", movementId: movement.id });
  }
  return [...alerts.values()];
}

function destinationKey(destination: WardFlowState["referrals"][number]["destinations"][number]["destination"]) {
  switch (destination.kind) {
    case "psychiatric_ward":
      return fingerprint([destination.kind, destination.unitId]);
    case "emergency_department":
      return fingerprint([destination.kind, destination.edId]);
    case "community_team":
      return fingerprint([destination.kind, destination.teamName]);
  }
}

/** A community team's referral answered, and stays admitted or left, in the last window. */
export function communityAlerts(state: Pick<WardFlowState, "referrals" | "admissions">, now: Instant): RoleAlert[] {
  const alerts: RoleAlert[] = [];
  for (const referral of state.referrals) {
    if (referral.source !== "community") continue;
    // Named by the destination and the answer's time, not its place in the list, so a desk's
    // trimmed copy of the referral gives the same id as the whole record, and two wards answering
    // in the same minute are two alerts. A team's name is hashed, never written into the id.
    for (const line of referral.destinations)
      if ((line.state === "accepted" || line.state === "declined") && recent(line.decidedAt, now))
        alerts.push({
          id: `answered:${referral.id}:${destinationKey(line.destination)}:${line.decidedAt}:${line.state}`,
          kind: "community",
        });
  }
  for (const admission of state.admissions) {
    if (recent(admission.arrivedAt, now)) alerts.push({ id: `admitted:${admission.id}`, kind: "community" });
    if (recent(admission.leftAt, now)) alerts.push({ id: `left:${admission.id}`, kind: "community" });
  }
  // Two answers in the same millisecond share an id; the push tables take each id once.
  return [...new Map(alerts.map((alert) => [alert.id, alert])).values()];
}

/**
 * D-329 item 3 (Josh, 1 Dec 2026): a Pull now reaches an asked ward's phone the moment it is sent,
 * not only once its answer time passes (that later red row keeps its own id). One push-only id per
 * live Pull now that no asked ward has answered, named by the broadcast alert's id, so it is
 * announced once, stops when a ward answers or the alert ends, and never appears on a screen.
 * Ids carry a record id and fixed words only.
 */
export function pullNowSentAlerts(
  state: Pick<WardFlowState, "movements" | "broadcastAlerts">,
  now: Instant,
): RoleAlert[] {
  const alerts: RoleAlert[] = [];
  for (const alert of state.broadcastAlerts ?? []) {
    if (broadcastKind(alert) !== "pull_now" || alert.movementId === undefined) continue;
    if (!isAlertLive(alert, state.movements, now)) continue;
    const answered = latestReplies(alert);
    if ((alert.targetUnitIds ?? []).some((unitId) => answered.has(unitId))) continue;
    alerts.push({ id: `pull-now-sent-${alert.id}`, kind: "pull-now", movementId: alert.movementId });
  }
  return alerts;
}
