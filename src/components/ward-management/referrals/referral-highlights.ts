// The Referrals board's highlight keys and tests, one place for the board and its top (page tops,
// 9 Nov 2026). Moved out of `referral-board.tsx` for its line cap.
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import { declinedAddressings } from "@/components/ward-management/ward-referrals";

import { isOverdue, openArms } from "./referral-board-parts";
import type { ReplyRules } from "@/components/ward-management/ward-referral-due";

export type HighlightKey = "overdue" | "tier1" | "ward" | "ed" | "both" | "community" | "refused";
export const HIGHLIGHT_KEYS: readonly HighlightKey[] = [
  "overdue",
  "tier1",
  "ward",
  "ed",
  "both",
  "community",
  "refused",
];

/**
 * The hero's highlight chips. Refused once sits in the queue toolbar. P154 (Josh, 27 October 2026,
 * option A): phone and desktop read the same type chips, Ward bed · ED · More than one ask · Community.
 * U52 (Josh, 1 Dec 2026): "More than one ask" (it counts kinds of place asked for, not wards).
 */
export const HIGHLIGHT_LABELS: readonly (readonly [Exclude<HighlightKey, "refused">, string])[] = [
  ["overdue", "Decision overdue"],
  ["tier1", "Tier 1"],
  ["ward", "Ward bed"],
  ["ed", "ED review"],
  ["both", "More than one ask"],
  ["community", "Community"],
];

/**
 * Audit round 2 (A2-13): the type chips count each referral once. A referral that asks for more
 * than one kind of place sits under More than one, not under each kind, so the chips sum to the
 * hero's "awaiting decision" count. P154: desktop pills use the same rule as the phone chips.
 */
function askedKinds(referral: Referral): Set<string> {
  const open = openArms(referral);
  // Clinical sitting 26 Dec 2026, Q13: a referral every ward declined stays in the queue with nothing
  // open, so it counts under the kinds of place it asked.
  const asked = open.length > 0 ? open : declinedAddressings(referral);
  return new Set(asked.map((arm) => arm.destination.kind));
}

function typeTest(key: "ward" | "ed" | "both" | "community", referral: Referral): boolean {
  const kinds = askedKinds(referral);
  if (key === "both") return kinds.size > 1;
  if (kinds.size !== 1) return false;
  const kind = key === "ward" ? "psychiatric_ward" : key === "ed" ? "emergency_department" : "community_team";
  return kinds.has(kind);
}

export function highlightTest(key: HighlightKey, referral: Referral, now: Instant, rules: ReplyRules): boolean {
  if (key === "ward" || key === "ed" || key === "both" || key === "community") {
    return typeTest(key, referral);
  }
  switch (key) {
    case "overdue":
      return isOverdue(referral, now, rules);
    case "tier1":
      return referral.urgency === 1;
    case "refused":
      return declinedAddressings(referral).length > 0;
  }
}
