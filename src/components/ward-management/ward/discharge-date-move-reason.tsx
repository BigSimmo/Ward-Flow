"use client";

import { ChipGroup, FilterChip } from "@/components/wf";
import { DELAYED_DISCHARGE_REASONS, type DelayedDischargeReason } from "../ward-admissions";

/**
 * D-339 item 4 (Josh, 1 Dec 2026): moving an expected discharge date asks an optional reason, chosen
 * from the D-101 delay reasons and never typed. Tap a reason again to clear it. The reason is
 * shown only when a date is already recorded, because setting a first date is not a move.
 */
export function DischargeDateMoveReason({
  value,
  onChange,
  unavailable,
}: {
  value: DelayedDischargeReason | null;
  onChange: (next: DelayedDischargeReason | null) => void;
  unavailable?: boolean;
}) {
  return (
    <ChipGroup label="Reason for the move, optional">
      {DELAYED_DISCHARGE_REASONS.map((reason) => (
        <FilterChip
          key={reason}
          pressed={value === reason}
          {...(unavailable ? { unavailable } : {})}
          onPressedChange={(on) => onChange(on ? reason : null)}
        >
          {reason}
        </FilterChip>
      ))}
    </ChipGroup>
  );
}
