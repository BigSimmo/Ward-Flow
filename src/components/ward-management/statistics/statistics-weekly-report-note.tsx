/**
 * The weekly report reminder on the executive's Statistics screen (D-363): executives have no
 * Alerts screen, so the Monday 08:00 Perth line shows here. Kept light so Statistics does not load
 * the Alerts queue code. Prototype only: synthetic data.
 */
import Link from "next/link";

import { buttonClass } from "@/components/wf";

import { WEEKLY_REPORT_HREF, WEEKLY_REPORT_READY_TITLE } from "../alerts/weekly-report-reminder";
import styles from "./statistics-weekly-report-note.module.css";

export function StatisticsWeeklyReportNote() {
  return (
    <section className={styles.note} aria-label="Weekly report" data-testid="ward-alerts-weekly-report">
      <p className={styles.text}>{WEEKLY_REPORT_READY_TITLE}</p>
      <Link
        className={buttonClass({ size: "sm", variant: "sec" })}
        href={WEEKLY_REPORT_HREF}
        aria-label="Open the weekly report"
      >
        Open
      </Link>
    </section>
  );
}
