/** The words a bed row says on the ward page: its state, and the one note that matters most. */
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { observationSummary } from "@/components/ward-management/ward-observation";
import { NOT_BACK_FROM_LEAVE, type BedItem } from "./ward-bed-tone";

export function bedStateWord(
  bed: BedItem,
  { preparing, delivered }: { preparing: boolean; delivered: boolean },
): string {
  return bed.status === "ready"
    ? preparing
      ? BED_STATE_LABELS.beingMadeReady
      : "Ready"
    : bed.status === "leave"
      ? bed.statusText === "Absent without leave"
        ? "Absent without leave"
        : // MR-05: absent, late back or on leave, from the one leave rule.
          bed.leaveBack?.returnPassed || bed.statusText === NOT_BACK_FROM_LEAVE
          ? NOT_BACK_FROM_LEAVE
          : "On leave"
      : bed.status === "incoming"
        ? delivered
          ? "Arrived at ward"
          : "Pulled"
        : bed.status === "closed"
          ? "Closed"
          : "Occupied";
}

// Item 6: a closed bed with a review time says it on the tile ("Review 14:00", "Review overdue").
export function bedRowNote(
  bed: BedItem,
  state: {
    hold: { label: string } | null;
    delivered: boolean;
    awayAtEd: boolean;
    leaving: boolean;
    free: boolean;
    stateWord: string;
    now: Instant;
  },
): string {
  const { hold, delivered, awayAtEd, leaving, free, stateWord, now } = state;
  return bed.status === "closed" && bed.closedReview
    ? bed.closedReview
    : hold
      ? hold.label
      : delivered
        ? `Arrived at ward ${formatInstantWithDay(bed.deliveredAt as Instant, now)}, check in`
        : awayAtEd
          ? `Away at an ED ${bed.awayAtEdHours} h`
          : // Clinical sitting 26 Dec 2026, Q8: seclusion or restraint in use, with its typed start.
            bed.status === "occupied" && bed.inUse
            ? `${bed.inUse.title}, started ${formatInstantWithDay(bed.inUse.startedAt, now)}`
            : bed.blockReason
              ? `Held up, ${String(bed.blockReason)}`
              : bed.pastDate
                ? "Past date"
                : bed.dischargeBarrier
                  ? String(bed.dischargeBarrier)
                  : leaving
                    ? bed.dischargeConfirmed
                      ? "Discharge confirmed"
                      : "Expected out today"
                    : bed.isSpecialling && bed.observation
                      ? observationSummary(bed.observation)
                      : bed.criteriaLedChip && bed.status === "occupied"
                        ? bed.criteriaLedChip.label
                        : free
                          ? "Ready"
                          : stateWord;
}
