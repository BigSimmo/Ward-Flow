"use client";

import { Checkbox } from "@/components/wf";
import { WARD_RANG_LABEL } from "@/components/ward-management/ward-rang";

/** FE-66: beside a ward's answer that the coordinator records. Optional; starts unticked. */
export function WardRangTick({
  wardName,
  checked,
  onChange,
  testId,
}: {
  /** Names the ward for a screen reader when several wards are listed. */
  wardName?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  testId: string;
}) {
  return (
    <Checkbox
      label={WARD_RANG_LABEL}
      aria-label={wardName ? `${WARD_RANG_LABEL}, ${wardName}` : undefined}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      data-testid={testId}
    />
  );
}
