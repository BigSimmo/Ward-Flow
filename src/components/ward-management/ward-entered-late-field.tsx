"use client";

import { useState } from "react";
import { Field, TimeField } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  ENTERED_LATE_FIELD_LABEL,
  enteredLateBlock,
  enteredLateOutage,
  lateTimeWithDay,
  outageSpan,
  readEnteredLate,
} from "@/components/ward-management/ward-entered-late";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";

/**
 * D-339 item 3: the optional "It happened earlier (during the outage)" time box for the discharge,
 * arrival and transfer dialogs. It shows only while a recorded outage ended within the last 24
 * hours; otherwise `field` is null and nothing changes. Blank means it happened now. The kit's typed
 * time box (`TimeField`), as the legal form and ED arrival times use; nothing is filled in for it.
 */
export function useEnteredLateField(
  testId: string,
  /** A change (a dialog opening or closing) clears the box, so a time never carries to the next person. */
  resetKey?: unknown,
): {
  field: React.ReactNode;
  /** The typed time to send as `happenedAt`, when one is typed and inside the outage. */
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
  if (outage === null) return { field: null, happenedAt: undefined, block: undefined };
  // A box with text the kit cannot read as a time is not blank: it must not record as "now".
  const reading =
    value === "" && text.trim() !== "" ? ({ kind: "unreadable" } as const) : readEnteredLate(value, outage, now);
  const block = enteredLateBlock(reading, outage, now);
  const field = (
    <Field
      label={ENTERED_LATE_FIELD_LABEL}
      help={
        reading.kind === "ok"
          ? `Happened at ${lateTimeWithDay(reading.at, now)}.`
          : `Optional. Outage ${outageSpan(outage, now)}. Leave blank if it happened just now.`
      }
      error={reading.kind === "outside" ? block : undefined}
    >
      <TimeField value={value} onValueChange={setValue} onTextChange={setText} data-testid={testId} />
    </Field>
  );
  return { field, happenedAt: reading.kind === "ok" ? reading.at : undefined, block };
}
