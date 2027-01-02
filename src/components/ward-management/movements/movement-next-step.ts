import { escalationContactLabel } from "@/components/ward-management/ward-change-reasons";
import { transportLeg, transportNeedState } from "@/components/ward-management/ward-derivations";
import { bedHoldLapsed } from "@/components/ward-management/ward-bed-hold";
import { noWardYet } from "@/components/ward-management/figures/bed-demand";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import { divertedAwaitingRelease } from "@/components/ward-management/ward-stage-copy";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { refusalDeclines, wardsOwingAnswer } from "@/components/ward-management/ward-waitlist";

/**
 * Movements overhaul (9 Oct 2026, option A): the one next step for an open movement and who owns
 * it, read only from the record's own stage, referrals, declines, escalation and transport leg.
 *
 * `kind` says what the Movements page may do about it. Only the coordinator's own steps carry an
 * action. Pull and refer open the Patient page, where the pull (with its gate checks and override
 * reason) and referral forms live; escalate opens the coordinator screen focused on the movement,
 * where the escalation picker lives (see `nextStepTarget`). Every other step belongs to
 * another team (ED, the receiving ward or transport), so the page names the owner and offers
 * nothing it is not allowed to record. "Chase the ward" stays out (owner ruling, 12 Sep 2026).
 */
export type MovementNextStep = {
  label: string;
  /** The button's words, when `label` says how things stand rather than what to do (D-677). */
  action?: string;
  owner: string;
  kind: "refer" | "escalate" | "pull" | "wait";
};

const COORDINATOR_OWNER = "Coordinator";
/** R2-7-08 (D-651): escalating tells nobody, so the step is the ring still owed, and `owner` is who to ring. */
export const ESCALATED_STEP_LABEL = "Ring: escalation recorded only";
export const WARD_ANSWER: MovementNextStep = { label: "Ward answer", owner: "Receiving ward", kind: "wait" };

/**
 * `now` lets the rule see a pull that has run out; every screen that names the owner passes it. D-675:
 * a pull run out and a diverted journey are the bed coordinator's, as in the alert owners Josh approved.
 * `noEligibleWard` is the shared "No eligible bed" alert for this person (`useNoEligibleWard`): L11-6,
 * no ward suits them, so no screen says to ask one (REG-59).
 */
export function movementNextStep(movement: Movement, now?: Instant, noEligibleWard = false): MovementNextStep | null {
  if (movement.closure !== undefined) return null;
  if (divertedAwaitingRelease(movement)) return { label: "Review the bed", owner: COORDINATOR_OWNER, kind: "pull" };
  if (movement.stage === "pulled" && now !== undefined && bedHoldLapsed(movement.pullExpiresAt, now))
    return { label: "Move or release", owner: COORDINATOR_OWNER, kind: "pull" };
  const escalated: MovementNextStep | null = movement.escalation
    ? { label: ESCALATED_STEP_LABEL, owner: escalationContactLabel(movement.escalation.contact), kind: "wait" }
    : null;
  if (noEligibleWard && noWardYet(movement))
    return escalated ?? { label: "Record escalation", owner: COORDINATOR_OWNER, kind: "escalate" };
  switch (movement.stage) {
    case "placement_requested":
      return { label: "Ask wards", owner: COORDINATOR_OWNER, kind: "refer" };
    case "destination_review": {
      if (escalated) return escalated;
      // A live request means a ward still owes an answer, whatever earlier wards said, unless every
      // ward still asked has answered with its wait list (D-677): then asking more is the next step.
      // With no request left, every ward asked has declined (or the request was withdrawn): escalate.
      if (wardsOwingAnswer(movement).length > 0) return WARD_ANSWER;
      const waitlisted = movement.referredUnitIds.length;
      if (waitlisted > 0)
        return {
          label: `Wait-listed by ${waitlisted} ${waitlisted === 1 ? "ward" : "wards"}`,
          action: "Ask more wards",
          owner: COORDINATOR_OWNER,
          kind: "refer",
        };
      return refusalDeclines(movement).length > 0
        ? { label: "Escalate", owner: COORDINATOR_OWNER, kind: "escalate" }
        : { label: "Ask wards", owner: COORDINATOR_OWNER, kind: "refer" };
    }
    case "accepted_awaiting_bed":
      return movement.acceptedUnitId === undefined
        ? WARD_ANSWER
        : { label: "Pull the bed", owner: COORDINATOR_OWNER, kind: "pull" };
    case "pulled":
      // WF-J04 (Josh, 8 Nov 2026): with no transport needed the ward records arrival straight from pulled.
      return transportNeedState(movement) === "not_needed"
        ? { label: "Arrival", owner: "Receiving ward", kind: "wait" }
        : {
            label: "Mark ready to move",
            owner: movement.originUnitId ? "Sending ward" : (movement.originCommunity?.teamName ?? "ED team"),
            kind: "wait",
          };
    case "handover_ready": {
      const leg = transportLeg(movement.transport);
      if (leg === undefined) {
        return transportNeedState(movement) === "not_needed"
          ? { label: "Arrival", owner: "Receiving ward", kind: "wait" }
          : { label: "Record transport booking", owner: "ED or ward", kind: "wait" };
      }
      if (leg === "Requested") return { label: "Transport accept", owner: movement.transport!.provider, kind: "wait" };
      if (leg === "Accepted") return { label: "On the way to collect", owner: "Transport", kind: "wait" };
      if (leg === "On the way to collect") return { label: "Collect", owner: "Transport", kind: "wait" };
      if (leg === "Cancelled") return { label: "Rebook transport", owner: "ED or ward", kind: "wait" };
      return { label: "Arrival", owner: "Receiving ward", kind: "wait" };
    }
    case "moving":
      // FE-02: a diverted person is not coming to the ward, so nobody waits to check them in.
      if (movement.transport?.diversion)
        return { label: "Release pulled bed", owner: "Coordinator or ward", kind: "wait" };
      return { label: "Check in", owner: "Receiving ward", kind: "wait" };
    case "arrived":
      return null;
  }
}

