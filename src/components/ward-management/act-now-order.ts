import type { QueueEntry } from "./alerts/alerts-queue";
import { alertGroupOf, byOldest, effectiveOwner, raisedAt } from "./alerts/alerts-model";
import type { InboxItem } from "./ward-derivations";
import type { WardFlowState } from "./ward-flow-reducer";

/** Act now first, the accepted group last (clinical sitting 26 Dec 2026, Q16). */
const GROUP_RANK: Record<QueueEntry["group"], number> = { act: 0, wait: 1, running: 1, accepted: 2 };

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
    GROUP_RANK[a.group] - GROUP_RANK[b.group] ||
    (a.mine ? 0 : 1) - (b.mine ? 0 : 1) ||
    (a.seen ? 1 : 0) - (b.seen ? 1 : 0) ||
    byOldest({ at: a.raised }, { at: b.raised })
  );
}

/** The bell's rows in that same order (DA-037, R2-10-08), read from the same records Alerts reads. */
export function actNowOrderOfItems(
  records: Pick<WardFlowState, "movements"> & Partial<Pick<WardFlowState, "inboxOwnership" | "inboxAcknowledgements">>,
): (a: InboxItem, b: InboxItem) => number {
  const facts = (item: InboxItem) => ({
    group: alertGroupOf(item),
    mine: effectiveOwner(item, records.inboxOwnership?.[item.id]) === "Bed coordinator",
    seen: records.inboxAcknowledgements?.[item.id]?.at(-1),
    raised: raisedAt(
      item,
      records.movements.find((movement) => movement.id === item.movementId),
    ),
  });
  return (a, b) => actNowOrder(facts(a), facts(b));
}

/** The heading's words for that order, printed on Home and Alerts alike. */
export const ACT_NOW_ORDER_LINE = "yours first, not yet seen first, then oldest first";

/** The line under Act now when it is empty (DA-038), on Home, Alerts and the bell. */
export const NOTHING_TO_ACT_ON = "Nothing to act on now";
