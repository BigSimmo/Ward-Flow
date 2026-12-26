"use client";

// src/components/ward-management/forecast/forecast-track-record.tsx
//
// Statistics' "Forecast track record" (forecasting build, Josh, 23 Oct 2026, screen 8). Three
// readings, each from records: how the forecast did against what happened (daily snapshots, with
// an honest empty state until two days exist), discharge dates that held by ward
// (`wardStatistics`), and ED referrals by hour of the day (`movements.openedAt`).
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/wf";
import { Now, Tile } from "@/components/ward-management/statistics/redesign/statistics-redesign-parts";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { isEdOriginJourney } from "@/components/ward-management/ward-ed-presence";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { wardStatistics } from "@/components/ward-management/ward-statistics";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { wardLabel } from "@/components/ward-management/ward-absence-labels";
import { kindRangeWord } from "./forecast-by-kind";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { dayDiffered, referralsByHour, type TrackRecord, type TrackRecordDay } from "./forecast-history";
import {
  FORECAST_MISS_REASON_LABELS,
  latestMissReasons,
  missCandidates,
  missReasonSummary,
} from "./forecast-miss-reasons";
import { useForecastHistory, useForecastMissReasons, useForecastModel } from "./use-forecast-model";
import styles from "./forecast.module.css";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

// Phone script budget (28 Nov 2026): the reason control (with the kit select) loads on its own. The
// server still draws it, so a missed forecast's row looks the same while the code arrives.
const ForecastMissReasonControl = dynamic(
  withLoadRetry(() => import("./forecast-miss-reason-control").then((m) => m.ForecastMissReasonControl)),
);

const beds = (count: number) => `${count} ${count === 1 ? "bed" : "beds"}`;
const daysText = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;

/** R2-42-01 and R2-42-02: the average miss, each bed type scored on its own, and which way it leans. */
export function trackRecordMissText(record: TrackRecord): string {
  const { averageMiss, scoredDays, lean } = record;
  if (averageMiss === null) return "Average miss not shown: no day has its bed type figures saved.";
  const unscored = record.days.length - scoredDays;
  const leanText = {
    high: `Usually expects too many beds (${lean.high} of ${daysText(scoredDays)}).`,
    low: `Usually expects too few beds (${lean.low} of ${daysText(scoredDays)}).`,
    none: `No clear lean: too many beds expected on ${lean.high} of ${daysText(scoredDays)}, too few on ${lean.low}.`,
    "too-few-days": "Too few days scored to say if it usually expects too many or too few.",
  }[lean.kind];
  const unscoredText =
    unscored === 0 ? "" : ` ${daysText(unscored)} not scored by bed type: those figures were not saved.`;
  return `Average miss ${beds(averageMiss)} for each bed type. ${leanText}${unscoredText}`;
}

/** R2-42-04: the time between a day's two readings, which can be far from the 24 hours forecast. */
export function readingGapText(day: Pick<TrackRecordDay, "forecastAt" | "actualAt">): string {
  const hours = Math.round((day.actualAt - day.forecastAt) / 60);
  return hours < 1
    ? "Less than an hour between readings"
    : `${hours} ${hours === 1 ? "hour" : "hours"} between readings`;
}

/**
 * Discharge dates that were met, one row per ward with a recorded planned date, in the wards' own order.
 * Not sorted or cut to the lowest few (Josh, 25 Oct 2026): a worst-first list ranked wards.
 */
export function dischargeDatesHeldByWard(units: readonly Unit[], admissions: Admission[], now: Instant) {
  return units
    .map((unit) => ({ unit, outcome: wardStatistics(unit.id, admissions, now).dischargeDateOutcomes }))
    .filter((row) => row.outcome.consideredCount > 0)
    .map((row) => ({ name: row.unit.name, ...row.outcome, share: row.outcome.met / row.outcome.consideredCount }));
}

