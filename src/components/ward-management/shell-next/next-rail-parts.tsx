"use client";

// shell-next (Josh, 30 Oct 2026): the new parts of the redesigned rail, kept beside the fork so
// `next-rail-body.tsx` stays under the line cap.

import { useSyncExternalStore } from "react";
import { Pin, PinOff } from "lucide-react";

import type { WardAccess } from "@/components/ward-management/ward-role-access";
import type { WardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { BED_ALERT_THRESHOLD_PERCENT, isBedAlert } from "@/components/ward-management/shell/ward-service-bed-alerts";

import parts from "@/components/ward-management/shell-next/next-rail.module.css";

/** Sent when a header action opens a sheet of its own (New referral), so the rail's More and Menu sheets close. */
// The shell's one close-menus event (`ward-menu-events.ts`), so the bar can name it without this file.
export { CLOSE_MENUS_EVENT } from "@/components/ward-management/shell/ward-menu-events";

/* ── Bed alert count ────────────────────────────────────────────────────────────────── */

type CapacityRow = {
  key: string;
  /** Short name on the row ("Metro", "RPH", "East Metro"). */
  name: string;
  /** What the row counts, for its title and the screen reader ("Royal Perth Hospital's wards"). */
  counts: string;
  percent: number | null;
};

/**
 * "1 at or over 85% full", "None at or over 85% full": the chip's words, so the alert never rests on colour alone.
 * WF-15 (live test, 5 Nov 2026): "full" says this counts places by bed occupancy, so "None over 85%"
 * no longer reads as a contradiction of the Alerts badge beside it, which counts alerts. "At or over"
 * matches isBedAlert (>=) and the Statistics screens (Josh, 5 Nov 2026).
 */
export function overLineLabel(
  rows: readonly CapacityRow[],
  services?: readonly { occupancyPercent: number }[],
  /** Role audit 14 Dec 2026 (D-446): wards at or over the line, the count the Statistics hero shares. */
  wardsOver?: number,
): { label: string; over: number } {
  // A network desk shows only the three fullest services, but the chip counts every service over the line.
  const networkRows = services !== undefined && !rows.some((row) => row.key === "own" || row.key === "metro");
  const over =
    wardsOver ??
    (networkRows
      ? services.filter((row) => isBedAlert(row.occupancyPercent)).length
      : rows.filter((row) => row.percent !== null && isBedAlert(row.percent)).length);
  return { label: `${over === 0 ? "None" : over} at or over ${BED_ALERT_THRESHOLD_PERCENT}% full`, over };
}

/* ── What a count counts ────────────────────────────────────────────────────────────────────── */

/**
 * The words after a rail count's own noun that say whose figure it is (round 2: the bed manager's
 * "Waiting 6" counts every ED on the desk while the page's hero names one ED). Shown in the hover
 * title and read with the count; the visible noun is unchanged.
 */
export function countScopeNote(access: WardAccess, service: string | null): string {
  const scope = access.scope;
  switch (scope.kind) {
    case "site":
      return `for ${scope.siteCode} and the EDs this desk covers`;
    case "ward":
      return "for your ward";
    case "service":
      return `for ${scope.service}`;
    case "ed":
      return "for your ED";
    case "team":
      return `for the ${scope.teamName} team`;
    case "jobs":
      return "for your transport jobs";
    default:
      return service ? `for ${service}` : "network-wide";
  }
}

/**
 * D-674: a rail count's own note. The Capacity count is every ward's ready beds on a statewide desk
 * (a placement may use any ward), so it stays "network-wide" when a service is chosen.
 */
export function railCountNote(id: string, access: WardAccess, service: string | null): string {
  return countScopeNote(access, id === "capacity" ? null : service);
}

type NavCount = NonNullable<WardNavCounts[keyof WardNavCounts]>;

export function countTitle(label: string, count: NavCount, note: string): string {
  return `${label}: ${count.value} ${count.noun}, ${note}`;
}

/* ── Pin to my menu ─────────────────────────────────────────────────────────────────────────── */

const PIN_KEY = "ward_flow_mockup_rail_pins";
const pinListeners = new Set<() => void>();
let pinMemory: string[] | null = null;
const NO_PINS: readonly string[] = [];

function readPins(): readonly string[] {
  if (pinMemory) return pinMemory;
  try {
    const stored = window.sessionStorage.getItem(PIN_KEY);
    pinMemory = stored ? (JSON.parse(stored) as string[]).filter((id) => typeof id === "string") : [];
  } catch {
    pinMemory = [];
  }
  return pinMemory;
}

/** Mock-up only: pins last for this browser tab, so nothing reaches the shared record. */
function togglePin(id: string) {
  const current = readPins();
  pinMemory = current.includes(id) ? current.filter((pinned) => pinned !== id) : [...current, id];
  try {
    window.sessionStorage.setItem(PIN_KEY, JSON.stringify(pinMemory));
  } catch {
    // Storage refused: the pin still holds for this page.
  }
  for (const listener of pinListeners) listener();
}

function subscribePins(listener: () => void) {
  pinListeners.add(listener);
  return () => pinListeners.delete(listener);
}

export function usePinnedPages(): readonly string[] {
  return useSyncExternalStore(subscribePins, readPins, () => NO_PINS);
}

export function PinButton({ id, label, pinned }: { id: string; label: string; pinned: boolean }) {
  const Icon = pinned ? PinOff : Pin;
  return (
    <button
      type="button"
      className={parts.pinButton}
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${label} from my menu` : `Pin ${label} to my menu`}
      title={pinned ? "Unpin from my menu" : "Pin to my menu"}
      data-testid="next-rail-pin"
      onClick={() => togglePin(id)}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} />
    </button>
  );
}

// DK1: the account menu lives in its own file so the executive chrome can share it without the rest.
export { RailAccountMenu } from "@/components/ward-management/shell-next/next-account-menu";

export function RailLiveClock({
  clock,
  shift,
  classes,
}: {
  clock: string;
  shift: string;
  /** The rail sheet's own classes: its title line and the quieter word beside the time. */
  classes: Readonly<Record<string, string>>;
}) {
  return (
    <span className={`${classes.shiftTitle} ${parts.liveClock}`} data-testid="ward-rail-live-clock">
      <span className={parts.liveDot} aria-hidden="true" />
      <span className={parts.liveTime}>{clock}</span>
      <span className={classes.shiftHours}>{shift}</span>
    </span>
  );
}
