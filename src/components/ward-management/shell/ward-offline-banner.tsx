"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { usePracticeRunning } from "@/components/ward-management/demo-reset/ward-practice-session";
import { useTrainingMode } from "@/components/ward-management/demo-reset/ward-training-mode";
import {
  lastDowntimePack,
  lastDowntimeSyncAt,
  subscribeDowntimePack,
} from "@/components/ward-management/reports/downtime-pack-store";
import { useDowntimePackOwner } from "@/components/ward-management/reports/downtime-pack-context";
import { lastPrintedByRole } from "@/components/ward-management/ward-downtime-pack-prints";
import { ownUnits } from "@/components/ward-management/ward-own-units";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardSharedSave } from "@/components/ward-management/shell/ward-shared-save-context";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { useOnlineStatus } from "@/components/ward-management/use-online-status";
import { useSlowConnection } from "@/components/ward-management/ward-slow-connection";
import styles from "./ward-offline-banner.module.css";
import { useWardShellAuthority } from "./ward-shell-public-context";

// Design audit DA-07: a screen in full screen (the bed meeting TV) shows only the element it made
// full screen, so the notice moves inside that element, pinned to its bottom corner so it never
// covers "Leave full screen" or "Leave TV view" at the top (DR-10), while it lasts.
const FULLSCREEN_PLACEMENT = {
  position: "fixed",
  insetBlockEnd: "0.75rem",
  insetInlineEnd: "0.75rem",
  zIndex: 10,
  maxInlineSize: "min(36rem, calc(100% - 1.5rem))",
  margin: 0,
} as const;

