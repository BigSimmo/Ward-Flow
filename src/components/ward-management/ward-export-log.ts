/**
 * Item 39 (30 Nov 2026 rulings, privacy P5): every print, copy and download leaves the app, so each
 * one is reported here and the shared board logs it on the server with the board revision on
 * screen. Nothing is drawn. The demo device has no reporter, so this does nothing there. The report
 * carries only the kind: never the text, the file or a record.
 */
export type WardExportKind = "print" | "copy" | "download";

let reporter: ((kind: WardExportKind) => void) | null = null;

/** Report one print, copy or download. Best effort: a reporter that fails never stops the export. */
export function reportWardExport(kind: WardExportKind): void {
  try {
    reporter?.(kind);
  } catch {
    // The export itself has already happened; the log is best effort.
  }
}

/**
 * Set the reporter for this tab and listen for every print, whichever button or shortcut started it.
 * Returns the undo, which clears only this reporter.
 */
export function setWardExportReporter(next: (kind: WardExportKind) => void): () => void {
  reporter = next;
  const onPrint = () => reportWardExport("print");
  if (typeof window !== "undefined") window.addEventListener("beforeprint", onPrint);
  return () => {
    if (typeof window !== "undefined") window.removeEventListener("beforeprint", onPrint);
    if (reporter === next) reporter = null;
  };
}
