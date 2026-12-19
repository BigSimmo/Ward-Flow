"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WardFlowContextValue } from "../ward-flow-provider";
import type { Instant } from "../ward-clock";
import type { WardCommandOutcome } from "../ward-shared-client";
import { confirmedWardCommand } from "../ward-command-completion";
import { wardCommandFailure, WARD_STILL_SAVING } from "../ward/use-ward-command-completion";
import type { ClinicalFollowUp } from "../ward-clinical-follow-up";

type Source = "modal" | "quick";
type ContactRecord = { role: "community"; at: Instant; teamId: string; followUp?: ClinicalFollowUp };
type Attempt = {
  record: ContactRecord;
  source: Source;
  generation: number;
  outcome?: WardCommandOutcome;
};

type Options = Pick<WardFlowContextValue, "dispatch" | "shared"> & {
  now: Instant;
  teamId: string;
  generation: number;
  onAccepted: (source: Source) => void;
  /**
   * A message for the quick "Log team contact" button, which has no line of its own to show it.
   * `warning` is true when the save did not go through or is not confirmed (CT-09: it must stay).
   */
  onQuickMessage: (message: string, warning: boolean) => void;
};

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
  // Every message but "Saving contact…" reports a save that did not go through or is not confirmed.
  const say = useCallback((started: Attempt, message: string | undefined, warning = true) => {
    setMessage(message);
    if (message && started.source === "quick") latest.current.onQuickMessage(message, warning);
  }, []);
  const accept = useCallback(
    (started: Attempt) => {
      if (!current(started)) return;
      setRecorded({ record: started.record, generation: started.generation });
      release();
      setMessage(undefined);
      latest.current.onAccepted(started.source);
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
      say(attempt, wardCommandFailure(attempt.outcome));
    }
  }, [attempt, generation, teamId, shared?.enabled, shared?.status, release, say]);

  const finish = useCallback(
    function finishAttempt(started: Attempt, outcome: WardCommandOutcome): void {
      if (!current(started)) return;
      if ((started.outcome?.isCurrent && !started.outcome.isCurrent()) || (outcome.isCurrent && !outcome.isCurrent())) {
        release();
        say(started, "The workspace changed. Review this team before recording contact.");
        return;
      }
      if (outcome.status === "accepted") {
        accept(started);
        return;
      }
      say(started, wardCommandFailure(outcome));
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
              say(failed, "Save is not confirmed. Use Retry before recording another contact.");
            },
          );
        }
      } else release();
    },
    [current, release, say, accept],
  );

  /** Item 120: `followUp` is saved on the same record as the contact, or not at all. */
  function saveContact(source: Source, followUp?: ClinicalFollowUp) {
    if (active.current || (shared?.enabled && shared.status !== "ready")) {
      const message =
        active.current?.outcome?.status === "failed"
          ? "Save is not confirmed. Use Retry before recording another contact."
          : WARD_STILL_SAVING;
      setMessage(message);
      // Still saving is not a failure; an unconfirmed save is.
      if (source === "quick") latest.current.onQuickMessage(message, message !== WARD_STILL_SAVING);
      return;
    }
    const started: Attempt = {
      record: { role: "community", at: now, teamId, ...(followUp ? { followUp } : {}) },
      source,
      generation,
    };
    active.current = started; // Synchronous: a second click cannot enqueue another command.
    setAttempt(started);
    say(started, "Saving contact…", false);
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
