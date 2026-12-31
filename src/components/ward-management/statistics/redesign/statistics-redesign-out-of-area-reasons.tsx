"use client";

/** R2-39-03 (Josh, 26 Dec 2026): the week's out of area bed days by the reason recorded for each stay. */
import type { WeeklyReport } from "@/components/ward-management/reports/weekly-report";
import { plural } from "@/components/ward-management/ward-plural";

import { Bars, Foot } from "./statistics-redesign-parts";
import { WeeklyCard } from "./statistics-weekly-fold";

export function OutOfAreaReasonsCard({ outOfArea }: { outOfArea: Pick<WeeklyReport["outOfArea"], "byReason"> }) {
  const rows = outOfArea.byReason.filter((row) => row.stays > 0);
  if (rows.length === 0) return null;
  const top = rows.reduce((best, row) => (row.bedDays > best.bedDays ? row : best));
  return (
    <WeeklyCard
      id="rd-out-of-area-reasons"
      fold={`Most: ${top.reason.toLowerCase()}`}
      title="Out of area bed days by reason"
      meta="The reason recorded now for each stay"
      data-testid="ward-weekly-out-of-area-reasons"
      foot={<Foot>Recorded on the out of area return plan</Foot>}
    >
      <Bars
        label="Out of area bed days by reason in the week, synthetic"
        rows={rows.map((row) => ({
          name: row.reason,
          sub: plural(row.stays, "stay", "stays"),
          value: row.bedDays,
          display: row.bedDays.toLocaleString("en-AU", { maximumFractionDigits: 1 }),
        }))}
      />
    </WeeklyCard>
  );
}