/** R2-42-03: what counts as kept, how many of the counted dates moved, and any that cannot be judged. */
export function dischargeDateMovesText(units: readonly Unit[], admissions: Admission[], now: Instant): string {
  let late = 0;
  let before = 0;
  let unknown = 0;
  for (const unit of units) {
    const outcome = wardStatistics(unit.id, admissions, now).dischargeDateOutcomes;
    late += outcome.movedLate;
    before += outcome.movedBefore;
    unknown += outcome.moveTimeUnknown;
  }
  const dates = (count: number) => `${count} ${count === 1 ? "date" : "dates"}`;
  return [
    "A date counts as kept only if the person left by it and it was never moved on or after its own day.",
    `${dates(late)} moved on or after the day (not kept), ${before} moved before it.`,
    unknown === 0
      ? ""
      : `${dates(unknown)} not counted: ${unknown === 1 ? "it was" : "they were"} moved, but when is not recorded.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * The two tiles of Statistics' Also recorded strip (redesign approved 1 Nov 2026, Q135): Forecast
 * track record and ED referrals by hour. Each tile leads with its figure; the record behind it
 * (each day against its forecast, with the reason a person recorded, and each ward's dates that
 * held) folds away under the tile.
 */
export function ForecastTrackRecordTiles({
  now,
  units,
  admissions,
  movements,
}: {
  now: Instant;
  units: readonly Unit[];
  admissions: Admission[];
  movements: readonly Movement[];
}) {
  const model = useForecastModel(now);
  const { record, stale: historyStale } = useForecastHistory(model, now);
  const role = useRouteRole();
  const {
    entries: reasonEntries,
    record: recordReason,
    disabledReason,
    versionFor,
    reviewLatest,
    scopeKey,
  } = useForecastMissReasons();
  const latestReasons = useMemo(() => latestMissReasons(reasonEntries), [reasonEntries]);
  const patientOf = usePatientOf();
  const describeAdmission = (admission: Admission) =>
    `${patientOf(admission).displayName}, ${wardLabel(admission.unitId, units.find((unit) => unit.id === admission.unitId)?.name)}`;
  const missSummary = useMemo(() => missReasonSummary(record.days, reasonEntries), [record.days, reasonEntries]);
  const held = useMemo(() => dischargeDatesHeldByWard(units, admissions, now), [units, admissions, now]);
  const movesText = useMemo(() => dischargeDateMovesText(units, admissions, now), [units, admissions, now]);
  const hours = useMemo(
    () => referralsByHour(movements.filter(isEdOriginJourney).map((movement) => movement.openedAt)),
    [movements],
  );
  const busiest = Math.max(1, ...hours);
  const peak = hours.indexOf(Math.max(...hours));
  const referralsOnRecord = hours.reduce((a, b) => a + b, 0);

  const [showRecord, setShowRecord] = useState(false);
  const recordId = useId();
  const heldCount = held.reduce((sum, row) => sum + row.met, 0);
  const consideredCount = held.reduce((sum, row) => sum + row.consideredCount, 0);
  return (
    <>
      <Tile
        testId="ward-statistics-forecast"
        title="Expected beds track record"
        now={
          consideredCount === 0 ? undefined : (
            <Now tone={heldCount === consideredCount ? "success" : undefined}>
              {heldCount} of {consideredCount} kept
            </Now>
          )
        }
        sub={
          record.days.length === 0
            ? "Discharge dates that were met, by ward · needs two days of expected figures"
            : `Discharge dates that were met, by ward · ${record.inRange} of ${record.days.length} ${record.days.length === 1 ? "day" : "days"} inside the expected range`
        }
      >
        {/* Statistics pages fold nothing away in a disclosure (the presentation rule), so the record
            opens with a plain toggle under the tile. */}
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={showRecord}
          aria-controls={recordId}
          onClick={() => setShowRecord((shown) => !shown)}
        >
          {showRecord ? "Hide the record" : "Show the record"}
        </Button>
        <div id={recordId} hidden={!showRecord}>
          <h3 className={styles.groupHead}>Expected against what happened</h3>
          {historyStale ? (
            <p className={styles.caption} role="status" data-testid="ward-statistics-forecast-stale">
              The shared record could not be refreshed. This is the last one read. Check again shortly.
            </p>
          ) : null}
          {record.days.length === 0 ? (
            <p className={styles.caption} data-testid="ward-statistics-forecast-empty">
              Needs two days of expected figures.
            </p>
          ) : (
            <>
              <p className={styles.caption}>
                {record.inRange} of {record.days.length} {record.days.length === 1 ? "day" : "days"} landed inside the
                expected range.
              </p>
              <p className={styles.caption} data-testid="ward-statistics-forecast-miss">
                {trackRecordMissText(record)}
              </p>
              <p className={styles.caption} data-testid="ward-statistics-forecast-reasons">
                {missSummary.missed === 0
                  ? "No day differed from its expected figure."
                  : `${missSummary.missed} ${missSummary.missed === 1 ? "day" : "days"} differed. Known causes: ${
                      missSummary.known.length === 0
                        ? "none recorded"
                        : missSummary.known
                            .map((row) => `${FORECAST_MISS_REASON_LABELS[row.reason]} ${row.count}`)
                            .join(", ")
                    }. Unexplained: ${missSummary.unexplained}.`}
              </p>
              <ul className={styles.bars}>
                {record.days.slice(-7).map((day) => (
                  <li key={day.day}>
                    <div className={styles.kv}>
                      <span>Day {day.day}</span>
                      <span>
                        expected {kindRangeWord(day.forecast.likely)}, was {kindRangeWord(day.actual)}
                        {day.inRange ? "" : ", outside the range"}
                      </span>
                    </div>
                    <p className={styles.caption}>
                      {readingGapText(day)} ·{" "}
                      {day.typeMiss === null
                        ? "not scored by bed type"
                        : `average miss ${beds(Math.round(day.typeMiss * 10) / 10)} for each bed type`}
                    </p>
                    {/* Closing-the-loop features (Josh, 24 Oct 2026): a person records why a day differed. */}
                    {!dayDiffered(day) ? null : (
                      <ForecastMissReasonControl
                        now={now}
                        day={day.day}
                        entry={latestReasons.get(day.day)}
                        candidates={missCandidates(day, movements, admissions, describeAdmission)}
                        expectedVersion={versionFor(day.day)}
                        disabledReason={disabledReason}
                        scopeKey={scopeKey}
                        onRefresh={() => reviewLatest(day.day)}
                        onRecord={(reason, basis) => recordReason({ day: day.day, reason, by: role, at: now }, basis)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3 className={styles.groupHead}>Discharge dates that were met, by ward</h3>
          {held.length === 0 ? (
            <p className={styles.caption}>No ward has a discharge whose planned date can be judged yet.</p>
          ) : (
            <ul className={styles.bars} data-testid="ward-statistics-forecast-held">
              {held.map((row) => (
                <li key={row.name} className={styles.barRow}>
                  <span>{row.name}</span>
                  <span className={styles.barTrack} aria-hidden="true">
                    <span
                      className={styles.barFill}
                      style={{ display: "block", width: `${Math.round(row.share * 100)}%` }}
                    />
                  </span>
                  <span className={styles.mono}>
                    {row.met} of {row.consideredCount}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.caption} data-testid="ward-statistics-forecast-moves">
            {movesText}
          </p>
        </div>
      </Tile>
      <Tile
        title="ED referrals by hour"
        now={<Now>{referralsOnRecord} on record</Now>}
        fig={referralsOnRecord === 0 ? undefined : `${String(peak).padStart(2, "0")}:00`}
        unit={referralsOnRecord === 0 ? undefined : "busiest"}
        sub={
          <span data-testid="ward-statistics-forecast-hours">
            {referralsOnRecord === 0
              ? "No ED referrals on record yet."
              : "To help staff a bed meeting, not to predict arrivals"}
          </span>
        }
      >
        <div className={styles.hours} aria-hidden="true">
          {hours.map((count, hour) => (
            <span key={hour} className={styles.hourBar} style={{ height: `${Math.round((count / busiest) * 100)}%` }} />
          ))}
        </div>
        <p className={styles.hourLabels} aria-hidden="true">
          <span>00</span>
          <span>06</span>
          <span>12</span>
          <span>18</span>
          <span>23</span>
        </p>
      </Tile>
    </>
  );
}
