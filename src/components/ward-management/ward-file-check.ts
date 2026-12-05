// Checks on a file someone has just chosen, before anything is kept (synthetic prototype only).
// The type is read from the file's first bytes, not from its name, so a renamed file cannot pass as
// a PDF. The name is read here for its extension and never kept (H-0049).
import { uploadedFileTypeOf } from "./ward-uploaded-file";

/** The most a chosen attachment may be: 2 MB, the same limit the referral charts already had. */
export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
export const ATTACHMENT_LIMIT_WORDS = "2 MB";

type SniffedType = "PDF" | "PNG" | "JPEG";

/** What the first bytes say the file is, or undefined when they match none of the three types. */
export function sniffFileType(head: Uint8Array): SniffedType | undefined {
  const starts = (...bytes: number[]) => bytes.every((byte, index) => head[index] === byte);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "PDF"; // %PDF-
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "PNG";
  if (starts(0xff, 0xd8, 0xff)) return "JPEG";
  return undefined;
}

export type FileCheck = { ok: true; fileType: SniffedType; sizeBytes: number } | { ok: false; message: string };

/**
 * Plain-English checks, in the order a person would fix them: empty, too big, then not what its name
 * says. Pass the first bytes (at least 8) and the file's size, name and browser type.
 */
export function checkAttachment(file: { name: string; type: string; size: number }, head: Uint8Array): FileCheck {
  if (!(file.size > 0)) return { ok: false, message: "This file is empty. Choose another file." };
  if (file.size > ATTACHMENT_MAX_BYTES) {
    const megabytes = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      message: `This file is ${megabytes} MB. The limit is ${ATTACHMENT_LIMIT_WORDS}. Choose a smaller file.`,
    };
  }
  const real = sniffFileType(head);
  if (!real) return { ok: false, message: "This file is not a PDF, PNG or JPEG. Choose one of those." };
  const named = uploadedFileTypeOf(file.name, file.type);
  if (named !== real) {
    return {
      ok: false,
      message:
        named === "PDF"
          ? "This file is named as a PDF but is not a real PDF. Choose the PDF again."
          : `This file is a ${real}, but its name or type says ${named === "Other" ? "something else" : named}. Choose it again.`,
    };
  }
  return { ok: true, fileType: real, sizeBytes: file.size };
}

/** Reads the first bytes of a file and checks it. */
export async function checkChosenFile(file: File): Promise<FileCheck> {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  return checkAttachment(file, head);
}
