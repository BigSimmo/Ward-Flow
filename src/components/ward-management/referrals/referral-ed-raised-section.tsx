"use client";

// ED desk view (Josh, 31 Oct 2026): the open journeys this ED raised, shown on Referrals, and the
// hero pieces that say them. Only the ED desk renders anything from this file.
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { useId, useMemo, useState } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { edReferralStatus, edStageLabel } from "@/components/ward-management/ed/ed-referral-status";
import { openWardReferralFor, referredToLabel } from "@/components/ward-management/ed/ed-bed-search-step";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import { Button, Card, ShowMoreRow, StatusGlyph, TierTile, buttonClass, durMinutes } from "@/components/wf";

import type { EdDeskView } from "./referral-ed-desk";
import { ReferralRecordButton } from "./referral-sheet-button";
import styles from "./referral-ed-raised-section.module.css";

/** Rows shown before "Show more" (owner rule: long lists open on the first rows). */
const FIRST_ROWS = 8;

const TONE = { good: "success", warn: "warning", danger: "danger", quiet: "neutral" } as const;

/** The desktop hero's line under the title on an ED desk: its longest wait, then what is asked of it. */
export function EdHeroMeta({ className, oldest, asked }: { className?: string; oldest?: string; asked: number }) {
  return (
    <span className={className}>
      {oldest ? (
        <>
          Longest since referral <b>{oldest}</b> ·{" "}
        </>
      ) : null}
      <b>{asked}</b> ED {asked === 1 ? "review" : "reviews"} asked of you
    </span>
  );
}

/** The ED desk's hero tool: Next overdue only (the bed meeting list is the coordinator's). */
export function EdNextOverdue({ overdueCount, onNextOverdue }: { overdueCount: number; onNextOverdue: () => void }) {
  return (
    <Button
      variant="onHero"
      size="sm"
      icon={TriangleAlert}
      count={overdueCount > 0 ? overdueCount : undefined}
      disabledReason={overdueCount > 0 ? undefined : "Nothing is overdue."}
      reasonDisplay="tooltip"
      onClick={onNextOverdue}
      data-testid="ward-referral-next-overdue"
    >
      Next overdue
    </Button>
  );
}

/**
 * What this ED has asked for and where each request stands, in the ED board's own words
 * (`edReferralStatus`). Each row opens the journey, where the steps are recorded. The coordinator
 * places people; this list only reads.
 */
export function ReferralEdRaisedSection({
  view,
  now,
  bare = false,
}: {
  view: EdDeskView;
  now: Instant;
  /** D-285: drawn inside the Open tab's card, so it is a plain section rather than a card of its own. */
  bare?: boolean;
}) {
  const { raised, departmentName } = view;
  const {
    referrals,
    units,
    movements = [],
    patients = [],
  } = useWardFlowSelect("referrals", "units", "movements", "patients");
  const titleId = useId();
  const nameFor = usePatientNameDisplay();
  const [showAll, setShowAll] = useState(false);
  const resolverState = useMemo(() => ({ patients, referrals, movements }), [patients, referrals, movements]);
  const unitName = (unitId: string) => units.find((unit) => unit.id === unitId)?.name;
  const shown = showAll ? raised : raised.slice(0, FIRST_ROWS);
  const Frame = bare ? "div" : Card;
  return (
    <Frame className={bare ? styles.bare : styles.card} data-testid="ward-referral-ed-raised">
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className={styles.title}>
          {/* The page title already counts what this ED raised, so the card names the list. */}
          Open referrals<span className="sr-only"> from {departmentName}</span>
          <span className={styles.note}>Longest wait first</span>
        </h2>
        {raised.length === 0 ? (
          <p className={styles.empty}>Nothing raised from this ED is open.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Tier</th>
                <th scope="col">Patient</th>
                <th scope="col">Since referral</th>
                <th scope="col">Where it stands</th>
                <th scope="col">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((movement) => {
                const who = resolveSubjectPatient(movement, resolverState);
                const wardReferral = openWardReferralFor(who.patient?.id, referrals);
                const status = edReferralStatus(movement, {
                  acceptedUnitName: movement.acceptedUnitId ? unitName(movement.acceptedUnitId) : undefined,
                  fallback: edStageLabel(movement.stage),
                  referredTo: wardReferral ? referredToLabel(wardReferral.unitIds, unitName) : undefined,
                  now,
                });
                return (
                  <tr key={movement.id} data-testid={`ward-referral-ed-raised-${movement.id}`}>
                    <td className={styles.tier}>
                      <TierTile tier={movement.urgency} />
                    </td>
                    <th scope="row" className={styles.who}>
                      <span className={styles.name}>{nameFor(who.formalName, who.umrn)}</span>
                      <span className={styles.umrn}>{who.umrn}</span>
                    </th>
                    <td className={styles.mono}>
                      {durMinutes(Math.max(now - (movement.referredAt ?? movement.openedAt), 0))}
                    </td>
                    <td className={styles.status}>
                      <span className={styles.statusTitle}>
                        <StatusGlyph tone={TONE[status.tone]} size={8} /> {status.title}
                      </span>
                      {status.line ? <span className={styles.statusLine}>{status.line}</span> : null}
                    </td>
                    <td className={styles.open}>
                      <Link
                        href={movementHref(movement.id)}
                        className={buttonClass({ variant: "ghost", size: "sm", className: styles.openLink })}
                      >
                        {/* A quiet link, not eight outlined buttons; the name says whose movement. */}
                        Movement
                        <span className="sr-only">, {nameFor(who.formalName, who.umrn)}</span>
                      </Link>
                      {/* RQ9: the ED sent this referral, so its sheet opens on where it was sent. */}
                      {wardReferral ? (
                        <ReferralRecordButton
                          referralId={wardReferral.referral.id}
                          tab="sent"
                          className={styles.openLink}
                        />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {raised.length > FIRST_ROWS ? (
          <ShowMoreRow expanded={showAll} onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Show fewer" : `Show all ${raised.length}`}
          </ShowMoreRow>
        ) : null}
      </section>
    </Frame>
  );
}
