"use client";

// Wave 4 (D-191), ruling 11 and approved build answer (d), review F-2: on the Ward page, Confirm
// arrival on a row with no pulled bed first opens a pull step that asks which ready bed. Only this
// ward's beds that are ready and fit are offered; a closed bed never is. The step sends the existing
// PULL_PATIENT, records the chosen bed with the existing PLACE_IN_BED, then opens the arrival. A
// refused pull opens nothing. Ruling 3: a bed pulled from a row keeps "Undo pull · until HH:MM" on
// that row for the Undo window; Undo is the existing RELEASE_PULL as "pull made in error", fenced
// to that exact pull (`expectedPull`). No engine or event change.
// D-188 (tightened 13 Nov), review P4-2: with no observation level on the record, both Ward pulls
// (a row's Pull the bed and this step) ask for one first and record it with the existing
// RECORD_OBSERVATION_LEVEL before PULL_PATIENT; a recorded level pulls exactly as before.
// Review P4-3: a bed already held for this person is offered first, chosen, "Held for them".

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

import { useOptionalToast } from "@/components/wf";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { calendarDateOf, type Instant } from "@/components/ward-management/ward-clock";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { observationEditingToken } from "@/components/ward-management/ward-flow-observation-events";
import type { Movement } from "@/components/ward-management/ward-model";
import { pullAsksLegalForm } from "@/components/ward-management/pull-bed-facts";
import { observationIsRecorded, type Observation } from "@/components/ward-management/ward-observation";
import { UNDO_WINDOW_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import type { BoardBed } from "./ward-bed-board-logic";
import type { ComingRowUndo } from "./ward-coming-and-going";
import { riskFlagsWords } from "@/components/ward-management/referral-risk-flags";
import { recordedRiskWords } from "@/components/ward-management/ward-recorded-facts";
import type { PullStepChoice } from "./ward-pull-bed-choice-sheet";
import { useWardCommandCompletion, wardCommandFailure } from "./use-ward-command-completion";

// The step opens only from a row's Confirm arrival (or its Pull the bed with no level recorded), so it
// loads then (phone size limit, 13 Nov 2026).
const PullBedChoiceSheet = dynamic(
  withLoadRetry(() => import("./ward-pull-bed-choice-sheet").then((m) => m.PullBedChoiceSheet)),
  { ssr: false },
);

/** A pull sent from a Ward row. Its kept Undo and its arrival are read from the record, never guessed. */
type SentPull = {
  /** The movement's stage changes when the pull was sent: the pull made here is the first after these. */
  stageCount: number;
  /** The bed chosen in the pull step; the arrival opens once the pull is recorded. */
  arriveBed?: number;
  /** REG-29: pulled from the Bed board, so the bed is recorded and no arrival opens. */
  noArrival?: true;
};

const pad = (bed: number) => String(bed).padStart(2, "0");

/**
 * The pull made here: the first `to: "pulled"` stage change after `since`, while it is still the
 * movement's latest step. Undefined before it is recorded, after a refusal, and once released or
 * replaced, so an Undo never releases a different pull.
 */
export function pullMadeHere(
  movement: Movement | undefined,
  since: number,
): { stageIndex: number; at: Instant } | undefined {
  if (!movement || movement.closure || movement.stage !== "pulled") return undefined;
  const index = movement.stageChanges.findIndex((change, at) => at >= since && change.to === "pulled");
  const change = movement.stageChanges[index];
  return change && index === movement.stageChanges.length - 1 ? { stageIndex: index, at: change.at } : undefined;
}

/** The open pull step: whose, and whether it asks for the bed (Confirm arrival) or only the level. */
type PullStepAsk = { movementId: string; askBed: boolean; boardBed?: number };

export type WardPullThenArrive = {
  /** The pull step that is open, if any. */
  asking: PullStepAsk | undefined;
  /** The screen's "Bed pulled for …" toast for this movement, so the row's Undo can close it. */
  rememberPullToast: (movementId: string, toastId: string) => void;
  /** Confirm arrival on a row with no pulled bed: opens the pull step. */
  onPullThenArrive: (movementId: string) => void;
  /** Pull the bed from a row, keeping its inline Undo once the pull is recorded. With no observation
   *  level recorded, the pull step asks for one first (D-188). */
  pullAndKeep: (movementId: string) => void;
  /** REG-29: an accepted person placed on the Bed board: the same pull, into the bed chosen there. */
  pullIntoBed: (movementId: string, bedNumber: number) => void;
  /** The pull step's answer: record the level when asked, pull (into this bed), then open the arrival. */
  choose: (choice: PullStepChoice) => void;
  cancel: () => void;
  /** "Undo pull · until 10:46" for a row pulled here, while that exact pull stands and the window is open. */
  undoPullFor: (movementId: string) => ComingRowUndo | null;
};

/** The ward screen's own steps the pull step runs: its Pull the bed (refusal and override form unchanged). */
type WardScreenSteps = {
  handlePullPatient: (movementId: string, unitId: string, report?: (recorded?: boolean) => void) => void;
  openArrival: (movementId: string) => void;
};

/** Called before the ward screen's not-found return, with that screen's own pull and arrival steps. */
export function useWardPullThenArrive(unitId: string, raise: WardRaise, screen: WardScreenSteps): WardPullThenArrive {
  const { movements, admissions, resolvePatientIdentity, dayZero } = useWardFlowSelect(
    "movements",
    "admissions",
    "resolvePatientIdentity",
    "dayZero",
  );
  const now = useWardFlowClock();
  const [asking, setAsking] = useState<PullStepAsk | undefined>();
  const [sent, setSent] = useState<Readonly<Record<string, SentPull>>>({});
  const complete = useWardCommandCompletion();
  const toast = useOptionalToast();
  // The pull's own toast, by movement: once the row's Undo has released the pull, that toast's Undo
  // has nothing left to undo, so it goes rather than still saying the bed is pulled.
  const pullToasts = useRef(new Map<string, string>());
  const latest = useRef({ admissions, screen, raise });
  useEffect(() => {
    latest.current = { admissions, screen, raise };
  });
  // Arrivals already opened for a pull made here, so each opens once.
  const arrived = useRef(new Set<string>());
  // Review FA-2: after Undo pull the row's Undo button is gone, so focus would drop to the page. Once
  // the row shows Pull the bed again, focus moves there; if the row has left the list, to the
  // Arrivals heading.
  const focusAfterUndo = useRef<string | undefined>(undefined);
  useEffect(() => {
    const movementId = focusAfterUndo.current;
    if (movementId === undefined || typeof document === "undefined") return;
    const row = document.querySelector(`[data-testid="ward-coming-row-${CSS.escape(movementId)}"]`);
    const pull = row?.querySelector<HTMLElement>("[data-placement-action]");
    if (row && !pull) return; // The row has not redrawn yet; try after the next render.
    focusAfterUndo.current = undefined;
    (pull ?? document.getElementById("ward-coming-arrivals"))?.focus();
  });

  const forget = (movementId: string) =>
    setSent((current) => {
      const rest = { ...current };
      delete rest[movementId];
      return rest;
    });

  function send(movementId: string, arriveBed?: number, noArrival?: boolean) {
    const movement = movements.find((candidate) => candidate.id === movementId);
    if (!movement) return;
    const stageCount = movement.stageChanges.length;
    setSent((current) => ({
      ...current,
      [movementId]: {
        stageCount,
        ...(arriveBed === undefined ? {} : { arriveBed }),
        ...(noArrival ? { noArrival } : {}),
      },
    }));
    screen.handlePullPatient(movementId, unitId, (recorded) => {
      if (recorded === false) forget(movementId);
    });
  }

  /** D-188: the chosen observation level is recorded on the movement first; a refusal pulls nothing. */
  function recordLevelThenSend(movementId: string, observation: Observation, arriveBed?: number, noArrival?: boolean) {
    const movement = movements.find((candidate) => candidate.id === movementId);
    if (!movement) return;
    complete(
      `pull-observation:${movementId}`,
      () =>
        raise("RECORD_OBSERVATION_LEVEL", {
          target: { kind: "movement", movementId, actingUnitId: unitId },
          observation,
          expected: observationEditingToken(
            "movement",
            movement.id,
            movement.observation,
            movement.observationChanges?.length ?? 0,
          ),
        }),
      (outcome) => {
        const failure = wardCommandFailure(outcome);
        if (failure) {
          toast?.push({ tone: "warning", title: "The bed is not pulled.", body: failure });
          return;
        }
        send(movementId, arriveBed, noArrival);
      },
    );
  }

  // Once the record shows a pull sent from the pull step: record the chosen bed, then open the arrival.
  useEffect(() => {
    for (const [movementId, entry] of Object.entries(sent)) {
      if (entry.arriveBed === undefined) continue;
      const movement = movements.find((candidate) => candidate.id === movementId);
      const pulled = pullMadeHere(movement, entry.stageCount);
      const key = `${movementId}:${entry.stageCount}`;
      if (!pulled || arrived.current.has(key)) continue;
      arrived.current.add(key);
      const bed = entry.arriveBed;
      const { admissions: stays, screen: steps, raise: place } = latest.current;
      const openArrival = () => {
        if (!entry.noArrival) steps.openArrival(movementId);
      };
      const admission = stays.find((stay) => stay.id === movement?.admissionId);
      if (!admission || admission.bedNumber === bed) {
        openArrival();
        continue;
      }
      complete(
        `pull-then-arrive:${movementId}`,
        () => place("PLACE_IN_BED", { admissionId: admission.id, bedNumber: bed, actingUnitId: unitId }),
        (outcome) => {
          const failure = wardCommandFailure(outcome);
          // The bed stays pulled either way; a refused bed number is said, and the arrival still opens.
          if (failure)
            toast?.push({
              tone: "warning",
              title: `The bed is pulled, but Bed ${pad(bed)} is not recorded. Choose the bed on the Bed board.`,
              body: failure,
            });
          openArrival();
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the record or the sent pulls change; the screen's steps are read through `latest`.
  }, [movements, sent]);

  function undoPullFor(movementId: string) {
    const entry = sent[movementId];
    if (!entry) return null;
    const movement = movements.find((candidate) => candidate.id === movementId);
    const pulled = pullMadeHere(movement, entry.stageCount);
    const until = pulled ? pulled.at + UNDO_WINDOW_MINUTES : undefined;
    if (!pulled || until === undefined || now > until) return null;
    return {
      // The kit RowUndo says "Undo pull · until HH:MM" and goes when the window ends on this clock.
      until: calendarDateOf(until, dayZero),
      now: calendarDateOf(now, dayZero).getTime(),
      run: () =>
        complete(
          `pull-undo:${movementId}`,
          () =>
            raise("RELEASE_PULL", {
              movementId,
              actingUnitId: unitId,
              reason: "pull_made_in_error",
              expectedPull: { unitId, stageIndex: pulled.stageIndex },
            }),
          (outcome) => {
            const failure = wardCommandFailure(outcome);
            if (failure) {
              toast?.push({ tone: "warning", title: failure });
              return;
            }
            focusAfterUndo.current = movementId;
            forget(movementId);
            const toastId = pullToasts.current.get(movementId);
            if (toastId !== undefined) {
              pullToasts.current.delete(movementId);
              toast?.dismiss(toastId);
            }
            const who = resolvePatientIdentity(movement).formalName;
            toast?.push({ tone: "success", title: `Bed pull undone for ${who}. The movement stays open.` });
          },
        ),
    };
  }

  function pullOrAsk(movementId: string, boardBed?: number) {
    const movement = movements.find((candidate) => candidate.id === movementId);
    // D-188: a missing observation level is asked first; item 45 (30 Nov 2026 rulings): so is a
    // missing legal form, which stays on the pull and is not recorded.
    if (movement && (!observationIsRecorded(movement.observation) || pullAsksLegalForm(movement)))
      setAsking({ movementId, askBed: false, boardBed });
    else send(movementId, boardBed, boardBed !== undefined);
  }

  return {
    asking,
    onPullThenArrive: (movementId) => setAsking({ movementId, askBed: true }),
    pullAndKeep: (movementId) => pullOrAsk(movementId),
    pullIntoBed: pullOrAsk,
    choose: ({ bedNumber, observation }) => {
      const open = asking;
      setAsking(undefined);
      if (!open) return;
      const bed = bedNumber ?? open.boardBed;
      const noArrival = open.boardBed !== undefined;
      if (observation) recordLevelThenSend(open.movementId, observation, bed, noArrival);
      else send(open.movementId, bed, noArrival);
    },
    cancel: () => setAsking(undefined),
    undoPullFor,
    rememberPullToast: (movementId, toastId) => {
      pullToasts.current.set(movementId, toastId);
    },
  };
}

/** The pull step, open while `step.asking` names a movement on the record. */
export function WardPullBedChoice({
  step,
  unit,
  beds,
  isMixed,
}: {
  step: WardPullThenArrive;
  /** The ward: its name, and its authored specialling staff total (D-332 item 5, information only). */
  unit: { readonly name: string; readonly speciallingCapacity: number };
  beds: readonly BoardBed[];
  isMixed: boolean;
}) {
  const { movements, resolvePatientIdentity, wardReferralInbox } = useWardFlowSelect(
    "movements",
    "resolvePatientIdentity",
    "wardReferralInbox",
  );
  const asking = step.asking;
  const movement = asking ? movements.find((candidate) => candidate.id === asking.movementId) : undefined;
  if (!asking || !movement) return null;
  // Review P4-3: the bed this ward holds for them, read as the pull reads it (the movement's own
  // number, else this ward's accepted referral copy), so the step never moves them out of it.
  const heldBed =
    movement.heldBedNumber ??
    (movement.referralId === undefined || movement.acceptedUnitId === undefined
      ? undefined
      : wardReferralInbox(movement.acceptedUnitId).find(
          (entry) => entry.id === movement.referralId && entry.state === "accepted",
        )?.heldBedNumber);
  // D-332 item 5: the referral's ticked risks in words, for whoever chooses the bed. Read from the
  // ward's own inbox entry, never the full referral list (FD-23).
  const intake =
    movement.referralId === undefined || movement.acceptedUnitId === undefined
      ? undefined
      : wardReferralInbox(movement.acceptedUnitId).find((entry) => entry.id === movement.referralId)?.intake;
  const riskLine =
    intake === undefined
      ? movement.referralId === undefined
        ? undefined
        : // Q2 (26 Dec 2026): a referral this ward cannot read is "Not recorded", never "None ticked".
          `Risks: ${recordedRiskWords(undefined)}`
      : `Risks: ${riskFlagsWords(intake.riskFlags, intake.noKnownRisks)}`;
  return (
    <PullBedChoiceSheet
      riskLine={riskLine}
      speciallingPlaces={unit.speciallingCapacity}
      key={`${movement.id}:${asking.askBed}`}
      movement={movement}
      name={resolvePatientIdentity(movement).formalName}
      unitName={unit.name}
      beds={beds}
      isMixed={isMixed}
      askBed={asking.askBed}
      heldBed={heldBed}
      onChoose={step.choose}
      onCancel={step.cancel}
    />
  );
}
