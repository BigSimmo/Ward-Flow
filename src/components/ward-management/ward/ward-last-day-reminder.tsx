import type { Admission } from "@/components/ward-management/ward-admissions";
import { admissionCriteriaEligibility } from "@/components/ward-management/ward-discharge-records";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { dayOf, formatInstant, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { deriveAfternoonDischarges } from "@/components/ward-management/ward-derivations";
import {
  DISCHARGE_DEPENDENCY_KIND_LABELS,
  type DischargeDependency,
} from "@/components/ward-management/discharges/discharge-dependencies";
import { dischargeChecklist, outstandingDischargeChecks } from "@/components/ward-management/ward-discharge-checklist";
import {
  dischargeCriteriaStatus,
  type CriteriaEligibility,
} from "@/components/ward-management/ward-discharge-criteria";
import { plural } from "@/components/ward-management/ward-plural";

import styles from "./ward-last-day-reminder.module.css";

export type LastDayReminder = {
  leavingAt: Instant;
  /** Jobs not recorded as done or not needed, in the checklist's own words. */
  openJobs: string[];
  /** The discharge criteria lapse before the recorded leaving time, or already have. */
  criteriaReviewDue: boolean;
};

/**
 * What the last-day reminder names (clinical sitting 26 Dec 2026, Q24), or null outside the signed
 * discharge prep window. A reminder only: nothing here blocks a discharge.
 */
export function lastDayReminder({
  admission,
  dependencies,
  eligibility,
  now,
}: {
  admission: Admission;
  dependencies: readonly DischargeDependency[] | undefined;
  eligibility: CriteriaEligibility | undefined;
  now: Instant;
}): LastDayReminder | null {
  const leavingAt = admission.expectedDischargeAt;
  if (leavingAt === null || deriveAfternoonDischarges([admission], now).length === 0) return null;
  const openJobs = outstandingDischargeChecks(
    dischargeChecklist({
      dischargeChecks: admission.dischargeChecks,
      followUp: admission.followUp,
      followUpReply: admission.followUpReply,
      dependencies,
    }),
  );
  // Follow-up and medicines are already checklist items; the other arrangements are not.
  for (const { kind, state } of dependencies ?? []) {
    if (state === "outstanding" && kind !== "community_follow_up" && kind !== "pharmacy") {
      openJobs.push(DISCHARGE_DEPENDENCY_KIND_LABELS[kind]);
    }
  }
  const criteria = eligibility ? dischargeCriteriaStatus(admission.dischargeCriteria, eligibility, now) : null;
  const criteriaReviewDue =
    criteria?.kind === "lapsed" ||
    ((criteria?.kind === "in_progress" || criteria?.kind === "all_met") && criteria.lapsesAt < leavingAt);
  return { leavingAt, openJobs, criteriaReviewDue };
}

/** "today, 10:00 am"; the window opens the day before, when it reads "tomorrow, 10:00 am". */
function leavingWords(at: Instant, now: Instant): string {
  return `${dayOf(at) === dayOf(now) ? "today" : "tomorrow"}, ${formatInstant(at)}`;
}

/** The same facts in one line, for the ward's own list. */
export function lastDayReminderSummary(reminder: LastDayReminder, now: Instant): string[] {
  const { openJobs, criteriaReviewDue, leavingAt } = reminder;
  return [
    ...(openJobs.length > 0 ? [`${plural(openJobs.length, "job", "jobs")} not recorded as done`] : []),
    ...(criteriaReviewDue ? [`Criteria review due before ${formatInstantWithDay(leavingAt, now)}`] : []),
  ];
}

export function WardLastDayReminder({ reminder, now }: { reminder: LastDayReminder; now: Instant }) {
  const time = formatInstantWithDay(reminder.leavingAt, now);
  return (
    <div className={styles.reminder} data-testid="ward-drawer-discharge-prep">
      <p className={styles.lead}>Leaving {leavingWords(reminder.leavingAt, now)}. Record any hold-up now.</p>
      {reminder.openJobs.length > 0 || reminder.criteriaReviewDue ? (
        <ul className={styles.list}>
          {reminder.openJobs.length > 0 ? (
            <li className={styles.item}>Not recorded as done: {reminder.openJobs.join("; ")}</li>
          ) : null}
          {reminder.criteriaReviewDue ? (
            <li className={styles.item} data-due="">
              Criteria review due before {time}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** `lastDayReminderSummary` for one stay, read from the ward's records. Empty outside its last day. */
export function stayLastDaySummary(
  records: Parameters<typeof admissionCriteriaEligibility>[0],
  releases: readonly BedRelease[],
  admission: Admission,
  now: Instant,
): string[] {
  const reminder = lastDayReminder({
    admission,
    dependencies: releases.find((release) => release.admissionId === admission.id)?.dependencies,
    eligibility: admissionCriteriaEligibility(records, admission),
    now,
  });
  return reminder ? lastDayReminderSummary(reminder, now) : [];
}
