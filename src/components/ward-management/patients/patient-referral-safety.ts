// PT1 H10 (Josh, 3 Nov 2026, "accept all recommendations"): the patient page may show risk flags
// and the working diagnosis, read only from the referral. Three conditions came with that yes:
//
// 1. This file is the one reader. It reads ONE referral: the one the movement in focus names.
//    `tests/ward-patient-referral-safety.test.ts` keeps every other patient page file from reading
//    referral risk or diagnosis, the way `ward-patient-link-default-deny.test.ts` guards archived D-14.
// 2. A desk sees the flags only when it can already see that referral. The referral must be in the
//    desk's scoped workspace (`scopeWorkspace`), so a desk the referral was not shared with gets
//    "Not shared with this desk" rather than the flags.
// 3. The referral's date always shows, so an old flag reads as old.
//
// Clinical sitting 26 Dec 2026, Q3 (widens condition 1): with no placement started, the person's open
// referral is read instead, so the page never denies what that referral records. Conditions 2 and 3
// hold: it comes from the desk's scoped workspace, and its date always shows.
//
// Nothing is stored on the patient, so the 4 Sep ruling (R-2026-09-04-A) still holds: the record
// itself carries no risk flag and no diagnosis.
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { tentativeDiagnosisPhrase } from "@/components/ward-management/ward-diagnosis";
import { seededReferralDossier } from "@/components/ward-management/ward-referral-dossier-seed";
import { riskFlagLabel } from "@/components/ward-management/referral-risk-flags";
import { referralLegalFact, type RecordedFact } from "@/components/ward-management/ward-recorded-facts";

/** The referral fields this file reads: a full referral or a ward's scoped inbox entry (FD-23). */
export type CardReferral = Pick<Referral, "id" | "raisedAt" | "intake">;

export type ReferralSafetyFacts =
  /** The movement names a referral this desk cannot see. Show nothing from it. */
  | { kind: "not_shared" }
  /** No referral stands behind the movement, or no movement is in focus. */
  | { kind: "none" }
  | {
      kind: "shown";
      /** As the referral recorded them. Empty means it flagged none; undefined means no referral. */
      riskFlags?: NonNullable<Referral["intake"]>["riskFlags"];
      /** The sender's own "No known risks" answer, apart from nothing ticked (D-332 item 4). */
      noKnownRisks?: boolean;
      /** The legal status the referral recorded, in its own words. */
      legal?: RecordedFact;
      /** The open referral itself, read because no placement has started. */
      openReferral?: true;
      /** When the referral was raised; always shown beside the flags. */
      raisedAt: number;
      /** The referrer's working diagnosis, as written. */
      diagnosisAsWritten?: string;
    };

/**
 * Reads the one referral behind `movement`. `visibleReferral` is the referral the desk's scoped
 * workspace resolved for this patient; it is used only when it is the referral the movement names.
 */
export function referralSafetyFacts(
  movement: Movement | undefined,
  visibleReferral: CardReferral | undefined,
  /** The person's open referral, when no movement names one (Q3, 26 Dec 2026). */
  openReferral?: CardReferral,
): ReferralSafetyFacts {
  const facts = movementReferralFacts(movement, visibleReferral);
  if (facts.kind !== "none" || !openReferral?.intake) return facts;
  return {
    kind: "shown",
    openReferral: true,
    riskFlags: openReferral.intake.riskFlags,
    noKnownRisks: openReferral.intake.noKnownRisks,
    legal: referralLegalFact(openReferral.intake.legalStatus, openReferral.raisedAt),
    raisedAt: openReferral.raisedAt,
  };
}

/** The patient page's read: the movement's own referral or, before a placement starts, the open one. */
export function pageReferralSafety(
  movement: Movement | undefined,
  referrals: readonly CardReferral[],
  open: { referralId: string } | undefined,
  accepted: CardReferral | undefined,
): ReferralSafetyFacts {
  const openReferral = open ? referrals.find((referral) => referral.id === open.referralId) : accepted;
  return referralSafetyFacts(movement, movement ? namedReferral(movement, referrals) : undefined, openReferral);
}

