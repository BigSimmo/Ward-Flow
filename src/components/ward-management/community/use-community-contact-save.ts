"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WardFlowContextValue } from "../ward-flow-provider";
import type { Instant } from "../ward-clock";
import type { WardCommandOutcome } from "../ward-shared-client";
import { confirmedWardCommand } from "../ward-command-completion";
import { wardCommandFailure, WARD_STILL_SAVING } from "../ward/use-ward-command-completion";
import { CLINICAL_FOLLOW_UP_WORDS, type ClinicalFollowUp } from "../ward-clinical-follow-up";

type ContactRecord = { role: "community"; at: Instant; teamId: string; followUp?: ClinicalFollowUp };
type Attempt = {
  record: ContactRecord;
  generation: number;
  outcome?: WardCommandOutcome;
};

type Options = Pick<WardFlowContextValue, "dispatch" | "shared"> & {
  now: Instant;
  teamId: string;
  generation: number;
  onAccepted: (followUp: ClinicalFollowUp | undefined) => void;
};

/**
 * What was saved, and for whom (FE-17, clinical sitting 26 Dec 2026, Q25). The person is named only
 * when the sheet was opened from their row.
 */
export function contactSavedLine(followUp: ClinicalFollowUp | undefined, person: string | undefined): string {
  if (followUp && person) return `Saved for ${person}: ${CLINICAL_FOLLOW_UP_WORDS[followUp.result]}.`;
  if (person) return `Team contact saved. No result was picked, so ${person} still needs follow-up.`;
  return "Team contact logged. This does not record patient or referral contact.";
}

/** A contact is recorded only by this command's answer, including its original-ID Retry. */
export function useCommunityContactSave(options: Options) {
  const { dispatch, now, teamId, generation, shared } = options;
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  }, [options]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const active = useRef<Attempt | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [recorded, setRecorded] = useState<{ record: ContactRecord; generation: number } | null>(null);
  const [contactSaveMessage, setMessage] = useState<string>();

  const current = useCallback((started: Attempt) => {
    return (
      mounted.current &&
      active.current === started &&
      latest.current.teamId === started.record.teamId &&
      latest.current.generation === started.generation
    );
  }, []);
  const release = useCallback(() => {
    active.current = null;
    setAttempt(null);
  }, []);
  const accept = useCallback(
    (started: Attempt) => {
      if (!current(started)) return;
      setRecorded({ record: started.record, generation: started.generation });
      release();
      setMessage(undefined);
      latest.current.onAccepted(started.record.followUp);
    },
    [current, release],
  );

  useEffect(() => {
    if (!attempt) return;
    if (
      attempt.generation !== generation ||
      attempt.record.teamId !== teamId ||
      (attempt.outcome?.isCurrent && !attempt.outcome.isCurrent()) ||
      (shared?.enabled && !["ready", "saving", "unavailable"].includes(shared.status))
    ) {
      release();
      setMessage("The workspace changed. Review this team before recording contact.");
      return;
    }
    // Older adapters have no confirmation channel. A recovered board permits review and a
    // fresh manual action, but cannot itself prove that this contact was recorded.
    if (attempt.outcome?.status === "failed" && !attempt.outcome.confirmation && shared?.status === "ready") {
      release();
      setMessage(wardCommandFailure(attempt.outcome));
    }
  }, [attempt, generation, teamId, shared?.enabled, shared?.status, release]);

  const finish = useCallback(
    function finishAttempt(started: Attempt, outcome: WardCommandOutcome): void {
      if (!current(started)) return;
      if ((started.outcome?.isCurrent && !started.outcome.isCurrent()) || (outcome.isCurrent && !outcome.isCurrent())) {
        release();
        setMessage("The workspace changed. Review this team before recording contact.");
        return;
      }
      if (outcome.status === "accepted") {
        accept(started);
        return;
      }
      setMessage(wardCommandFailure(outcome));
      if (outcome.status === "failed" && outcome.commandId && latest.current.shared?.enabled) {
        const failed = { ...started, outcome };
        active.current = failed;
        setAttempt(failed);
        if (outcome.confirmation) {
          void outcome.confirmation.then(
            (terminal) => {
              if (terminal.status === "failed") return; // Still uncertain; never convert it to success.
              finishAttempt(failed, terminal);
            },
            () => {
              if (!current(failed)) return;
              setMessage("Save is not confirmed. Use Retry before recording another contact.");
            },
          );
        }
      } else release();
    },
    [current, release, accept],
  );

  /** Item 120: `followUp` is saved on the same record as the contact, or not at all. */
  function saveContact(followUp?: ClinicalFollowUp) {
    if (active.current || (shared?.enabled && shared.status !== "ready")) {
      // The dialog stays open with this line until the save goes through (CT-09).
      setMessage(
        active.current?.outcome?.status === "failed"
          ? "Save is not confirmed. Use Retry before recording another contact."
          : WARD_STILL_SAVING,
      );
      return;
    }
    const started: Attempt = {
      record: { role: "community", at: now, teamId, ...(followUp ? { followUp } : {}) },
      generation,
    };
    active.current = started; // Synchronous: a second click cannot enqueue another command.
    setAttempt(started);
    setMessage("Saving contact…");
    const failed = () => finish(started, { commandId: "", status: "failed" });
    try {
      const completion = confirmedWardCommand(
        dispatch({
          type: "RECORD_CLINICAL_CONTACT",
          role: "community",
          now,
          teamId,
          ...(followUp ? { followUp } : {}),
        }),
      );
      if ("then" in completion) void completion.then((outcome) => finish(started, outcome), failed);
      else finish(started, completion);
    } catch {
      failed();
    }
  }

  return {
    contactRecord: recorded?.generation === generation && recorded.record.teamId === teamId ? recorded.record : null,
    contactSaveMessage,
    contactSaveDisabled: attempt !== null || (shared?.enabled === true && shared.status !== "ready"),
    saveContact,
  };
}
