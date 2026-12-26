"use client";

import { delayChaseText, holdUpChaseOf } from "./ward-delayed-discharge";
import { useWardFlowClock, useWardFlowSelect } from "./ward-flow-provider";

/**
 * FR-18 (D-708): who chases a stay's hold-up and by which day ("Social work · chase by 6 Dec"), for
 * the line beside the hold-up. Renders nothing when neither is recorded.
 */
export function HoldUpChaseText({ admissionId, className }: { admissionId: string; className?: string }) {
  const { admissions, dayZero } = useWardFlowSelect("admissions", "dayZero");
  const chase = holdUpChaseOf(
    admissions.find((stay) => stay.id === admissionId),
    useWardFlowClock(),
  );
  const text = chase ? delayChaseText(chase, dayZero) : null;
  return text ? (
    <span className={className} data-testid={`hold-up-chase-${admissionId}`}>
      {text}
    </span>
  ) : null;
}
