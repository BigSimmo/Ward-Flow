import type { QueueEntry } from "./alerts/alerts-queue";
import { byOldest } from "./alerts/alerts-model";

/**
 * Audit V1-3 (13 Dec 2026, D-436): the ONE Act now order, shared by Home and Alerts so the same items
 * never sit in two orders. Act now before waiting, yours first, not yet seen first, then oldest first.
 * Alerts' "Next" takes the top not-yet-seen row of this order (a seen row is skipped, though the list
 * still shows it), and both pages print the order in the Act now heading.
 */
export function actNowOrder(
  a: Pick<QueueEntry, "group" | "mine" | "seen" | "raised">,
  b: Pick<QueueEntry, "group" | "mine" | "seen" | "raised">,
): number {
  return (
    (a.group === "act" ? 0 : 1) - (b.group === "act" ? 0 : 1) ||
    (a.mine ? 0 : 1) - (b.mine ? 0 : 1) ||
    (a.seen ? 1 : 0) - (b.seen ? 1 : 0) ||
    byOldest({ at: a.raised }, { at: b.raised })
  );
}

/** The heading's words for that order, printed on Home and Alerts alike. */
export const ACT_NOW_ORDER_LINE = "yours first, not yet seen first, then oldest first";
