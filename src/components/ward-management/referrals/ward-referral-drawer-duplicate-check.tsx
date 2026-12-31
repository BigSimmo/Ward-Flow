"use client";

import { useMemo } from "react";
import { Badge, buttonClass, SrOnly, StatusGlyph } from "@/components/wf";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  duplicateCandidates,
  duplicateCheckHasInput,
  DUPLICATE_MATCH_LABEL,
  orderedDuplicateMatches,
  type PatientIdentityDraft,
  UMRN_TO_ALLOCATE,
} from "@/components/ward-management/ward-patients";
import { DOUBLE_RECORD_NOTE, DOUBLE_RECORD_TITLE } from "@/components/ward-management/ward-double-record";
import { patientKeyFor } from "./ward-referral-drawer-model";
import styles from "./ward-referral-drawer-duplicate-check.module.css";

/**
 * Item 38 (Josh, 9 Nov 2026, care plans and safety flags thread: defaults approved): a person added
 * from the referral's Patient step gets the same duplicate check as Add a patient
 * (`duplicateCandidates`), so a second record for someone already here is caught before it is made.
 * "Use this record" picks the existing person for this referral instead. It warns and never blocks,
 * as on Add a patient.
 */
export function ReferralDuplicateCheck({
  draft,
  onUse,
}: {
  draft: PatientIdentityDraft;
  /** Picks the person by their drawer key (`patientKeyFor`): their open journey, else the record. */
  onUse: (key: string) => void;
}) {
  const { patients, movements, referrals } = useWardFlowSelect("patients", "movements", "referrals");
  const candidates = useMemo(() => duplicateCandidates(patients, draft), [patients, draft]);
  const matches = orderedDuplicateMatches(candidates);
  const typed = draft.umrn.trim() !== "" || draft.familyName.trim() !== "" || draft.givenName.trim() !== "";
  if (!typed) return null;
  // "No match" is said only once enough is typed for it to mean something (as on Add a patient);
  // a near match found earlier still shows.
  if (matches.length === 0 && !duplicateCheckHasInput(draft)) return null;
  return (
    <section
      className={styles.check}
      aria-label="Possible existing records"
      data-testid="ward-referral-duplicate-check"
    >
      <div aria-live="polite">
        {matches.length === 0 ? (
          <p className={styles.none} data-testid="ward-referral-duplicate-none">
            <StatusGlyph tone="success" size={9} />
            No record this desk can see matches this UMRN or name.
          </p>
        ) : (
          <>
            <p className={styles.lead}>
              <Badge size="sm" tone="warning">
                {matches.length}
                <SrOnly> synthetic records</SrOnly> to check
              </Badge>{" "}
              {candidates.sameNameSameBirthDate.length > 0 ? (
                <>
                  <strong>{DOUBLE_RECORD_TITLE}</strong> {DOUBLE_RECORD_NOTE}
                </>
              ) : (
                "This person may already be in the system. Check before adding them again."
              )}
            </p>
            <ul className={styles.list}>
              {matches.map(({ patient, kind }) => {
                // A record no longer in the list cannot be chosen, so its button is off, not silent.
                const key = patientKeyFor(patient.id, { patients, movements, referrals });
                return (
                  <li key={patient.id} className={styles.row} data-testid={`ward-referral-duplicate-${patient.id}`}>
                    <span className={styles.main}>
                      <strong>
                        {patient.familyName}, {patient.givenName}
                      </strong>
                      <span className={styles.meta}>
                        <span className={styles.mono}>{patient.umrn || UMRN_TO_ALLOCATE}</span> · born{" "}
                        <span className={styles.mono}>{patient.dateOfBirth}</span> · {DUPLICATE_MATCH_LABEL[kind]}
                      </span>
                    </span>
                    <button
                      type="button"
                      className={buttonClass({ size: "sm" })}
                      disabled={key === null}
                      onClick={() => {
                        if (key) onUse(key);
                      }}
                    >
                      Use this record
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
