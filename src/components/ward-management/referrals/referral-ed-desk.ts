"use client";

// ED desk view (Josh, 31 Oct 2026): what an ED desk's Referrals page says about its own journeys.
// Every other desk gets `edDesk: false` and an empty list, so the board's ED branches are no-ops.
import { useMemo } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { wardAskedAt } from "@/components/ward-management/movement-referral-time";
import { openRaisedFromEd } from "./referral-ed-raised";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { durMinutes } from "@/components/wf";

import raisedStyles from "./referral-ed-raised-section.module.css";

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

/** When a ward was asked for this person, or undefined when no time is recorded (REG-136). */
export function edRaisedReferredAt(movement: Movement, referrals: readonly Referral[]): Instant | undefined {
  return wardAskedAt(
    movement,
    referrals.find((referral) => referral.id === movement.referralId),
  );
}

/**
 * `edDesk` is true only on an ED desk. Its scoped copy holds only its own department's journeys,
 * so `raised` is what this ED asked for and is still open.
 */
export function useEdDeskReferrals(movements: readonly Movement[], referrals: readonly Referral[], now: Instant) {
  const access = useEffectiveWardAccess();
  const edDesk = access.role === "ed";
  const edId = edDesk && access.scope.kind === "ed" ? access.scope.edId : undefined;
  const departmentName = (edId === undefined ? undefined : edShortName(edById(edId))) || "this ED";
  const raised = useMemo(() => (edDesk ? openRaisedFromEd(movements, edId) : []), [edDesk, movements, edId]);
  // REG-136 (D-210 item 4): only from a recorded referral time, as the ED patient dialog reads it, never
  // from when the person came to ED.
  const referredAt = raised.map((movement) => edRaisedReferredAt(movement, referrals)).filter((at) => at !== undefined);
  const oldestWait = referredAt.length === 0 ? undefined : durMinutes(Math.max(now - Math.min(...referredAt), 0));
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
