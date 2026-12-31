"use client";

/**
 * Weekly operations: "Delayed bed days by reason" (item 5, Josh, 9 Nov 2026). Days counted from each
 * stay's "clinically ready since" day, under the one reason the ward recorded for it. Every figure
 * comes from `delayedBedDaysByReason`; nothing here calculates.
 */
import { WARDS_DIFFER_NOTE } from "@/components/ward-management/statistics/ward-case-mix-note";
import { DELAYED_DISCHARGE_REASON_SHORT } from "@/components/ward-management/ward-admissions";
import { SMALL_NUMBER_NOT_SHOWN } from "@/components/ward-management/ward-access-scope";
import type { DelayedBedDaysByReason } from "@/components/ward-management/ward-delayed-discharge";

import type { ExecutiveReportingWeek } from "../executive-statistics-contract";
import { countInSentence, exactStatisticsCount, statisticsCountText } from "../statistics-small-numbers";
import { Bars, DataTable, Foot, redesignStyles as s } from "./statistics-redesign-parts";
import { WeeklyCard } from "./statistics-weekly-fold";

function daysText(value: number): string {
  return value.toLocaleString("en-AU", { maximumFractionDigits: 1 });
}

export function DelayedReasonsCard({
  data,
  wardName,
}: {
  data: DelayedBedDaysByReason;
  wardName: (unitId: string) => string;
}) {
  const rows = data.network.rows.filter((row) => row.stays > 0);
  const wards = data.wards
    .filter((ward) => ward.stays > 0)
    .sort((a, b) => b.bedDays - a.bedDays || a.unitId.localeCompare(b.unitId));
  return (
    <WeeklyCard
      id="rd-delayed-reasons"
      fold={`${daysText(data.network.bedDays)} bed days, ${data.network.stays} ${data.network.stays === 1 ? "stay" : "stays"}`}
      title="Delayed bed days by reason"
      // V4-14: the network total moves from a mid-table row to the card's line.
      meta={`Network ${daysText(data.network.bedDays)} bed days, ${data.network.stays} ${data.network.stays === 1 ? "stay" : "stays"} · from the clinically ready day`}
      data-testid="ward-weekly-delayed-reasons"
      foot={
        <Foot
          how={[
            "Counted from the day the ward recorded the person as clinically ready, to when they left or the end of the week.",
            "Each stay counts under the reason recorded now; earlier reasons are not kept.",
            "Recorded on the bed board.",
          ]}
        >
          Not the Delayed discharge figure above, which counts from the expected date.
          {wards.length > 0 ? ` ${WARDS_DIFFER_NOTE}.` : null}
        </Foot>
      }
    >
      {rows.length === 0 ? (
        <p className={s.empty}>No clinically ready stay was delayed in this week.</p>
      ) : (
        <>
          {/* V4-14: bed days per reason as bars, the same bar language as Declines below; the stays
              stay in each row's quiet second line. */}
          <Bars
            label="Delayed bed days by reason in the week, network, synthetic"
            rows={rows.map((row) => ({
              name: DELAYED_DISCHARGE_REASON_SHORT[row.reason],
              sub: `${row.stays} ${row.stays === 1 ? "stay" : "stays"}`,
              value: row.bedDays,
              display: daysText(row.bedDays),
            }))}
          />
          <h3 className={s.subhead}>Wards with the longest delay</h3>
          <DataTable
            cols={["Ward", "Main reason", ">Bed days"]}
            caption="Delayed bed days by ward in the week, synthetic"
            rows={wards.map((ward) => {
              const main = ward.rows.reduce((best, row) => (row.bedDays > best.bedDays ? row : best));
              return {
                key: ward.unitId,
                cells: [wardName(ward.unitId), DELAYED_DISCHARGE_REASON_SHORT[main.reason], daysText(ward.bedDays)],
              };
            })}
          />
        </>
      )}
    </WeeklyCard>
  );
}

/**
 * R2-40-01 (Josh, 26 Dec 2026): the executive's copy. Small numbers stay hidden, and a reason whose
 * stays are hidden shows no bed days; the network's bed day total is left off so it cannot be worked out.
 */
export function ReleasedDelayedReasonsCard({
  data,
}: {
  data: NonNullable<ExecutiveReportingWeek["report"]["delayedReasons"]>;
}) {
  const rows = data.byReason.filter((row) => exactStatisticsCount(row.stays) !== 0);
  const stays = countInSentence(statisticsCountText(data.stays), "stay", "stays");
  return (
    <WeeklyCard
      id="rd-delayed-reasons"
      fold={stays}
      title="Delayed bed days by reason"
      meta={`${stays} · from the clinically ready day`}
      data-testid="ward-weekly-delayed-reasons"
      foot={<Foot>Not the Delayed discharge figure above, which counts from the expected date.</Foot>}
    >
      {rows.length === 0 ? (
        <p className={s.empty}>No clinically ready stay was delayed in this week.</p>
      ) : (
        // Hidden counts cannot be drawn as bars, so the reasons are listed.
        <ul className={s.support}>
          {rows.map((row) => (
            <li key={row.reason}>
              <span>
                {DELAYED_DISCHARGE_REASON_SHORT[row.reason]}
                <small>{countInSentence(statisticsCountText(row.stays), "stay", "stays")}</small>
              </span>
              <span>{row.bedDays === null ? SMALL_NUMBER_NOT_SHOWN : daysText(row.bedDays)}</span>
            </li>
          ))}
        </ul>
      )}
    </WeeklyCard>
  );
}
