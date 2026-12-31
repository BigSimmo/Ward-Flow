"use client";

import { useCallback, useEffect, useRef } from "react";

import { useOptionalToast } from "@/components/wf";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client-types";

/**
 * R2-11-7: the Movement page's accept boxes go when a colleague answers or withdraws the request
 * first. This says so once, in the words the ward's own Accept box uses. A step sent from this panel
 * (Undo included) stays quiet, because it says its own outcome; one that was refused does not count.
 *
 * `openBoxes` is the ids of the wards this desk can answer for now, joined with "|".
 */
export function useAnsweredElsewhere(
  openBoxes: string,
  send: WardCommandDispatch,
  rejections: WardFlowState["rejections"],
): WardCommandDispatch {
  const toast = useOptionalToast();
  const before = useRef(openBoxes);
  const sentAt = useRef<number | null>(null);
  useEffect(() => {
    if (before.current === openBoxes) return;
    const now = openBoxes.split("|");
    const gone = before.current.split("|").some((id) => id !== "" && !now.includes(id));
    const ownStep = sentAt.current !== null && rejections.length <= sentAt.current;
    before.current = openBoxes;
    sentAt.current = null;
    if (!gone || ownStep) return;
    toast?.push({
      tone: "warning",
      title: "This request was answered or withdrawn.",
      testId: "ward-action-toast",
    });
  }, [openBoxes, rejections, toast]);
  const count = rejections.length;
  return useCallback(
    (event) => {
      sentAt.current = count;
      return send(event);
    },
    [send, count],
  );
}
