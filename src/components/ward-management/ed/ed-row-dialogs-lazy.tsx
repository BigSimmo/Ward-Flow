"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";

import { preloadWhenIdle } from "../preload-when-idle";

/**
 * Phone budget: the board's forms that open on a press load just after the page, so they are there by
 * the time one is pressed and stay out of its first load.
 */
const loadDialogs = () => import("./ed-row-dialogs");

export const EdExaminationDialog = dynamic(
  withLoadRetry(() => loadDialogs().then((m) => m.EdExaminationDialog)),
  { loading: () => null },
);
export const EdAfterExaminationDialog = dynamic(
  withLoadRetry(() => loadDialogs().then((m) => m.EdAfterExaminationDialog)),
  { loading: () => null },
);
export const EdEndFormDialog = dynamic(
  withLoadRetry(() => loadDialogs().then((m) => m.EdEndFormDialog)),
  { loading: () => null },
);
export const LateEntryBoxes = dynamic(
  withLoadRetry(() => loadDialogs().then((m) => m.LateEntryBoxes)),
  { loading: () => null },
);
export const TransportExceptionDialog = dynamic(
  withLoadRetry(() => loadDialogs().then((m) => m.TransportExceptionDialog)),
  { loading: () => null },
);

export const EdTransportDialog = dynamic(
  withLoadRetry(() => loadDialogs().then((m) => m.EdTransportDialog)),
  { loading: () => null },
);

preloadWhenIdle(loadDialogs);
