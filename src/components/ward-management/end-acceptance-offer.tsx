"use client";

import { useId, useState } from "react";

import type { ReleasePullReason } from "@/components/ward-management/ward-change-reasons";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { STEP_BACK_REASONS, stepBackReasonLabels, type StepBackReason } from "@/components/ward-management/ward-model";
import { dispatchPermission } from "@/components/ward-management/ward-role-permissions";
import { Checkbox, Radio } from "@/components/wf";

import styles from "./end-acceptance-offer.module.css";

/**
 * FE-10 (Josh, Q30): giving a pulled bed back as "No longer coming" also offers to end the ward's
 * acceptance. Ticked, the box sends one `WITHDRAW_ACCEPTANCE` in place of `RELEASE_PULL`: that event
 * already releases the bed in the same act, so there is never a bed given back with the acceptance
 * left standing, and one Undo puts both back. Only a desk the engine lets withdraw sees the offer.
 */
export function useEndAcceptance(role: WardFlowRole, releaseReason: ReleasePullReason | "") {
  const [ticked, setTicked] = useState(false);
  const [reason, setReason] = useState<StepBackReason | "">("");
  const offered =
    releaseReason === "patient_no_longer_coming" && dispatchPermission(role, "WITHDRAW_ACCEPTANCE").allowed;
  const ending = offered && ticked;
  return {
    offered,
    ending,
    blocked: ending && reason === "" ? "Choose why the acceptance is ending" : undefined,
    reset: () => {
      setTicked(false);
      setReason("");
    },
    /** The event to send instead of the plain release, or `undefined` when the box is not ticked. */
    event: (now: number, movementId: string): WardFlowEvent | undefined =>
      ending && reason !== "" ? { type: "WITHDRAW_ACCEPTANCE", role, now, movementId, reason } : undefined,
    fields: { ticked, setTicked, reason, setReason },
  };
}

export const ENDED_ACCEPTANCE_WORDS = {
  success: "Bed released and acceptance ended",
  undone: "Undone: The bed is pulled again and the acceptance stands",
} as const;

export function EndAcceptanceOffer({ offer }: { offer: ReturnType<typeof useEndAcceptance> }) {
  const name = useId();
  if (!offer.offered) return null;
  const { ticked, setTicked, reason, setReason } = offer.fields;
  return (
    <div className={styles.offer} data-testid="end-acceptance-offer">
      <Checkbox
        label="Also end this ward's acceptance"
        checked={ticked}
        onChange={(event) => {
          setTicked(event.target.checked);
          setReason("");
        }}
      />
      {ticked ? (
        <fieldset className={styles.reasons}>
          <legend>Why the acceptance is ending</legend>
          {STEP_BACK_REASONS.map((option) => (
            <Radio
              key={option}
              name={name}
              value={option}
              checked={reason === option}
              onChange={() => setReason(option)}
              label={stepBackReasonLabels[option]}
            />
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
