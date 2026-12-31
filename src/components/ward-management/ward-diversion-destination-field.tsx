"use client";

/*
 * FE-02 (Josh, 26 Dec 2026): where a diverted patient is going now. The field is optional while a
 * diversion is recorded, and the same list adds or changes the destination while the journey is still
 * diverted. It is chosen from the network's hospitals, emergency departments and wards, never typed.
 */
import { useMemo, useState } from "react";
import { Button, ListPicker } from "@/components/wf";
import { diversionDestinationOptions } from "@/components/ward-management/ward-diversion-destination";
import type { DiversionReason, TransportWhereabouts } from "@/components/ward-management/ward-change-reasons";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import type { Movement } from "@/components/ward-management/ward-model";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import styles from "@/components/ward-management/transport-booking-amend.module.css";

export function DiversionDestinationField({
  value,
  onChange,
  originalUnitId,
  disabled = false,
  testId,
}: {
  value: string | undefined;
  onChange: (next: string | undefined) => void;
  /** The ward the patient is no longer going to, left out of the list. */
  originalUnitId: string | undefined;
  disabled?: boolean;
  testId: string;
}) {
  const options = useMemo(() => diversionDestinationOptions(originalUnitId), [originalUnitId]);
  return (
    <ListPicker
      label="New destination (optional)"
      placeholder="Not recorded"
      testId={testId}
      disabled={disabled}
      value={value ?? null}
      onChange={(next) => onChange(next ?? undefined)}
      options={options}
    />
  );
}

/** Adds or changes the destination of a journey already diverted. Renders nothing otherwise. */
export function DiversionDestinationEdit({
  movement,
  role,
  testId,
  onSaved,
}: {
  movement: Movement;
  /** The desk recording it: the transport officer or the coordinator. */
  role: WardFlowRole;
  testId: string;
  onSaved?: (movement: Movement, outcome: WardCommandOutcome) => void;
}) {
  const raise = useWardRaise(role);
  const diversion = movement.transport?.diversion;
  const scope = JSON.stringify([movement.id, movement.transport?.id, role]);
  const save = useWardFormSave(`${scope}:diversion-destination`);
  const [draft, setDraft] = useState<{ scope: string; destination: string | undefined } | null>(null);
  const open = draft !== null && draft.scope === scope;
  useHoldOpenForm(open);
  if (!diversion || movement.closure) return null;
  const recorded = diversion.newDestination;
  if (!open) {
    return (
      <div className={styles.open}>
        <Button
          size="sm"
          variant="sec"
          data-testid={`${testId}-open`}
          onClick={() => setDraft({ scope, destination: recorded })}
        >
          {recorded === undefined ? "Add destination" : "Change destination"}
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.form} data-testid={testId}>
      <DiversionDestinationField
        value={draft.destination}
        onChange={(destination) => setDraft({ scope, destination })}
        originalUnitId={movement.acceptedUnitId}
        disabled={save.pending}
        testId={`${testId}-field`}
      />
      <SaveFailedLine save={save} />
      <div className={styles.actions}>
        <Button
          size="sm"
          variant="ghost"
          disabledReason={save.pending ? "Saving" : undefined}
          onClick={() => {
            save.forget();
            setDraft(null);
          }}
        >
          Cancel
        </Button>
        <Button
          size="sm"
          variant="pri"
          data-testid={`${testId}-save`}
          disabledReason={
            save.pending
              ? "Saving"
              : draft.destination === recorded
                ? "Choose a different destination first."
                : undefined
          }
          reasonDisplay="tooltip"
          onClick={() =>
            save.submit(
              () =>
                raise("RECORD_DIVERSION", {
                  movementId: movement.id,
                  reason: diversion.reason as DiversionReason,
                  place: diversion.place as TransportWhereabouts,
                  changeDestination: true,
                  ...(draft.destination === undefined ? {} : { destination: draft.destination }),
                }),
              (outcome) => {
                setDraft(null);
                onSaved?.(movement, outcome);
              },
            )
          }
        >
          Save destination
        </Button>
      </div>
    </div>
  );
}
