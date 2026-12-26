"use client";

/**
 * Open tab: the weekly report reminder for executives and coordinators, from Monday 08:00 Perth
 * (`weekly-report-reminder.ts`). Worked out from the clock; nothing is stored or sent.
 * Prototype only: synthetic data.
 */
import Link from "next/link";

import { buttonClass } from "@/components/wf";

import { GroupHead } from "./alerts-queue";
import { WEEKLY_REPORT_HREF, WEEKLY_REPORT_READY_TITLE } from "../weekly-report-reminder";
import styles from "./alerts.module.css";

export function AlertsWeeklyReportGroup() {
  return (
    <section className={styles.group} aria-label="Weekly report" data-testid="ward-alerts-weekly-report">
      <GroupHead tone="info" label="Weekly report" count={1} aside="Mondays from 8:00 am" />
      <ul className={styles.reminderList}>
        <li>
          <span className={styles.mono}>8:00 am</span>
          <span className={styles.historyText}>
            <span className={styles.historyTitle}>{WEEKLY_REPORT_READY_TITLE}</span>
          </span>
          <Link
            className={buttonClass({ size: "sm", variant: "sec", className: styles.btn })}
            href={WEEKLY_REPORT_HREF}
            aria-label="Open the weekly report"
          >
            Open
          </Link>
        </li>
      </ul>
    </section>
  );
}
