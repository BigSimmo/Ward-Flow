"use client";

import { useState } from "react";
import { Button, Dialog, Radio } from "@/components/wf";
import {
  AFTER_EXAMINATION_DECISIONS,
  AFTER_EXAMINATION_LABEL,
  type AfterExaminationDecision,
} from "@/components/ward-management/ward-after-examination";
import { examinationOutcomeShort } from "@/components/ward-management/ward-legal-forms";
import { useRecordedDeskRole } from "../use-recorded-desk-role";
import { focusFirstField } from "./ed-focus-first-field";
import controls from "./ed-board-controls.module.css";
import type { EdBoardRowModel } from "./ed-screen-board-row";
import type { EdScreenContext } from "./ed-screen-context";

/**
 * What happens after "No treatment order made" (Josh, 26 Dec 2026). None starts chosen: the search
 * stays open until a person says, and only "Not going ahead" ends it.
 */
export function EdAfterExaminationDialog({ row, ctx }: { row: EdBoardRowModel; ctx: EdScreenContext }) {
  const { movement, patientInfo } = row;
  const bedHeld = movement.admissionId !== undefined || ["pulled", "handover_ready", "moving"].includes(movement.stage);
  const { now, recordEdStep, toggleExamination } = ctx;
  const role = useRecordedDeskRole("ed");
  const recorded = movement.examination?.afterwards?.decision;
  const [choice, setChoice] = useState<AfterExaminationDecision | undefined>(undefined);
  const close = () => toggleExamination(movement.id);
  const block =
    choice === undefined
      ? "Choose what happens next first"
      : choice === "not_going_ahead" && bedHeld
        ? "A bed is still pulled. Release the bed to end this search"
        : undefined;
  return (
    <Dialog
      open
      onClose={close}
      title={examinationOutcomeShort("revoked")}
      description={
        <>
          <strong>{patientInfo.formalName}</strong> · {patientInfo.umrn}
        </>
      }
      size="md"
      data-testid={`ward-ed-after-exam-dialog-${movement.id}`}
    >
      <form
        ref={focusFirstField}
        onSubmit={(event) => {
          event.preventDefault();
          if (block !== undefined || choice === undefined) return;
          recordEdStep({ type: "RECORD_AFTER_EXAMINATION", role, now, movementId: movement.id, decision: choice });
          close();
        }}
      >
        <fieldset className={controls.examOptions}>
          <legend>What happens next</legend>
          {AFTER_EXAMINATION_DECISIONS.filter((decision) => decision !== recorded).map((decision) => (
            <Radio
              key={decision}
              name={`after-examination-${movement.id}`}
              value={decision}
              checked={choice === decision}
              onChange={() => setChoice(decision)}
              label={AFTER_EXAMINATION_LABEL[decision]}
            />
          ))}
        </fieldset>
        <div className={controls.examActions}>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="pri"
            data-testid={`ward-ed-after-exam-save-${movement.id}`}
            disabledReason={block}
          >
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
