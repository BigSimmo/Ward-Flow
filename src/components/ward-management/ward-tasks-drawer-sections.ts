/**
 * The bell drawer's lists (clinical sitting 26 Dec 2026, Q17 and Q18; DA-037, DA-010): Act now, then
 * Waiting, then Accepted, bed not pulled, in the Alerts page's order, with one row for each person.
 */
import { actNowOrderOfItems } from "@/components/ward-management/act-now-order";
import { alertGroupOf, raisedAt, waitingOrder } from "@/components/ward-management/alerts/alerts-model";
import { alertPersonKey } from "@/components/ward-management/ward-alerts-figures";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";

type BellSections = {
  act: InboxItem[];
  wait: InboxItem[];
  accepted: InboxItem[];
  /** Bed meeting actions: listed until marked done, and not counted as alerts. */
  meeting: InboxItem[];
  /** How many more alerts each shown row's person has, by the shown row's id. */
  more: ReadonlyMap<string, number>;
};

export function bellSections(
  rows: readonly InboxItem[],
  records: Parameters<typeof actNowOrderOfItems>[0],
): BellSections {
  const meeting = rows.filter((item) => item.id.startsWith(INBOX_CATEGORIES.bed_meeting_action.idPrefix));
  const alerts = rows.filter((item) => !meeting.includes(item) && alertGroupOf(item) !== "running");
  const inOrder = (items: readonly InboxItem[]) =>
    waitingOrder(
      items.map((item) => ({
        item,
        raised: raisedAt(
          item,
          (records.movements as WardFlowState["movements"]).find((movement) => movement.id === item.movementId),
        ),
      })),
    ).map((entry) => entry.item);
  const groups = {
    act: alerts.filter((item) => alertGroupOf(item) === "act").sort(actNowOrderOfItems(records)),
    wait: inOrder(alerts.filter((item) => alertGroupOf(item) === "wait")),
    accepted: inOrder(alerts.filter((item) => alertGroupOf(item) === "accepted")),
  };
  const shownFor = new Map<string, string>();
  const more = new Map<string, number>();
  const firstOnly = (items: readonly InboxItem[]) =>
    items.filter((item) => {
      const person = alertPersonKey(item);
      const shown = shownFor.get(person);
      if (shown === undefined) {
        shownFor.set(person, item.id);
        return true;
      }
      more.set(shown, (more.get(shown) ?? 0) + 1);
      return false;
    });
  const act = firstOnly(groups.act);
  const wait = firstOnly(groups.wait);
  const accepted = firstOnly(groups.accepted);
  return { act, wait, accepted, meeting, more };
}
