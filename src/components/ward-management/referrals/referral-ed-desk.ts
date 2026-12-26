"use client";

// ED desk view (Josh, 31 Oct 2026): what an ED desk's Referrals page says about its own journeys.
// Every other desk gets `edDesk: false` and an empty list, so the board's ED branches are no-ops.
import { useMemo } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import { openRaisedFromEd } from "./referral-ed-raised";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { durMinutes } from "@/components/wf";

import raisedStyles from "./referral-ed-raised-section.module.css";
import { queueWaitStartedAt } from "@/components/ward-management/ward-priority";

/** The queue takes the full width when no decision pane is shown (ED desk, nothing asked of it). */
export const edSingleColumn = raisedStyles.single;

/** What the phone hero says on an ED desk, about the journeys it raised. */
export type EdDeskHero = {
  department: string;
  open: number;
  oldest: string | undefined;
  noWardYet: number;
  accepted: number;
  asked: number;
};

/**
 * `edDesk` is true only on an ED desk. Its scoped copy holds only its own department's journeys,
 * so `raised` is what this ED asked for and is still open.
 */
export function useEdDeskReferrals(movements: readonly Movement[], now: Instant) {
  const access = useEffectiveWardAccess();
  const edDesk = access.role === "ed";
  const edId = edDesk && access.scope.kind === "ed" ? access.scope.edId : undefined;
  const departmentName = (edId === undefined ? undefined : edShortName(edById(edId))) || "this ED";
  const raised = useMemo(() => (edDesk ? openRaisedFromEd(movements, edId) : []), [edDesk, movements, edId]);
  const oldest = raised[0];
  const oldestWait = oldest === undefined ? undefined : durMinutes(Math.max(now - queueWaitStartedAt(oldest), 0));
  const eyebrow = `Referrals · ${departmentName}`;
  // D-285: the title carries the department, as the eyebrow used to.
  // The menu counts what this ED raised plus what is asked of it, so the title says both when they
  // differ. `asked` is the ED reviews waiting in this desk's queue.
  const heroTitle = (asked: number) => {
    const raisedWords =
      raised.length > 0
        ? `${raised.length} raised from ${departmentName}`
        : `Nothing raised from ${departmentName} is open`;
    return raised.length > 0 && asked > 0 ? `${raisedWords} · ${raised.length + asked} open in all` : raisedWords;
  };
  const phoneHero = (asked: number): EdDeskHero | undefined =>
    edDesk
      ? {
          department: departmentName,
          open: raised.length,
          oldest: oldestWait,
          noWardYet: raised.filter((movement) => movement.acceptedUnitId === undefined).length,
          accepted: raised.filter((movement) => movement.acceptedUnitId !== undefined).length,
          asked,
        }
      : undefined;
  return { edDesk, departmentName, raised, oldestWait, eyebrow, heroTitle, phoneHero };
}

export type EdDeskView = ReturnType<typeof useEdDeskReferrals>;
