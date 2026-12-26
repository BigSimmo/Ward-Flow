"use client";

import { useOptionalToast } from "@/components/wf";
import { useWardClock } from "@/components/ward-management/ward-flow-provider";
import { undoWindowUntil } from "@/components/ward-management/ward-undo-until";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import {
  midlandClearCount,
  onNextMidlandClear,
  recordMidlandContact,
  todaysMidlandContacts,
  undoMidlandDecision,
  useMidlandDecisions,
} from "./midland-decisions";
import { useMidlandBoardMoment } from "./use-midland-board-moment";
import { MIDLAND_SAMPLE_PEOPLE } from "./midland-demo";
import { useMidlandDischarged } from "./use-midland-demo";

/** The person on the home page's 7-day follow-up row. */
export const FOLLOW_UP_ROW_UMRN = "UM200288";

/**
 * The home page's 7-day follow-up row, the same on a computer and a phone (clinical sitting 26 Dec
 * 2026, Q25: the phone saved the contact for the team, so the person stayed due). D-278 and D-451
 * keep it one tap that records at once; D-421's standard Undo toast follows it. A result recorded in
 * the Record contact sheet ("Seen", "Spoke by phone" or "Rebooked") also clears the row.
 */
export function useRecordFollowUpContact() {
  const decisions = useMidlandDecisions();
  const boardMoment = useMidlandBoardMoment();
  const contact = todaysMidlandContacts(decisions, boardMoment).find((c) => c.about === "a");
  const strip = useMidlandDischarged().find((d) => d.u === FOLLOW_UP_ROW_UMRN);
  const result = strip?.followUp && strip.followUp !== "dna" ? { label: strip.label, detail: strip.detail } : undefined;
  const toast = useOptionalToast();
  const clock = useWardClock(Number.NaN);
  const record = () => {
    const id = recordMidlandContact("a", boardMoment);
    const offeredAt = midlandClearCount();
    const pushed = toast?.push({
      tone: "success",
      title: "Contact recorded",
      body: `For ${MIDLAND_SAMPLE_PEOPLE.thornbury}`,
      undo: {
        ...(Number.isFinite(clock) ? { until: undoWindowUntil(clock) } : {}),
        durationMs: UNDO_WINDOW_TOAST_MS,
        onUndo: () => {
          // Nothing to take back once Reset demo has cleared the record since it was offered.
          if (midlandClearCount() === offeredAt) undoMidlandDecision(id);
        },
      },
    });
    if (pushed && toast) onNextMidlandClear(() => toast.dismiss(pushed));
  };
  return { contact, result, cleared: contact !== undefined || result !== undefined, record };
}
