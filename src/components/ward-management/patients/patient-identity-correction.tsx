"use client";

/*
 * R2-14-6 (Josh, 26 Dec 2026): correct a saved UMRN, name or date of birth on the person's record.
 * The desk that recorded them, or the coordinator. What it replaced stays below, marked Corrected.
 * The engine refuses a UMRN already on another record, so records never split.
 */
import { useState } from "react";
import { Button, DateField, Field, TextInput } from "@/components/wf";
import { calendarDateOf, perthIsoDay } from "@/components/ward-management/ward-clock";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { correctedLine, type IdentityCorrection } from "@/components/ward-management/ward-corrections";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { registrationIsInScope } from "@/components/ward-management/ward-patient-registration";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { formatDateOfBirth, type Patient } from "@/components/ward-management/ward-patients";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { realIdentifierWarning } from "@/components/ward-management/ward-real-identifier-guard";
import styles from "./patient-umrn-add.module.css";

type Draft = Pick<Patient, "umrn" | "givenName" | "familyName" | "dateOfBirth">;

/** "UMRN UM900001. Family name Example." The old values only. */
function replacedWords(correction: IdentityCorrection): string {
  return [
    correction.umrn !== undefined ? `UMRN ${correction.umrn || "not recorded"}` : null,
    correction.familyName !== undefined ? `Family name ${correction.familyName}` : null,
    correction.givenName !== undefined ? `Given name ${correction.givenName}` : null,
    correction.dateOfBirth !== undefined ? `Date of birth ${formatDateOfBirth(correction.dateOfBirth)}` : null,
  ]
    .filter(Boolean)
    .join(". ");
}

export function PatientIdentityCorrection({ patient }: { patient: Patient }) {
  const role = useRouteRole();
  const access = useEffectiveWardAccess();
  const { now, dayZero, units } = useWardFlowSelect("now", "dayZero", "units");
  const gate = useRoleGate({ patientId: patient.id })("CORRECT_PATIENT_IDENTITY");
  const raise = useWardRaise(role);
  const save = useWardFormSave(`identity-correction-${patient.id}`);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [birthText, setBirthText] = useState("");
  const set = (key: keyof Draft) => (value: string) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  // The recording desk only (the reducer and the place rules hold this too).
  const allowed =
    gate.allowed &&
    (role === "coordinator" || registrationIsInScope(patient.registrationScope, access, wardPlaceLookup(units)));
  const corrections = patient.identityCorrections ?? [];
  if (!allowed && corrections.length === 0) return null;
  const changed =
    draft !== null &&
    (["umrn", "givenName", "familyName", "dateOfBirth"] as const).some((key) => draft[key].trim() !== patient[key]);
  const blank =
    draft !== null &&
    (!draft.givenName.trim() ||
      !draft.familyName.trim() ||
      !draft.dateOfBirth.trim() ||
      (!draft.umrn.trim() && Boolean(patient.umrn.trim())));
  return (
    <div className={styles.form} data-testid="ward-patient-identity-correction">
      {corrections.map((correction) => (
        <span key={correction.at} className={styles.note} data-testid="ward-patient-identity-corrected">
          Was: {replacedWords(correction)}. {correctedLine(correction, now)}.
        </span>
      ))}
      {allowed && draft === null ? (
        <span>
          <Button
            size="sm"
            variant="ghost"
            data-testid="ward-patient-identity-correct"
            onClick={() => {
              setBirthText("");
              setDraft({
                umrn: patient.umrn,
                givenName: patient.givenName,
                familyName: patient.familyName,
                dateOfBirth: patient.dateOfBirth,
              });
            }}
          >
            Correct UMRN, name or date of birth
          </Button>
        </span>
      ) : null}
      {allowed && draft !== null ? (
        <>
          <Field label="Family name">
            <TextInput
              autoComplete="off"
              spellCheck={false}
              disabled={save.pending}
              value={draft.familyName}
              onChange={(event) => set("familyName")(event.target.value)}
            />
          </Field>
          <Field label="Given name">
            <TextInput
              autoComplete="off"
              spellCheck={false}
              disabled={save.pending}
              value={draft.givenName}
              onChange={(event) => set("givenName")(event.target.value)}
            />
          </Field>
          <Field label="Date of birth">
            <DateField
              className={styles.mono}
              twoDigitYear="past"
              disabled={save.pending}
              value={draft.dateOfBirth}
              rawText={birthText}
              onRawTextChange={setBirthText}
              onValueChange={set("dateOfBirth")}
            />
          </Field>
          <Field label="UMRN" help={realIdentifierWarning([draft.umrn])}>
            <TextInput
              className={styles.mono}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={save.pending}
              value={draft.umrn}
              onChange={(event) => set("umrn")(event.target.value.replace(/\s+/g, "").toUpperCase())}
            />
          </Field>
          <SaveFailedLine save={save} />
          <span>
            <Button
              size="sm"
              variant="sec"
              data-testid="ward-patient-identity-save"
              disabledReason={
                save.pending ? "Saving" : blank ? "Fill in every box" : changed ? undefined : "Change something first"
              }
              reasonDisplay="tooltip"
              onClick={() =>
                save.submit(
                  () =>
                    raise("CORRECT_PATIENT_IDENTITY", {
                      patientId: patient.id,
                      umrn: draft.umrn.trim(),
                      givenName: draft.givenName.trim(),
                      familyName: draft.familyName.trim(),
                      dateOfBirth: draft.dateOfBirth,
                      ...(role === "coordinator" ? {} : { registrationScope: patient.registrationScope }),
                      demoToday: perthIsoDay(calendarDateOf(now, dayZero)),
                    }),
                  () => setDraft(null),
                )
              }
            >
              Save correction
            </Button>{" "}
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </span>
        </>
      ) : null}
    </div>
  );
}
