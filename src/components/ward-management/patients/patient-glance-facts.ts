/**
 * Clinical sitting 26 Dec 2026, Q3: the referral's and the signed triage's facts as the patient page's
 * band shows them, each with its source and day. The words come from `ward-recorded-facts.ts`.
 */
import {
  clearanceOutstandingWords,
  recordedFactSource,
  type RecordedFact,
} from "@/components/ward-management/ward-recorded-facts";
import { lastTriageFacts } from "@/components/ward-management/ward-triage-facts";
import { withRecordedGuardian } from "@/components/ward-management/referral-risk-flags";
import type { Movement, Referral } from "@/components/ward-management/ward-model";

import type { GlanceFact } from "./patient-glance";
import type { ReferralSafetyFacts } from "./patient-referral-safety";

function glanceFact(fact: RecordedFact, dayZero: Date, flagged: boolean): GlanceFact {
  return { words: fact.words, source: recordedFactSource(fact, dayZero), flagged };
}

/** The last signed triage's risk and legal status. Empty when none is on record. */
export function triageGlanceFacts(
  triages: Parameters<typeof lastTriageFacts>[0],
  patientId: string | undefined,
  dayZero: Date,
): { triageRisk?: GlanceFact; triageLegal?: GlanceFact } {
  const latest = lastTriageFacts(triages, patientId);
  if (!latest) return {};
  const { risk, legal } = latest;
  return { triageRisk: glanceFact(risk, dayZero, risk.present), triageLegal: glanceFact(legal, dayZero, false) };
}

/** The referral's legal status, when it recorded one and this desk can see it. */
export function referralLegalGlance(
  facts: ReferralSafetyFacts,
  dayZero: Date,
): (GlanceFact & { open?: boolean }) | undefined {
  if (facts.kind !== "shown" || !facts.legal) return undefined;
  return { ...glanceFact(facts.legal, dayZero, false), open: facts.openReferral };
}

/** The band's risk and legal facts from the one referral this desk may read. */
export function referralGlanceProps(
  facts: ReferralSafetyFacts,
  patient: { enduringGuardian?: string } | undefined,
  dayZero: Date,
) {
  const shown = facts.kind === "shown" ? facts : undefined;
  return {
    riskFlags: shown ? withRecordedGuardian(shown.riskFlags, patient) : undefined,
    riskNotShared: facts.kind === "not_shared",
    noKnownRisks: shown?.noKnownRisks,
    referralLegal: referralLegalGlance(facts, dayZero),
  };
}

/** The risk flags the handover pack prints: only from the referral behind the live journey (H10). */
export function handoverRiskFlagsOf(facts: ReferralSafetyFacts, readsLiveJourney: boolean) {
  if (!readsLiveJourney || facts.kind === "none") return undefined;
  return facts.kind === "not_shared" ? ("not_shared" as const) : facts.riskFlags;
}

/** The clearance items the journey's own referral recorded as to follow or not done (R2-13-09). */
export function movementClearanceOutstanding(
  movement: Pick<Movement, "referralId"> | undefined,
  referrals: readonly Pick<Referral, "id" | "intake">[],
): string | undefined {
  if (movement?.referralId === undefined) return undefined;
  return clearanceOutstandingWords(
    referrals.find((referral) => referral.id === movement.referralId)?.intake?.clearanceChecklist,
  );
}
