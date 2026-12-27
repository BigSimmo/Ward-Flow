"use client";

import { useState } from "react";

import { Dialog, ListPicker, StateLine } from "@/components/wf";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { FORM_ENDING_CHOICES } from "@/components/ward-management/ward-earlier-form-lines";
import type { LegalFormEnding } from "@/components/ward-management/ward-model";
import { endableFormCode } from "./ed-endable-form";
import type { EdEndFormDialogProps } from "./ed-end-form";

/**
 * END THIS FORM (clinical sitting, 26 Dec 2026, REG-139). The board menu records how the current
 * form ended, from the Legal forms page's own list. Nothing is typed and no time is worked out.
 */
export function EdEndFormDialog({ movement, who, umrn, open, onClose, onSave }: EdEndFormDialogProps) {
  const [endedBy, setEndedBy] = useState<string | null>(null);
  const command = useWardFormSave(`ed-end-form:${movement.id}`);
  const formCode = endableFormCode(movement);
  const close = () => {
    setEndedBy(null);
    onClose();
  };
  if (!formCode) return null;
  return (
    <Dialog
      open={open}
      onClose={close}
      title={`End Form ${formCode}`}
      description={`${who} · ${umrn}`}
      size="sm"
      data-testid={`ward-ed-end-form-${movement.id}`}
      secondary={[{ label: "Cancel", onAction: close }]}
      primary={{
        label: "End this form",
        disabledReason: command.pending ? "Saving" : endedBy === null ? "Choose how it ended" : undefined,
        onAction: () =>
          command.submit(
            () => onSave({ movementId: movement.id, formCode, endedBy: endedBy as LegalFormEnding }),
            close,
          ),
      }}
    >
      <ListPicker
        label="How it ended"
        placeholder="Choose from the list"
        value={endedBy}
        onChange={setEndedBy}
        options={FORM_ENDING_CHOICES}
      />
      {command.error ? <StateLine kind="error" compact title={command.error} /> : null}
    </Dialog>
  );
}
