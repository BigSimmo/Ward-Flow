"use client";

import type { Instant } from "@/components/ward-management/ward-clock";
import { aboutClock, expectedBedTimeChoices } from "@/components/ward-management/ward-expected-bed-time";
import { ListPicker } from "@/components/wf";

/** What both accept boxes say about the bed (FE-27): a yes names no bed, whatever the ward has ready. */
export const ACCEPT_NAMES_NO_BED = "Accepting does not allocate a bed.";

/** FE-27: the ward's own "Bed from about", said as it accepts. Optional, and never worked out. */
export function BedFromAbout({
  now,
  value,
  onChange,
  testId,
}: {
  now: Instant;
  value: Instant | undefined;
  onChange: (at: Instant | undefined) => void;
  testId: string;
}) {
  const choices = expectedBedTimeChoices(now);
  return (
    <ListPicker
      label="Bed from about (optional)"
      placeholder="Choose a time"
      value={value !== undefined && choices.includes(value) ? String(value) : null}
      onChange={(chosen) => onChange(chosen === null ? undefined : Number(chosen))}
      options={choices.map((at) => ({ value: String(at), label: aboutClock(at, now) }))}
      testId={testId}
    />
  );
}

/** The time to send: a pick that has dropped off the list while the box was open is left out. */
export function bedFromToSend(at: Instant | undefined, now: Instant): { bedFromAt?: Instant } {
  return at !== undefined && expectedBedTimeChoices(now).includes(at) ? { bedFromAt: at } : {};
}
