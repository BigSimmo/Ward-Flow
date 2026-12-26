"use client";

import { useEffect, useRef } from "react";
import { useOptionalToast } from "@/components/wf";

/**
 * R2-11-7: drawn in place of an open Accept box whose request a colleague has just answered. It says
 * so once, in the answer view's own words, and clears the box, so nobody thinks their own answer was
 * saved.
 */
export function WardRequestLeftNotice({ onClose }: { onClose: () => void }) {
  const toast = useOptionalToast();
  const said = useRef(false);
  useEffect(() => {
    if (said.current) return;
    said.current = true;
    toast?.push({
      tone: "warning",
      title: "This request was answered or withdrawn.",
      testId: "ward-action-toast",
    });
    onClose();
  }, [toast, onClose]);
  return null;
}
