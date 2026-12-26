"use client";

/*
 * FLOW-17 (D-441 item 5, Josh, 14 Dec 2026, mock-up first): a person added with the UMRN "to
 * allocate later" gets it here, on their record, once it is allocated. One box and Add, as the CAD
 * to follow field. The engine refuses a UMRN already on another record, so records never split.
 */
import { useState } from "react";
import { Button, StatusGlyph, TextInput } from "@/components/wf";
import { UMRN_TO_ALLOCATE } from "@/components/ward-management/ward-patients";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import { useWardShellPublic } from "@/components/ward-management/shell/ward-shell-public-context";
import { UmrnSymbolWarning } from "@/components/ward-management/umrn-symbol-warning";
import styles from "./patient-umrn-add.module.css";

export function PatientUmrnAdd({ patientId }: { patientId: string }) {
  const role = useRouteRole();
  const gate = useRoleGate({ patientId })("RECORD_PATIENT_UMRN");
  const unavailable = gate.allowed
    ? undefined
    : (gate.reason ?? "You cannot add the UMRN here. Ask the bed coordinator.");
  const raise = useWardRaise(role);
  const lifetime = useWardShellPublic()?.accessLifetime;
  const scope = JSON.stringify([lifetime, patientId, role]);
  const save = useWardFormSave(`${scope}:umrn-later`);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(() => new Map());
  const umrn = drafts.get(scope) ?? "";
  const setUmrn = (value: string) =>
    setDrafts((current) => {
      const next = new Map(current);
      if (value === "") next.delete(scope);
      else next.set(scope, value);
      return next;
    });
  const warning = (
    <span className={styles.warn}>
      <StatusGlyph tone="warning" size={9} />
      {UMRN_TO_ALLOCATE}. Add it when it is allocated.
    </span>
  );
  if (unavailable) {
    return (
      <span className={styles.form} data-leave-form="" data-testid="ward-patient-umrn-add">
        {warning}
        <span className={styles.note}>{unavailable}</span>
      </span>
    );
  }
  return (
    <span className={styles.form} data-testid="ward-patient-umrn-add">
      <span className={styles.inlineAdd}>
        <TextInput
          data-testid="ward-patient-umrn-add-input"
          aria-label="UMRN (Unit Medical Record Number)"
          className={styles.mono}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="UMRN"
          disabled={save.pending}
          value={umrn}
          // As on Add patient: one word in capitals.
          onChange={(event) => setUmrn(event.target.value.replace(/\s+/g, "").toUpperCase())}
        />
        <Button
          size="sm"
          variant="sec"
          data-testid="ward-patient-umrn-add-save"
          disabledReason={save.pending ? "Saving" : umrn.trim() ? undefined : "Type the UMRN first"}
          reasonDisplay="tooltip"
          onClick={() =>
            save.submit(
              () => raise("RECORD_PATIENT_UMRN", { patientId, umrn: umrn.trim() }),
              () => setUmrn(""),
            )
          }
        >
          Add UMRN
        </Button>
      </span>
      <UmrnSymbolWarning umrn={umrn} />
      {warning}
      <SaveFailedLine save={save} />
    </span>
  );
}
