/**
 * When a ward's own reminders began (REG-31 and BL-31, 26 Dec 2026): the morning numbers past their due
 * time and stays with no expected discharge date. Read by the task list and by the inbox reducer, so a
 * snooze and the row it hides agree on when the row began.
 */
import { dayOf, minuteOfDay, type Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import {
  needsExpectedDatePrompt,
  NO_EXPECTED_DATE_PROMPT_HOURS,
} from "@/components/ward-management/ward-expected-date-prompt";

/** The wards a ward desk runs, for its own reminder rows. Undefined on every other desk. */
export function ownWardIdsOf(access: WardAccess): readonly string[] | undefined {
  return access.role === "ward" && access.scope.kind === "ward" ? access.scope.unitIds : undefined;
}

/** When today's morning numbers fell due, or undefined while they are not yet due or are confirmed. */
export function morningNumbersLateSince(
  source: Pick<WardFlowState, "configuration"> & Partial<Pick<WardFlowState, "morningRollupConfirmations">>,
  unitId: string,
  now: Instant,
): Instant | undefined {
  const deadline = source.configuration.morningRollupDeadlineMinutes;
  if (minuteOfDay(now) < deadline) return undefined;
  const confirmedAt = source.morningRollupConfirmations?.[unitId]?.confirmedAt;
  if (confirmedAt !== undefined && dayOf(confirmedAt) === dayOf(now)) return undefined;
  return now - minuteOfDay(now) + deadline;
}

/** When the longest of this ward's stays with no expected discharge date reached the prompt. */
export function dischargeDatePromptSince(
  admissions: readonly WardFlowState["admissions"][number][],
  unitId: string,
  now: Instant,
): { since: Instant; stays: number } | undefined {
  const arrivals = admissions.flatMap((stay) =>
    stay.unitId === unitId && stay.arrivedAt !== null && needsExpectedDatePrompt(stay, now) ? [stay.arrivedAt] : [],
  );
  if (arrivals.length === 0) return undefined;
  return { since: Math.min(...arrivals) + NO_EXPECTED_DATE_PROMPT_HOURS * 60, stays: arrivals.length };
}
