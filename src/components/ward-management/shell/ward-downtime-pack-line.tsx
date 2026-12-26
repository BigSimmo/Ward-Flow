"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Printer, X } from "lucide-react";

import { useLiveFreshness } from "@/components/wf";
import {
  downtimePackHandled,
  heldDowntimePackUnprinted,
  lastDowntimePack,
  markDowntimePackHandled,
  subscribeDowntimePack,
} from "@/components/ward-management/reports/downtime-pack";
import { useDowntimePackAccess } from "@/components/ward-management/reports/downtime-pack-context";
import { downtimePackDue, shiftChangeCrossed } from "@/components/ward-management/reports/downtime-pack-schedule";
import { setUnprintedPackWarning } from "@/components/ward-management/reports/unprinted-pack-guard";
import { useTakeDowntimePack } from "@/components/ward-management/reports/use-take-downtime-pack";
import { DOWNTIME_PACK_HREF } from "@/components/ward-management/reports/report-routes";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { lastPrintedByRole, PACK_OLD_AFTER_MINUTES } from "@/components/ward-management/ward-downtime-pack-prints";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useOnlineStatus } from "@/components/ward-management/use-online-status";
import { useCanOpenHref } from "./ward-access";
import styles from "./ward-offline-banner.module.css";

/** Runs `work` once the browser is idle (at most 3 s on), and returns a cancel. */
function whenIdle(work: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(work, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(work, 1000);
  return () => window.clearTimeout(timer);
}

/**
 * Fix plan item 9 (Josh, 21 Oct 2026, "yes to all"): the downtime pack is retaken every hour and at
 * each shift change, wherever the person is in Ward Flow. Only a shift change pack offers itself
 * to print or save as a PDF (Josh, 21 Oct 2026, UX audit): an hourly pack is taken silently, so
 * the line comes three times a day at handover rather than up to 24. A shift change pack not yet
 * printed or put aside is carried into the hourly retakes, so a missed handover prompt stays up with
 * the freshest pack until it is handled. The pack stays in this tab's memory only (D-18): nothing is
 * written to the device, and a copy leaves the tab only as paper or a file the person saves.
 *
 * No pack is taken while offline, where the records may be stale; the one due is taken on
 * reconnecting. A late retake keeps the shift change it stands for. The pack taken on opening Ward
 * Flow, or after a reset, is silent: the line is for the scheduled packs, so a reload does not ask
 * for paper. The line goes once the print window has opened for that pack or it is put aside, until
 * the next shift change, and does not show on the pack's own screen or while offline (the offline
 * notice names the last pack instead).
 */
export function WardDowntimePackLine() {
  const now = useWardFlowClock();
  const { worldGeneration, downtimePackPrints } = useWardFlowSelect("worldGeneration", "downtimePackPrints");
  const role = useRouteRole();
  const { owner, ready } = useDowntimePackAccess();
  const canOpen = useCanOpenHref()(DOWNTIME_PACK_HREF);
  const take = useTakeDowntimePack();
  const pathname = usePathname() ?? "";
  const online = useOnlineStatus();
  // The time the opening pack was first due, kept across reruns while it waits for idle, so a shift
  // change passed in that wait is still offered.
  const openingDueAt = useRef<number | null>(null);

  const pack = useSyncExternalStore(
    subscribeDowntimePack,
    () => lastDowntimePack(owner, worldGeneration),
    () => null,
  );
  const handled = useSyncExternalStore(
    subscribeDowntimePack,
    () => (pack ? downtimePackHandled(pack) : true),
    () => true,
  );

  useEffect(() => {
    // Offline, the records may be stale (a shared board stops syncing), so no pack is stamped with a
    // later time. The pack due meanwhile is taken as soon as the connection returns.
    if (!canOpen || !ready || !online) return undefined;
    if (pack === null) {
      // F-11: the opening pack is silent, so it waits until the page has finished starting rather
      // than adding to a phone's first load. Hourly and shift change packs below are taken at once.
      openingDueAt.current ??= now;
      const dueAt = openingDueAt.current;
      return whenIdle(() => {
        openingDueAt.current = null;
        const crossed = shiftChangeCrossed(dueAt, now);
        if (crossed !== null) {
          take({ shiftChangeAt: crossed });
          return;
        }
        take();
        const opening = lastDowntimePack(owner, worldGeneration);
        if (opening) markDowntimePackHandled(opening);
      });
    }
    // A pack taken offline is replaced as soon as the connection returns.
    if (pack.offline) {
      take();
      return undefined;
    }
    if (!downtimePackDue(pack.generatedAt, now)) return undefined;
    // A shift change pack nobody has printed or put aside keeps asking: the hourly retake after it
    // carries the shift change on, so the line shows the fresher pack instead of going quiet. A
    // clock moved back before the pack is a fresh start, so nothing is carried.
    const unhandledShiftChange = handled || now < pack.generatedAt ? undefined : pack.shiftChangeAt;
    take({ shiftChangeAt: shiftChangeCrossed(pack.generatedAt, now) ?? unhandledShiftChange });
    return undefined;
  }, [canOpen, ready, online, pack, handled, now, take, owner, worldGeneration]);

  // Item 14 (30 Nov 2026 rulings, R9): while the board cannot be reached (offline, or the shared
  // refresh failing) and the pack held here has never been printed, a reload or close would lose it
  // and no new one can be taken. The browser asks its own "Leave site?" then. Nothing is drawn, and
  // the pack is still never stored (D-18).
  const freshness = useLiveFreshness();
  const unprinted = useSyncExternalStore(
    subscribeDowntimePack,
    () => heldDowntimePackUnprinted(owner, worldGeneration),
    () => false,
  );
  const guardLeave = unprinted && freshness.state !== "live";
  useEffect(() => {
    if (!guardLeave) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [guardLeave]);

  // R2-50-03: while the board is live, a desk that printed a pack within the last day still has paper,
  // so sign-out stays quiet. With the board away, only this held pack is current, so it always warns.
  const printedAt =
    pack === null
      ? null
      : lastPrintedByRole(
          downtimePackPrints,
          pack.wards.map((ward) => ward.unitId),
          role,
        );
  const hasPaper = printedAt !== null && now - printedAt <= PACK_OLD_AFTER_MINUTES;
  const warnSignOut = unprinted && (freshness.state !== "live" || !hasPaper);
  useEffect(() => {
    setUnprintedPackWarning(warnSignOut);
    return () => setUnprintedPackWarning(false);
  }, [warnSignOut]);

  if (!canOpen || !ready || pack === null || handled || !online || pathname === DOWNTIME_PACK_HREF) return null;
  if (pack.shiftChangeAt === undefined) return null;
  const at = formatInstantWithDay(pack.generatedAt, now);
  return (
    <p
      className={`${styles.quiet} ${styles.recovery} ${styles.packToast}`}
      role="status"
      data-testid="ward-downtime-pack-line"
      data-shift-change="true"
      data-print-hide
    >
      {/* Note 14 (Josh, 8 Nov 2026): the pack reads as a toast at the foot: glyph, title, one line. */}
      <span className={styles.packGlyph} aria-hidden="true">
        <Printer size={15} aria-hidden="true" />
      </span>
      <span className={styles.packText}>
        <span className={styles.packTitle}>
          Shift change downtime pack <b>{at}</b> ready.
        </span>{" "}
        <span className={styles.packBody}>Print it or save it as a PDF in case BedChart goes down.</span>{" "}
      </span>
      <Link href={DOWNTIME_PACK_HREF} className={styles.packAction} data-testid="ward-downtime-pack-open">
        Open pack
      </Link>
      <button
        type="button"
        className={styles.recoveryClose}
        aria-label="Put aside until the next shift change"
        data-testid="ward-downtime-pack-dismiss"
        onClick={() => markDowntimePackHandled(pack)}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </p>
  );
}
