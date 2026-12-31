"use client";

// Q72 (D-685): the page a community team's phone alert opens lists what the alert covers. Only the
// community desk renders this. It reads the desk's own scoped records.
import { useState } from "react";

import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import { perthDayLabel, type Instant } from "@/components/ward-management/ward-clock";
import {
  communityUpdates,
  ROLE_ALERT_WINDOW_MINUTES,
  type CommunityUpdate,
} from "@/components/ward-management/ward-role-alerts";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { Card, CardHead, ShowMoreRow } from "@/components/wf";

import styles from "./referral-team-updates.module.css";

/** Rows shown before "Show more" (owner rule: long lists open on the first rows). */
const FIRST_ROWS = 8;
const TITLE = `Updates in the last ${ROLE_ALERT_WINDOW_MINUTES / 60} hours`;

/** Question 26 (Josh, 26 Dec 2026): what happened and its date only. No ward name, no decline reason. */
function updateWords(update: CommunityUpdate): string {
  if (update.kind === "answered") return update.line.state === "accepted" ? "Accepted" : "Declined";
  return update.kind === "admitted" ? "Admitted to a ward" : "Left the ward";
}

/** NEW-33: two places' identical answers read as one duplicated row, so they are one row that counts. */
function mergeSameWords(updates: readonly CommunityUpdate[], dayZero: Date) {
  const rows = new Map<string, { update: CommunityUpdate; places: number }>();
  for (const update of updates) {
    const id = update.kind === "answered" ? update.referral.id : update.admission.id;
    const key = `${update.kind}|${id}|${updateWords(update)}|${perthDayLabel(update.at, dayZero)}`;
    const row = rows.get(key);
    if (row) row.places += 1;
    else rows.set(key, { update, places: 1 });
  }
  return [...rows.values()];
}

export function ReferralTeamUpdates({ now, onSelect }: { now: Instant; onSelect: (referralId: string) => void }) {
  const {
    referrals,
    dayZero,
    admissions = [],
    movements = [],
    patients = [],
  } = useWardFlowSelect("referrals", "dayZero", "admissions", "movements", "patients");
  const nameFor = usePatientNameDisplay();
  const [showAll, setShowAll] = useState(false);
  const updates = mergeSameWords(
    communityUpdates({ referrals, admissions }, now).sort((a, b) => b.at - a.at),
    dayZero,
  );
  if (updates.length === 0) return null;
  const shown = showAll ? updates : updates.slice(0, FIRST_ROWS);
  return (
    <Card className={styles.card} data-testid="ward-referral-team-updates">
      <section aria-label={TITLE}>
        <CardHead title={TITLE} />
        <ul className={styles.list}>
          {shown.map(({ update, places }) => {
            const subject = update.kind === "answered" ? update.referral : update.admission;
            const who = resolveSubjectPatient(subject, { patients, referrals, movements });
            const row = (
              <>
                <span className={styles.who}>
                  <strong>{nameFor(who.formalName, who.umrn)}</strong> <span className={styles.quiet}>{who.umrn}</span>
                </span>
                <span className={styles.time}>{perthDayLabel(update.at, dayZero)}</span>
                <span className={styles.what}>
                  {updateWords(update)}
                  {places > 1 ? ` by ${places} places` : ""}
                </span>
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
