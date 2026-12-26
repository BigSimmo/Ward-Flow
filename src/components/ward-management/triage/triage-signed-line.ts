import { calendarDateOf, perthCalendarDay, perthClockTime } from "@/components/ward-management/ward-clock";
import { MONTH_SHORT } from "@/components/ward-management/ward-month-names";

import type { TriageSignedRecord } from "./triage-record";
import { signerName } from "./triage-signer";

/** "Signed 07 Nov 10:42 by …". A9-29: it names the desk that signed, from the record. */
export function triageSignedLine(record: TriageSignedRecord, dayZero: Date): string {
  const moment = calendarDateOf(record.at, dayZero);
  const day = perthCalendarDay(moment);
  return `Signed ${String(day.day).padStart(2, "0")} ${MONTH_SHORT[day.monthIndex]} ${perthClockTime(moment)} by ${signerName(record.by)}`;
}
