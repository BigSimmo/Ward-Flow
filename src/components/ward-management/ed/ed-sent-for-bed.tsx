import { formatInstantWithDay, splitDuration } from "@/components/ward-management/ward-clock";
import { patientHref } from "@/components/ward-management/shell/ward-facade";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";
import type { EdScreenContext } from "./ed-screen-context";
import Link from "next/link";
import styles from "./ed.module.css";
import { SameNameTag } from "./ed-standing-groups";

/**
 * WT-04 (walk-through, 26 Oct 2026): a bed request shows from Send, before any journey. MR-04: on
 * the phone list and the wide handover table alike, so nobody asked for is missing on a desktop.
 */
export function EdSentForBed({
  ctx: { sentForBed: everyone, now, sameNames },
  omitAccepted = false,
}: {
  ctx: Pick<EdScreenContext, "sentForBed" | "now" | "sameNames">;
  /** Set where the accepted people already have rows of their own. */
  omitAccepted?: boolean;
}) {
  const sentForBed = omitAccepted ? everyone.filter((sent) => sent.acceptedBy === undefined) : everyone;
  if (sentForBed.length === 0) return null;
  return (
    <div className={styles.sentForBed} data-testid="ed-sent-for-bed">
      <h3 className={styles.sentForBedHeading}>
        Asked for a ward bed, no movement yet <b>{sentForBed.length}</b>
      </h3>
      <ul aria-label="Asked for a ward bed, no movement yet">
        {sentForBed.map((sent) => (
          <li key={sent.id}>
            <span className={styles.sentForBedName}>
              {patientIdentityLine(sent.person)}{" "}
              <SameNameTag show={sameNames.has(sent.id)} testId={`ward-ed-same-name-${sent.id}`} />
            </span>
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

/** FE-14: people in this department with no bed request yet. Their next step is on Referrals. */
export function EdInDepartment({
  ctx: { inDepartment, now, sameNames },
}: {
  ctx: Pick<EdScreenContext, "inDepartment" | "now" | "sameNames">;
}) {
  if (inDepartment.length === 0) return null;
  return (
    <div className={styles.sentForBed} data-testid="ed-in-department">
      <h3 className={styles.sentForBedHeading}>
        In this ED, no bed request yet <b>{inDepartment.length}</b>
      </h3>
      <ul aria-label="In this ED, no bed request yet">
        {inDepartment.map((here) => (
          <li key={here.id}>
            <span className={styles.sentForBedName}>
              {here.person.patient ? (
                <Link href={patientHref(here.person.patient.id)}>{patientIdentityLine(here.person)}</Link>
              ) : (
                patientIdentityLine(here.person)
              )}{" "}
              <SameNameTag show={sameNames.has(here.id)} testId={`ward-ed-same-name-${here.id}`} />
            </span>
            <span className={styles.sentForBedClock}>
              Arrived {formatInstantWithDay(here.arrivedAt, now)} · {splitDuration(Math.max(now - here.arrivedAt, 0))}{" "}
              in ED
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
