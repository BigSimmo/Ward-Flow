import type { Instant } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import { referralNeedsDecision } from "@/components/ward-management/ward-referrals";
import { StatusGlyph, type WfTone } from "@/components/wf";
import { isReferralOverdue, type ReplyRules } from "@/components/ward-management/ward-referral-due";
import styles from "./referrals.module.css";

/*
 * Moved out of referral-board.tsx unchanged (26 September 2026) so referral-match.tsx can use them
 * without importing the board, which itself imports referral-match.tsx: that import cycle failed
 * tests/architecture-boundaries.test.ts ("has no runtime import cycles").
 */
export type ReferralPriority = "needs_decision" | "overdue" | "urgent" | "routine";

export function getReferralPriority(referral: Referral, now: Instant, rules: ReplyRules): ReferralPriority {
  // Josh's own defaults, not legal limits (D-22, D-24), shared with Home through ward-referral-due.
  // D-338 item 4: 72 hours unanswered reads "Needs a decision"; nothing closes by itself.
  if (referralNeedsDecision(referral, now)) return "needs_decision";
  const isOverdue = isReferralOverdue(referral, now, rules);
  if (isOverdue) return "overdue";
  if (referral.urgency === 1 || referral.urgency === 2) return "urgent";
  return "routine";
}

export function referralPriorityLabel(priority: ReferralPriority): string {
  switch (priority) {
    case "needs_decision":
      return "Needs a decision";
    case "overdue":
      return "Overdue";
    case "urgent":
      return "Urgent";
    case "routine":
      return "Routine";
  }
}

/** Design audit 4 (5 Nov 2026): the kit StatusGlyph, one shape per tone, not hand-drawn marks. */
const PRIORITY_TONE: Record<ReferralPriority, WfTone> = {
  needs_decision: "danger",
  overdue: "danger",
  urgent: "warning",
  routine: "neutral",
};

export function PriorityGlyph({ priority }: { priority: ReferralPriority }) {
  return <StatusGlyph tone={PRIORITY_TONE[priority]} size={12} className={styles.priorityIcon} />;
}
