"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, ListPicker, StateLine } from "@/components/wf";
import { ageSexText, SameNameTag } from "@/components/ward-management/ward-tell-apart";
import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import { splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { ABSCONDED_IN_TRANSIT, FOUND_PLACES, type FoundPlace } from "@/components/ward-management/ward-change-reasons";
import type { WardFlowContextValue } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { allEmergencyDepartments, edShortName } from "@/components/ward-management/ward-sites";
import { inEdWaitText } from "@/components/ward-management/ward-shared-figures";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { type StillListedRow, stillListedRows } from "@/components/ward-management/ward-still-listed";
import { originCode } from "./wait-bands";
import styles from "./waiting-stays-card.module.css";

function reasonOf(row: StillListedRow): string {
  if (row.kind === "declined") return "Every ward declined";
  if (row.kind === "back") return "Back in ED after transport";
  if (row.movement.transport?.stopReason === ABSCONDED_IN_TRANSIT) return "Lost on the way";
  return row.movement.transport?.diversion ? "Transport diverted" : "Transport stopped";
}

/** Where a person whose trip ended short was last recorded; for someone who absconded, where they left. */
function lastPlace({ transport }: Movement, left: string | undefined): string {
  const place = transport?.diversion?.newDestination ?? transport?.diversion?.place ?? transport?.stoppedWhereabouts;
  return transport?.stopReason === ABSCONDED_IN_TRANSIT || !place ? `left ${left ?? "the ED"}` : place;
}

/**
 * "Stays until someone closes it" (clinical sitting 26 Dec 2026, Q13): people every asked ward
 * declined, people whose trip was stopped or diverted and people back in the ED after their journey ended. They are not in the waiting count, and only a person takes a
 * row away: the referral's own Close, or a record of where the person is now.
 */
export function WaitingStaysCard({
  referrals,
  movements,
  admissions,
  patients,
  dayZero,
  now,
  sameNames,
}: Pick<WardFlowContextValue, "referrals" | "movements" | "admissions" | "patients" | "dayZero"> & {
  now: Instant;
  sameNames: ReadonlySet<string>;
}) {
  const lookup = { patients, referrals, movements };
  const rows = stillListedRows(
    referrals,
    movements,
    admissions,
    now,
    (subject) => resolveSubjectPatient(subject, lookup).umrn,
  );
  if (rows.length === 0) return null;
  return (
    <section className={styles.card} aria-labelledby="waiting-stays-title" data-testid="waiting-stays-card">
      <h2 id="waiting-stays-title" className={styles.title}>
        Stays until someone closes it <span className={styles.count}>{rows.length}</span>
      </h2>
      <ul className={styles.list}>
        {rows.map((row) => {
          const person = resolveSubjectPatient(row.kind === "declined" ? row.referral : row.movement, lookup);
          const place = placeOf(row);
          return (
            <li key={row.id} className={styles.row} data-testid={`waiting-stays-${row.id}`}>
              <div className={styles.who}>
                <span className={styles.name}>
                  {person.formalName} <SameNameTag show={sameNames.has(row.id)} />
                </span>
                <span className={styles.sub}>
                  {[place, `${person.umrn}${ageSexText(person.patient, dayZero, now)}`].filter(Boolean).join(" · ")}
                </span>
              </div>
              <div className={styles.why}>
                <span className={styles.reason}>{reasonOf(row)}</span>
                <span className={styles.sub}>
                  {row.kind === "lost"
                    ? lastPlace(row.movement, place)
                    : row.kind === "back"
                      ? inEdWaitText(row.movement, now, (minutes) => `${splitDuration(minutes)} in ED`)
                      : row.minutesInEd === undefined
                        ? `${splitDuration(Math.max(0, now - row.referral.raisedAt))} since referral`
                        : `${splitDuration(row.minutesInEd)} in ED`}
                </span>
              </div>
              {row.kind === "lost" ? (
                <FoundStep movementId={row.id} who={person.formalName} />
              ) : row.kind === "back" ? (
                person.patient ? (
                  <Link className={styles.link} href={patientHref(person.patient.id)}>
                    Patient page<span className="sr-only"> for {person.formalName}</span>
                  </Link>
                ) : null
              ) : (
                <Link className={styles.link} href={referralBoardHref(row.id)}>
                  Open referral<span className="sr-only"> for {person.formalName}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function placeOf(row: StillListedRow): string | undefined {
  if (row.kind !== "declined") return originCode(row.movement);
  const ed = allEmergencyDepartments().find((candidate) => candidate.siteCode === row.referral.originSiteCode);
  return ed ? edShortName(ed) : undefined;
}

/** The one way a lost person leaves the card: where they are now, chosen from a list. */
function FoundStep({ movementId, who }: { movementId: string; who: string }) {
  const raise = useWardRaise(useRouteRole());
  const gate = useRoleGate()("RECORD_FOUND_AFTER_TRANSPORT", movementId);
  const [place, setPlace] = useState<FoundPlace | "">("");
  const [failed, setFailed] = useState(false);
  if (!gate.allowed) return null;
  const save = async () => {
    if (place === "") return;
    setFailed(false);
    try {
      const outcome = await raise("RECORD_FOUND_AFTER_TRANSPORT", { movementId, place });
      setFailed(outcome !== undefined && outcome.status !== "accepted");
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className={styles.found}>
      <ListPicker
        label={`Where ${who} is now`}
        value={place === "" ? null : place}
        onChange={(value) => setPlace((value ?? "") as FoundPlace | "")}
        options={FOUND_PLACES.map((option) => ({ value: option, label: option }))}
        placeholder="Where are they now?"
        testId={`waiting-found-place-${movementId}`}
      />
      <Button
        variant="sec"
        size="sm"
        disabledReason={place === "" ? "Choose where they are first" : undefined}
        onClick={() => void save()}
        data-testid={`waiting-found-save-${movementId}`}
      >
        Record as found
      </Button>
      {failed ? <StateLine kind="error" compact title="Not recorded." reason="Check the list and try again." /> : null}
    </div>
  );
}
