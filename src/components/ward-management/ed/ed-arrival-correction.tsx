"use client";

/**
 * Item 2, step B1 (D-296, question 6): "Change ED arrival time" in an ED board row's menu. It opens
 * the kit's small dialog with the form's own time box, helper and "Earlier day" link, and Save and
 * Cancel. The save is an ED next step (`RECORD_ED_ARRIVAL_TIME`), so its toast offers Undo, which
 * sends the previous time back (`ed-screen.tsx`). No new button on the row itself.
 *
 * Which row is asking is kept here, outside the row, as `EdHandoverCheck` does, so the dialog
 * survives the menu closing.
 */
import { useState, useSyncExternalStore } from "react";
import { Dialog } from "@/components/wf";
import type { Movement } from "@/components/ward-management/ward-model";
import {
  ED_ARRIVAL_AFTER_REQUEST_REFUSAL,
  readEdArrival,
  requestMadeAt,
} from "@/components/ward-management/ward-ed-arrival-time";
import { EdArrivalTimeField, edArrivalAnswerFrom, type EdArrivalAnswer } from "./ed-arrival-time-field";
import type { EdScreenContext } from "./ed-screen-context";
import { useRecordedDeskRole } from "../use-recorded-desk-role";

export const ED_ARRIVAL_CHANGE_LABEL = "Change ED arrival time";
/** Item 2c: the same item reads "Add" until an ED arrival time is recorded. */
export const ED_ARRIVAL_ADD_LABEL = "Add ED arrival time";
export function edArrivalActionLabel(movement: Pick<Movement, "edArrivalNotRecorded">): string {
  return movement.edArrivalNotRecorded ? ED_ARRIVAL_ADD_LABEL : ED_ARRIVAL_CHANGE_LABEL;
}

let correctionFor: string | undefined;
const listeners = new Set<() => void>();
function setCorrectionFor(movementId: string | undefined) {
  correctionFor = movementId;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The row menu offers it on an ED-raised request that is still open. */
export function canChangeEdArrival(movement: Pick<Movement, "originEdId" | "closure">): boolean {
  return movement.originEdId !== undefined && !movement.closure;
}

/** Opens the dialog for one row; the menu item's press. */
export function openEdArrivalCorrection(movementId: string) {
  setCorrectionFor(movementId);
}

/** Why Save cannot go yet, in the form's own words, or `undefined` when it can. */
function edArrivalCorrectionBlock(
  answer: EdArrivalAnswer,
  movement: Pick<Movement, "openedAt" | "requestedAt">,
  now: number,
  dayZero: Date,
): string | undefined {
  const reading = readEdArrival(answer.edArrivalTime, answer.edArrivalDate, now, dayZero);
  if (reading.kind === "missing") return "Type the ED arrival time to save.";
  if (reading.kind === "unreadable") return "Type the ED arrival time as a clock time, for example 2:30 pm or 14:30.";
  // The field already says why in red, so the Save note says what to do.
  if (reading.kind === "future") return "Change the ED arrival time to save.";
  if (reading.arrivedAt > requestMadeAt(movement)) return ED_ARRIVAL_AFTER_REQUEST_REFUSAL;
  return undefined;
}

/** The dialog for one row. Renders nothing until that row asks. */
export function EdArrivalCorrection({
  movement,
  who,
  umrn,
  ctx,
}: {
  movement: Movement;
  who: string;
  umrn: string;
  ctx: Pick<EdScreenContext, "now" | "dayZero" | "recordEdStep">;
}) {
  const openFor = useSyncExternalStore(
    subscribe,
    () => correctionFor,
    () => undefined,
  );
  const open = openFor === movement.id;
  // Keyed by the not-recorded flag: if another desk adds or takes back the time while the dialog is
  // open, the box starts again from what is now recorded.
  return open ? (
    <CorrectionDialog
      key={movement.edArrivalNotRecorded ? "not-recorded" : "recorded"}
      movement={movement}
      who={who}
      umrn={umrn}
      ctx={ctx}
    />
  ) : null;
}

function CorrectionDialog({
  movement,
  who,
  umrn,
  ctx,
}: {
  movement: Movement;
  who: string;
  umrn: string;
  ctx: Pick<EdScreenContext, "now" | "dayZero" | "recordEdStep">;
}) {
  const { now, dayZero, recordEdStep } = ctx;
  const role = useRecordedDeskRole("ed");
  // Starts from the time now recorded, so Save with nothing changed changes nothing. With no arrival
  // recorded (item 2c) the box starts empty: the raise time is not an arrival.
  const notRecorded = movement.edArrivalNotRecorded === true;
  const [answer, setAnswer] = useState<EdArrivalAnswer>(() =>
    edArrivalAnswerFrom(notRecorded ? undefined : movement.openedAt, now, dayZero),
  );
  const block = edArrivalCorrectionBlock(answer, movement, now, dayZero);
  const close = () => setCorrectionFor(undefined);
  const save = () => {
    const reading = readEdArrival(answer.edArrivalTime, answer.edArrivalDate, now, dayZero);
    close();
    if (reading.kind !== "ok" || (!notRecorded && reading.arrivedAt === movement.openedAt)) return;
    recordEdStep({
      type: "RECORD_ED_ARRIVAL_TIME",
      role,
      now,
      movementId: movement.id,
      arrivedAt: reading.arrivedAt,
    });
  };
  return (
    <Dialog
      open
      onClose={close}
      title={edArrivalActionLabel(movement)}
      description={`Check: ${who} · ${umrn}. The ED wait counts from this time.`}
      size="sm"
      data-testid={`ward-ed-change-arrival-dialog-${movement.id}`}
      secondary={[{ label: "Cancel", onAction: close }]}
      primary={{
        label: "Save",
        onAction: save,
        disabledReason: block,
        testId: `ward-ed-change-arrival-save-${movement.id}`,
      }}
    >
      <EdArrivalTimeField
        answer={answer}
        now={now}
        dayZero={dayZero}
        missing={answer.edArrivalTime.trim() === ""}
        onChange={(next) => setAnswer((current) => ({ ...current, ...next }))}
      />
    </Dialog>
  );
}
