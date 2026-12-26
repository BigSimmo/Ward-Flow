"use client";

/*
 * CAD to follow (Josh, 27 Oct 2026). A dispatched job booked before the provider gave its CAD
 * number shows a "CAD to follow" warning wherever the CAD is shown, and this is where the number
 * is added once it comes, read off the call. Same placeholder rule as the booking (HAZ-03). The
 * typed number is kept until the save is accepted.
 */
import { useState } from "react";
import { Button, Field, StatusGlyph, TextInput } from "@/components/wf";
import { CAD_TO_FOLLOW, cadNumberProblem, CAD_INPUT_PROPS } from "@/components/ward-management/ward-cad-number";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { cadNumberSentence } from "@/components/ward-management/ward-transport-checks";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { useWardShellPublic } from "@/components/ward-management/shell/ward-shell-public-context";
import styles from "./transport-booking-form.module.css";

export function TransportCadToFollow({
  movementId,
  transportId,
  role,
  actingUnitId,
  unavailable,
  testId,
}: {
  movementId: string;
  transportId: string;
  /** The desk adding the number, as it would book. */
  role: WardFlowRole;
  /** A ward names itself as the sending ward, as it does when booking. */
  actingUnitId?: string;
  /** Why this desk cannot add the number here, shown in place of the box. */
  unavailable?: string;
  testId: string;
}) {
  const raise = useWardRaise(role);
  const lifetime = useWardShellPublic()?.accessLifetime;
  const scope = JSON.stringify([lifetime, movementId, transportId, role, actingUnitId ?? null]);
  const save = useWardFormSave(`${scope}:cad-to-follow`);
  // A panel can switch jobs or desks without unmounting. Keep each unfinished number only with
  // the movement and desk that typed it; an accepted save clears only that scope's draft.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(() => new Map());
  const cad = drafts.get(scope) ?? "";
  const setCad = (value: string) =>
    setDrafts((current) => {
      const next = new Map(current);
      if (value === "") next.delete(scope);
      else next.set(scope, value);
      return next;
    });
  const problem = cad.trim() ? cadNumberProblem(cad) : undefined;
  const blocked = save.pending
    ? "Saving"
    : cad.trim().length === 0
      ? "Type the CAD number from the provider first"
      : problem
        ? cadNumberSentence(problem)
        : undefined;
  const add = () =>
    save.submit(
      () =>
        raise("RECORD_TRANSPORT_CAD", {
          movementId,
          cadNumber: cad.trim(),
          ...(actingUnitId ? { actingUnitId } : {}),
        }),
      () => setCad(""),
    );
  return (
    <div className={styles.form} data-leave-form="" data-testid={testId}>
      {unavailable ? (
        <>
          <p className={styles.warn} data-testid={`${testId}-warning`}>
            <StatusGlyph tone="warning" size={9} />
            {CAD_TO_FOLLOW}.
          </p>
          <p className={styles.note}>{unavailable}</p>
        </>
      ) : (
        <>
          {/* D5 (friction challenge): one row, the box with its Add beside it, the note as the helper line. */}
          <Field
            label="CAD transport number"
            error={problem ? cadNumberSentence(problem) : undefined}
            help={
              <span className={styles.warn} data-testid={`${testId}-warning`}>
                <StatusGlyph tone="warning" size={9} />
                {CAD_TO_FOLLOW}. Add it when the provider gives it.
              </span>
            }
          >
            <div className={styles.inlineAdd}>
              <TextInput
                data-testid={`${testId}-input`}
                {...CAD_INPUT_PROPS}
                className={styles.mono}
                autoComplete="off"
                placeholder="CAD number"
                disabled={save.pending}
                value={cad}
                onChange={(event) => setCad(event.target.value)}
                // REG-265: Enter adds the number, as the button does.
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (!blocked) add();
                }}
              />
              <Button
                size="sm"
                variant="sec"
                data-testid={`${testId}-save`}
                disabledReason={blocked}
                reasonDisplay="tooltip"
                onClick={add}
              >
                Add CAD number
              </Button>
            </div>
          </Field>
          {save.error ? (
            <p className={styles.warn} role="alert">
              {save.error}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
