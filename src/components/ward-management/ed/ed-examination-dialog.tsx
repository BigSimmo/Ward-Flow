"use client";

import { useState } from "react";
import { Button, Dialog, Radio } from "@/components/wf";
import { examinedFrom, WhoExaminedField } from "../corrections/examination-fields";
import { useRealTimeField } from "@/components/ward-management/ward-entered-late-field";
import { examinedRefusal, type ExaminerRole } from "@/components/ward-management/ward-examination-record";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { EXAMINATION_OUTCOME_LABEL } from "@/components/ward-management/ward-legal-forms";
import { edShortName } from "@/components/ward-management/ward-sites";
import { focusFirstField } from "./ed-focus-first-field";
import controls from "./ed-board-controls.module.css";
import type { EdBoardRowModel } from "./ed-screen-board-row";
import type { EdScreenContext } from "./ed-screen-context";

/** The four outcomes and their order (pop-record-exam, 31 Oct 2026). None starts chosen. */
const OUTCOMES = [
  { value: "inpatient_order", label: "Inpatient treatment order" },
  { value: "community_order", label: "Community treatment order" },
  { value: "revoked", label: EXAMINATION_OUTCOME_LABEL.revoked },
  // Owner item 7 (2026-09-17): settles nothing; it only says a repeat examination is coming.
  { value: "further_examination_ordered", label: "Further examination ordered" },
] as const;

/**
 * The examination outcome popup, with the person (surname first, D-83), UMRN, form and ED under its
 * title. Clinical sitting 26 Dec 2026: Q12 lets the real time be typed, and Q28d adds who examined (a
 * role, never a name) and when. The paper form stays the legal record.
 */
export function EdExaminationDialog({ row, ctx }: { row: EdBoardRowModel; ctx: EdScreenContext }) {
  const { movement, patientInfo } = row;
  const {
    examinationOutcome,
    examinationFieldsDisabled,
    examinationSaveDisabled,
    examinationSaveMessage,
    setExaminationOutcome,
    toggleExamination,
    submitExamination,
    department,
  } = ctx;
  const [examinedBy, setExaminedBy] = useState<ExaminerRole | "">("");
  const happened = useRealTimeField({ testId: `ward-ed-examine-happened-${movement.id}` });
  const examinedAt = useRealTimeField({
    testId: `ward-ed-examine-examined-at-${movement.id}`,
    label: "Time of the examination",
    asksReason: false,
    help: "Leave blank if it is not known.",
  });
  const now = useWardFlowClock(0);
  const block = examinationOutcome
    ? (happened.block ??
      examinedAt.block ??
      examinedRefusal(examinedFrom(examinedBy, examinedAt.at).examined, now, happened.at) ??
      undefined)
    : "Choose an outcome first";
  return (
    <Dialog
      open
      onClose={() => toggleExamination(movement.id)}
      title="Examination outcome"
      description={
        <>
          <strong>{patientInfo.formalName}</strong> · {patientInfo.umrn}
          {legalFormNowWords(movement) ? ` · ${legalFormNowWords(movement)}` : null}
          {` · ${edShortName(department)}`}
        </>
      }
      size="md"
      data-testid={`ward-ed-examine-dialog-${movement.id}`}
    >
      <form
        ref={focusFirstField}
        onSubmit={(event) => {
          // Enter inside a field submits whatever the button says, so the reason is checked here too.
          if (block !== undefined) return event.preventDefault();
          submitExamination(event, movement.id, { ...happened.entry, ...examinedFrom(examinedBy, examinedAt.at) });
        }}
        data-testid={`ward-ed-examine-form-${movement.id}`}
      >
        <fieldset className={controls.examOptions} disabled={examinationFieldsDisabled}>
          {/* Spoken only: the popup's title already asks the question. */}
          <legend className="sr-only">Examination outcome for {patientInfo.formalName}</legend>
          {OUTCOMES.map((option) => (
            <Radio
              key={option.value}
              name={`examination-outcome-${movement.id}`}
              value={option.value}
              checked={examinationOutcome === option.value}
              onChange={() => setExaminationOutcome(option.value)}
              label={option.label}
            />
          ))}
        </fieldset>
        <fieldset
          className={controls.examTimes}
          disabled={examinationFieldsDisabled}
          aria-label={`Times and examiner for ${patientInfo.formalName}`}
        >
          {happened.field}
          <WhoExaminedField value={examinedBy} onChange={setExaminedBy} testId={`ward-ed-examine-by-${movement.id}`} />
          {examinedAt.field}
        </fieldset>
        {/* Greyed only with its reason (site review B3); the submit handler still refuses an
            empty choice. Cancel, then the reason and Save, as the app's other popups. */}
        <div className={controls.examActions}>
          <Button variant="ghost" onClick={() => toggleExamination(movement.id)}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="pri"
            data-testid={`ward-ed-examine-save-${movement.id}`}
            aria-describedby={examinationSaveMessage ? `ward-ed-examine-message-${movement.id}` : undefined}
            disabledReason={
              examinationSaveDisabled ? "Wait for confirmation or use Retry before submitting again." : block
            }
          >
            Save outcome
          </Button>
        </div>
        {examinationSaveMessage ? (
          <p role="status" className={controls.examMessage} id={`ward-ed-examine-message-${movement.id}`}>
            {examinationSaveMessage}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
