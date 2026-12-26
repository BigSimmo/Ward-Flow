"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useIsPhone } from "@/components/wf";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { occupiedBeds } from "./statistics-occupancy";
import { leftSinceMidnight } from "../ward-leaving-today";
import { dayOf } from "../ward-clock";
import type { ReleasedCount } from "./executive-statistics-contract";
import { generateDemonstrationSeries } from "./statistics-demonstration";
import { DemonstrationChart } from "./statistics-demonstration-chart";
import { useStatisticsSamples } from "./statistics-samples";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import type { WardScenario } from "../ward-scenarios";
import styles from "./statistics-samples.module.css";

/** The `?scope=` value, or none where no app router is mounted (a screen rendered on its own in a test). */
function useScopeParam(): string | null {
  try {
    return useSearchParams().get("scope");
  } catch {
    return null;
  }
}

/**
 * On a phone the trend is its own closed row at the end of the page (the statistics layout draws it).
 * On a larger screen it sits in the Network page's More figures fold (`inFold`).
 */
export function StatisticsSampleFigures({ inFold = false }: { inFold?: boolean } = {}) {
  const isPhone = useIsPhone();
  if (isPhone === inFold) return null;
  // useSearchParams needs a Suspense boundary on a statically rendered page.
  return (
    <Suspense fallback={null}>
      <StatisticsSampleFiguresInner />
    </Suspense>
  );
}

function StatisticsSampleFiguresInner() {
  const enabled = useStatisticsSamples();
  const pathname = usePathname() || "";
  const scope = useScopeParam();
  const control = useExecutiveStatisticsControl();
  const access = useEffectiveWardAccess();
  const data = useExecutiveStatistics();
  if (!enabled) return null;
  // V4-3 (Josh, D-436): the example trend shows on the Network page only, so a ward page never sits above
  // another scope's chart. Every other statistics page has a mode segment in its path, or a `?scope=`.
  if (pathname.split("/statistics")[1]?.split("/").slice(1).some(Boolean)) return null;
  if (scope) return null;
  if (control.executive || access.role === "executive") {
    if (!data) return null;
    const capacity = data.wards.reduce(
      (sum, row) => ({ beds: sum.beds + row.beds.total, inUse: sum.inUse + row.beds.inUse }),
      { beds: 0, inUse: 0 },
    );
    return (
      <SampleFiguresView
        scope={data.network.scope.kind === "service" ? data.network.scope.service : "Whole network"}
        capacity={capacity}
        today={{
          admissions: exactCount(data.network.people.admissionsArrivedToday),
          discharges: exactCount(data.network.people.admissionsEndedToday),
        }}
        scenario={data.sampleScenario}
        now={data.network.asAt.now}
      />
    );
  }
  return <OperationalSampleFigures />;
}

/** A released executive figure as a number, or null when it is small or withheld (never guessed). */
function exactCount(figure: ReleasedCount): number | null {
  return figure.kind === "exact" ? figure.value : null;
}

function OperationalSampleFigures() {
  const state = useWardFlowSelect("units", "admissions", "bedReleases", "leaveBeds", "scenario");
  const now = useWardFlowClock();
  const capacity = occupiedBeds(state.units, state.admissions, state.bedReleases, state.leaveBeds);
  // D-436 item 7: each trend ends on today's live figure, the calendar day Statistics keep (D-338).
  const today = {
    admissions: state.admissions.filter(
      (admission) => admission.arrivedAt !== null && dayOf(admission.arrivedAt) === dayOf(now),
    ).length,
    discharges: leftSinceMidnight(state.admissions, now).length,
  };
  return (
    <SampleFiguresView scope="Whole network" capacity={capacity} today={today} scenario={state.scenario} now={now} />
  );
}

function SampleFiguresView({
  scope,
  capacity,
  today,
  scenario,
  now,
}: {
  scope: string;
  capacity: { beds: number; inUse: number };
  /** Today's live counts; null when the figure is withheld, and then that trend is left out. */
  today: { admissions: number | null; discharges: number | null };
  scenario: WardScenario;
  now: number;
}) {
  const isPhone = useIsPhone();
  const occupancy = capacity.beds ? (capacity.inUse / capacity.beds) * 100 : 0;
  // D-436 item 7: the last point of each trend is today's live figure, so the chart agrees with the
  // page above it. The bed count sets the walk's shape; the whole walk is then shifted so it ends on
  // that live figure (`generateDemonstrationSeries` `endValue`).
  const metrics = [
    { label: "Occupancy", baseline: occupancy, end: occupancy, unit: "%" },
    {
      label: "Daily admissions",
      baseline: Math.max(1, Math.round(capacity.beds / 30)),
      end: today.admissions,
      unit: "people",
    },
    {
      label: "Daily discharges",
      baseline: Math.max(1, Math.round(capacity.beds / 35)),
      end: today.discharges,
      unit: "people",
    },
  ].filter((metric): metric is { label: string; baseline: number; end: number; unit: string } => metric.end !== null);
  const heading = (
    <h2 id="statistics-sample-heading">
      Example trend <span>· {scope}</span>
    </h2>
  );
  const badge = <span className={styles.badge}>Invented data · 30 days</span>;
  const grid = (
    <div className={styles.grid}>
      {metrics.map((metric) => (
        <DemonstrationChart
          key={metric.label}
          testId={"statistics-sample-" + metric.label.toLowerCase().replaceAll(" ", "-")}
          unit={metric.unit}
          series={generateDemonstrationSeries(
            scenario,
            now,
            {
              label: metric.label,
              whatItWouldMeasure: metric.label + " over 30 days for " + scope,
              whyItIsNotReal: "No daily history is recorded. These values are invented for preview.",
            },
            {
              baseline: metric.baseline,
              endValue: metric.end,
              volatility: Math.max(1, metric.baseline * 0.08),
              minValue: 0,
              ...(metric.unit === "%" ? { maxValue: 100 } : {}),
            },
          )}
        />
      ))}
    </div>
  );
  // V4-25: on a phone the invented trend is a closed row at the end of the page, so live figures
  // lead; a tap opens the three charts in place.
  if (isPhone) {
    return (
      <details
        className={`${styles.sampleFigures} ${styles.sampleFold}`}
        aria-labelledby="statistics-sample-heading"
        data-testid="statistics-sample-figures"
      >
        <summary className={styles.sampleSummary}>
          <span className={styles.sectionHeader}>
            {heading}
            {badge}
          </span>
          <ChevronDown className={styles.sampleChevron} size={16} aria-hidden="true" />
        </summary>
        {grid}
      </details>
    );
  }
  return (
    <section
      className={styles.sampleFigures}
      aria-labelledby="statistics-sample-heading"
      data-testid="statistics-sample-figures"
    >
      <header className={styles.sectionHeader}>
        {heading}
        {badge}
      </header>
      {grid}
    </section>
  );
}
