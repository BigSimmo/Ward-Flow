"use client";

/*
 * H-31 (Josh, 6 Dec 2026, D-392): the sending ED and the sending ward can record that they sighted
 * the uploaded transport order, with one tap, the same event the transport officer records. The
 * desk stamp (ED or Ward) stands in for the name the officer types; the time comes from the record.
 * It does not change whether the order check passes.
 */
import { Button } from "@/components/wf";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import styles from "./transport-booking-form.module.css";

/** The desk word the record keeps as the sighting's name. */
export const SIGHTING_DESK_WORD: Partial<Record<WardFlowRole, string>> = { ed: "ED", ward: "Ward" };

export function TransportOrderSighted({
  movementId,
  formId,
  role,
  who,
  testId,
}: {
  movementId: string;
  /** The latest uploaded order's own id. */
  formId: string;
  role: WardFlowRole;
  who: string;
  testId: string;
}) {
  const raise = useWardRaise(role);
  const save = useWardFormSave(`${movementId}:${formId}:${role}:order-sighted`);
  const name = SIGHTING_DESK_WORD[role];
  if (!name) return null;
  return (
    <>
      <Button
        size="sm"
        variant="sec"
        data-testid={testId}
        aria-label={`Record transport order sighted for ${who}`}
        disabledReason={save.pending ? "Saving" : undefined}
        onClick={() =>
          save.submit(
            () => raise("RECORD_ORDER_SIGHTED", { movementId, formId, name }),
            () => undefined,
          )
        }
      >
        Sighted
      </Button>
      {save.error ? (
        <p className={styles.warn} role="alert">
          {save.error}
        </p>
      ) : null}
    </>
  );
}
