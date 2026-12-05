"use client";

import { useEffect, useRef } from "react";

/**
 * "Preview" for a file that is still in this browser's memory: opens it in a new tab, where the
 * browser shows a PDF or picture itself. Nothing is uploaded. The temporary address is dropped once
 * the tab has had time to load it, and when this button goes away.
 */
export function FilePreviewButton({
  getBlob,
  className,
  label = "Preview",
}: {
  getBlob: () => Blob | null;
  className?: string;
  label?: string;
}) {
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const held = urls.current;
    return () => {
      for (const url of held) URL.revokeObjectURL(url);
    };
  }, []);
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const blob = getBlob();
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        window.open(url, "_blank", "noopener");
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }}
    >
      {label}
    </button>
  );
}

/** A blob from base64 text, as the referral charts keep their bytes in this session. */
export function blobFromBase64(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: mimeType });
}
