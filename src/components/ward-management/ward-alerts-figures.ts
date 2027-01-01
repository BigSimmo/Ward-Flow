/**
 * THE ALERTS FIGURES — one definition of "act now", "waiting" and "outstanding" for the coordinator.
 *
 * Q260 (pre-launch review T1, Josh approved 2 Nov 2026): Home and Alerts said "Act now 4", the phone
 * Menu said "Act-now alerts 3", and the bell and Tasks dock said 12 while the Alerts heading read
 * "4 act now, 9 waiting". The gap was one row kind: a ward's acceptance with no bed pulled (Q111),
 * which Home and Alerts list in Act now but the shared task list (`ward-act-now-items.ts`) does not
 * hold. The Menu row and the badge now read their numbers from here, as the Alerts screen does.
 *
 * Pure and light (reducer ids only), so the shell can read it without loading the Alerts screen.
 * `alerts-model.ts` groups rows with `alertGroupOfId`, so the screen and the badge cannot disagree.
 */
import { BedSingle } from "lucide-react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES, inboxItemIsActNow } from "@/components/ward-management/ward-inbox-reducer";
import { ACCEPTED_PULL_ROW_PREFIX, COORDINATOR_OWNER_WORDS } from "@/components/ward-management/ward-alert-owners";
import { unitHref } from "@/components/ward-management/shell/ward-hrefs";
import { WARD_ALERTS_HREF } from "@/components/ward-management/ward-alerts-href";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import {
  ACCEPTED_NO_BED_TITLE,
  ACCEPTED_PULL_TITLE,
  NO_BED_READY_YET,
  type AcceptedAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";

export type AlertGroup = "act" | "wait" | "running" | "accepted";

/** Running countdowns share a stem with the overdue target rows, so they are matched first. */
const RUNNING_PREFIXES = [
  INBOX_CATEGORIES.target_pending_referral_decision.idPrefix,
  INBOX_CATEGORIES.target_pending_transfer_acceptance.idPrefix,
  INBOX_CATEGORIES.target_pending_transport_booked.idPrefix,
];

/** A task row's group on the Alerts screen, read from its id alone. */
export function alertGroupOfId(id: string): AlertGroup {
  // Clinical sitting 26 Dec 2026, Q16: accepted, bed not pulled is its own neutral group, never Act now.
  if (isAcceptedPullRow(id) || id.startsWith(INBOX_CATEGORIES.bed_agreed_pull.idPrefix)) return "accepted";
  if (RUNNING_PREFIXES.some((prefix) => id.startsWith(prefix))) return "running";
  return inboxItemIsActNow(id) ? "act" : "wait";
}

/** Whether a row is one of the running target clocks, which no bell or push counts. */
export function isRunningAlert(item: { id: string }): boolean {
  return alertGroupOfId(item.id) === "running";
}

export type AlertsNowFigures = {
  /** People with an act-now row: the Act now figure everywhere. One person counts once (Q18). */
  actNow: number;
  /** People with a waiting row and none in Act now. */
  waiting: number;
  /** People accepted with no bed pulled and no row above: counted and listed, never Act now (Q16). */
  accepted: number;
  /** Running countdowns: listed on Alerts, never counted as outstanding (not yet late). */
  running: number;
  /** Act now, waiting and accepted: the Alerts heading and Now tab, the bell and the Tasks dock. */
  outstanding: number;
};

/**
 * The figures for the active (not snoozed) task rows and the count of accepted referrals awaiting a
 * bed pull (`acceptedReferralsAwaitingPull(...).length`, the coordinator desk, or the ward desk for its own wards).
 */
export function alertsNowFigures(
  activeItems: readonly Pick<InboxItem, "id" | "movementId" | "personKey">[] | readonly { id: string }[],
  awaitingPull: number,
): AlertsNowFigures {
  const act = new Set<string>();
  const waiting = new Set<string>();
  const accepted = new Set<string>();
  let running = 0;
  for (const item of activeItems) {
    // Meeting actions open their owner destination and are not members of the Alerts queue.
    if (item.id.startsWith(INBOX_CATEGORIES.bed_meeting_action.idPrefix)) continue;
    const group = alertGroupOfId(item.id);
    const person = alertPersonKey(item);
    if (group === "act") act.add(person);
    else if (group === "wait") waiting.add(person);
    else if (group === "accepted") accepted.add(person);
    else running += 1;
  }
  const waitingOnly = [...waiting].filter((person) => !act.has(person)).length;
  const acceptedOnly = [...accepted].filter((person) => !act.has(person) && !waiting.has(person)).length + awaitingPull;
  return {
    actNow: act.size,
    waiting: waitingOnly,
    accepted: acceptedOnly,
    running,
    outstanding: act.size + waitingOnly + acceptedOnly,
  };
}

/** Who a row is about, so one person counts once (clinical sitting 26 Dec 2026, Q18). */
export function alertPersonKey(item: { id: string; movementId?: string; personKey?: string }): string {
  return item.personKey ?? (item.movementId || item.id);
}

export function isAcceptedPullRow(id: string): boolean {
  return id.startsWith(ACCEPTED_PULL_ROW_PREFIX);
}

/** The referral an accepted-referral row is about, for the patient resolver to name the person. */
export function acceptedPullReferralId(id: string): string | undefined {
  return isAcceptedPullRow(id) ? id.slice(ACCEPTED_PULL_ROW_PREFIX.length) || undefined : undefined;
}

/** Alerts with that person's Pull the bed form open (REG-133). */
export function acceptedPullFormHref(referralId: string): string {
  return `${WARD_ALERTS_HREF}?${new URLSearchParams({ pull: encodeRecordAddress(referralId) }).toString()}`;
}

/**
 * Q260 review (#1296): the bell's quick look lists what the badge counts, so a ward's acceptance
 * with no bed pulled is a row there too, in its own neutral group (Q16). It opens Alerts, where the bed is pulled. It is
 * not an inbox row: it leaves when the bed is pulled, so it is never acknowledged or snoozed.
 * Pass these rows in the item list and `awaitingPull` 0 to `alertsNowFigures`, never both.
 */
export function acceptedPullTaskRows(
  toPull: readonly AcceptedAwaitingPull[],
  now: Instant,
  records: Parameters<typeof resolveSubjectPatient>[1] = {},
): InboxItem[] {
  return toPull.map(({ referral, unitId, unitName, movementId, startsJourney, noBedReady }) => {
    const accepted = referral.destinations.find((arm) => arm.state === "accepted");
    return {
      id: `${ACCEPTED_PULL_ROW_PREFIX}${referral.id}`,
      kind: "fact",
      tone: "neutral",
      icon: BedSingle,
      title: noBedReady ? ACCEPTED_NO_BED_TITLE : ACCEPTED_PULL_TITLE,
      detail: noBedReady
        ? `${unitName} accepted. ${NO_BED_READY_YET}.`
        : `${unitName} accepted. Pull the bed${startsJourney ? " from Alerts" : " on the ward's bed board"}.`,
      ...(noBedReady ? { note: NO_BED_READY_YET, noBedReady } : {}),
      owner: COORDINATOR_OWNER_WORDS,
      ownerDesk: { role: "coordinator" },
      movementId: "",
      personKey: resolveSubjectPatient(referral, records).patient?.id ?? movementId ?? referral.id,
      waitClock: "since accepted",
      waitFrom: accepted?.decidedAt,
      // A referral no journey can start from is pulled on the ward's bed board, as its Alerts row links.
      href: startsJourney ? WARD_ALERTS_HREF : `${unitHref(unitId)}?tab=board`,
      since: accepted?.decidedAt ?? referral.raisedAt ?? now,
    };
  });
}

/**
 * Item 85 (18 Dec 2026): the bell counts every open alert (act now plus waiting), Home's "Needs you" counts
 * act now plus referrals to decide, and Alerts leads with Act now. Different questions, so the bell's hover
 * title names its own split rather than leaving three bare numbers to be read as one.
 */
export function bellCountTitle(open: number, actNow: number | undefined): string | undefined {
  // Clinical sitting 26 Dec 2026, Q17: the bell counts this desk's own, so the rest are not someone else's.
  if (actNow === undefined) return undefined;
  const waiting = Math.max(0, open - actNow);
  return `${open} open ${open === 1 ? "alert" : "alerts"}: ${actNow} act now, ${waiting} waiting or accepted`;
}
