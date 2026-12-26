"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { MovementAcceptFacts } from "@/components/ward-management/movement-accept-facts";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { recordedMovementMedicalClearance } from "@/components/ward-management/ward-medical-clearance";
import { Badge, SrOnly, StatusGlyph } from "@/components/wf";

import { CHANGED_SINCE_ACCEPTED, changedLine, changedSinceAccepted } from "./ward-changed-since-accepted";
import styles from "./ward-arrival-record.module.css";

const WholeReferral = dynamic(
  withLoadRetry(() => import("./ward-referral-detail").then((m) => m.WardReferralDetailDrawer)),
  { ssr: false },
);

/**
 * What every arrival row shows from the record (clinical sitting 26 Dec 2026): what changed since the
 * ward accepted (Q5, Q6), the five facts (Q4), and one tap to the whole referral. Read from the
 * ward's own movement and inbox only (FD-23). Loaded with the row, not with the page.
 */
export function WardArrivalRecord({ movement, unit }: { movement: Movement; unit: Unit }) {
  // Nothing to read without the board's record, as when the card is drawn on its own.
  const flow = useOptionalWardFlowSelect("wardReferralInbox", "resolvePatientIdentity");
  const now = useWardFlowClock(0);
  const [open, setOpen] = useState(false);
  if (!flow) return null;
  const { wardReferralInbox, resolvePatientIdentity } = flow;
  const entry =
    movement.referralId === undefined
      ? undefined
      : wardReferralInbox?.(unit.id).find((item) => item.id === movement.referralId);
  const changes = changedSinceAccepted(movement, recordedMovementMedicalClearance(movement, entry ? [entry] : []));
  const identity = resolvePatientIdentity(movement);
  return (
    <div className={styles.record} data-testid={`ward-arrival-record-${movement.id}`}>
      {changes.length > 0 ? (
        <div className={styles.changed} data-testid={`ward-arrival-changed-${movement.id}`}>
          <p>
            <StatusGlyph tone="warning" size={9} />
            {CHANGED_SINCE_ACCEPTED}
          </p>
          <ul>
            {changes.map((change) => (
              <li key={change.key}>{changedLine(change, now)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {entry?.corrections?.length ? (
        <Badge variant="tag" size="sm" data-testid={`ward-arrival-corrected-${movement.id}`}>
          Corrected
        </Badge>
      ) : null}
      <MovementAcceptFacts
        movement={movement}
        unitId={unit.id}
        formBeside={legalFormNowWords(movement) !== undefined}
        testId={`ward-arrival-facts-${movement.id}`}
      />
      <button
        type="button"
        className={styles.whole}
        aria-haspopup="dialog"
        data-testid={`ward-arrival-whole-referral-${movement.id}`}
        onClick={() => setOpen(true)}
      >
        Whole referral <SrOnly>for {identity.formalName}</SrOnly>
      </button>
      {open ? (
        <WholeReferral movement={movement} unit={unit} now={now} identity={identity} onClose={() => setOpen(false)} />
      ) : null}
    </div>
  );
}
