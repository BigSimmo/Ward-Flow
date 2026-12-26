"use client";

import { HeldDeskLoading } from "@/app/bedchart/loading-status";
import layout from "@/app/bedchart/ward-flow-layout.module.css";
import { useExecutiveStatisticsControl } from "../statistics/executive-statistics-context";
import { ExecutiveStatisticsUnavailable } from "../statistics/statistics-small-numbers";
import { WardBarPlaceholder } from "./ward-loading-chrome";
import { WardRailPlaceholder } from "./ward-rail-placeholder";

/**
 * The executive workspace before its own frame can draw: the app's usual grey loading picture while the
 * first report is on its way, or the one "unavailable" card when it cannot be made.
 */
export function ExecutiveWorkspacePending({ loading }: { loading?: boolean }) {
  const control = useExecutiveStatisticsControl();
  if (!(loading ?? control.loading)) return <ExecutiveStatisticsUnavailable loading={false} />;
  return (
    <div className={layout.shellRow}>
      <WardRailPlaceholder />
      <div className={layout.shellContent} data-wf-scroller="">
        <WardBarPlaceholder />
        <div data-testid="ward-statistics-loading">
          <HeldDeskLoading label="Loading the executive view…" />
        </div>
      </div>
    </div>
  );
}
