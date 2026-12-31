import { MINUTES_PER_DAY, type Instant } from "@/components/ward-management/ward-clock";
import { recordStage } from "./discharge-board-model";
import { followUpWithinWindowCheck } from "./discharge-follow-up-check";

type BoardRecord = Parameters<typeof recordStage>[0];

/**
 * The Recorded tab's rows, newest first: everyone who left within `days`, and older named rows that
 * stay until a person closes them (R2-3-5, R2-3-6, card 20). `recent` is the counted window alone.
 */
export function recordedWindow<Row extends BoardRecord>(records: readonly Row[], now: Instant, days: number) {
  const since = now - days * MINUTES_PER_DAY;
  const inWindow = (record: Row) => (record.leftAt ?? 0) >= since;
  const recorded = records
    .filter(
      (record) =>
        recordStage(record) === "departed" && record.leftAt !== null && (inWindow(record) || record.stillOpen),
    )
    .sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0));
  const recent = recorded.filter(inWindow);
  const followUpOf = (record: Row) =>
    followUpWithinWindowCheck({
      followUp: record.followUp,
      careJourney: record.careJourney,
      leftAt: record.leftAt,
      expectedDischargeAt: record.expectedDischargeAt,
      now,
      onCto: false,
    });
  return {
    recorded,
    recent,
    olderOpen: recorded.length - recent.length,
    followUpOf,
    followUpToCheck: recorded.filter((record) => followUpOf(record).warning).length,
  };
}
