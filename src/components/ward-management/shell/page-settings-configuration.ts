"use client";

import { useEffect, useSyncExternalStore } from "react";

import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { WardConfiguration } from "@/components/ward-management/ward-configuration";

import { useExecutiveStatistics } from "../statistics/executive-statistics-context";

// A page whose figures are not the live ones (a paused weekly report) names their settings here,
// so the shell's print footer prints the same settings as the figures above it.
let pageConfiguration: WardConfiguration | null = null;
const listeners = new Set<() => void>();
function setPageConfiguration(next: WardConfiguration | null) {
  pageConfiguration = next;
  for (const listener of listeners) listener();
}
function subscribePageConfiguration(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The settings behind this page's figures, for the print footer while the page is open. */
export function usePageSettingsConfiguration(configuration: WardConfiguration | null) {
  useEffect(() => {
    setPageConfiguration(configuration);
    return () => setPageConfiguration(null);
  }, [configuration]);
}

/** The settings behind this page's figures: the page's own, else the live board's, else the executive report's. */
export function usePageFiguresConfiguration(): WardConfiguration | null {
  const flow = useOptionalWardFlowSelect("configuration");
  const report = useExecutiveStatistics();
  const page = useSyncExternalStore(
    subscribePageConfiguration,
    () => pageConfiguration,
    () => null,
  );
  return page ?? flow?.configuration ?? report?.publicConfiguration ?? null;
}
