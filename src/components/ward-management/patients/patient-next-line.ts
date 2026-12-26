"use client";

import { deskNextStep, nextStepAction } from "@/components/ward-management/movements/movement-next-step";
import type { Movement } from "@/components/ward-management/ward-model";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";

/**
 * Item 51 (mock-up): the one line under a person's name, "Next step: <step> · Waiting on: <who>".
 * D-675: the step and who it waits on are the Movements rule, so this page, Movements and Handover
 * never name different people. When this desk's copy cannot say, the step is the page's own
 * (`fallbackStep`) and nobody is named.
 */
export function nextStepLine(
  movement: Movement,
  now: number,
  summary: SenderMovementPartialView | null | undefined,
  fallbackStep: string | undefined,
): string | null {
  const step = deskNextStep(movement, summary, now);
  if (step)
    return `Next step: ${nextStepAction(step)}${step.action ? ` · ${step.label}` : ""} · Waiting on: ${step.owner}`;
  return fallbackStep ? `Next step: ${fallbackStep} · Waiting on: no one named` : null;
}

/** This person's next-step line, for what this desk may see of who was asked. */
export function usePersonNextLine(
  movement: Movement | undefined,
  now: number,
  fallbackStep: string | undefined,
): string | null {
  const sender = useSenderPresentation();
  return movement ? nextStepLine(movement, now, sender.movementFor(movement), fallbackStep) : null;
}
