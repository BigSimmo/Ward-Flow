import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { observationSummary } from "@/components/ward-management/ward-observation";
import { NOT_BACK_FROM_LEAVE, type BedItem } from "./ward-bed-tone";

/** The one state word for a bed on the Ward page: Ready, On leave, Pulled, Closed or Occupied. */
export function homeBedStateWord(bed: BedItem, preparing: boolean, delivered: boolean): string {
  return bed.status === "ready"
    ? preparing
      ? BED_STATE_LABELS.beingMadeReady
      : "Ready"
    : bed.status === "leave"
      ? // MR-05: absent, late back or on leave, from the one leave rule.
        bed.statusText === "Absent without leave" || bed.statusText === NOT_BACK_FROM_LEAVE
        ? bed.statusText
        : "On leave"
      : bed.status === "incoming"
        ? delivered
          ? "Arrived at ward"
          : "Pulled"
        : bed.status === "closed"
          ? "Closed"
          : "Occupied";
}

/** The full note beside a bed: the first thing about it that somebody needs to know. */
export function homeBedNote(
  bed: BedItem,
  {
    hold,
    delivered,
    awayAtEd,
    leaving,
    free,
    stateWord,
    now,
  }: {
    hold: { label: string } | null;
    delivered: boolean;
    awayAtEd: boolean;
    leaving: boolean;
    free: boolean;
    stateWord: string;
    now: Instant;
  },
): string {
  return bed.status === "closed" && bed.closedReview
    ? bed.closedReview
    : hold
      ? hold.label
      : delivered
        ? `Arrived at ward ${formatInstantWithDay(bed.deliveredAt as Instant, now)}, confirm arrival`
        : awayAtEd
          ? `Away at an ED ${bed.awayAtEdHours} h`
          : bed.status === "occupied" && bed.inUse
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
