"use client";

import Link from "next/link";
import { useMemo } from "react";
import { StatusGlyph } from "@/components/wf";
import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { unitHref } from "@/components/ward-management/shell/ward-facade";
import { wardReferralInboxEntries } from "@/components/ward-management/referrals/referral-inbox";
import { wardWaitListEntries } from "./ward-wait-list";
import styles from "./ward-ready-for-next-lines.module.css";

/**
 * "<Ward> is ready for next patient · first on its wait list: <patient>" (Josh, 9 Nov 2026). A fact
 * on the coordinator's Home, never a recommendation: it names the wait list's oldest referral only
 * because that is the ward's own first-in, first-out list, and the coordinator still pulls by hand.
 */
export function WardReadyForNextLines({ now: heldNow }: { now?: Instant } = {}) {
  const { units, movements, referrals, patients, admissions, bedReleases } = useWardFlowSelect(
    "units",
    "movements",
    "referrals",
    "patients",
    "admissions",
    "bedReleases",
  );
  // Home passes its own clock, which holds still while Home is paused.
  const clockNow = useWardFlowClock();
  const now = heldNow ?? clockNow;
  const nameFor = usePatientNameDisplay();
  const ready = useMemo(
    () =>
      units
        // A ward closed to admissions is not ready for anyone, whatever it said before closing.
        .filter((unit) => unit.readyForNextAt !== undefined && !unit.isClosed)
        .sort((a, b) => a.readyForNextAt! - b.readyForNextAt! || a.name.localeCompare(b.name)),
    [units],
  );
  if (ready.length === 0) return null;
  const holds = networkNamedHolds(movements, referrals);
  const resolverState = { patients, referrals, movements };
  return (
    <ul className={styles.lines} aria-label="Wards ready for their next patient" data-testid="home-ward-ready-lines">
      {ready.map((unit) => {
        const first = wardWaitListEntries(movements, wardReferralInboxEntries(referrals, unit.id), unit.id)[0];
        const who = first ? resolveSubjectPatient(first.movement ?? first.referral, resolverState) : undefined;
        // R2-4-3: the ward says it is ready; its shared bed counts sit beside that, and order nothing.
        const beds = bedStates(unit, admissions, bedReleases, [], holds);
        return (
          <li key={unit.id} className={styles.line} data-testid={`home-ward-ready-${unit.id}`}>
            <StatusGlyph tone="success" size={8} />
            <span>
              <Link href={`${unitHref(unit.id)}?tab=referrals`} className={styles.ward}>
                {unit.name}
              </Link>{" "}
              is ready for next patient
              <span className={styles.since}> since {formatInstantWithDay(unit.readyForNextAt!, now)}</span>
              {` · ${beds.ready} ready, ${beds.beingMadeReady} being made ready · `}
              {who ? (
                <>
                  first on its wait list: <b>{nameFor(who.formalName, who.umrn)}</b>
                </>
              ) : (
                "nobody on its wait list"
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
