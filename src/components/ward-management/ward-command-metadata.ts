import type { Instant } from "./ward-clock";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { UndoRecord, UndoStepType } from "./ward-undo";

/** The Undo events a command's own record can be taken back by, as its toast names them. */
export type CommandUndoType = UndoStepType | "UNDO_REFERRAL_DECISION" | "UNDO_PLACE_IN_BED";

/** The stage written by this command, with the clock used by the engine that saved it. */
export type RecordedBedPull = { movementId: string; unitId: string; stageIndex: number; at: Instant };

/** Only identities from this command's own save, never the private Undo snapshots. */
export type WardCommandMetadata = {
  undoStep?: { undoType: CommandUndoType; subjectId: string; seq: number };
  bedPull?: RecordedBedPull;
};

/** The Undo identity of a record, or undefined for one without a sequence number (older saves). */
function undoIdentity(record: UndoRecord): WardCommandMetadata["undoStep"] {
  if (record.seq === undefined) return undefined;
  if (record.kind === "step") return { undoType: record.undoType, subjectId: record.subjectId, seq: record.seq };
  // H-0246: a ward's Move bed and referral decision toasts send this too, so an older toast's Undo
  // is refused once a newer move or decision replaced its record, on a shared board as well.
  if (record.kind === "referral-decision")
    return { undoType: "UNDO_REFERRAL_DECISION", subjectId: record.referralId, seq: record.seq };
  if (record.kind === "bed-placement")
    return { undoType: "UNDO_PLACE_IN_BED", subjectId: record.admissionId, seq: record.seq };
  return undefined;
}

function recordedBedPull(
  before: WardFlowState,
  next: WardFlowState,
  event?: WardFlowEvent,
): RecordedBedPull | undefined {
  // Early local actions finish from the reducer transition while the saved board is restored.
  const audit = event === undefined ? next.auditEvents.at(-1) : undefined;
  const restoredPull =
    audit?.outcome === "accepted" &&
    audit.sequence > before.auditSequence &&
    (audit.action === "PULL_PATIENT" || audit.action === "RAISE_REFERRAL");
  const movement =
    event?.type === "PULL_PATIENT"
      ? next.movements.find(({ id }) => id === event.movementId)
      : event?.type === "RAISE_REFERRAL" && event.pullBed && event.referralId !== undefined
        ? next.movements.find(
            ({ id, referralId }) =>
              referralId === event.referralId && !before.movements.some((prior) => prior.id === id),
          )
        : restoredPull
          ? next.movements.find(
              (candidate) =>
                candidate.stage === "pulled" &&
                candidate.stageChanges.length >
                  (before.movements.find(({ id }) => id === candidate.id)?.stageChanges.length ?? 0),
            )
          : undefined;
  if (movement?.stage !== "pulled" || movement.acceptedUnitId === undefined) return;
  const stageIndex = movement.stageChanges.length - 1;
  const last = movement.stageChanges[stageIndex];
  const prior = before.movements.find(({ id }) => id === movement.id);
  if (last?.to !== "pulled" || stageIndex < (prior?.stageChanges.length ?? 0)) return;
  return { movementId: movement.id, unitId: movement.acceptedUnitId, stageIndex, at: last.at };
}

export function commandMetadata(
  before: WardFlowState,
  next: WardFlowState,
  event?: WardFlowEvent,
): WardCommandMetadata {
  const bedPull = recordedBedPull(before, next, event);
  const metadata: WardCommandMetadata = bedPull ? { bedPull } : {};
  const priorSeqs = new Set((before.undoRecords ?? []).map((record) => record.seq).filter((seq) => seq !== undefined));
  for (const record of next.undoRecords ?? []) {
    if (record.seq === undefined || priorSeqs.has(record.seq)) continue;
    const undoStep = undoIdentity(record);
    if (undoStep) return { ...metadata, undoStep };
  }
  return metadata;
}
