"use client";

import { Dialog } from "@/components/wf";
import type { LateEntry } from "../ward-entered-late";
import { useRealTimeField } from "../ward-entered-late-field";

/**
 * One step with its real time typed (clinical sitting 26 Dec 2026, Q12): a return from leave, an
 * absence or a form received that is being entered after it happened. With `required` off, a blank
 * time records it as now.
 */
export function LateStepDialog({
  testId,
  title,
  description,
  confirmLabel,
  timeLabel,
  required = false,
  onSave,
  onClose,
}: {
  testId: string;
  title: string;
  description: string;
  confirmLabel: string;
  timeLabel?: string;
  required?: boolean;
  onSave: (late: LateEntry) => void;
  onClose: () => void;
}) {
  const { field, entry, block } = useRealTimeField({ testId: `${testId}-time`, label: timeLabel, required });
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: confirmLabel,
        disabledReason: block,
        onAction: () => {
          if (block !== undefined) return;
          onSave(entry);
          onClose();
        },
      }}
      data-testid={testId}
    >
      {field}
    </Dialog>
  );
}
