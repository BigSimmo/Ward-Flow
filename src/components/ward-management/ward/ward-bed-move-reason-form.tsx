"use client";

import { useState, type FormEvent } from "react";
import { OVERRIDE_REASONS, type OverrideReason } from "@/components/ward-management/ward-change-reasons";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { bedNumberLabel } from "./ward-bed-board-logic";
import styles from "./ward.module.css";

/** A Bed board move the engine refused until a reason is recorded (audit CS3-12). */
export type OpenBedAsk = { admissionId: string; fromBed: number; bedNumber: number; name: string };

/** PJ-02: a transfer's bed pull the engine refused until a reason is recorded. */
export type PullAsk = { referralId: string; bedNumber: number; name: string; nurseUnitManager: boolean };

/**
 * Audit CS3-12 (Josh, 26 Oct 2026, Part A 3): a person who needs a locked bed moves to an open bed
 * only with a recorded reason, as at admission. Shown on the Bed board after that refusal; the
 * same five reasons, as radios, as the admission override form uses.
 */
export function WardBedMoveReasonForm({
  ask,
  onMove,
  onCancel,
}: {
  ask: OpenBedAsk | PullAsk;
  onMove: (reason: OverrideReason) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<OverrideReason>();
  const [consulted, setConsulted] = useState(false);
  const pull = "referralId" in ask;
  const ready = reason !== undefined && !(pull && ask.nurseUnitManager && !consulted);
  // Audit CS3-01: checked against the board the form opened on.
  useHoldOpenForm(true);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ready) onMove(reason);
  }
  return (
    <form className={styles.declineForm} onSubmit={submit} data-testid="ward-bed-move-reason">
      <fieldset className={styles.declineFieldset}>
        <legend className={styles.declineLegend}>
          {pull
            ? `Record why bed ${bedNumberLabel(ask.bedNumber)} is being pulled for ${ask.name}`
            : `Bed ${bedNumberLabel(ask.bedNumber)} is an open bed. Record why ${ask.name} is moving there from bed ${bedNumberLabel(ask.fromBed)}`}
        </legend>
        {OVERRIDE_REASONS.map((option) => (
          <label key={option} className={styles.declineOption}>
            <input
              type="radio"
              name={`ward-bed-move-reason-${pull ? ask.referralId : ask.admissionId}`}
              value={option}
              checked={reason === option}
              onChange={() => setReason(option)}
            />
            {option}
          </label>
        ))}
        {pull && ask.nurseUnitManager ? (
          <label className={styles.declineOption}>
            <input type="checkbox" checked={consulted} onChange={(event) => setConsulted(event.target.checked)} />
            Nurse unit manager consulted
          </label>
        ) : null}
        {/* Native `disabled`: transient inertness while the form waits for a choice, as in the
            admission override form. */}
        <button type="submit" className={styles.acceptButton} disabled={!ready}>
          {pull ? "Record reason and pull" : "Record reason and move"}
        </button>
        <button type="button" className={styles.declineButton} onClick={onCancel}>
          Cancel
        </button>
      </fieldset>
    </form>
  );
}
