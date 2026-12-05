import type { FileCheck } from "./ward-file-check";

/**
 * `checkChosenFile`, loaded when a file is first chosen so the screens that offer an upload do not
 * carry the check up front. If the check cannot load, the person is asked to choose the file again.
 */
export async function checkChosenFile(file: File): Promise<FileCheck> {
  try {
    return await (await import("./ward-file-check")).checkChosenFile(file);
  } catch {
    return { ok: false, message: "This file could not be checked. Choose it again." };
  }
}
