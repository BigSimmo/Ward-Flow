import { formatInstantWithDay, splitDuration } from "@/components/ward-management/ward-clock";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import type { EdScreenContext } from "./ed-screen-context";
import styles from "./ed.module.css";

/**
 * WT-04 (walk-through, 26 Oct 2026): a bed request shows from Send, before any journey. MR-04: on
 * the phone list and the wide handover table alike, so nobody asked for is missing on a desktop.
 */
export function EdSentForBed({ ctx: { sentForBed, now } }: { ctx: Pick<EdScreenContext, "sentForBed" | "now"> }) {
  if (sentForBed.length === 0) return null;
  return (
    <div className={styles.sentForBed} data-testid="ed-sent-for-bed">
      <h3 className={styles.sentForBedHeading}>
        Asked for a ward bed, no movement yet <b>{sentForBed.length}</b>
      </h3>
      <ul aria-label="Asked for a ward bed, no movement yet">
        {sentForBed.map((sent) => (
          <li key={sent.id}>
            <span className={styles.sentForBedName}>{patientIdentityLine(sent.person)}</span>
            <span>{sent.wards.map((ward) => `${ward.name}, ${ward.state}`).join(" · ")}</span>
            <span className={styles.sentForBedClock}>
              Sent {formatInstantWithDay(sent.sentAt, now)} · {splitDuration(sent.waitedMinutes)} since sent
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
