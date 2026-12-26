"use client";

import { useId, useState } from "react";

import { Button, Radio, StatusGlyph } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { OUT_OF_AREA_REASONS, type OutOfAreaReason } from "@/components/ward-management/ward-clinical-reasons";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";

import { outOfAreaReasonOf } from "./out-of-area-reason";
import styles from "./home-service-return.module.css";

/** R2-39-03 (Josh, 26 Dec 2026): why this person is out of area, one of four reasons, on the return plan. */
export function OutOfAreaReasonPanel({ admission }: { admission: Pick<Admission, "id" | "outOfAreaReason"> }) {
  const raise = useWardRaise(useRouteRole());
  const now = useWardFlowClock();
  const ids = useId();
  const recorded = admission.outOfAreaReason;
  const current = outOfAreaReasonOf(admission);
  const [choice, setChoice] = useState<OutOfAreaReason>(current);
  const save = useWardFormSave(`out-of-area-reason:${admission.id}`);

  return (
    <section className={styles.panel} aria-labelledby={`${ids}-title`} data-testid="ward-out-of-area-reason">
      <h4 className={styles.title} id={`${ids}-title`}>
        Why out of area
      </h4>
      <p className={styles.review} data-testid="ward-out-of-area-reason-now">
        <StatusGlyph tone="neutral" size={9} /> {current}
        {recorded ? ` · ${formatInstantWithDay(recorded.at, now)} by ${WARD_FLOW_ROLE_LABELS[recorded.by]}` : null}
      </p>
      {save.error ? (
        <p className={styles.status} role="alert">
          {save.error}
        </p>
      ) : null}
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (choice === current) return;
          save.submit(
            () => raise("RECORD_OUT_OF_AREA_REASON", { admissionId: admission.id, reason: choice }),
            () => undefined,
          );
        }}
      >
        <fieldset className={styles.reasons} disabled={save.pending}>
          <legend className={styles.label}>Reason</legend>
          {OUT_OF_AREA_REASONS.map((reason) => (
            <Radio
              key={reason}
              name={`${ids}-reason`}
              label={reason}
              checked={choice === reason}
              onChange={() => setChoice(reason)}
            />
          ))}
        </fieldset>
        <Button
          type="submit"
          size="sm"
          disabledReason={save.pending ? "Saving" : choice === current ? "Choose a different reason" : undefined}
        >
          Save reason
        </Button>
      </form>
    </section>
  );
}
