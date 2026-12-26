import { isAlertLive } from "./alerts/global-alert-view";
import { broadcastKind, latestReplies } from "./alerts/ward-broadcast-model";
import type { Instant } from "./ward-clock";
import type { Admission } from "./ward-admissions";
import type { Referral, ReferralAddressing } from "./ward-model";
import type { WardFlowState } from "./ward-flow-reducer";
import { cancelledDestinationUnit, retainedCancellationDestination } from "./ward-transport-cancellation";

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

const recent = (at: Instant | null | undefined, now: Instant): at is Instant =>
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
          cancelledDestinationUnit(unwinds, index) ??
            (retained ? retainedCancellationDestination(movement) : undefined),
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
        const alert = endedJobAlert(
          movement.id,
          job.id,
          job.cancelledAt,
          retainedCancellationDestination(movement),
          job.stoppedAt,
        );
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

export type CommunityUpdate =
  | { kind: "answered"; at: Instant; referral: Referral; line: ReferralAddressing; place: string }
  | { kind: "admitted" | "left"; at: Instant; admission: Admission };

/**
 * What a community team's phone alert covers (D-80): its referral answered, and stays admitted or
 * left, in the last window. Q72 (D-685): the alert (`communityAlerts`) and the Referrals list it
 * opens both read this, so the page always lists the change that was sent.
 */
export function communityUpdates(
  state: { readonly referrals: readonly Referral[]; readonly admissions: readonly Admission[] },
  now: Instant,
): CommunityUpdate[] {
  const updates: CommunityUpdate[] = [];
  for (const referral of state.referrals) {
    if (referral.source !== "community") continue;
    // D-657: the sending team's copy names no ward, so only there does the place in the list tell
    // two wards apart. That copy keeps every line, in order.
    referral.destinations.forEach((line, index) => {
      if ((line.state !== "accepted" && line.state !== "declined") || !recent(line.decidedAt, now)) return;
      const unnamedWard = line.destination.kind === "psychiatric_ward" && line.destination.unitId === undefined;
      const place = unnamedWard ? `ward-${index + 1}` : destinationKey(line.destination);
      updates.push({ kind: "answered", at: line.decidedAt, referral, line, place });
    });
  }
  for (const admission of state.admissions) {
    if (recent(admission.arrivedAt, now)) updates.push({ kind: "admitted", at: admission.arrivedAt, admission });
    if (recent(admission.leftAt, now)) updates.push({ kind: "left", at: admission.leftAt, admission });
  }
  return updates;
}

/** A community team's referral answered, and stays admitted or left, in the last window. */
export function communityAlerts(state: Pick<WardFlowState, "referrals" | "admissions">, now: Instant): RoleAlert[] {
  // Named by the destination and the answer's time, not its place in the list, so a desk's
  // trimmed copy of the referral gives the same id as the whole record, and two wards answering
  // in the same minute are two alerts. A team's name is hashed, never written into the id.
  const alerts = communityUpdates(state, now).map((update): RoleAlert => ({
    id:
      update.kind === "answered"
        ? `answered:${update.referral.id}:${update.place}:${update.at}:${update.line.state}`
        : `${update.kind}:${update.admission.id}`,
    kind: "community",
  }));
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
