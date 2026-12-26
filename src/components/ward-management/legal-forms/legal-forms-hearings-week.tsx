"use client";

import { CalendarDays } from "lucide-react";

import { Card, CardHead, EmptyState, PhoneListRow } from "@/components/wf";
import { minuteOfDayFromClockText, perthDateText, perthMidnight } from "@/components/ward-management/ward-clock";
import { usePrintClock } from "@/components/ward-management/use-print-clock";
import { patientListName, type Patient } from "@/components/ward-management/ward-patients";
import styles from "./legal-forms.module.css";

/*
 * "Next 7 days" on Legal forms (mock-up, item 125, Josh 14 Dec 2026): recorded Mental Health Tribunal
 * hearing and review dates, in date order. Recorded dates only: each row shows the day and time as
 * typed on the person's record. Nothing is calculated, no hearing is predicted and no date is
 * suggested. The window is the board's day and the six days after it, so it is labelled "Next 7 days"
 * (review fix, 18 Dec 2026), and it is the only thing worked out, never a date on a row.
 */

export type WeekHearing = {
  /** The person's own record id (a row key), never a referral or admission link. */
  personId: string;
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

/** Recorded hearings dated today up to six days on, earliest first. A date before today is left out, outcome or not. */
export function hearingsThisWeek(patients: readonly Patient[], todayIso: string): WeekHearing[] {
  const last = isoPlusDays(todayIso, WEEK_DAYS - 1);
  return patients
    .flatMap((patient) => {
      const hearing = patient.tribunalHearing;
      if (!hearing || !/^\d{4}-\d{2}-\d{2}$/u.test(hearing.date)) return [];
      if (hearing.date < todayIso || hearing.date > last) return [];
      return [
        {
          personId: patient.id,
          name: patientListName(patient),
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

/** "Mon 21 Dec": a recorded ISO day in the app's one written-day format (no numeric date on screen). */
function hearingDayWords(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return perthDateText(perthMidnight(y, m - 1, d), { weekday: "short", day: "numeric", month: "short" });
}

/** "2:00 pm": a recorded 24-hour time on the page's clock face (24-hour on paper); the typed text if it cannot be read. */
function hearingTimeWords(time: string | undefined, clock: (minuteOfDay: number) => string): string {
  if (!time) return "Time not recorded";
  const hearingMinuteOfDay = minuteOfDayFromClockText(time);
  return hearingMinuteOfDay === undefined ? time : clock(hearingMinuteOfDay);
}

/**
 * Review fix (18 Dec 2026): only tribunal hearings are on record, so the title says so; dates read
 * "Mon 21 Dec" and "2:00 pm" and names "Surname, First", as on the rest of Legal forms. `bare` drops
 * the card frame, for the phone's fold-out inside On a form.
 */
export function HearingsThisWeek({ hearings, bare = false }: { hearings: readonly WeekHearing[]; bare?: boolean }) {
  const { clock } = usePrintClock();
  const list =
    hearings.length === 0 ? (
      <EmptyState
        icon={CalendarDays}
        title="No tribunal hearing recorded in the next 7 days"
        meta="Dates are added on the person's record, under Tribunal hearing."
      />
    ) : (
      <ul className={styles.phoneList} data-testid={bare ? "ward-legal-hearings-week-list" : undefined}>
        {hearings.map((h) => (
          <PhoneListRow
            key={h.personId}
            as="li"
            name={h.name}
            // Review fix (18 Dec 2026): the title already says tribunal hearing; rows don't repeat it.
            meta={h.outcome ? `${h.umrn} · ${h.outcome}` : h.umrn}
            value={hearingDayWords(h.date)}
            time={hearingTimeWords(h.time, clock)}
          />
        ))}
      </ul>
    );
  if (bare) return list;
  return (
    <Card aria-label="Tribunal hearings, next 7 days" data-testid="ward-legal-hearings-week">
      <CardHead
        icon={CalendarDays}
        title="Tribunal hearings, next 7 days"
        level={2}
        meta={<span>Recorded dates, earliest first</span>}
      />
      {list}
    </Card>
  );
}
