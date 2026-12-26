"use client";

import { useId, useState } from "react";

import {
  NOT_CLEARED_PULL_REASONS,
  type NotClearedPullReason,
} from "@/components/ward-management/ward-clinical-reasons";
import { Button, Dialog, DisabledReason, Field, Select } from "@/components/wf";

import styles from "./not-cleared-pull-dialog.module.css";

/**
 * The stop before a bed is pulled for someone the ED recorded as "Not medically cleared" (clinical
 * sitting 26 Dec 2026, Q27a). It warns and asks for a reason from a fixed list; it never blocks.
 */
export function NotClearedPullDialog({
  name,
  onCancel,
  onPull,
}: {
  name: string;
  onCancel: () => void;
  onPull: (reason: NotClearedPullReason) => void;
}) {
  const [reason, setReason] = useState<NotClearedPullReason | "">("");
  const whyId = useId();
  return (
    <Dialog open onClose={onCancel} title="Not medically cleared" size="sm" data-testid="not-cleared-pull-dialog">
      <div className={styles.body}>
        <p className={styles.lead}>
          ED has recorded <strong>{name}</strong> as not medically cleared.
        </p>
        <p className={styles.sub}>You can still pull the bed. A reason is needed.</p>
        <Field label="Reason">
          <Select
            value={reason}
            data-testid="not-cleared-pull-reason"
            onChange={(event) => setReason(event.target.value as NotClearedPullReason | "")}
          >
            <option value="">Choose a reason</option>
            {NOT_CLEARED_PULL_REASONS.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </Select>
        </Field>
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="pri"
            aria-disabled={reason === "" ? "true" : undefined}
            aria-describedby={reason === "" ? whyId : undefined}
            data-testid="not-cleared-pull-confirm"
            onClick={() => {
              if (reason !== "") onPull(reason);
            }}
          >
            Pull the bed
          </Button>
        </div>
        {reason === "" ? <DisabledReason id={whyId}>Choose a reason first</DisabledReason> : null}
      </div>
    </Dialog>
  );
}
