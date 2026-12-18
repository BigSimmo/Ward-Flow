"use client";

import { CalendarDays } from "lucide-react";

import { Card, CardHead, EmptyState, PhoneListRow, isoDateAsTyped } from "@/components/wf";
import { patientDisplayName, type Patient } from "@/components/ward-management/ward-patients";
import styles from "./legal-forms.module.css";

/*
 * "This week" on Legal forms (mock-up, item 125, Josh 14 Dec 2026): recorded Mental Health Tribunal
 * hearing and review dates, in date order. Recorded dates only: each row shows the day and time as
 * typed on the person's record. Nothing is calculated, no hearing is predicted and no date is
 * suggested. "This week" is the board's day and the six days after it, so the window is the only
 * thing worked out, never a date on a row.
 */

export type WeekHearing = {
  patientId: string;
  name: string;
  umrn: string;
  date: string;
  time?: string;
  outcome?: string;
};

const WEEK_DAYS = 7;

/** The ISO day `days` after `iso` (calendar arithmetic only, used for the window's last day). */
function isoPlusDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const moved = new Date(Date.UTC(y, m - 1, d + days));
  return moved.toISOString().slice(0, 10);
}

/** Recorded hearings dated today up to six days on, earliest first; a passed one with no outcome still shows today. */
export function hearingsThisWeek(patients: readonly Patient[], todayIso: string): WeekHearing[] {
  const last = isoPlusDays(todayIso, WEEK_DAYS - 1);
  return patients
    .flatMap((patient) => {
      const hearing = patient.tribunalHearing;
      if (!hearing || !/^\d{4}-\d{2}-\d{2}$/u.test(hearing.date)) return [];
      if (hearing.date < todayIso || hearing.date > last) return [];
      return [
        {
          patientId: patient.id,
          name: patientDisplayName(patient),
          umrn: patient.umrn,
          date: hearing.date,
          time: hearing.time,
          outcome: hearing.outcome?.value,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.name.localeCompare(b.name),
    );
}

export function HearingsThisWeek({ hearings }: { hearings: readonly WeekHearing[] }) {
  return (
    <Card aria-label="Hearings and reviews this week" data-testid="ward-legal-hearings-week">
      <CardHead
        icon={CalendarDays}
        title="Hearings and reviews this week"
        level={2}
        meta={<span>Recorded dates only, earliest first. Nothing here is worked out.</span>}
      />
      {hearings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No hearing or review date recorded for this week"
          meta="Dates are added on the person's record, under Tribunal hearing."
        />
      ) : (
        <ul className={styles.phoneList}>
          {hearings.map((h) => (
            <PhoneListRow
              key={h.patientId}
              as="li"
              name={h.name}
              meta={`${h.umrn} · Tribunal hearing${h.outcome ? ` · ${h.outcome}` : ""}`}
              value={isoDateAsTyped(h.date) || h.date}
              time={h.time ? `${h.time}` : "Time not recorded"}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}
