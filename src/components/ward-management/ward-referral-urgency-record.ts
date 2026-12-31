import type { Instant } from "@/components/ward-management/ward-clock";
import type { RecordedUrgencyChangeReason } from "@/components/ward-management/ward-change-reasons";

/** One raise of a waiting request's urgency, with the level before it (FE-19, clinical sitting 26 Dec 2026). */
export type ReferralUrgencyRaise = {
  at: Instant;
  from: 1 | 2 | 3;
  to: 1 | 2 | 3;
  by: string;
  reason: RecordedUrgencyChangeReason;
};
