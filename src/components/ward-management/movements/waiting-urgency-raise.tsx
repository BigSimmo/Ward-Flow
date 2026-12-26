"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Field, Select } from "@/components/wf";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import {
  changeReasonLabels,
  URGENCY_CHANGE_REASONS,
  type UrgencyChangeReason,
} from "@/components/ward-management/ward-change-reasons";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { wardRaise } from "@/components/ward-management/ward-flow-raise";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import type { CommunitySentReferral } from "@/components/ward-management/ward-referral-visibility";
import { urgencyRaiseOptions } from "@/components/ward-management/ward-referral-urgency-raise";
import styles from "./sent-journey-changes.module.css";

/**
 * FE-19 (clinical sitting 26 Dec 2026, D-80 item 4): the sending team raises the urgency of its own
 * request while it waits for an answer. It only goes up, the first level stays in view, and the
 * lists keep their order (D-71).
 */
export function WaitingUrgencyRaise({
  referral,
  patientWho,
}: {
  referral: Pick<CommunitySentReferral, "id" | "sendingTeamName" | "urgency" | "firstUrgency">;
  patientWho: string;
}) {
  const { dispatch, worldGeneration } = useWardFlowSelect("dispatch", "worldGeneration");
  const now = useWardFlowClock();
  const baseId = useId();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<"" | 1 | 2 | 3>("");
  const [reason, setReason] = useState<UrgencyChangeReason | "">("");
  const save = useWardFormSave(`waiting-urgency:${referral.id}:${worldGeneration}`);
  const options = urgencyRaiseOptions(referral.urgency);
  const raise = wardRaise(dispatch, useRouteRole(), now);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (level === "" || save.pending) return;
    save.submit(
      () =>
        raise("RAISE_REFERRAL_URGENCY", {
          referralId: referral.id,
          urgency: level,
          actingPlaceId: referral.sendingTeamName,
          ...(reason === "" ? {} : { reason }),
        }),
      () => {
        setOpen(false);
        setLevel("");
        setReason("");
      },
    );
  }

  return (
    <section
      className={styles.box}
      aria-label={`Urgency for ${patientWho}`}
      data-testid={`waiting-urgency-${referral.id}`}
    >
      <p className={styles.now}>
        {urgencyTierLabel(referral.urgency)}
        {referral.firstUrgency === referral.urgency
          ? ""
          : ` · first sent as ${urgencyTierLabel(referral.firstUrgency)}`}
      </p>
      {options.length === 0 ? null : (
        <div className={styles.actions}>
          <Button size="sm" disabled={save.pending} aria-expanded={open} onClick={() => setOpen((shown) => !shown)}>
            Raise urgency
          </Button>
        </div>
      )}
      {open ? (
        <form className={styles.form} onSubmit={submit}>
          <Field label={`More urgent level for ${patientWho}`} id={`${baseId}-level`}>
            <Select
              disabled={save.pending}
              value={level}
              onChange={(event) => setLevel(event.target.value === "" ? "" : (Number(event.target.value) as 1 | 2 | 3))}
            >
              <option value="">Choose a level</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {urgencyTierLabel(option)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reason" id={`${baseId}-reason`}>
            <Select
              disabled={save.pending}
              value={reason}
              onChange={(event) => setReason(event.target.value as UrgencyChangeReason | "")}
            >
              <option value="">Choose a reason</option>
              {URGENCY_CHANGE_REASONS.map((option) => (
                <option key={option} value={option}>
                  {changeReasonLabels[option]}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            type="submit"
            variant="pri"
            size="sm"
            loading={save.pending}
            className={styles.submit}
            disabledReason={level === "" ? "Choose a level first." : undefined}
          >
            Record higher urgency
          </Button>
        </form>
      ) : null}
      {save.error ? (
        <p role="status" className={styles.message}>
          {save.error}
        </p>
      ) : null}
    </section>
  );
}
