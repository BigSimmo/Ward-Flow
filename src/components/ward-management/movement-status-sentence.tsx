import type { Movement } from "@/components/ward-management/ward-model";
import { divertedAwaitingRelease, movementStatusLabel } from "@/components/ward-management/ward-stage-copy";
import { movementNextStep, type MovementNextStep } from "./movements/movement-next-step";

/** Item 51's approved words, for one step: "Next step: Collect · Waiting on: Transport". */
export function nextStepWords(step: Pick<MovementNextStep, "label" | "owner">): string {
  return `Next step: ${step.label} · Waiting on: ${step.owner}`;
}

/**
 * REG-24 (26 Dec 2026): the one sentence for where a person's move is up to. Waiting, Home and
 * Transport all show this, in the stage words the ED board and the patient page use. A diverted
 * person is not coming, so no next step is named (`divertedAwaitingRelease`).
 */
export function movementStatusSentence(movement: Movement): string {
  const status = movementStatusLabel(movement);
  const step = divertedAwaitingRelease(movement) ? null : movementNextStep(movement);
  return step ? `${status} · ${nextStepWords(step)}` : status;
}

export function MovementStatusSentence({ movement, className }: { movement: Movement; className?: string }) {
  return (
    <p className={className} data-testid={`movement-status-sentence-${movement.id}`}>
      {movementStatusSentence(movement)}
    </p>
  );
}
