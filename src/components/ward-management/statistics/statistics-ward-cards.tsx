"use client";
// Two of one ward's statistics cards, split out of statistics-ward-screen.tsx to keep it under the
// line cap. The coordinator and the ward desk lay them out differently (statistics-ward-screen.tsx).

import { CardBody, SrOnly, cx, Units } from "@/components/wf";
import { splitDuration } from "@/components/ward-management/ward-clock";
import type { WardDetailModel } from "./statistics-wards-index";
import { StatCard } from "./statistics-hero";
import { exactStatisticsCount, statisticsCountText } from "./statistics-small-numbers";
import styles from "./statistics-v6.module.css";
import compact from "./statistics-ward-compact.module.css";
import ward from "./statistics-ward.module.css";

const positive = (count: Parameters<typeof exactStatisticsCount>[0]) => exactStatisticsCount(count) !== 0;

/**
 * Referrals into the ward, and the pull to arrival times. `halfWidth` lays the four pull to arrival
 * tiles as two rows of two, for the half-width slot beside Length of stay.
 */
export function ReferralsCard({
  referrals,
  statistics,
  halfWidth = false,
}: {
  referrals: WardDetailModel["referrals"];
  statistics: WardDetailModel["statistics"];
  halfWidth?: boolean;
}) {
  const small = statisticsCountText;
  const excludedShown = small(statistics.emptyBedIncoherentCount);
  return (
    <StatCard
      title="Referrals into ward"
      meta="Now and on record"
      className={ward.tightHead}
      id="ward-referrals"
      data-testid="ward-statistics-ward-referrals-panel"
    >
      <CardBody className={cx(styles.bodyStack, !halfWidth && ward.requestsRow)}>
        <section data-testid="ward-stat-referrals" aria-label="Referrals into this ward">
          <h3 className={ward.tilesHead}>Requests</h3>
          <dl className={cx(styles.tiles, ward.requestTiles)}>
            <div className={styles.tile}>
              <dt className={styles.tileLabel}>Asking now</dt>
              <dd className={styles.tileValue} data-testid="ward-stat-referrals-asked">
                {small(referrals.askedAndWaiting)}
              </dd>
            </div>
            <div className={styles.tile}>
              {/* Not "Accepted" alone: that reads as waiting to arrive, and an acceptance stands after the
                  person arrives (tests/ward-statistics-ward-referrals-section.dom.test.tsx). */}
              <dt className={styles.tileLabel}>Acceptances still standing</dt>
              <dd className={styles.tileValue} data-testid="ward-stat-referrals-accepted">
                {small(referrals.everAccepted)}
              </dd>
            </div>
            <div className={styles.tile}>
              <dt className={styles.tileLabel}>Ever declined</dt>
              <dd className={styles.tileValue} data-testid="ward-stat-referrals-declined">
                {small(referrals.everDeclined)}
              </dd>
            </div>
          </dl>
          <SrOnly>
            Asking now counts referrals waiting on this ward right now. Acceptances still standing includes arrivals,
            but excludes withdrawn acceptances. Ever declined counts recorded declines. One movement can appear in both
            accepted and declined counts, so the three do not add up.
          </SrOnly>
        </section>
        {statistics.averageEmptyBedMinutes !== null || positive(statistics.emptyBedIncoherentCount) ? (
          <div data-testid="ward-statistics-ward-admissions-discharges">
            <h3 className={ward.tilesHead}>Pull to arrival</h3>
            <div className={cx(styles.tiles, halfWidth && compact.tilesTwoRows)}>
              <div className={styles.tile} data-testid="ward-stat-empty-bed-minutes">
                <span className={styles.tileLabel}>Average</span>
                {statistics.averageEmptyBedMinutes === null ? (
                  <span className={styles.tileValue}>
                    <span aria-hidden="true">none</span>
                    <SrOnly>
                      No bed has a pull and an arrival not earlier than it, so there is nothing to average.
                    </SrOnly>
                  </span>
                ) : (
                  <span className={styles.tileValue}>
                    <Units>{splitDuration(statistics.averageEmptyBedMinutes)}</Units>
                  </span>
                )}
              </div>
              <div className={styles.tile}>
                <span className={styles.tileLabel}>Shortest</span>
                <span className={styles.tileValue} data-testid="ward-stat-empty-bed-shortest">
                  <Units>
                    {statistics.emptyBedMinutesShortest === null
                      ? "none"
                      : splitDuration(statistics.emptyBedMinutesShortest)}
                  </Units>
                </span>
              </div>
              <div className={styles.tile}>
                <span className={styles.tileLabel}>Longest</span>
                <span className={styles.tileValue} data-testid="ward-stat-empty-bed-longest">
                  <Units>
                    {statistics.emptyBedMinutesLongest === null
                      ? "none"
                      : splitDuration(statistics.emptyBedMinutesLongest)}
                  </Units>
                </span>
              </div>
              <div className={styles.tile} data-testid="ward-stat-empty-bed-incoherent">
                <span className={styles.tileLabel}>Excluded</span>
                <span className={styles.tileValue}>{excludedShown}</span>
                <SrOnly>
                  {excludedShown === 1 ? "admission on this ward records" : "admissions on this ward record"} an arrival
                  earlier than the bed was given away.
                  {positive(statistics.emptyBedIncoherentCount)
                    ? ` That cannot be true, so ${excludedShown === 1 ? "it is" : "they are"} excluded from the average and counted here instead.`
                    : ""}
                </SrOnly>
              </div>
            </div>
          </div>
        ) : null}
      </CardBody>
    </StatCard>
  );
}
