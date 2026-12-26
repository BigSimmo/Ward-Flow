import { COMMAND_RECOVERY_KEY } from "./ward-command-recovery-words";

/**
 * D-769 (Josh, 26 Dec 2026): when a session ends, the sign-in screen says how many waiting saves were
 * lost. A number only: no record, patient or action is named. A change already sent may have reached
 * the server, so it is never counted as "not saved"; it is said on its own.
 */
export type UnsavedChanges = {
  /** Changes certainly not saved. */
  count: number;
  /** A change was sent and its answer never came back. */
  unsure: boolean;
};
export const NOTHING_UNSAVED: UnsavedChanges = { count: 0, unsure: false };

/** What the tab's reload journal (command ids and phases only) still holds, less the ids in `except`. */
export function unsavedInJournal(raw: string | null, except: ReadonlySet<string> = new Set()): UnsavedChanges {
  try {
    const entries: unknown = raw ? JSON.parse(raw)?.entries : null;
    if (!Array.isArray(entries)) return NOTHING_UNSAVED;
    const left = entries.filter((entry) => !except.has(entry?.commandId));
    return {
      count: left.filter((entry) => entry?.phase === "queued").length,
      unsure: left.some((entry) => entry?.phase === "sent"),
    };
  } catch {
    return NOTHING_UNSAVED;
  }
}

/** What this page holds, plus what only the journal still knows after a reload (a discarded tab, say). */
export function unsavedOnPage(
  sending: string | undefined,
  unsure: boolean,
  queue: readonly { readonly commandId: string }[],
  storage: Pick<Storage, "getItem"> | null | undefined,
): UnsavedChanges {
  let journal = NOTHING_UNSAVED;
  const queued = queue.map((command) => command.commandId);
  try {
    const live = new Set(sending ? [sending, ...queued] : queued);
    journal = unsavedInJournal(storage?.getItem(COMMAND_RECOVERY_KEY) ?? null, live);
  } catch {
    // Storage refused: count what this page holds.
  }
  return { count: queued.length + (sending && !unsure ? 1 : 0) + journal.count, unsure: unsure || journal.unsure };
}

/** The sentences to add after why the session ended; null when nothing was lost. */
export function unsavedNotice({ count, unsure }: UnsavedChanges): string | null {
  if (count === 0 && !unsure) return null;
  const sent = "A change already sent may still have been saved.";
  if (count === 0) return `${sent} Check the board after you sign in.`;
  const lost = count === 1 ? "1 change was" : `${count} changes were`;
  return `${lost} not saved. Check the board after you sign in.${unsure ? ` ${sent}` : ""}`;
}

/** `reason` with what was lost after it. */
export function withUnsaved(reason: string | null | undefined, unsaved: UnsavedChanges): string | null {
  return [reason, unsavedNotice(unsaved)].filter(Boolean).join(" ") || null;
}
