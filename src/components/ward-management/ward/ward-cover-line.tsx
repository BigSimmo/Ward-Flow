"use client";

import Link from "next/link";

import { useWardAccessSnapshot } from "@/components/ward-management/shell/ward-access-store";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { useHeldCovers } from "@/components/ward-management/shell/ward-held-covers";
import {
  isHeldUpDueByTomorrow,
  openBedReleases,
  releaseBand,
} from "@/components/ward-management/ward-bed-availability";
import { dayOf, formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { buttonClass } from "@/components/wf";

import { useWardUnitQueues } from "./use-ward-unit-queues";
import { openDecisionCount } from "./ward-decision-count";
import styles from "./ward.module.css";

/**
 * Card 26 (R2-24-3): on a ward page, the other wards this desk holds, each with its decisions due and
 * when its cover ends. Shown only while the desk holds cover.
 */
export function WardCoverLine({ unitId }: { unitId: string }) {
  const { covers } = useHeldCovers();
  const { access } = useWardAccessSnapshot();
  const { units } = useWardFlowSelect("units");
  const now = useWardFlowClock();
  if (covers.length === 0) return null;
  const here = covers.find((cover) => cover.unitId === unitId);
  const own =
    access.scope.kind === "ward"
      ? access.scope.unitIds.filter((id) => id !== unitId && !covers.some((cover) => cover.unitId === id))
      : [];
  return (
    <div data-testid="ward-cover-line">
      {here ? (
        <p className={styles.placeholder}>You cover this ward until {formatInstantWithDay(here.until, now)}.</p>
      ) : null}
      {own.map((id) => (
        <HeldWard
          key={id}
          unitId={id}
          lead={`Your ward, ${units.find((unit) => unit.id === id)?.name ?? "your ward"}`}
        />
      ))}
      {covers.map((cover) => {
        if (cover === here) return null;
        const lead = `Also covering ${cover.place} until ${formatInstantWithDay(cover.until, now)}`;
        return cover.joined && cover.unitId ? (
          <HeldWard key={cover.id} unitId={cover.unitId} lead={lead} />
        ) : (
          <p key={cover.id} className={styles.placeholder}>
            {lead}. To open it, choose Switch desk in your account menu.
          </p>
        );
      })}
    </div>
  );
}

function HeldWard({ unitId, lead }: { unitId: string; lead: string }) {
  const { units, bedReleases, leaveBeds, movements, admissions, morningRollupConfirmations } = useWardFlowSelect(
    "units",
    "admissions",
    "bedReleases",
    "leaveBeds",
    "movements",
    "morningRollupConfirmations",
  );
  const now = useWardFlowClock();
  const { incoming } = useWardUnitQueues({
    unit: units.find((unit) => unit.id === unitId),
    bedReleases,
    leaveBeds,
    movements,
    admissions,
  });
  const confirmed = morningRollupConfirmations?.[unitId];
  // The same count as that ward's own Decisions tab.
  const due = openDecisionCount({
    intakes: incoming,
    departures: openBedReleases(bedReleases, unitId)
      .filter((release) => releaseBand(release, now) !== "beyond-today")
      .filter((release) => release.state === "expected" || isHeldUpDueByTomorrow(release, now))
      .map((release) => ({ badge: release.blocker ? "Blocked" : "Ready" })),
    rollupOverdue: false,
    rollupConfirmed: Boolean(confirmed && dayOf(confirmed.confirmedAt) === dayOf(now)),
    rollupActionable: true,
  });
  return (
    <p className={styles.placeholder}>
      {lead} · {due === 0 ? "no decisions due" : `${due} ${due === 1 ? "decision" : "decisions"} due`}{" "}
      <Link href={unitHref(unitId)} className={buttonClass({ size: "sm", variant: "ghost" })}>
        Open
      </Link>
    </p>
  );
}