function movementReferralFacts(
  movement: Movement | undefined,
  visibleReferral: CardReferral | undefined,
): ReferralSafetyFacts {
  if (!movement) return { kind: "none" };
  const diagnosisOnMovement = tentativeDiagnosisPhrase(movement.tentativeDiagnosis ?? null) ?? undefined;
  if (movement.referralId !== undefined) {
    // Condition 2: the named referral must be one this desk holds. Any other referral, even for
    // the same person, is not read (condition 1).
    if (visibleReferral?.id !== movement.referralId) return { kind: "not_shared" };
    const dossier = seededReferralDossier(movement.id, movement);
    return {
      kind: "shown",
      // Q2 (26 Dec 2026): a referral with no form behind it has nothing to read, so it is not recorded.
      riskFlags: visibleReferral.intake?.riskFlags ?? dossier?.riskFlags,
      noKnownRisks: visibleReferral.intake?.noKnownRisks,
      legal: referralLegalFact(visibleReferral.intake?.legalStatus, visibleReferral.raisedAt),
      raisedAt: visibleReferral.raisedAt,
      diagnosisAsWritten: diagnosisOnMovement ?? dossier?.workingDiagnosis,
    };
  }
  // No referral record: a demonstration journey's referral letter rides on the movement itself,
  // and the desk that sees the movement already sees it in the referral detail. A transport
  // officer's copy carries the flags it was given for collection (D-80 item 7).
  const dossier = seededReferralDossier(movement.id, movement);
  const flags = dossier?.riskFlags ?? movement.collectionRiskFlags;
  if (!flags && !diagnosisOnMovement) return { kind: "none" };
  return {
    kind: "shown",
    riskFlags: flags,
    raisedAt: movement.openedAt,
    diagnosisAsWritten: diagnosisOnMovement ?? dossier?.workingDiagnosis,
  };
}

/** The referral's own answers the ED to ward handover pack prints (R2-13-10, 26 Dec 2026). */
export type HandoverReferralFacts = {
  noKnownRisks?: boolean;
  reason?: string;
  story?: string;
  diagnosis?: string;
  medicationChart?: "attached" | "to_follow";
};

/**
 * What the pack may print from the one referral the movement names, under the same three conditions.
 * Empty when this desk cannot see that referral; the pack then says it is not shared.
 */
export function handoverReferralFacts(movement: Movement, referrals: readonly Referral[]): HandoverReferralFacts {
  const named = referrals.find((referral) => movement.referralId !== undefined && referral.id === movement.referralId);
  const facts = movementReferralFacts(movement, named);
  if (facts.kind !== "shown") return {};
  const intake = named?.intake;
  return {
    noKnownRisks: facts.noKnownRisks,
    reason: intake?.reasonForReferral ?? seededReferralDossier(movement.id, movement)?.reasonForReferral,
    story: named?.history,
    diagnosis: facts.diagnosisAsWritten,
    medicationChart: intake?.charts.some((chart) => chart.kind === "medication")
      ? "attached"
      : intake?.chartsToFollow?.includes("medication")
        ? "to_follow"
        : undefined,
  };
}

/** What a card may show from the referral: its flags in words and the referral's date. */
export type ReferralCardFlags = { labels: readonly string[]; raisedAt: number };

/**
 * Cards (Josh, 9 Nov 2026, care plans and safety flags thread: defaults approved): the ED board and
 * a ward's bed request show the referral's flags as small worded tags under the same three
 * conditions, through `referralSafetyFacts`. `referrals` is the desk's scoped workspace; only the
 * referral the movement names is looked up, so a desk that cannot see it gets nothing. Nothing
 * also when the referral flagged none.
 */
export function referralCardFlags(
  movement: Movement,
  referrals: readonly CardReferral[],
): ReferralCardFlags | undefined {
  const facts = referralSafetyFacts(movement, namedReferral(movement, referrals));
  if (facts.kind !== "shown" || !facts.riskFlags || facts.riskFlags.length === 0) return undefined;
  return { labels: facts.riskFlags.map(riskFlagLabel), raisedAt: facts.raisedAt };
}

function namedReferral(movement: Movement, referrals: readonly CardReferral[]): CardReferral | undefined {
  return movement.referralId === undefined
    ? undefined
    : referrals.find((referral) => referral.id === movement.referralId);
}

/** The recorded flags that ask the receiving ward to plan staff before the person arrives, in words. */
const ARRIVAL_STAFFING_FLAGS: Readonly<Record<string, string>> = {
  aggression: "aggression",
  absconding: "absent without leave",
};

/** "Plan staffing for this arrival", with the recorded flags behind it in words. */
export type ArrivalStaffingPrompt = { reasons: readonly string[] };

/**
 * Feature 7 (D-117 item 3): the receiving ward's incoming card asks the nurse in charge to plan
 * staff when the referral records aggression or absconding. Read under the same H10 conditions as
 * `referralCardFlags`, so a referral this desk cannot see gives nothing. It rides on the movement
 * and its referral only, never on the patient record (R-2026-09-04-A).
 */
export function arrivalStaffingPrompt(
  movement: Movement,
  referrals: readonly CardReferral[],
): ArrivalStaffingPrompt | undefined {
  const facts = referralSafetyFacts(movement, namedReferral(movement, referrals));
  if (facts.kind !== "shown" || !facts.riskFlags) return undefined;
  const reasons = facts.riskFlags.flatMap((flag) =>
    Object.hasOwn(ARRIVAL_STAFFING_FLAGS, flag) ? [ARRIVAL_STAFFING_FLAGS[flag]!] : [],
  );
  return reasons.length > 0 ? { reasons } : undefined;
}
