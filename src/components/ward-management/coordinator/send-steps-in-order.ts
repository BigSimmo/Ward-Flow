import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardCommandDispatch, WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { LEGACY_ATOMIC_URGENCY_REFUSAL } from "@/components/ward-management/ward-shared-pending-command";
import { wardCommandFailure } from "@/components/ward-management/ward/use-ward-command-completion";

/**
 * Engine audit item 7 (1 Dec 2026): once the first step is recorded and a later one is still to be
 * sent or confirmed, closing the tab would strand the person with half a save. The browser's own
 * "Leave site?" dialog guards exactly that stretch and is removed the moment the steps settle.
 */
function guardUnfinishedSteps(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const leave = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = "";
  };
  window.addEventListener("beforeunload", leave);
  return () => window.removeEventListener("beforeunload", leave);
}

/**
 * Clinical-safety audit (1 Nov 2026): sends each step only once the one before it is recorded, then
 * reports the first step that was not, with its answer. A step after a refusal is never sent, so a
 * form is never recorded against a legal status that was refused.
 */
export function sendStepsInOrder(
  dispatch: WardCommandDispatch,
  steps: readonly WardFlowEvent[],
  done: (failed: { index: number; failure: string } | undefined) => void,
  index = 0,
  release?: () => void,
): void {
  const step = steps[index];
  if (step === undefined) {
    release?.();
    return done(undefined);
  }
  const next = (outcome: WardCommandOutcome | void) => {
    if (
      steps.length === 1 &&
      step.type === "CHANGE_URGENCY" &&
      step.clearUrgentFlag === true &&
      outcome?.status === "refused" &&
      outcome.message === LEGACY_ATOMIC_URGENCY_REFUSAL &&
      outcome.isCurrent?.() !== false
    ) {
      // The previous server rejected the envelope before saving. Send the legacy sequence,
      // keeping the urgent flag in place until the tier change is confirmed.
      const changeTier = { ...step };
      delete changeTier.clearUrgentFlag;
      const clearFlag = {
        type: "CLEAR_MOVEMENT_URGENT_FLAG" as const,
        role: step.role,
        now: step.now,
        movementId: step.movementId,
      };
      return sendStepsInOrder(dispatch, [changeTier, clearFlag], (failed) =>
        done(
          failed?.index === 1
            ? { index, failure: `Urgency tier recorded. Clearing the urgent flag was not confirmed. ${failed.failure}` }
            : failed,
        ),
      );
    }
    const failure = wardCommandFailure(outcome ?? undefined);
    if (failure) {
      release?.();
      done({ index, failure });
    } else {
      // Only the stretch after the first step is recorded and before the last settles is guarded.
      const guard = release ?? (index + 1 < steps.length ? guardUnfinishedSteps() : undefined);
      sendStepsInOrder(dispatch, steps, done, index + 1, guard);
    }
  };
  let result: ReturnType<WardCommandDispatch>;
  try {
    result = dispatch(step);
  } catch {
    return next({ commandId: "", status: "failed" });
  }
  if (result && "then" in result) result.then(next, () => next({ commandId: "", status: "failed" }));
  else next(result);
}
