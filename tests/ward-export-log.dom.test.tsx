import { afterEach, describe, expect, it, vi } from "vitest";

import { copyTextToClipboard } from "@/components/ward-management/ward-clipboard";
import { downloadBlob } from "@/components/ward-management/ward-download";
import {
  currentWardExportRevision,
  holdWardPrintRevision,
  reportWardExport,
  setWardExportReporter,
  type WardExportKind,
} from "@/components/ward-management/ward-export-log";

// Item 39 (30 Nov 2026 rulings): every print, copy and download is reported, and nothing is drawn.
describe("the print, copy and download log", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reports a copy, a download and any print while a board is signed in, and nothing after", async () => {
    const kinds: WardExportKind[] = [];
    const stop = setWardExportReporter((kind) => kinds.push(kind));
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => undefined) } });
    await copyTextToClipboard("Synthetic copy");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:synthetic");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    downloadBlob(new Blob(["a"]), "synthetic.csv");
    window.dispatchEvent(new Event("beforeprint"));
    expect(kinds).toEqual(["copy", "download", "print"]);
    stop();
    window.dispatchEvent(new Event("beforeprint"));
    await copyTextToClipboard("Synthetic copy");
    expect(kinds).toHaveLength(3);
  });

  it("does not report a copy that failed", async () => {
    const kinds: WardExportKind[] = [];
    const stop = setWardExportReporter((kind) => kinds.push(kind));
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => false });
    await expect(copyTextToClipboard("Synthetic copy")).rejects.toThrow();
    expect(kinds).toEqual([]);
    stop();
  });

  it("a reporter that throws never stops the export, and a later reporter is not cleared by an older undo", () => {
    const stopOld = setWardExportReporter(() => {
      throw new Error("offline");
    });
    expect(() => reportWardExport("copy")).not.toThrow();
    const kinds: WardExportKind[] = [];
    const stopNew = setWardExportReporter((kind) => kinds.push(kind));
    stopOld();
    reportWardExport("download");
    expect(kinds).toEqual(["download"]);
    stopNew();
  });

  it("Codex P2: a print while a frozen pack is held logs the pack's revision, and the latest otherwise", () => {
    const seen: [WardExportKind, number | undefined][] = [];
    let latest = 42;
    const stop = setWardExportReporter(
      (kind, revision) => seen.push([kind, revision]),
      () => latest,
    );
    expect(currentWardExportRevision()).toBe(42);
    const release = holdWardPrintRevision(40);
    latest = 45;
    window.dispatchEvent(new Event("beforeprint"));
    release();
    window.dispatchEvent(new Event("beforeprint"));
    expect(seen).toEqual([
      ["print", 40],
      ["print", undefined],
    ]);
    stop();
    expect(currentWardExportRevision()).toBeNull();
  });
});
