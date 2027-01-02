"use client";

import { useState } from "react";

import { Dialog, StatusGlyph } from "@/components/wf";
import type { Movement } from "@/components/ward-management/ward-model";
import { ABSENT_FROM_SENDING_WARD } from "@/components/ward-management/ward-source-absence";
import { useAbsentFromSendingWard } from "./use-absent-from-sending-ward";

/** Said before Collected is recorded for someone their sending ward has recorded absent. */
export const ABSENT_COLLECT_WARNING =
  "The sending ward has recorded them absent. Record collected only if they are with the crew.";

/**
 * The reminder before Collected, never a block: `askFirst` runs the step straight away unless the
 * sending ward has the person recorded absent, and then once the crew says they have them.
 */
export function useAbsentCollect(testId: string) {
  const absent = useAbsentFromSendingWard();
  const [step, setStep] = useState<{ run: () => void } | null>(null);
  const close = () => setStep(null);
  return {
    absent,
    askFirst: (movement: Movement, run: () => void) => (absent(movement) ? setStep({ run }) : run()),
    mark: (movement: Movement, className?: string) =>
      absent(movement) ? (
        <span className={className}>
          <StatusGlyph tone="warning" size={9} /> {ABSENT_FROM_SENDING_WARD}
        </span>
      ) : null,
    dialog: step ? (
      <Dialog
        open
        onClose={close}
        size="sm"
        title="Record the person collected?"
        description={ABSENT_COLLECT_WARNING}
        secondary={[{ label: "Not yet", onAction: close }]}
        primary={{
          label: "Record collected",
          onAction: () => {
            close();
            step.run();
          },
        }}
        data-testid={testId}
      />
    ) : null,
  };
}
