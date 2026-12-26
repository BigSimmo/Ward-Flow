import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { clinicallyReadyOf } from "@/components/ward-management/ward-delayed-discharge";

import { admissionStagePosition } from "./statistics-derivations";

/** Two counts "held up" leaves out: it reads the recorded hold-up reason only. */
export type HeldUpContext = { readyWithReason: number; pastExpected: number };

/**
 * Shown beside "held up", so "none" is never read as "nobody is delayed" (REG-301). The same people
 * can be in more than one of the three, so they are never added together.
 */
export function heldUpContext(admissions: readonly Admission[], now: Instant): HeldUpContext {
  const staying = admissions.filter((admission) => admissionStagePosition(admission) !== "ended");
  return {
    readyWithReason: staying.filter((admission) => clinicallyReadyOf(admission, now) !== null).length,
    pastExpected: staying.filter(
      (admission) => admission.expectedDischargeAt !== null && admission.expectedDischargeAt < now,
    ).length,
  };
}

export function HeldUpContextLine({ context, className }: { context: HeldUpContext; className?: string }) {
  return (
    <p className={className} data-testid="ward-statistics-held-up-context">
      Counted separately: {context.readyWithReason} clinically ready with a delay reason, {context.pastExpected} past
      their expected date.
    </p>
  );
}
