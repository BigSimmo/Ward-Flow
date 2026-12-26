"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/**
 * The example trend sits at the foot of the Network page or inside its closed fold, so its generator and
 * chart stay out of the first load. Nothing holds its place: it adds to the end of the page.
 */
export const StatisticsSampleFigures = dynamic(
  withLoadRetry(() => import("./statistics-sample-figures").then((m) => m.StatisticsSampleFigures)),
  { ssr: false, loading: () => null },
);
