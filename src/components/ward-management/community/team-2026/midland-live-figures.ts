"use client";

/*
 * ROLES-10 (D-442): the Midland team home's discharges-due and dates-passed figures come from the
 * same sample admissions, and the same counting, as the Statistics community page for the team, so
 * the two screens always agree. Nothing here is typed in.
 */

import { useMemo } from "react";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import {
  communityHubLists,
  communityTeamById,
  type TeamReferral,
} from "@/components/ward-management/community/community-derivations";
import {
  dateOf,
  fromToday,
  isDueWithinDays,
  isPastDate,
} from "@/components/ward-management/statistics/statistics-dates";
import { daysInBed, type Admission } from "@/components/ward-management/ward-admissions";
import { placeDisplayName } from "@/components/ward-management/ward-place-names";
import type { Unit } from "@/components/ward-management/ward-model";

/** One person in a bed, from the same sample admissions the counts come from. */
export type MidlandHospitalRow = {
  readonly id: string;
  readonly ward: string;
  readonly bedDays: number | null;
  /** "Fri 6 Nov", or null when no date is written down. */
  readonly out: string | null;
  /** "in 3d", "today" or "2d ago". */
  readonly outIn: string | null;
  readonly passed: boolean;
};

export type MidlandLiveFigures = {
  readonly homeIn7Days: number;
  readonly datesPassed: number;
  /** Everyone in a bed who is referred to the team: the rows below, counted. */
  readonly inHospital: number;
  readonly rows: readonly MidlandHospitalRow[];
};

const NONE: MidlandLiveFigures = { homeIn7Days: 0, datesPassed: 0, inHospital: 0, rows: [] };

/** The two counts exactly as the Statistics community page makes them. */
export function midlandLiveFigures(
  admissions: readonly Admission[],
  referrals: readonly TeamReferral[],
  now: number,
  teamId = "midland",
  dayZero: Date = new Date(0),
  units: readonly Pick<Unit, "id" | "name">[] = [],
): MidlandLiveFigures {
  const team = communityTeamById(teamId);
  if (!team) return NONE;
  const { currentlyAdmitted, expectedBack } = communityHubLists(admissions, team, referrals);
  const dated = expectedBack.filter((admission) => admission.expectedDischargeAt !== null);
  const rows = [...currentlyAdmitted]
    .sort(
      (a, b) =>
        (a.expectedDischargeAt ?? Number.POSITIVE_INFINITY) - (b.expectedDischargeAt ?? Number.POSITIVE_INFINITY),
    )
    .map((a): MidlandHospitalRow => {
      const at = a.expectedDischargeAt;
      return {
        id: a.id,
        ward: placeDisplayName(a.unitId, units),
        bedDays: daysInBed(a, now),
        out: at === null ? null : dateOf(at, dayZero),
        outIn: at === null ? null : fromToday(at, now),
        passed: at !== null && isPastDate(at, now),
      };
    });
  return {
    homeIn7Days: dated.filter((a) => isDueWithinDays(a.expectedDischargeAt!, now, 7)).length,
    datesPassed: dated.filter((a) => isPastDate(a.expectedDischargeAt!, now)).length,
    inHospital: currentlyAdmitted.length,
    rows,
  };
}

export function useMidlandLiveFigures(): MidlandLiveFigures {
  const picked = useOptionalWardFlowSelect("admissions", "referrals", "units", "dayZero");
  const now = useWardFlowClock(0);
  const admissions = picked?.admissions;
  const referrals = picked?.referrals;
  const units = picked?.units;
  const dayZero = picked?.dayZero;
  return useMemo(
    () => midlandLiveFigures(admissions ?? [], referrals ?? [], now, "midland", dayZero, units),
    [admissions, referrals, now, dayZero, units],
  );
}
