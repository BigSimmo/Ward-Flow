"use client";

import { useState } from "react";

import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import type { LegalFormEnding, Movement } from "@/components/ward-management/ward-model";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { EdEndFormDialog } from "./ed-row-dialogs-lazy";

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

export type EdEndFormDialogProps = {
  movement: Movement;
  who: string;
  umrn: string;
  open: boolean;
  onClose: () => void;
  onSave: EndLegalForm;
};

/** The row menu's own item, for a phone or a narrow board, where the Form column is folded away. */
export function EdEndFormItem({
  className,
  ...dialog
}: Omit<EdEndFormDialogProps, "open" | "onClose"> & { className: string }) {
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
      {open ? <EdEndFormDialog {...dialog} open onClose={() => setOpen(false)} /> : null}
    </>
  );
}
