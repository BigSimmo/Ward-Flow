// The executive desk only: stands in for `PlannedAdmissionsPanel`, which lists each booking with
// its legal status and reason; the executive desk gets the counts alone.
import { Card, CardHead } from "@/components/wf";
import { plannedAdmissionIsOverdue, plannedArrivalDueAt } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY, type Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import styles from "./capacity-page.module.css";

export function PlannedCounts({ now, networkWide = false }: { now: Instant; networkWide?: boolean }) {
  const { plannedAdmissions } = useWardFlowSelect("plannedAdmissions");
  const booked = (plannedAdmissions ?? []).filter((booking) => booking.state === "booked");
  const overdue = booked.filter((booking) => plannedAdmissionIsOverdue(booking, now)).length;
  const inADay = now + MINUTES_PER_DAY;
  const nextDay = booked.filter((booking) => {
    const due = plannedArrivalDueAt(booking);
    return due !== null && due >= now && due < inADay;
  }).length;
  // D-701: no day yet, or a day with no time that this time tomorrow falls inside.
  const notKnown = booked.filter(
    (booking) =>
      booking.expectedArrivalAt === null ||
      (booking.expectedArrivalAt < inADay && plannedArrivalDueAt(booking)! >= inADay),
  ).length;
  const later = booked.length - overdue - nextDay - notKnown;
  return (
    <Card aria-labelledby="as-executive-planned-title" data-testid="as-executive-planned-counts">
      <CardHead
        id="as-executive-planned-title"
        title="Planned admissions"
        meta={`${booked.length} booked · counts only${networkWide ? " · Network-wide" : ""}`}
      />
      <div className={styles.sideBody}>
        {booked.length === 0 ? (
          <p className={styles.small}>No planned admission is booked.</p>
        ) : (
          <ul className={styles.kvList}>
            <li>
              <span>Expected by this time tomorrow</span>
              <b>{nextDay}</b>
            </li>
            <li>
              <span>Expected later</span>
              <b>{later}</b>
            </li>
            <li>
              <span>Past the expected time, arrival not recorded</span>
              <b>{overdue}</b>
            </li>
            {notKnown > 0 ? (
              <li>
                <span>Day or time not known yet</span>
                <b>{notKnown}</b>
              </li>
            ) : null}
          </ul>
        )}
      </div>
    </Card>
  );
}
