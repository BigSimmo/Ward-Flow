"use client";

import { riskFlagsWords } from "@/components/ward-management/referral-risk-flags";
import {
  NOT_RECORDED_OBSERVATION,
  observationIsRecorded,
  observationSummary,
} from "@/components/ward-management/ward-observation";
import { formatDob, NOT_RECORDED } from "./ward-referral-drawer-model";
import styles from "./ward-referral-drawer.module.css";
import type { WardReferralDrawerState } from "./use-ward-referral-drawer-state";

/**
 * DA-054 (clinical sitting 26 Dec 2026): the sender's final check names the person by UMRN and date
 * of birth, then risk, legal status, observation level and clearance. A missing fact says so.
 */
export function ReferralConfirmSafetyFacts({ s }: { s: WardReferralDrawerState }) {
  const { patientRecord, currentPatient, unidentifiedName, riskFlags, legalStatus, liveMovement } = s;
  const umrn = patientRecord && currentPatient.umrn !== NOT_RECORDED ? currentPatient.umrn : null;
  const born = patientRecord && currentPatient.dob !== NOT_RECORDED ? formatDob(currentPatient.dob) : null;
  const observation = liveMovement?.observation;
  const noKnownRisks = riskFlags.noKnownRisks === true;
  const facts = [
    {
      label: "Risk",
      value: s.recordedFlags.length || noKnownRisks ? riskFlagsWords(s.recordedFlags, noKnownRisks) : NOT_RECORDED,
    },
    { label: "Legal status", value: legalStatus || NOT_RECORDED },
    {
      label: "Observation level",
      value: observationSummary(
        observation && observationIsRecorded(observation) ? observation : NOT_RECORDED_OBSERVATION,
      ),
    },
    { label: "Clearance", value: s.documentation.medical ? s.clearance.label : NOT_RECORDED },
  ];
  return (
    <>
      <div className={styles.confirmPatient}>
        <dt>Patient</dt>
        {/* The side rail's words: a person not yet identified is named by the description. */}
        <dd>{unidentifiedName || currentPatient.name}</dd>
        <dd className={styles.confirmPatientIds}>
          {umrn ? <span className={styles.mono}>{umrn}</span> : "UMRN not recorded"} ·{" "}
          {born ? `Born ${born}` : "Date of birth not recorded"}
        </dd>
      </div>
      {facts.map((fact) => (
        <div key={fact.label}>
          <dt>{fact.label}</dt>
          <dd className={styles.confirmFact}>{fact.value}</dd>
        </div>
      ))}
    </>
  );
}
