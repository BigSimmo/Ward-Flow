import { UserX } from "lucide-react";

import { CardBody, FactGrid } from "@/components/wf";

import { PAST_ABSENCE_DAYS, type PastAbsenceRow } from "./past-absences";
import { StatCard } from "./statistics-hero";

/** Clinical sitting 26 Dec 2026, Q28k: ended absences without leave, by hospital. */
export function PastAbsencesCard({ rows }: { rows: readonly PastAbsenceRow[] }) {
  return (
    <StatCard
      icon={UserX}
      title="Past absences without leave"
      aside={`Ended in the last ${PAST_ABSENCE_DAYS} days`}
      data-testid="ward-statistics-past-absences"
    >
      <CardBody>
        {rows.length === 0 ? (
          <p>None recorded.</p>
        ) : (
          <FactGrid facts={rows.map((row) => ({ id: row.code, label: row.name, value: row.text }))} />
        )}
      </CardBody>
    </StatCard>
  );
}
