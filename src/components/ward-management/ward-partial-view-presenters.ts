import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { movementNextStep } from "./movements/movement-next-step";
import type { Movement, Referral, ReferralState } from "./ward-model";
import type { SenderMovementPartialView, SenderReferralPartialView } from "./ward-partial-view-contract";
import {
  RECENTLY_DECIDED_DISPLAY_LIMIT,
  decidedReferrals,
  referralClosedByEd,
  referralDecidedAt,
  referralQueueOrder,
  referralState,
  referralWithdrawable,
  referralWithdrawn,
} from "./ward-referrals";

/** Undefined preserves the existing record presentation. Null means that this sender requires
 * a summary but its current bound response is unavailable. Neither case invents domain arms. */
export type SenderReferralPresentation = SenderReferralPartialView | null | undefined;

export type ReferralPresentation =
  | { readonly kind: "unavailable" }
  | {
      readonly kind: "record" | "sender";
      readonly state: ReferralState;
      readonly withdrawn: boolean;
      /** R2-15-07: closed by the ED it was sent to, so nothing waits, though `state` reads queued. */
      readonly closed: boolean;
      readonly decidedAt: number | null;
      /** Display hint only. Existing role gates and full-source command checks still apply. */
      readonly canWithdraw: boolean;
    };

export function referralPresentation(
  referral: Referral,
  summary: SenderReferralPresentation,
  movements?: readonly Movement[],
): ReferralPresentation {
  if (summary === null || (summary !== undefined && summary.id !== referral.id)) return { kind: "unavailable" };
  if (summary !== undefined)
    return {
      kind: "sender",
      state: summary.state,
      withdrawn: summary.withdrawn,
      // The projector dates a queued referral only when it is closed.
      closed: summary.state === "queued" && !summary.withdrawn && summary.decidedAt !== null,
      decidedAt: summary.decidedAt,
      canWithdraw: summary.canWithdraw,
    };
  return {
    kind: "record",
    state: referralState(referral),
    withdrawn: referralWithdrawn(referral),
    closed: referralClosedByEd(referral),
    decidedAt: referralDecidedAt(referral) ?? null,
    canWithdraw: referralWithdrawable(referral, movements ? [...movements] : undefined),
  };
}

/** Presentation collections, never inputs to a reducer or permission decision. Unavailable
 * records remain explicit rather than being classified as queued or decided from empty arms. */
export function referralPresentationLists(
  referrals: readonly Referral[],
  summaryFor: (referral: Referral) => SenderReferralPresentation,
) {
  const entries = referrals.map((referral) => ({
    referral,
    presentation: referralPresentation(referral, summaryFor(referral)),
  }));
  const ordinary = entries.filter(({ presentation }) => presentation.kind === "record").map(({ referral }) => referral);
  const ordinaryQueue = new Set(referralQueueOrder(ordinary).map(({ id }) => id));
  const ordinaryDecided = new Set(decidedReferrals(ordinary).map(({ id }) => id));
  const queued = entries
    .filter(({ referral, presentation }) =>
      presentation.kind === "sender"
        ? presentation.state === "queued" && !presentation.withdrawn && !presentation.closed
        : presentation.kind === "record" && ordinaryQueue.has(referral.id),
    )
    .map(({ referral }) => referral)
    // D-32's queue order, the same as `referralQueueOrder`: longest wait first, then id (H-0330).
    .sort((a, b) => a.raisedAt - b.raisedAt || byRecordOrder(a, b));
  const decidedEntries = entries.filter(({ referral, presentation }) =>
    presentation.kind === "sender"
      ? presentation.state !== "queued" || presentation.withdrawn || presentation.closed
      : presentation.kind === "record" && ordinaryDecided.has(referral.id),
  );
  const decidedNewestFirst = [...decidedEntries]
    .sort(
      (a, b) =>
        (b.presentation.kind === "unavailable" ? -Infinity : (b.presentation.decidedAt ?? -Infinity)) -
        (a.presentation.kind === "unavailable" ? -Infinity : (a.presentation.decidedAt ?? -Infinity)),
    )
    .map(({ referral }) => referral);
  return {
    queued,
    decided: decidedEntries.map(({ referral }) => referral),
    /** Uncapped, so a screen that leaves some out can still fill its ten rows. */
    decidedNewestFirst,
    recentlyDecided: decidedNewestFirst.slice(0, RECENTLY_DECIDED_DISPLAY_LIMIT),
    unavailable: entries
      .filter(({ presentation }) => presentation.kind === "unavailable")
      .map(({ referral }) => referral),
  };
}

export function movementPresentation(
  movement: Movement,
  summary: SenderMovementPartialView | null | undefined,
):
  | { readonly kind: "unavailable" }
  | { readonly kind: "record"; readonly nextStep: SenderMovementPartialView["nextStep"] }
  | {
      readonly kind: "sender";
      readonly progress: SenderMovementPartialView["progress"];
      readonly nextStep: SenderMovementPartialView["nextStep"];
    } {
  if (summary === null || (summary !== undefined && summary.id !== movement.id)) return { kind: "unavailable" };
  if (summary !== undefined) return { kind: "sender", progress: summary.progress, nextStep: summary.nextStep };
  return { kind: "record", nextStep: movementNextStep(movement)?.kind ?? "none" };
}

export type MovementPresentation = ReturnType<typeof movementPresentation>;
export function movementProgressText(presentation: MovementPresentation): string | undefined {
  if (presentation.kind === "record") return undefined;
  if (presentation.kind === "unavailable") return "Progress unavailable";
  return {
    not_requested: "Not requested",
    awaiting_answer: "Awaiting an answer",
    none_found: "No accepting destination",
    withdrawn: "Withdrawn",
    accepted: "Accepted",
    escalated: "Escalated",
  }[presentation.progress];
}
