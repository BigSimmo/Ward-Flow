"use client";

import { usePrinting } from "@/components/ward-management/use-printing";
import {
  formatClock24,
  formatClock24WithDay,
  formatInstant,
  formatInstantWithDay,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { LegalClockFace } from "@/components/ward-management/ward-legal-time-as-typed";

export type PrintClock = {
  /** The face for the shared legal-time helpers (`typedClock` and friends). */
  face: LegalClockFace;
  /** "2:05 pm" on screen, "14:05" on paper. */
  clock: (instant: Instant) => string;
  /** The same with its day said whenever it is not today's. */
  clockWithDay: (instant: Instant, now: Instant) => string;
};

const SCREEN: PrintClock = { face: "screen", clock: formatInstant, clockWithDay: formatInstantWithDay };
const SHEET: PrintClock = { face: "sheet", clock: formatClock24, clockWithDay: formatClock24WithDay };

/**
 * The clock face for a screen that is also printed with the browser's own print (D-254, D-269 item
 * 1): am/pm on screen, 24-hour while the page prints. The time itself never changes, only its face.
 */
export function usePrintClock(): PrintClock {
  return usePrinting() ? SHEET : SCREEN;
}
