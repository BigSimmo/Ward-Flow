"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { occupiedBeds } from "./statistics-occupancy";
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

export function StatisticsSampleFigures() {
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
        scenario={data.sampleScenario}
        now={data.network.asAt.now}
      />
    );
  }
  return <OperationalSampleFigures />;
}

function OperationalSampleFigures() {
  const state = useWardFlowSelect("units", "admissions", "bedReleases", "leaveBeds", "scenario");
  const now = useWardFlowClock();
  const capacity = occupiedBeds(state.units, state.admissions, state.bedReleases, state.leaveBeds);
  return <SampleFiguresView scope="Whole network" capacity={capacity} scenario={state.scenario} now={now} />;
}

function SampleFiguresView({
  scope,
  capacity,
  scenario,
  now,
}: {
  scope: string;
  capacity: { beds: number; inUse: number };
  scenario: WardScenario;
  now: number;
}) {
  const occupancy = capacity.beds ? (capacity.inUse / capacity.beds) * 100 : 0;
  // The last point of each trend is today's figure, so the chart agrees with the page above it.
  const metrics = [
    { label: "Occupancy", baseline: occupancy, unit: "%" },
    { label: "Daily admissions", baseline: Math.max(1, Math.round(capacity.beds / 30)), unit: "people" },
    { label: "Daily discharges", baseline: Math.max(1, Math.round(capacity.beds / 35)), unit: "people" },
  ];
  return (
    <section
      className={styles.sampleFigures}
      aria-labelledby="statistics-sample-heading"
      data-testid="statistics-sample-figures"
    >
      <header className={styles.sectionHeader}>
        <h2 id="statistics-sample-heading">
          Example trend <span>· {scope}</span>
        </h2>
        <span className={styles.badge}>Invented data · 30 days</span>
      </header>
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
                label: metric.label + " · " + scope,
                whatItWouldMeasure: metric.label + " over 30 days for " + scope,
                whyItIsNotReal: "No daily history is recorded. These values are invented for preview.",
              },
              {
                baseline: metric.baseline,
                endValue: metric.baseline,
                volatility: Math.max(1, metric.baseline * 0.08),
                minValue: 0,
                ...(metric.unit === "%" ? { maxValue: 100 } : {}),
              },
            )}
          />
        ))}
      </div>
    </section>
  );
}
