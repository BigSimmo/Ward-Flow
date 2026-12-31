import type { Referral, ReferralAddressing, WardReferralDestination } from "../ward-model";
import type { ReferralIntakeDetails } from "./referral-submission";

/** One recipient's own answer and submitted dossier. No other recipients or overall outcome. */
export type WardReferralInboxEntry = {
  id: string;
  patientId: Referral["patientId"];
  raisedAt: number;
  /** When the referral itself was raised, kept apart from `raisedAt` for a ward asked later (D-76),
   *  so the safety tags date the risk flags by the referral (H10), not by this ward's request. */
  referralRaisedAt: number;
  urgency: Referral["urgency"];
  /** Placement facts from this sender, never another recipient's answer. */
  ageBand?: Referral["ageBand"];
  originSiteCode?: Referral["originSiteCode"];
  atsCategory?: Referral["atsCategory"];
  history: string;
  intake?: ReferralIntakeDetails;
  /** Someone's recorded clearance answer, kept apart from the intake's (clinical sitting 26 Dec 2026, Q4). */
  medicalClearance?: Referral["medicalClearance"];
  /** What the sender put right after sending, oldest first (R2-37-7). */
  corrections?: Referral["corrections"];
  /** Feature 26: what the sender marked before asking for a bed. Fixed-list choices only. */
  alternativesConsidered?: Referral["alternativesConsidered"];
  state: ReferralAddressing["state"];
  withdrawnAt?: number;
  waitlistedAt?: number;
  destination: WardReferralDestination;
  declineReason?: ReferralAddressing["declineReason"];
  /** The bed this ward placed the referral in on its Bed board (`ACCEPT_REFERRAL.bedNumber`). */
  heldBedNumber?: number;
  /** When this ward first opened it (smart features idea 3). This ward's own receipt. */
  openedAt?: number;
  /** What this ward asked the referrer for (smart features idea 4). This ward's own request. */
  informationNeeds?: ReferralAddressing["informationNeeds"];
  /** Closing-the-loop package A: this ward's own response commitment entries, never another ward's. */
  commitments?: ReferralAddressing["commitments"];
  source: Referral["source"];
  originUnitId?: Referral["originUnitId"];
};

/**
 * A referral sent with no person on file opens its history with "Not yet identified, <description>"
 * (the referral drawer writes it). The inbox heading reads that line instead of "Name not recorded".
 */
export const UNIDENTIFIED_REFERRAL_PREFIX = "Not yet identified, ";

/** The inbox heading's name: the referrer's description for an unidentified referral, else the resolved name. */
export function referralInboxName(entry: Pick<WardReferralInboxEntry, "patientId" | "history">, resolvedName: string) {
  if (entry.patientId !== undefined) return resolvedName;
  const firstLine = entry.history.split("\n", 1)[0]?.trim() ?? "";
  return firstLine.startsWith(UNIDENTIFIED_REFERRAL_PREFIX) && firstLine.length > UNIDENTIFIED_REFERRAL_PREFIX.length
    ? firstLine
    : resolvedName;
}

export function wardReferralInboxEntries(referrals: readonly Referral[], unitId: string): WardReferralInboxEntry[] {
  return referrals.flatMap((referral) => {
    const arm = referral.destinations.find(
      (addressing) =>
        addressing.destination.kind === "psychiatric_ward" &&
        (addressing.acceptedUnitId ?? addressing.destination.unitId) === unitId,
    );
    if (!arm || arm.destination.kind !== "psychiatric_ward") return [];
    return [
      {
        id: referral.id,
        patientId: referral.patientId,
        // A ward asked later (Ask more wards, D-76) waits from when it was asked, not from the referral.
        raisedAt: arm.addedBy !== undefined && arm.referredAt !== undefined ? arm.referredAt : referral.raisedAt,
        referralRaisedAt: referral.raisedAt,
        urgency: referral.urgency,
        ageBand: referral.ageBand,
        originSiteCode: referral.originSiteCode,
        atsCategory: referral.atsCategory,
        history: referral.history,
        intake: referral.intake,
        ...(referral.medicalClearance === undefined ? {} : { medicalClearance: referral.medicalClearance }),
        ...(referral.corrections?.length ? { corrections: referral.corrections } : {}),
        ...(referral.alternativesConsidered === undefined
          ? {}
          : { alternativesConsidered: referral.alternativesConsidered }),
        state: arm.state,
        withdrawnAt: arm.withdrawnAt,
        waitlistedAt: arm.waitlistedAt,
        declineReason: arm.declineReason,
        ...(arm.heldBedNumber === undefined ? {} : { heldBedNumber: arm.heldBedNumber }),
        ...(arm.openedAt === undefined ? {} : { openedAt: arm.openedAt }),
        ...(arm.informationNeeds === undefined ? {} : { informationNeeds: arm.informationNeeds }),
        ...(arm.commitments === undefined
          ? {}
          : { commitments: arm.commitments.filter((entry) => entry.unitId === unitId) }),
        source: referral.source,
        originUnitId: referral.originUnitId,
        destination: {
          kind: "psychiatric_ward",
          unitId,
          sex: arm.destination.sex,
          gender: arm.destination.gender,
          secureBedNeeded: arm.destination.secureBedNeeded,
          involuntaryBedNeeded: arm.destination.involuntaryBedNeeded,
          highAcuityNursingNeeded: arm.destination.highAcuityNursingNeeded,
          ...(arm.destination.choiceReasons ? { choiceReasons: arm.destination.choiceReasons } : {}),
        },
      },
    ];
  });
}

/**
 * H10: this ward's entries dated by when each referral was raised, for the safety tags beside its
 * risk flags. A ward asked later (D-76) keeps its own `raisedAt` for its wait clock elsewhere.
 */
export function referralDated(entries: readonly WardReferralInboxEntry[] | false | undefined) {
  return (entries || []).map((entry) => ({ ...entry, raisedAt: entry.referralRaisedAt }));
}
