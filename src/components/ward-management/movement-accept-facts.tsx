"use client";

import {
  acceptFacts,
  clearanceWords,
  movementLegalWords,
  type AcceptFact,
} from "@/components/ward-management/accept-facts";
import { AcceptFactsList } from "@/components/ward-management/accept-facts-list";
import { withRecordedGuardian } from "@/components/ward-management/referral-risk-flags";
import { clearanceOutstandingWords } from "@/components/ward-management/referrals/referral-clearance-checks";
import { referralSafetyFacts } from "@/components/ward-management/patients/patient-referral-safety";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  clearancePendingAtReferral,
  recordedMovementMedicalClearance,
} from "@/components/ward-management/ward-medical-clearance";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * The five accept facts for one movement, as one ward sees it (clinical sitting 26 Dec 2026, Q4).
 * Risk is read through `referralSafetyFacts` (H10) from this ward's own inbox (FD-23), so a referral
 * the ward cannot see says so. Load it through `movement-accept-facts-lazy.tsx` on a ward page: the
 * seeded referral letters come with it.
 */
export function MovementAcceptFacts({
  movement,
  unitId,
  formBeside,
  boxed,
  omit = [],
  testId,
}: {
  movement: Movement;
  unitId: string;
  /** A tag beside the name already gives the form, so the Legal line gives the status alone (SA-26). */
  formBeside?: boolean;
  boxed?: boolean;
  /** Facts the same card already says in words just above or below (SA-26). */
  omit?: readonly AcceptFact["key"][];
  testId?: string;
}) {
  const flow = useOptionalWardFlowSelect("wardReferralInbox", "resolvePatientIdentity");
  const entries = flow?.wardReferralInbox?.(unitId) ?? [];
  const entry = movement.referralId === undefined ? undefined : entries.find((item) => item.id === movement.referralId);
  // Dated by the referral itself, not by when this ward was asked (H10).
  const referral = entry ? { ...entry, raisedAt: entry.referralRaisedAt } : undefined;
  const linked = referral ? [referral] : [];
  const safety = referralSafetyFacts(movement, referral);
  const patient = flow?.resolvePatientIdentity?.(movement).patient;
  // Q28f: a guardian on the patient record shows beside the referral's own ticks.
  const flags = withRecordedGuardian(safety.kind === "shown" ? safety.riskFlags : undefined, patient);
  // A referral sent with no intake at all recorded no risk answer, which is not "none ticked".
  const noAnswer = entry !== undefined && entry.intake === undefined && flags?.length === 0;
  const recorded = recordedMovementMedicalClearance(movement, linked);
  const pending = clearancePendingAtReferral(movement, recorded, linked);
  // R2-13-09: what the referral recorded as still owed sits beside the answer.
  const clearance = [
    clearanceWords(pending ? undefined : recorded, entry?.intake?.medicalClearance),
    clearanceOutstandingWords(entry?.intake?.clearanceChecklist),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <AcceptFactsList
      boxed={boxed}
      testId={testId}
      facts={acceptFacts({
        dateOfBirth: patient?.dateOfBirth,
        legal: movementLegalWords(movement, formBeside),
        ...(flags && !noAnswer ? { risk: { flags, noKnownRisks: entry?.intake?.noKnownRisks } } : {}),
        ...(safety.kind === "not_shared" ? { riskWithheld: "Not shared with this desk" } : {}),
        observation: movement.observation,
        clearance: clearance || undefined,
      }).filter((fact) => !omit.includes(fact.key))}
    />
  );
}
