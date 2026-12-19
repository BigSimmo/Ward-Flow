"use client";

import { StateLine } from "@/components/wf";
import { useWardSharedSave } from "./shell/ward-shared-save-context";
import { COULD_NOT_SAVE, COULD_NOT_SAVE_CHECK } from "./ward-save-failure";

/**
 * Item 53 (18 Dec 2026): one "Could not save" line for every sheet's failed save. Retry shows only
 * while the shared save still holds this very command, because Retry sends that same command again
 * and the server keeps one receipt per command, so it cannot be saved twice. Anywhere else (a
 * refusal, a save that never went, the device-only mode) the line says to check the record first.
 * The save's own reason, what happened and what to do, stays underneath.
 */
export function SaveFailedLine({ save }: { save: { error?: string; retryable?: boolean } }) {
  const shared = useWardSharedSave();
  if (!save.error) return null;
  const retry = save.retryable && shared?.unconfirmedSave ? shared.retry : undefined;
  return (
    <StateLine
      kind="error"
      compact
      data-testid="save-failed-line"
      title={retry ? COULD_NOT_SAVE : COULD_NOT_SAVE_CHECK}
      reason={save.error}
      {...(retry ? { action: { label: "Retry", onAction: retry } } : {})}
    />
  );
}