function useFullscreenElement(): Element | null {
  "use no memo";
  const [element, setElement] = useState<Element | null>(null);
  useEffect(() => {
    const sync = () => setElement(document.fullscreenElement);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  return element;
}

/**
 * Fix plan item 9: offline, the notice names the last downtime pack, the copy to work from on paper.
 * D-339 item 6: it gives the pack's taken time and this desk's last print, never "printed or saved".
 */
function useLastDowntimePack(): { takenAt: Instant; unitIds: readonly string[] } | null {
  const owner = useDowntimePackOwner();
  const worldGeneration = useOptionalWardFlowSelect("worldGeneration")?.worldGeneration;
  const pack = useSyncExternalStore(
    subscribeDowntimePack,
    () => lastDowntimePack(owner, worldGeneration),
    () => null,
  );
  return useMemo(
    () => (pack === null ? null : { takenAt: pack.generatedAt, unitIds: pack.wards.map((ward) => ward.unitId) }),
    [pack],
  );
}

export type OfflineNoticeFacts = {
  /** When the shared data was last read while online (the pack's "last updated"), or null. */
  lastUpdatedAt: Instant | null;
  /** Saves waiting on this page; they go by themselves when the connection returns. */
  waiting: number;
  /** When the pack held in this tab was taken, or null when none is held. */
  packTakenAt: Instant | null;
  /** When this desk last printed or saved a pack of its wards (the shared print record), or null. */
  lastPrintedAt: Instant | null;
  now: Instant;
  /** MECH-14: false in local mode, where there are no other people's changes to wait for. Defaults to true. */
  shared?: boolean;
};

/** D-339 item 6: the notice's sentences after "You're offline", short and in this order. */
export function offlineNoticeLines(facts: OfflineNoticeFacts): { status: string; pack: string } {
  const at = (instant: Instant) => formatInstantWithDay(instant, facts.now);
  const status = [
    facts.shared === false
      ? "You can keep working."
      : "You can keep working. Other people's changes will not show until you are back online.",
    facts.lastUpdatedAt === null ? null : `Last updated ${at(facts.lastUpdatedAt)}.`,
    facts.waiting > 0
      ? `${facts.waiting} ${facts.waiting === 1 ? "change" : "changes"} waiting to save. Keep this page open.`
      : null,
  ]
    .filter((line): line is string => line !== null)
    .join(" ");
  const printed =
    facts.lastPrintedAt === null
      ? "never printed here. Print it now."
      : `last printed here ${at(facts.lastPrintedAt)}.`;
  const pack =
    facts.packTakenAt !== null
      ? `If BedChart stops: downtime pack taken ${at(facts.packTakenAt)}, ${printed}`
      : facts.lastPrintedAt !== null
        ? `If BedChart stops, use the downtime pack last printed here ${at(facts.lastPrintedAt)}.`
        : "If BedChart stops: no downtime pack printed here yet.";
  return { status, pack };
}

/**
 * Audit 24-7 (CT-17): while a practice runs, the real screens look the same, so a slim line on every
 * Ward Flow page says practice is on and its steps are real saves. Hidden when none is running.
 */
export function WardPracticeLine() {
  "use no memo";
  const running = usePracticeRunning();
  // In training (feature 47) the training line already says nothing is saved, so this one stays quiet.
  const training = useTrainingMode();
  if (!running || training) return null;
  return (
    <p className={styles.quiet} role="status" data-testid="ward-practice-line">
      Practising: synthetic demo steps are real saves on this device. Stop in Tools.
    </p>
  );
}

/**
 * A quiet notice when the device loses its network connection. The prototype keeps its state in
 * this tab's memory, so screens keep working; the notice says so, and that nothing is syncing, so
 * nobody reads "Live" as current while Wi-Fi is down. It also says which downtime pack to use if
 * the screen stops. Online, it shows only while the server cannot be reached or the connection is slow. It also carries the practice line (CT-17), unless
 * `practice` is false: the ward layout mounts that line itself, lower in its notice order.
 */
export function WardOfflineBanner({ practice = true }: { practice?: boolean } = {}) {
  "use no memo";
  const authority = useWardShellAuthority();
  if (authority?.role === "executive") return <ExecutiveOfflineNotice />;
  return (
    <>
      {practice ? <WardPracticeLine /> : null}
      <WardOfflineNotice />
    </>
  );
}

/**
 * ST7 and ST8 (design audit, 5 Nov 2026; DESIGN-SYSTEM §3 and §6, Q276): the offline note rests at the
 * foot of the window, above the dock, never pushing the page down or covering the title, and every
 * offline line starts "You're offline." The note is drawn into the body, because the pinned notes
 * holder contains its own layout and would pin a fixed note to itself. A hidden marker stays in the
 * holder so the lower notes still wait while the device is offline (one note at a time).
 */
function placeNote(banner: ReactElement, fullscreenElement: Element | null) {
  if (fullscreenElement) return createPortal(banner, fullscreenElement);
  if (typeof document === "undefined") return null;
  return (
    <>
      <span hidden data-wf-offline-slot="" />
      {createPortal(banner, document.body)}
    </>
  );
}

function ExecutiveOfflineNotice() {
  "use no memo";
  const online = useOnlineStatus();
  const fullscreenElement = useFullscreenElement();
  if (online) return null;
  const banner = (
    <p
      className={styles.banner}
      role="status"
      data-testid="ward-offline-banner"
      data-wf-offline-note=""
      style={fullscreenElement ? FULLSCREEN_PLACEMENT : undefined}
    >
      {"You're offline. This report is not updating."}
    </p>
  );
  return placeNote(banner, fullscreenElement);
}

function WardOfflineNotice() {
  "use no memo";
  const online = useOnlineStatus();
  const fullscreenElement = useFullscreenElement();
  const pack = useLastDowntimePack();
  // Outside the provider there is no pack, so the fallback clock is never shown.
  const now = useWardFlowClock(0);
  const read = useOptionalWardFlowSelect("units", "downtimePackPrints", "worldGeneration");
  const access = useEffectiveWardAccess();
  const role = useRouteRole();
  const sharedSave = useWardSharedSave();
  const waiting = sharedSave?.pendingCount ?? 0;
  const slow = useSlowConnection();
  // R2-50-04 (Card 19, Josh, 26 Dec 2026): the server away with the network up names the pack too.
  const serverAway = online && sharedSave?.status === "unavailable";
  if (online && !serverAway) {
    if (!slow) return null;
    // Item 60: the one slow connection line, in the offline banner's own look. No control.
    return placeNote(
      <p
        className={styles.banner}
        role="status"
        data-testid="ward-slow-connection-banner"
        data-wf-offline-note=""
        style={fullscreenElement ? FULLSCREEN_PLACEMENT : undefined}
      >
        Slow connection. Saves may take longer than usual. Keep this page open.
      </p>,
      fullscreenElement,
    );
  }
  // This desk's wards: the held pack's, or the desk's own when no pack is held (issue #628).
  const unitIds = pack?.unitIds ?? (read ? ownUnits(access, read.units).map((unit) => unit.id) : []);
  const lines = offlineNoticeLines({
    shared: sharedSave !== null,
    lastUpdatedAt: read ? lastDowntimeSyncAt(read.worldGeneration ?? null, now) : null,
    waiting,
    packTakenAt: pack?.takenAt ?? null,
    lastPrintedAt: lastPrintedByRole(read?.downtimePackPrints, unitIds, role),
    now,
  });
  const banner = (
    <p
      className={styles.banner}
      role="status"
      data-testid={serverAway ? "ward-server-away-banner" : "ward-offline-banner"}
      data-wf-offline-note=""
      style={fullscreenElement ? FULLSCREEN_PLACEMENT : undefined}
    >
      {/* Audit four #84 (28 Nov 2026): short sentences; D-339 item 6: the pack's taken and printed times. */}
      {serverAway ? "BedChart cannot be reached. Keep this page open. " : `You're offline. ${lines.status} `}
      <span className={styles.bannerPack} data-testid="ward-offline-banner-pack">
        {lines.pack}
      </span>
    </p>
  );
  return placeNote(banner, fullscreenElement);
}
