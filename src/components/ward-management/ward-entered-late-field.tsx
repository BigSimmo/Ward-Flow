"use client";

import { useState } from "react";
import { Field, TimeField } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  ENTERED_LATE_FIELD_LABEL,
  enteredLateBlock,
  enteredLateOutage,
  type EnteredLateFloor,
  lateTimeWithDay,
  readEnteredLate,
} from "@/components/ward-management/ward-entered-late";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";

/**
 * D-339 item 3, always offered since 26 Dec 2026: the optional "It happened at" time box for the
 * discharge and check-in dialogs. Blank means it happened now. The kit's typed time box
 * (`TimeField`), as the legal form and ED arrival times use; nothing is filled in for it.
 */
export function useEnteredLateField(
  testId: string,
  /** A change (a dialog opening or closing) clears the box, so a time never carries to the next person. */
  resetKey?: unknown,
  /** The step this one follows, which the typed time cannot be before. */
  notBefore?: EnteredLateFloor,
  /** R2-50-01: a crew step asks only after a recorded outage; otherwise it is recorded as it happens. */
  { afterOutageOnly = false }: { afterOutageOnly?: boolean } = {},
): {
  field: React.ReactNode;
  /** The typed time to send as `happenedAt`, when one is typed and it can stand. */
  happenedAt: Instant | undefined;
  /** Why the step cannot be recorded with what is typed, or undefined. */
  block: string | undefined;
} {
  const now = useWardFlowClock(0);
  const windows = useOptionalWardFlowSelect("outageWindows")?.outageWindows;
  const outage = enteredLateOutage(windows, now);
  const [value, setValue] = useState("");
  const [text, setText] = useState("");
  const [lastKey, setLastKey] = useState(resetKey);
  if (resetKey !== lastKey) {
    setLastKey(resetKey);
    setValue("");
    setText("");
  }
  if (afterOutageOnly && outage === null) return { field: null, happenedAt: undefined, block: undefined };
  // A box with text the kit cannot read as a time is not blank: it must not record as "now".
  const reading =
    value === "" && text.trim() !== ""
      ? ({ kind: "unreadable" } as const)
      : readEnteredLate(value, outage, now, notBefore);
  const block = enteredLateBlock(reading);
  const field = (
    <Field
      label={ENTERED_LATE_FIELD_LABEL}
      optional
      // A clock time not reached yet today is yesterday's, so the box says which day it will record.
      help={
        reading.kind === "ok"
          ? `This records ${lateTimeWithDay(reading.at, now)}.`
          : "Leave blank if it happened just now."
      }
      error={reading.kind === "early" ? block : undefined}
    >
      <TimeField
        value={value}
        onValueChange={setValue}
        onTextChange={setText}
        placeholder="Like 2:30 pm or 14:30"
        data-testid={testId}
      />
    </Field>
  );
  return { field, happenedAt: reading.kind === "ok" ? reading.at : undefined, block };
}
