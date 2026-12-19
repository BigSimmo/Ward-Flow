import { agoText } from "./ward-ago-text";
import type { Instant } from "./ward-clock";
import type { Unit } from "./ward-model";

/*
 * A call about a referral: what the person rung said, who was rung and how long ago (fix plan
 * item 4, 21 Oct 2026). The closed lists and their words, at the ward root because the referral
 * panel, the coordinator's call sheet and the Tools call log (item 113) all say them. A call never
 * answers the referral (see `referrals/referral-owner-and-calls.ts`).
 */

/** What the person rung said. A call never answers the referral. */
export const REFERRAL_CONTACT_OUTCOMES = [
  { id: "said_yes", label: "Said yes" },
  { id: "said_no", label: "Said no" },
  { id: "call_back", label: "Call back later" },
  { id: "no_answer", label: "No answer" },
] as const;
export type ReferralContactOutcome = (typeof REFERRAL_CONTACT_OUTCOMES)[number]["id"];

/** Runtime id list for the reducer's membership check. */
export const REFERRAL_CONTACT_OUTCOME_IDS: readonly ReferralContactOutcome[] = REFERRAL_CONTACT_OUTCOMES.map(
  (entry) => entry.id,
);

export function referralContactOutcomeLabel(outcome: ReferralContactOutcome): string {
  return REFERRAL_CONTACT_OUTCOMES.find((entry) => entry.id === outcome)?.label ?? "Outcome not recorded";
}

/** Who was rung: a ward by id, a community team by id, or the referrer (a person outside this system). */
export type ReferralContactTarget =
  { kind: "psychiatric_ward"; unitId: string } | { kind: "community_team"; teamId: string } | { kind: "referrer" };

export const REFERRAL_CONTACT_TARGET_KINDS: readonly ReferralContactTarget["kind"][] = [
  "psychiatric_ward",
  "community_team",
  "referrer",
];

/** "Ward 4B", "Armadale community team", "the referrer". */
export function referralContactTargetLabel(
  target: ReferralContactTarget,
  places: { units: readonly Pick<Unit, "id" | "name">[]; teamName: (teamId: string) => string | undefined },
): string {
  switch (target.kind) {
    case "psychiatric_ward":
      return places.units.find((unit) => unit.id === target.unitId)?.name ?? "Ward not recorded";
    case "community_team":
      return places.teamName(target.teamId) ?? "Team not recorded";
    case "referrer":
      return "the referrer";
  }
}

/** "5 min ago", "1 h 40 min ago" or "just now": the one shared ago helper (audit two #23). */
export function minutesAgoLabel(at: Instant, now: Instant): string {
  return agoText(Math.max(0, Math.round(now - at)));
}
