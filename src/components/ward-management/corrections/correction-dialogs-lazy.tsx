"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

/** Phone budget: the correction forms load only when one is opened. */
export const CorrectExaminationDialog = dynamic(
  withLoadRetry(() => import("./correct-examination-dialog").then((m) => m.CorrectExaminationDialog)),
  { loading: () => null },
);
export const CorrectEpisodeDialog = dynamic(
  withLoadRetry(() => import("./correct-ward-entry-dialogs").then((m) => m.CorrectEpisodeDialog)),
  { loading: () => null },
);
export const CorrectIncidentDialog = dynamic(
  withLoadRetry(() => import("./correct-ward-entry-dialogs").then((m) => m.CorrectIncidentDialog)),
  { loading: () => null },
);
export const CorrectEndTimeDialog = dynamic(
  withLoadRetry(() => import("./correct-end-time-dialog").then((m) => m.CorrectEndTimeDialog)),
  { loading: () => null },
);
export const LateStepDialog = dynamic(
  withLoadRetry(() => import("./late-step-dialog").then((m) => m.LateStepDialog)),
  { loading: () => null },
);
