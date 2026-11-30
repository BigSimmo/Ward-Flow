/**
 * Item 39 (30 Nov 2026 rulings, privacy P5): every print, copy and download leaves the app, so each
 * one is reported here and the shared board logs it on the server with the board revision on
 * screen. Nothing is drawn. The demo device has no reporter, so this does nothing there. The report
 * carries only the kind: never the text, the file or a record.
 */
export type WardExportKind = "print" | "copy" | "download";

type WardExportReporter = (kind: WardExportKind, revision?: number) => void;

let reporter: WardExportReporter | null = null;
let revisionSource: (() => number | null) | null = null;
/**
 * Codex P2 on item 39: the board revision a frozen pack was taken at, held while that pack is on
 * screen, so its print logs the revision on the paper rather than the latest one.
 */
let heldPrintRevision: number | null = null;

/** Report one print, copy or download. Best effort: a reporter that fails never stops the export. */
export function reportWardExport(kind: WardExportKind, revision?: number): void {
  try {
    reporter?.(kind, revision);
  } catch {
    // The export itself has already happened; the log is best effort.
  }
}

/** The board revision on screen now, or null when no shared board is signed in (the demo). */
export function currentWardExportRevision(): number | null {
  try {
    return revisionSource?.() ?? null;
  } catch {
    return null;
  }
}

/**
 * While a frozen pack is on screen, any print logs the revision it was taken at. Returns the undo,
 * which clears only this hold.
 */
export function holdWardPrintRevision(revision: number | null): () => void {
  heldPrintRevision = revision;
  return () => {
    if (heldPrintRevision === revision) heldPrintRevision = null;
  };
}

/**
 * Set the reporter for this tab and listen for every print, whichever button or shortcut started it.
 * `currentRevision` gives the board revision on screen, which a frozen pack captures when taken.
 * Returns the undo, which clears only this reporter.
 */
export function setWardExportReporter(next: WardExportReporter, currentRevision?: () => number | null): () => void {
  reporter = next;
  const source = currentRevision ?? null;
  revisionSource = source;
  const onPrint = () => reportWardExport("print", heldPrintRevision ?? undefined);
  if (typeof window !== "undefined") window.addEventListener("beforeprint", onPrint);
  return () => {
    if (typeof window !== "undefined") window.removeEventListener("beforeprint", onPrint);
    if (reporter === next) reporter = null;
    if (revisionSource === source) revisionSource = null;
  };
}
