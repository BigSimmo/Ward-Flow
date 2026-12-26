"use client";

import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import type { DelayedDischargeReason, DischargeBarrier } from "@/components/ward-management/ward-admissions";
import type { BedReleaseBlocker } from "@/components/ward-management/ward-change-reasons";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import styles from "./ward-bed-dossier-drawer.module.css";

/** The long-stay reason (and clinically ready reason) the same pick changes, sent in the one save. */
type AlsoBarrier = { barrier: DischargeBarrier | null; readyReason?: DelayedDischargeReason };
export type UpdateBlocker = (
  admissionId: string,
  blocker: BedReleaseBlocker | null,
  also?: AlsoBarrier,
) => ReturnType<WardCommandDispatch>;
export type SetBarrier = (
  admissionId: string,
  barrier: DischargeBarrier | null,
  readyReason?: DelayedDischargeReason,
) => void;

/**
 * The bed drawer's discharge blocker save (live test, 26 Oct 2026: a bed manager's Save closed the
 * form and sent nothing). It exists only where this desk has a handler, and the form stays open with
 * its choice until the save is accepted, saying why when it is not (audit 24-3 SV-1 to SV-4).
 */
export function useBlockerSave(
  stayKey: string | undefined,
  admissionId: string | undefined,
  onUpdateBlocker: UpdateBlocker | undefined,
  setOpen: (open: boolean) => void,
) {
  const save = useWardFormSave(`blocker:${stayKey ?? ""}`);
  const submit =
    onUpdateBlocker && admissionId
      ? (blocker: BedReleaseBlocker | null, also?: AlsoBarrier) => {
          return save.submit(
            () => (also ? onUpdateBlocker(admissionId, blocker, also) : onUpdateBlocker(admissionId, blocker)),
            () => {
              // CARE-7 (D-410): the ward screen shows the one confirmation, with its Undo (D-421).
              setOpen(false);
            },
          );
        }
      : undefined;
  return {
    submit,
    pending: save.pending,
    setOpen: (open: boolean) => {
      if (open) save.forget();
      setOpen(open);
    },
    status: save.error ? (
      <p className={styles.meta} role="alert" data-testid="ward-blocker-error">
        {save.error}
      </p>
    ) : save.pending ? (
      <p className={styles.meta} role="status">
        Saving…
      </p>
    ) : null,
  };
}

export type BlockerSave = ReturnType<typeof useBlockerSave>;
