"use client";

import { useState } from "react";

import { Button } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  ColleagueEntryLine,
  REPLACE_LABEL,
  useColleagueEntry,
  type RecordedEntry,
} from "@/components/ward-management/ward-colleague-entry";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import type { BedReleaseBlocker } from "@/components/ward-management/ward-change-reasons";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import styles from "./ward-bed-dossier-drawer.module.css";

/**
 * The bed drawer's discharge blocker save (live test, 26 Oct 2026: a bed manager's Save closed the
 * form and sent nothing). It exists only where this desk has a handler, and the form stays open with
 * its choice until the save is accepted, saying why when it is not (audit 24-3 SV-1 to SV-4).
 */
export function useBlockerSave(
  stayKey: string | undefined,
  admissionId: string | undefined,
  onUpdateBlocker: ((admissionId: string, blocker: string | null) => ReturnType<WardCommandDispatch>) | undefined,
  setOpen: (open: boolean) => void,
  recorded: { open: boolean; entry: RecordedEntry | null; now: Instant },
) {
  const save = useWardFormSave(`blocker:${stayKey ?? ""}`);
  // R2-11-2: a tap saves here, so once a colleague has saved a hold-up the tap waits for Replace.
  const colleague = useColleagueEntry(recorded.open ? (stayKey ?? "") : null, recorded.entry);
  const [held, setHeld] = useState<{ blocker: BedReleaseBlocker | null } | null>(null);
  const submit =
    onUpdateBlocker && admissionId
      ? (blocker: BedReleaseBlocker | null, replacing = false) => {
          setHeld({ blocker });
          if (colleague && !replacing) return;
          return save.submit(
            () => onUpdateBlocker(admissionId, blocker),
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
      setHeld(null);
      setOpen(open);
    },
    status:
      save.error || colleague ? (
        <>
          {save.error ? (
            <p className={styles.meta} role="alert" data-testid="ward-blocker-error">
              {save.error}
            </p>
          ) : null}
          <ColleagueEntryLine entry={colleague} now={recorded.now} />
          {colleague && held && submit ? (
            <Button
              variant="sec"
              size="sm"
              disabledReason={save.pending ? "Saving" : undefined}
              onClick={() => submit(held.blocker, true)}
              data-testid="ward-blocker-replace"
            >
              {REPLACE_LABEL} with {held.blocker ?? "no hold-up"}
            </Button>
          ) : null}
        </>
      ) : save.pending ? (
        <p className={styles.meta} role="status">
          Saving…
        </p>
      ) : null,
  };
}

export type BlockerSave = ReturnType<typeof useBlockerSave>;
