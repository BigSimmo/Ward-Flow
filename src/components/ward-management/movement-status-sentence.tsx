import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import { divertedAwaitingRelease, movementStatusLabel } from "@/components/ward-management/ward-stage-copy";
import { useAbsentFromSendingWard } from "./use-absent-from-sending-ward";
import { ABSENT_FROM_SENDING_WARD } from "./ward-source-absence";
import { deskNextStep, type MovementNextStep } from "./movements/movement-next-step";
import type { SenderMovementPartialView } from "./ward-partial-view-contract";

/** Item 51's approved words, for one step: "Next step: Collect · Waiting on: Transport". */
export function nextStepWords(step: Pick<MovementNextStep, "label" | "owner">): string {
  return `Next step: ${step.label} · Waiting on: ${step.owner}`;
}

/**
 * REG-24 (26 Dec 2026): the one sentence for where a person's move is up to. Waiting, Home,
 * Transport, the ward's arrivals and the ED's patient panel all show this, in the stage words the ED board and the patient page use. A diverted
 * person is not coming, so no next step is named (`divertedAwaitingRelease`). `now` and `summary`
 * are the next-step rule's own (D-675): a run-out pull, and a desk whose copy leaves out who was asked.
 */
export function movementStatusSentence(
  movement: Movement,
  now?: Instant,
  summary?: SenderMovementPartialView | null,
): string {
  const status = movementStatusLabel(movement);
  const step = divertedAwaitingRelease(movement) ? null : deskNextStep(movement, summary, now);
  return step ? `${status} · ${nextStepWords(step)}` : status;
}

export function MovementStatusSentence({
  movement,
  now,
  summary,
  className,
}: {
  movement: Movement;
  now?: Instant;
  summary?: SenderMovementPartialView | null;
  className?: string;
}) {
  const absent = useAbsentFromSendingWard()(movement);
  return (
    <p className={className} data-testid={`movement-status-sentence-${movement.id}`}>
      {absent ? `${ABSENT_FROM_SENDING_WARD} · ` : null}
      {movementStatusSentence(movement, now, summary)}
    </p>
  );
}
