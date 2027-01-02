// The Alerts screen's Checking strip: every condition the screen looks at, by name, with its count.
// Moved out of `alerts-screen.tsx` to keep it under the line cap.
import { LONG_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { edWaitPast } from "@/components/ward-management/ward-shared-figures";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { currentLegalDueAt } from "@/components/ward-management/ward-legal-form-progression";

import { ARRIVED_TO_CHECK_IN } from "@/components/ward-management/ward-stage-copy";
import { EXAMINATION_OUTCOME_LABEL } from "@/components/ward-management/ward-legal-forms";
import { RECORDED_END_TIME_PASSED_SHORT } from "@/components/ward-management/ward-legal-end-time";

import { alertKindOf, isFormEndingRow, type AlertKind } from "./alerts-model";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";

export function alertChecks({
  allInbox,
  openMovements,
  referrals,
  movements,
  now,
  coordDesk = true,
  wardDesk = true,
  awaitingPull,
}: {
  allInbox: readonly InboxItem[];
  openMovements: readonly Movement[];
  referrals: readonly Referral[] | undefined;
  movements: readonly Movement[];
  now: Instant;
  /** A held bed row is the coordinator's alone, so no other desk is told that check is clear. */
  coordDesk?: boolean;
  /** A ward's own reminders are on its own desk only, so no other desk is told those checks are clear. */
  wardDesk?: boolean;
  /** Accepted referrals with no bed pulled, listed beside the alert rows (Q111). Undefined on a desk that has no such list. */
  awaitingPull?: number;
}) {
  const countKind = (kind: AlertKind) => allInbox.filter((item) => alertKindOf(item.id) === kind).length;
  // Clinical sitting 26 Dec 2026, Q9: a form ending soon has its own rows, so this counts passed ones only.
  const endPassed = allInbox.filter((item) => alertKindOf(item.id) === "legal" && !isFormEndingRow(item.id)).length;
  // 1.1 (K1): the typed end still in force, from the one current legal position (none once recorded ended).
  const withDeadline = openMovements.filter((movement: Movement) => currentLegalDueAt(movement) !== undefined);
  const declineCandidates = openMovements.filter((movement: Movement) => refusalDeclines(movement).length > 0).length;
  const untriaged = (referrals ?? []).filter((referral) => referral.triagedAt === undefined);
  // RC 3.7 (F-27, 13 Nov 2026): the people Waiting lists, still in an ED (`isWaitingInEd`), at the
  // shared long-wait boundary (`isLongWait`). It used to count every open ED movement, people in
  // transit included, so the number could differ from the Waiting list it opens.
  const prolongedEdCount = openMovements.filter(
    (movement: Movement) => isWaitingInEd(movement) && edWaitPast(movement, now, LONG_WAIT_MINUTES),
  ).length;
  const overrideCount = movements.reduce((total, movement: Movement) => total + movement.overrides.length, 0);
  const checks: { key: string; kind?: AlertKind; label: string; n: number; href?: string; scope: string }[] = [
    // REG-323: every kind of alert this screen lists has a check here, so nothing listed reads as clear.
    // `tests/ward-alerts-checks-cover-every-kind.test.ts` pins it.
    {
      key: "awol",
      kind: "awol",
      label: "Absent, or late back from leave, on an order",
      n: countKind("awol"),
      scope: "Watches people on an order for an absence without leave and for a leave return time that has passed.",
    },
    {
      key: "legal",
      kind: "legal",
      label: RECORDED_END_TIME_PASSED_SHORT,
      n: endPassed,
      scope: `Watches every movement carrying a recorded form end time. ${endPassed} of ${withDeadline.length} with a written end time passed.`,
    },
    {
      key: "declines",
      kind: "declines",
      label: "Multiple wards declined",
      n: countKind("declines"),
      scope: `Watches movements with at least three recorded ward refusals and no accepted ward. ${countKind("declines")} of ${declineCandidates} movements with a recorded decline have reached that threshold.`,
    },
    {
      key: "unsuitable",
      kind: "unsuitable",
      label: "Unsuitable destination",
      n: countKind("unsuitable"),
      scope:
        "Watches accepted destinations against an authorised-hospital check for the patient's current recorded status.",
    },
    {
      key: "nobed",
      kind: "nobed",
      label: "No eligible bed",
      n: countKind("nobed"),
      scope: "Watches open movements still waiting for a ward where no ward in the network is currently eligible.",
    },
    {
      key: "hold",
      kind: "hold",
      label: "Pull expired",
      n: countKind("hold"),
      scope: "Watches pulled beds against their pull time limit.",
    },
    {
      key: "agreed",
      kind: "agreed",
      label: "Accepted, bed not pulled",
      n: countKind("agreed") + (awaitingPull ?? 0),
      scope: "Watches people a ward has accepted who have no bed pulled yet.",
    },
    {
      key: "pullnow",
      kind: "pullnow",
      label: "Pull now not answered",
      n: countKind("pullnow"),
      scope: "Watches each Pull now for a ward's answer by its answer time.",
    },
    {
      key: "heldbed",
      kind: "heldbed",
      label: "Bed held for someone in a bed elsewhere",
      n: countKind("heldbed"),
      scope: "Watches beds held for a referral whose person is now in a bed on another ward.",
    },
    {
      key: "duplicate",
      kind: "duplicate",
      label: "More than one bed request",
      n: countKind("duplicate"),
      scope: "Watches for one person with more than one active bed request.",
    },
    {
      key: "reminder",
      kind: "reminder",
      label: "No reply, or leave bed still held",
      n: countKind("reminder"),
      scope:
        "Watches wards that have not replied to a referral, and leave beds still held, against their reminder times.",
    },
    {
      key: "transport",
      kind: "transport",
      label: "Transport delayed",
      n: countKind("transport"),
      scope:
        "Watches accepted transport legs that have not departed and overdue booking estimates for journeys not yet arrived.",
    },
    // Clinical sitting 26 Dec 2026, Q19, and PJ-13, REG-31 and BL-31.
    {
      key: "unasked",
      kind: "unasked",
      label: "No ward asked yet",
      n: countKind("unasked"),
      scope: "Watches people with no live request to any ward while a ward that suits has a ready bed.",
    },
    {
      key: "nocrew",
      kind: "nocrew",
      label: "No crew accepted",
      n: countKind("nocrew"),
      scope: "Watches booked transport that no crew has accepted.",
    },
    {
      key: "noorder",
      kind: "noorder",
      label: EXAMINATION_OUTCOME_LABEL.revoked,
      n: countKind("noorder"),
      scope: "Watches people with a bed pulled whose examination made no treatment order.",
    },
    {
      key: "arrived",
      kind: "arrived",
      label: ARRIVED_TO_CHECK_IN,
      n: countKind("arrived"),
      scope: "Watches people the crew has brought to the ward whose arrival the ward has not confirmed.",
    },
    {
      key: "morning",
      kind: "morning",
      label: "Morning numbers not confirmed",
      n: countKind("morning"),
      scope: "Watches your ward's morning discharge and bed numbers against their due time.",
    },
    {
      key: "nodate",
      kind: "nodate",
      label: "No expected discharge date",
      n: countKind("nodate"),
      scope: "Watches your ward's stays for a recorded expected discharge date.",
    },
    {
      key: "planned",
      kind: "planned",
      label: "Planned arrival late",
      n: countKind("planned"),
      scope: "Watches booked planned admissions whose expected arrival time has passed with no arrival recorded.",
    },
    {
      key: "notify",
      kind: "notify",
      label: "Advocacy and other notifications to record",
      n: countKind("notify"),
      scope:
        "Watches recent arrivals, transfers and discharges where a carer, personal support person or advocacy service notification is not recorded.",
    },
    {
      key: "target",
      kind: "target",
      label: "Target overdue",
      n: countKind("target"),
      scope:
        "Watches referral decisions, transfer acceptances and transport bookings against their targets, defaults set in Settings.",
    },
    {
      key: "triage",
      label: "Triage waiting",
      n: untriaged.length,
      href: "/bedchart/referrals",
      scope: `Watches referrals that have never been triaged. ${untriaged.length} of ${(referrals ?? []).length} referrals have never been triaged. Opens Referrals.`,
    },
    {
      key: "ed",
      label: "ED over a day",
      n: prolongedEdCount,
      href: "/bedchart/waiting",
      scope: "Watches open ED waits of a day or more. Opens Waiting.",
    },
    {
      key: "override",
      label: "Override recorded",
      n: overrideCount,
      scope:
        "Watches referrals made by override. The record keeps who, when, which fixed reason and which wards. It does not retain a prior gate verdict.",
    },
  ];
  return checks.filter((check) => {
    if (check.key === "heldbed") return coordDesk;
    if (check.key === "morning" || check.key === "nodate") return wardDesk;
    if (check.key === "agreed") return awaitingPull !== undefined || check.n > 0;
    return true;
  });
}
