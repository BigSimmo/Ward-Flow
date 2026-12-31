"use client";

import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Card, CardHead, Count, SrOnly, StatusGlyph, type WfTone } from "@/components/wf";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { edHref } from "@/components/ward-management/shell/ward-facade";
import { forecastEdName, useForecastModel } from "@/components/ward-management/forecast/use-forecast-model";
import { shiftEndInstant } from "@/components/ward-management/ward-board-time-features";
import {
  dayOf,
  formatInstantWithDay,
  MINUTES_PER_DAY,
  perthDayLabel,
  splitDuration,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { HealthService } from "@/components/ward-management/ward-model";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

import activity from "./home-activity.module.css";
import styles from "./home-later-today.module.css";
import type { PlannedRow } from "./planned-model";
import { useTomorrowOutlook } from "./planned-rows";

/** Long groups show this many first, then Show more (about 8 rows, D-191 build rules). */
const FIRST_ROWS = 8;

/**
 * Home's Later today (wave 4, D-191, notes item 1; F-28, K2, RC 2.2). Four short groups as an agenda:
 * Past planned time (a record whose time passed with nothing done, kept in view rather than
 * dropped), the rest of your shift, after your shift (to midnight), and Tomorrow. Each row is the
 * planned time as recorded, then the person and "what · where"; the name opens the record. A past
 * row shows its time in warning ink, never "late by" or a countdown. Nothing is predicted.
 */
export function PlannedList({
  now,
  rows,
  title = "Planned",
  tabbed = false,
  service = null,
}: {
  now: Instant;
  rows: readonly PlannedRow[];
  title?: string;
  /** On the phone's Later today tab the tab already names the card, so its head is visually hidden. */
  tabbed?: boolean;
  /** D-674: the chosen service the rows follow; the ED forecast does not, so it says "network-wide". */
  service?: HealthService | null;
}) {
  const until = shiftEndInstant(now);
  const untilText = formatInstantWithDay(until, now);
  const forecast = useAccessForecast(now);
  const endOfDay = (dayOf(now) + 1) * MINUTES_PER_DAY;
  // The ED target forecast row sits in the group its time belongs to, by the same boundaries as the
  // rows (planned-model.ts: `later` is after the shift's end): the rest of your shift, after your
  // shift (to midnight), or Tomorrow (check B6: a 23:46 forecast sat first under "until 15:00").
  const forecastTomorrow = forecast !== undefined && forecast.at >= endOfDay;
  const forecastRow =
    forecast && !forecastTomorrow
      ? { at: forecast.at, node: <AccessForecastRow forecast={forecast} now={now} networkWide={service !== null} /> }
      : undefined;
  const forecastLater = forecast !== undefined && forecast.at > until;
  const past = rows.filter((row) => row.past);
  // REG-14: a pull about to run out leads the rest of the shift; the others stay in time order.
  const onShift = rows.filter((row) => !row.past && !row.later);
  const shift = [...onShift.filter((row) => row.endingSoon), ...onShift.filter((row) => !row.endingSoon)];
  const later = rows.filter((row) => !row.past && row.later);

  return (
    <Card
      aria-labelledby="home-planned-title"
      data-testid="home-planned"
      className={tabbed ? `${styles.card} ${styles.tabbed}` : styles.card}
    >
      {/* Audit two #50 (P7): title only; the group asides keep the times. */}
      <CardHead id="home-planned-title" title={title} />
      {past.length > 0 ? (
        <AgendaGroup id="past" label="Past planned time" tone="warning" aside="not done yet" rows={past} now={now} />
      ) : null}
      <AgendaGroup
        id="shift"
        label="Rest of your shift"
        tone="neutral"
        aside={`until ${untilText}`}
        rows={shift}
        now={now}
        timed={forecastLater ? undefined : forecastRow}
        empty="Nothing else planned for the rest of this shift."
      />
      <AgendaGroup
        id="later"
        label="After your shift"
        tone="neutral"
        aside={`${untilText} to midnight`}
        rows={later}
        now={now}
        timed={forecastLater ? forecastRow : undefined}
        empty={`Nothing recorded after ${untilText} yet.`}
      />
      <TomorrowFoot now={now} service={service} forecast={forecastTomorrow ? forecast : undefined} />
    </Card>
  );
}

function AgendaGroup({
  id,
  label,
  tone,
  aside,
  rows,
  now,
  timed,
  empty,
}: {
  id: string;
  label: string;
  tone: WfTone;
  aside: string;
  rows: readonly PlannedRow[];
  now: Instant;
  /** A list item outside the group's rows (the ED forecast), drawn in time order among them. */
  timed?: { at: Instant; node: ReactNode };
  empty?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? rows : rows.slice(0, FIRST_ROWS);
  // The rows are in time order (planned-model.ts), so the timed item goes before the first later row.
  const timedAt = timed === undefined ? -1 : shown.findIndex((row) => !row.endingSoon && row.at > timed.at);
  const before = timedAt === -1 ? shown : shown.slice(0, timedAt);
  const after = timedAt === -1 ? [] : shown.slice(timedAt);
  const headId = `home-planned-${id}`;
  return (
    <section className={styles.group} aria-labelledby={headId} data-testid={`home-planned-group-${id}`}>
      <h3 className={styles.sub} id={headId}>
        <StatusGlyph tone={tone} size={10} />
        <span>{label}</span>
        <Count n={rows.length} />
        <span className={styles.subAside}>{aside}</span>
      </h3>
      {rows.length === 0 && !timed ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ol className={styles.agenda} aria-labelledby={headId}>
          <AgendaRows rows={before} now={now} />
          {timed?.node}
          <AgendaRows rows={after} now={now} />
        </ol>
      )}
      {rows.length > FIRST_ROWS ? (
        <button
          type="button"
          className={activity.moreRow}
          onClick={() => setShowAll((all) => !all)}
          aria-expanded={showAll}
        >
          {showAll ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      ) : null}
    </section>
  );
}

/**
 * Audit two #90 (P8, GATE): back-to-back rows of the same kind ("Pull time limit ends" four times)
 * run under one sub-label with the count, each line then the time, the person and the ward. Rows
 * stay in time order: only neighbours are joined, so a run never pulls a later row forward.
 */
function sameKindRuns(rows: readonly PlannedRow[]): PlannedRow[][] {
  const runs: PlannedRow[][] = [];
  for (const row of rows) {
    const last = runs.at(-1);
    if (last && last[0]!.what === row.what && last[0]!.kind === row.kind) last.push(row);
    else runs.push([row]);
  }
  return runs;
}

function AgendaRows({ rows, now }: { rows: readonly PlannedRow[]; now: Instant }) {
  return sameKindRuns(rows).map((run) =>
    run.length === 1 ? (
      <AgendaRow key={run[0]!.id} row={run[0]!} now={now} />
    ) : (
      <AgendaRun key={run[0]!.id} run={run} now={now} />
    ),
  );
}

function AgendaRun({ run, now }: { run: readonly PlannedRow[]; now: Instant }) {
  const first = run[0]!;
  const labelId = `home-planned-run-${first.id}`;
  return (
    <li className={styles.run} data-kind={first.kind} data-testid="home-planned-run">
      <p className={styles.runLabel} id={labelId}>
        {first.endingSoon ? <StatusGlyph tone="warning" size={8} /> : null}
        {first.kind === "target" ? <SrOnly>Your target, not a clinical standard: </SrOnly> : null}
        {/* V1-10 (13 Dec 2026): the small-caps sub-header with a count pill, as "Referrals to decide". */}
        <span>{first.what}</span>
        <Count n={run.length} />
      </p>
      <ol className={styles.runRows} aria-labelledby={labelId}>
        {run.map((row) => (
          <li key={row.id} className={styles.runRow} data-past={row.past ? "true" : undefined}>
            <time className={styles.time}>
              {row.when?.(now) ?? formatInstantWithDay(row.at, now)}
              {row.past ? <SrOnly>, past planned time</SrOnly> : null}
            </time>
            <p className={styles.runLine}>
              {row.recordId ? (
                <Link href={patientHref(row.recordId)} className={styles.name}>
                  {row.who}
                </Link>
              ) : (
                <span className={styles.nameText}>{row.who}</span>
              )}{" "}
              <span className={styles.where}>
                <SpelledCodes text={row.where} />
              </span>
              <PlannedWarning row={row} />
            </p>
          </li>
        ))}
      </ol>
    </li>
  );
}

/** REG-62 (clinical sitting 26 Dec 2026): the booked ward has no bed ready and none due out in time. */
function PlannedWarning({ row }: { row: PlannedRow }) {
  return row.warning ? (
    <>
      {" "}
      · <StatusGlyph tone="warning" size={10} /> {row.warning}
    </>
  ) : null;
}

function AgendaRow({ row, now }: { row: PlannedRow; now: Instant }) {
  return (
    <li className={styles.row} data-kind={row.kind} data-past={row.past ? "true" : undefined}>
      {/* The time as recorded; a passed one is in warning ink, said in words to a screen reader. */}
      <time className={styles.time}>
        {row.when?.(now) ?? formatInstantWithDay(row.at, now)}
        {row.past ? <SrOnly>, past planned time</SrOnly> : null}
      </time>
      <div className={styles.main}>
        <p className={styles.who}>
          {row.recordId ? (
            <Link href={patientHref(row.recordId)} className={styles.name}>
              {row.who}
            </Link>
          ) : (
            <span className={styles.nameText}>{row.who}</span>
          )}
        </p>
        <p className={styles.line}>
          {row.endingSoon ? (
            <>
              <StatusGlyph tone="warning" size={8} />{" "}
            </>
          ) : null}
          {row.kind === "target" ? <SrOnly>Your target, not a clinical standard: </SrOnly> : null}
          {row.what}{" "}
          <span className={styles.where}>
            <SpelledCodes text={row.where} />
          </span>
          <PlannedWarning row={row} />
        </p>
      </div>
    </li>
  );
}

type AccessForecast = { total: number; target: string; at: Instant; atEd: number; edId: string };

/** The configured ED access target as a length of time: "24 hours", or "12h 30m" off the hour. */
function targetHours(minutes: number): string {
  if (minutes % 60 !== 0) return splitDuration(minutes);
  const hours = minutes / 60;
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** The ED access forecast's first breach, read from today's forecast model. */
function useAccessForecast(now: Instant): AccessForecast | undefined {
  const { risk } = useForecastModel(now);
  const first = [...risk.byEd].sort(
    (a, b) => b.atRisk - a.atRisk || (a.firstMinutesLeft ?? 0) - (b.firstMinutesLeft ?? 0),
  )[0];
  if (!first || first.atRisk === 0) return undefined;
  return {
    total: risk.atRisk.length,
    target: targetHours(risk.targetMinutes),
    at: now + (first.firstMinutesLeft ?? 0),
    atEd: first.atRisk,
    edId: first.edId,
  };
}

/** The forecast as an agenda row, when its time falls today (otherwise it sits in Tomorrow). */
function AccessForecastRow({
  forecast,
  now,
  networkWide,
}: {
  forecast: AccessForecast;
  now: Instant;
  networkWide: boolean;
}) {
  return (
    // V1-10: a heads-up, not a person's time. Visual review (13 Dec 2026): it takes its neighbours' look
    // (the blue fill and info dash were loud in dark mode); its words and "From ward dates" say what it is.
    <li className={styles.row} data-kind="forecast" data-testid="home-planned-access-forecast">
      <time className={styles.time}>{formatInstantWithDay(forecast.at, now)}</time>
      <div className={styles.main}>
        <p className={styles.who}>
          <span className={styles.nameText}>
            {/* D-198: plain words, no "likely"; the target is the configured ED access target. */}
            {forecast.total} {forecast.total === 1 ? "person reaches" : "people reach"} {forecast.target} in ED by
            tomorrow unless placed
          </span>
        </p>
        <p className={styles.line}>
          From ward dates{networkWide ? ", network-wide" : null} · {forecast.atEd} at {forecastEdName(forecast.edId)}
          {forecast.total > forecast.atEd ? `, ${forecast.total - forecast.atEd} elsewhere` : ""} ·{" "}
          <Link href={edHref(forecast.edId)} className={styles.link}>
            See who
          </Link>
        </p>
      </div>
    </li>
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Tomorrow (six features build, Josh 9 Nov 2026; wave 4 facts list): what wards have recorded for
 * tomorrow, one fact a line. Counts only recorded expected dates. Home mock-up (wave 4): the one
 * "See who" is the ED line's; the "Show who (N people)" list beside it is gone, so the block has
 * one way to the people, as drawn.
 */
function TomorrowFoot({
  now,
  service,
  forecast,
}: {
  now: Instant;
  service: HealthService | null;
  forecast: AccessForecast | undefined;
}) {
  const { dayStart, discharges, confirmed, admissions } = useTomorrowOutlook(now, service);
  const { dayZero } = useWardFlowSelect("dayZero");
  const day = dayZero ? ` · ${perthDayLabel(dayStart, dayZero)}` : "";
  const wards = [...new Set(admissions.map((row) => row.where))];
  return (
    <section className={styles.tomorrow} aria-labelledby="home-tomorrow-title" data-testid="home-tomorrow">
      <h3 id="home-tomorrow-title" className={styles.sub}>
        <span>Tomorrow{day}</span>
      </h3>
      <dl className={styles.facts}>
        <div>
          <dt>
            <b className={styles.figure}>{discharges.length}</b>{" "}
            {discharges.length === 1 ? "expected discharge" : "expected discharges"}
          </dt>
          <dd>
            <b className={styles.figure}>{confirmed}</b> confirmed
          </dd>
        </div>
        <div>
          <dt>
            <b className={styles.figure}>{admissions.length}</b>{" "}
            {admissions.length === 1 ? "planned admission" : "planned admissions"}
          </dt>
          <dd>{wards.length === 1 ? wards[0] : wards.length > 1 ? plural(wards.length, "ward", "wards") : null}</dd>
        </div>
        {forecast ? (
          <div data-testid="home-planned-access-forecast">
            <dt>
              <b className={styles.figure}>{forecast.total}</b>{" "}
              {forecast.total === 1 ? "person reaches" : "people reach"} {forecast.target} in ED by tomorrow unless
              placed
            </dt>
            <dd>
              {service === null ? null : "Network-wide, "}by {formatInstantWithDay(forecast.at, now)} · {forecast.atEd}{" "}
              at {forecastEdName(forecast.edId)} ·{" "}
              <Link href={edHref(forecast.edId)} className={styles.link}>
                See who
              </Link>
            </dd>
          </div>
        ) : null}
      </dl>
      <p className={styles.fine}>From expected dates wards have recorded. Not a prediction.</p>
    </section>
  );
}
