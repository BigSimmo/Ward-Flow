"use client";

import { useState } from "react";

import { Dialog, ListPicker, StateLine } from "@/components/wf";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { FORM_ENDING_CHOICES } from "@/components/ward-management/ward-earlier-form-lines";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import type { LegalFormEnding, Movement } from "@/components/ward-management/ward-model";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";

export type EndLegalForm = (input: {
  movementId: string;
  formCode: string;
  endedBy: LegalFormEnding;
  /** Set for a form a later one replaced. */
  earlierFormIndex?: number;
}) => ReturnType<WardCommandDispatch> | undefined;

/** The current form a person may still end from the board, or undefined. */
export function endableFormCode(movement: Movement): string | undefined {
  const position = currentLegalPosition(movement);
  return position.ended || movement.closure ? undefined : position.form?.code;
}

/**
 * END THIS FORM (clinical sitting, 26 Dec 2026, REG-139). The board menu records how the current
 * form ended, from the Legal forms page's own list. Nothing is typed and no time is worked out.
 */
export function EdEndFormDialog({
  movement,
  who,
  umrn,
  open,
  onClose,
  onSave,
}: {
  movement: Movement;
  who: string;
  umrn: string;
  open: boolean;
  onClose: () => void;
  onSave: EndLegalForm;
}) {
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

/** The row menu's own item, for a phone or a narrow board, where the Form column is folded away. */
export function EdEndFormItem({
  className,
  ...dialog
}: Omit<Parameters<typeof EdEndFormDialog>[0], "open" | "onClose"> & { className: string }) {
  const [open, setOpen] = useState(false);
  if (!endableFormCode(dialog.movement)) return null;
  return (
    <>
      <button
        type="button"
        data-testid={`ward-ed-end-form-toggle-${dialog.movement.id}`}
        className={className}
        onClick={() => setOpen(true)}
      >
        End this form
      </button>
      <EdEndFormDialog {...dialog} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
