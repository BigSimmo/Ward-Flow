import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_MAX_BYTES,
  checkAttachment,
  sniffFileType,
} from "../src/components/ward-management/ward-file-check";

const pdfHead = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const pngHead = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpegHead = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const textHead = new TextEncoder().encode("not a pdf");

describe("sniffFileType", () => {
  it("reads PDF, PNG and JPEG from the first bytes", () => {
    expect(sniffFileType(pdfHead)).toBe("PDF");
    expect(sniffFileType(pngHead)).toBe("PNG");
    expect(sniffFileType(jpegHead)).toBe("JPEG");
    expect(sniffFileType(textHead)).toBeUndefined();
  });
});

describe("checkAttachment", () => {
  const pdf = { name: "plan.pdf", type: "application/pdf", size: 4096 };
  it("accepts a real PDF", () => {
    expect(checkAttachment(pdf, pdfHead)).toEqual({ ok: true, fileType: "PDF", sizeBytes: 4096 });
  });
  it("refuses a renamed file that is not a PDF", () => {
    const result = checkAttachment(pdf, textHead);
    expect(result.ok).toBe(false);
  });
  it("refuses a PNG named as a PDF, saying so plainly", () => {
    const result = checkAttachment(pdf, pngHead);
    expect(result).toMatchObject({ ok: false });
    expect(result.ok === false && result.message).toMatch(/not a real PDF/);
  });
  it("refuses an empty file and a file over the limit with the size in plain words", () => {
    expect(checkAttachment({ ...pdf, size: 0 }, pdfHead)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/empty/),
    });
    const big = checkAttachment({ ...pdf, size: ATTACHMENT_MAX_BYTES + 1 }, pdfHead);
    expect(big).toMatchObject({ ok: false, message: expect.stringMatching(/limit is 2 MB/) });
  });
  it("accepts a file exactly at the limit", () => {
    expect(checkAttachment({ ...pdf, size: ATTACHMENT_MAX_BYTES }, pdfHead).ok).toBe(true);
  });
});
