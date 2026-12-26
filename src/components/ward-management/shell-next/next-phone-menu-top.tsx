"use client";

// The top of the phone Menu: the board time and the handover countdown.

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { durMinutes } from "@/components/wf";
import { formatInstant, minuteOfDay } from "@/components/ward-management/ward-clock";
import { useTrainingMode } from "@/components/ward-management/demo-reset/ward-training-mode";
import { handoverHref } from "@/components/ward-management/shell/ward-facade";
import { computeShiftProgress } from "@/components/ward-management/shell/ward-rail-helpers";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import railStyles from "@/components/ward-management/shell/ward-rail.module.css";

import parts from "@/components/ward-management/shell-next/next-rail.module.css";

export function NextPhoneMenuTop({
  onGo,
}: {
  /** Closes the Menu when the card's link is followed. */
  onGo: () => void;
}) {
  const now = useWardFlowClock();
  const access = useEffectiveWardAccess();
  const canOpen = useCanOpenHref();
  // Josh, 16 Nov 2026: with no clock in any header, the phone Menu opens on the time and the
  // handover countdown, as the tablet Menu does. Executive and access admin hold no shift.
  const clockName = useTrainingMode() ? "Training clock" : "Board time";
  const showHandover = access.role !== "executive" && access.role !== "admin";
  const shift = computeShiftProgress(minuteOfDay(now));
  const handoverValue = shift.handoverDue ? (
    <strong>due now</strong>
  ) : (
    <>
      in <strong>{durMinutes(shift.remainingMinutes)}</strong>
    </>
  );
  const handoverLinks = canOpen(handoverHref());
  const timeCard = (
    <div className={railStyles.menuContext} data-testid="next-phone-menu-time">
      <p className={railStyles.menuContextCell}>
        <span className={railStyles.menuContextLabel}>{clockName}</span>
        <span className={railStyles.menuContextValue}>
          <strong>{formatInstant(now)}</strong>
        </span>
      </p>
      {!showHandover ? null : handoverLinks ? (
        <Link
          href={handoverHref()}
          className={`${railStyles.menuContextCell} ${railStyles.menuContextLink}`}
          onClick={onGo}
        >
          <span className={railStyles.menuContextLabel}>Handover</span>
          <span className={railStyles.menuContextValue}>{handoverValue}</span>
          <ChevronRight aria-hidden="true" className={railStyles.sheetChevron} />
        </Link>
      ) : (
        <p className={railStyles.menuContextCell}>
          <span className={railStyles.menuContextLabel}>Handover</span>
          <span className={railStyles.menuContextValue}>{handoverValue}</span>
        </p>
      )}
    </div>
  );
  return (
    <div className={parts.phoneTop} data-testid="next-phone-menu-top">
      {timeCard}
    </div>
  );
}