/**
 * The same step for a desk whose copy may leave out the wards asked (D-675). `summary` is that desk's
 * sender summary: `undefined` when the copy is whole, `null` when the summary is needed but missing.
 * Null when this desk cannot tell, so no screen names someone from a gap in its own copy.
 */
export function deskNextStep(
  movement: Movement,
  summary: SenderMovementPartialView | null | undefined,
  now?: Instant,
  noEligibleWard = false,
): MovementNextStep | null {
  const step = movementNextStep(movement, now, noEligibleWard);
  if (summary === undefined || step === null || movement.acceptedUnitId !== undefined) return step;
  // Only the steps read from who was asked can be wrong in a cut-down copy; the later ones are not.
  const escalated = step.label === ESCALATED_STEP_LABEL;
  if (step.kind === "wait" && step !== WARD_ANSWER && !escalated) return step;
  if (summary === null) return wardsOwingAnswer(movement).length > 0 ? step : null;
  switch (summary.nextStep) {
    case "refer":
      return {
        label: summary.destinationStatus === "awaiting_answer" ? "Ask more wards" : "Ask wards",
        owner: COORDINATOR_OWNER,
        kind: "refer",
      };
    case "escalate":
      return { label: "Escalate", owner: COORDINATOR_OWNER, kind: "escalate" };
    case "pull":
      return { label: "Pull the bed", owner: COORDINATOR_OWNER, kind: "pull" };
    case "wait":
      if (summary.progress !== "escalated") return WARD_ANSWER;
      return escalated ? step : null;
    case "none":
      return null;
  }
}

/** What a step's button says. */
export function nextStepAction(step: MovementNextStep): string {
  return step.action ?? step.label;
}

/** True when the next step is the coordinator's own, so it belongs in "Next in my queue". */
export function isCoordinatorStep(step: MovementNextStep | null): step is MovementNextStep {
  return step !== null && step.owner === COORDINATOR_OWNER;
}

/**
 * The Movements act card's words for the bed coordinator's next steps (`isCoordinatorStep`).
 * U4 (friction review, 30 Nov 2026): the figure counts the coordinator's steps on every desk, so
 * only the coordinator's own desk calls it "your queue". A ward desk read "1 in your queue, waiting
 * on you" beside its own Referrals count; another desk now reads whose steps they are.
 */
export function coordinatorQueueWords(
  count: number,
  coordinatorDesk: boolean,
): { title: string; sub?: string; action: string } {
  return coordinatorDesk
    ? // U21 (Q4, Josh 30 Nov 2026): the figure says whose it is. No sub-line: "In your queue" only
      // repeated the button, "Next in my queue".
      { title: `${count} waiting on you`, action: "Open next" }
    : {
        title: `${count} waiting on the bed coordinator`,
        sub: "Next steps for the bed coordinator",
        action: "Open next",
      };
}

/** The Patient page for reviewing a movement before choosing Ask wards. */
export function askWardsHref(movementId: string): string {
  return movementHref(movementId);
}

/** D-670: the Patient page with its pull panel already open (`?pull=1`, read once and cleared there). */
export function pullBedHref(movementId: string): string {
  return `${movementHref(movementId)}?pull=1`;
}

/** Where a coordinator step is recorded: escalation lives on the coordinator screen, the rest on the Patient page. */
export function nextStepTarget(step: MovementNextStep, movementId: string): { href: string; where: string } {
  // D-77, revised 8 Nov 2026 (Josh): Ask wards opens the Patient peek over the page (PatientPeekLink);
  // in a new tab the Patient page shows travel and legal status before the user opens Ask wards.
  if (step.kind === "refer") return { href: askWardsHref(movementId), where: "the Patient page" };
  return step.kind === "escalate"
    ? { href: "/bedchart", where: "the coordinator screen" }
    : { href: movementHref(movementId), where: "the Patient page" };
}
