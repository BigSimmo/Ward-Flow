/**
 * WHAT CHANGED SINCE THE WARD SAID YES (clinical sitting 26 Dec 2026, Q5 and Q6). Only legal status,
 * risk, observation level, clearance and urgency are marked. The ward's yes stands; this only says
 * what was recorded afterwards and when. A change the ward itself entered is not news to it.
 *
 * Risk is ticked on the referral and has no change history, so it cannot be named here on its own: a
 * referral put right after sending shows the "Corrected" mark instead (R2-37-7).
 */
import { formatClockAmPmWithDay } from "@/components/ward-management/ward-clock-am-pm";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import { sameObservation } from "@/components/ward-management/ward-observation";

export const CHANGED_SINCE_ACCEPTED = "Changed since you accepted";

type Change = { key: string; label: string; at: Instant };

export function changedSinceAccepted(
  movement: Pick<
    Movement,
    "acceptedAt" | "statusChanges" | "urgencyChanges" | "observationChanges" | "medicalClearance"
  >,
  clearance: { cleared: boolean; at: Instant } | undefined = movement.medicalClearance,
): Change[] {
  const acceptedAt = movement.acceptedAt;
  if (acceptedAt === undefined) return [];
  const changes: Change[] = [];
  const note = (key: string, label: string, times: readonly Instant[]) => {
    const later = times.filter((at) => at > acceptedAt);
    if (later.length > 0) changes.push({ key, label, at: Math.max(...later) });
  };
  note(
    "legal",
    "Legal status changed",
    (movement.statusChanges ?? [])
      .filter((change) => change.from !== change.to && change.by !== "ward")
      .map((change) => change.recordedAt ?? change.at),
  );
  note(
    "observation",
    "Observation level changed",
    (movement.observationChanges ?? [])
      .filter((change) => !sameObservation(change.from, change.to))
      .map((change) => change.at),
  );
  if (clearance) note("clearance", "Medical clearance changed", [clearance.at]);
  note(
    "urgency",
    "Urgency changed",
    (movement.urgencyChanges ?? [])
      .filter((change) => change.from !== change.to && change.by !== "ward")
      .map((change) => change.at),
  );
  return changes;
}

/** "Legal status changed, 9:42 am"; an earlier day is named. */
export function changedLine(change: Pick<Change, "label" | "at">, now: Instant): string {
  return `${change.label}, ${formatClockAmPmWithDay(change.at, now)}`;
}
