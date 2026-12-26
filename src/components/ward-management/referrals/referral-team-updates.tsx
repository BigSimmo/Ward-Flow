"use client";

// Q72 (D-685): the page a community team's phone alert opens lists what the alert covers. Only the
// community desk renders this. It reads the desk's own scoped records, so a stay shows its ward and
// time only, and an answer shows no decline reason.
import { useState } from "react";

import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import {
  communityUpdates,
  ROLE_ALERT_WINDOW_MINUTES,
  type CommunityUpdate,
} from "@/components/ward-management/ward-role-alerts";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Unit } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { Card, CardHead, ShowMoreRow } from "@/components/wf";

import { destinationWords } from "./referral-ward-names";
import styles from "./referral-team-updates.module.css";

/** Rows shown before "Show more" (owner rule: long lists open on the first rows). */
const FIRST_ROWS = 8;
const TITLE = `Updates in the last ${ROLE_ALERT_WINDOW_MINUTES / 60} hours`;

function updateWords(update: CommunityUpdate, units: readonly Unit[]): string {
  const unitName = (id: string | undefined) => units.find((unit) => unit.id === id)?.name;
  if (update.kind !== "answered")
    return `${update.kind === "admitted" ? "Admitted to" : "Left"} ${unitName(update.admission.unitId) ?? "a ward"}`;
  const { line } = update;
  const who = unitName(line.acceptedUnitId) ?? destinationWords(line.destination, units);
  return `${line.state === "accepted" ? "Accepted" : "Declined"} by ${who}`;
}

export function ReferralTeamUpdates({ now, onSelect }: { now: Instant; onSelect: (referralId: string) => void }) {
  const {
    referrals,
    units,
    admissions = [],
    movements = [],
    patients = [],
  } = useWardFlowSelect("referrals", "units", "admissions", "movements", "patients");
  const nameFor = usePatientNameDisplay();
  const [showAll, setShowAll] = useState(false);
  const updates = communityUpdates({ referrals, admissions }, now).sort((a, b) => b.at - a.at);
  if (updates.length === 0) return null;
  const shown = showAll ? updates : updates.slice(0, FIRST_ROWS);
  return (
    <Card className={styles.card} data-testid="ward-referral-team-updates">
      <section aria-label={TITLE}>
        <CardHead title={TITLE} />
        <ul className={styles.list}>
          {shown.map((update) => {
            const subject = update.kind === "answered" ? update.referral : update.admission;
            const who = resolveSubjectPatient(subject, { patients, referrals, movements });
            const row = (
              <>
                <span className={styles.who}>
                  <strong>{nameFor(who.formalName, who.umrn)}</strong> <span className={styles.quiet}>{who.umrn}</span>
                </span>
                <span className={styles.time}>{formatInstantWithDay(update.at, now)}</span>
                <span className={styles.what}>{updateWords(update, units)}</span>
              </>
            );
            const key = `${update.kind}-${subject.id}-${update.kind === "answered" ? update.referral.destinations.indexOf(update.line) : ""}`;
            return (
              <li key={key} data-testid="ward-referral-team-update">
                {update.kind === "answered" ? (
                  <button type="button" className={styles.row} onClick={() => onSelect(subject.id)}>
                    {row}
                  </button>
                ) : (
                  <div className={styles.row}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
        {updates.length > FIRST_ROWS ? (
          <ShowMoreRow expanded={showAll} onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Show fewer" : `Show ${updates.length - FIRST_ROWS} more`}
          </ShowMoreRow>
        ) : null}
      </section>
    </Card>
  );
}
