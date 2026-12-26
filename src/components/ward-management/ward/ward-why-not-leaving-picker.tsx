"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Button, cx } from "@/components/wf";
import {
  DELAYED_DISCHARGE_REASONS,
  type Admission,
  type DischargeBarrier,
} from "@/components/ward-management/ward-admissions";
import {
  whyNotLeavingAnswer,
  whyNotLeavingChoice,
  whyNotLeavingChoicesFor,
  whyNotLeavingDelayReason,
  whyNotLeavingWord,
  whyNotLeavingWrites,
  type WhyNotLeavingStored,
} from "@/components/ward-management/ward-why-not-leaving";
import type { BlockerSave } from "./ward-bed-blocker-editor";
import type { WardBedBoardTools } from "./ward-bed-board-tools";
import styles from "./ward-bed-dossier-drawer.module.css";
import { ChoiceChips, focusChoice } from "./ward-bed-dossier-bits";

/**
 * A2 / CP 23a (Josh, 5 Dec 2026): the one place staff answer "why isn't this person leaving". One
 * list of the approved words (`WHY_NOT_LEAVING`); a tap saves through the handlers that already
 * exist: the long-stay reason (`onSetBarrier`), the stay's hold-up (`blockerSave`), and, when the
 * person is recorded as clinically ready, that record's reason follows the answer. Every other
 * screen shows the answer read-only and links here.
 */
export function WhyNotLeavingPicker({
  open,
  setOpen,
  admissionId,
  admission,
  stored,
  blockerSave,
  onSetBarrier,
  boardTools,
  unitId,
  groupRef,
  onAsking,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  admissionId: string;
  /** The stay as the store holds it; without it only the hold-up can be recorded, as before. */
  admission: Admission | undefined;
  stored: WhyNotLeavingStored;
  blockerSave: BlockerSave;
  onSetBarrier?: (admissionId: string, barrier: DischargeBarrier | null, alsoHoldUp?: boolean) => void;
  boardTools?: WardBedBoardTools;
  unitId: string;
  groupRef: RefObject<HTMLDivElement | null>;
  /** Told when the delay-reason question is up, so the screen can drop lines that contradict it. */
  onAsking?: (asking: boolean) => void;
}) {
  const askId = useId();
  // Josh, 6 Dec 2026: a clinically ready stay is never saved without a delay reason, so a word or
  // Clear that would leave none asks for one instead of keeping the old reason silently. The word
  // first picked is held (saved with the delay reason when its field is separate); Back drops it.
  const [ask, setAsk] = useState<{ held: string | null } | null>(null);
  const [backed, setBacked] = useState(false);
  const askRef = useRef<HTMLDivElement>(null);
  const focusAsk = useRef(false);
  const focusList = useRef(false);
  const can = { barrier: Boolean(onSetBarrier && admission), blocker: Boolean(blockerSave.submit) };
  const answer = whyNotLeavingAnswer(stored);
  const items = whyNotLeavingChoicesFor(can).map(({ word }) => ({ id: word, label: word }));
  const value = answer.length === 1 && items.some((item) => item.id === answer[0]) ? answer[0] : "";
  const since = admission?.clinicallyReadySince;
  // FE-06: the clinically ready record belongs to the desks that may write the long-stay reason. A
  // site bed manager saves or clears the hold-up alone, so it is never asked for a delay reason.
  const ready = since != null && can.barrier;
  const delayItems = items.filter((item) => (DELAYED_DISCHARGE_REASONS as readonly string[]).includes(item.id));
  const delayValue = admission?.delayedDischargeReason ?? "";
  const shown = open && (can.barrier || can.blocker);
  const asksReason = shown && ready && delayItems.length > 0 && !backed && (ask !== null || delayValue === "");
  // The drawer hides "Record why they are not leaving first" while this question is up.
  useEffect(() => {
    onAsking?.(asksReason);
    return () => onAsking?.(false);
  }, [asksReason, onAsking]);
  // A pick or Clear raises the question below a long list: bring it in and put focus on its first chip.
  // Back puts focus on the full list again.
  useEffect(() => {
    if (asksReason && focusAsk.current) {
      focusAsk.current = false;
      askRef.current?.scrollIntoView?.({ block: "nearest" });
      askRef.current?.querySelector("button")?.focus();
    } else if (!asksReason && focusList.current) {
      focusList.current = false;
      focusChoice(groupRef.current);
    }
  }, [asksReason, groupRef]);
  if (!shown) return blockerSave.status;
  const busy = blockerSave.pending ? "true" : undefined;
  const heldChoice = ask?.held ? whyNotLeavingChoice(ask.held) : undefined;
  // "Clinical / Treatment" and a delay reason are both the long-stay reason, so only one can be kept.
  const heldKept = Boolean(heldChoice?.blocker && !heldChoice.barrier && can.blocker && can.barrier);
  const question = ask?.held
    ? heldKept
      ? `${ask.held} \u2014 and what is holding them up?`
      : `What is holding them up? Only this is saved, not ${ask.held}.`
    : "They\u2019re clinically ready. What is holding them up?";

  const commit = (writes: ReturnType<typeof whyNotLeavingWrites>) => {
    // The clinically ready record keeps its day, owner and chase-by; only its reason follows.
    const next: WhyNotLeavingStored = {
      dischargeBarrier: writes.barrier !== undefined ? writes.barrier : stored.dischargeBarrier,
      blockReason: writes.blocker !== undefined ? writes.blocker : stored.blockReason,
    };
    const reason = whyNotLeavingDelayReason(next);
    setAsk(null);
    setBacked(false);
    if (writes.barrier !== undefined) {
      // Only a pick that also records a hold-up says so, so the one Undo is on the hold-up (the later step).
      if (writes.blocker !== undefined && blockerSave.submit) onSetBarrier?.(admissionId, writes.barrier, true);
      else onSetBarrier?.(admissionId, writes.barrier);
    }
    if (admission && boardTools && ready && reason && reason !== admission.delayedDischargeReason) {
      boardTools.record(
        () =>
          boardTools.raise("SET_CLINICALLY_READY", {
            actingUnitId: unitId,
            admissionId: admission.id,
            ready: {
              since,
              reason,
              ...(admission.delayedDischargeOwner ? { owner: admission.delayedDischargeOwner } : {}),
              ...(admission.delayedDischargeChaseBy != null ? { chaseBy: admission.delayedDischargeChaseBy } : {}),
            },
          }),
        `Clinically ready, waiting on ${reason}.`,
      );
    }
    // A hold-up save closes the list once it is accepted, and says why when it is not.
    if (writes.blocker !== undefined && blockerSave.submit) blockerSave.submit(writes.blocker);
    else setOpen(false);
  };

  const apply = (word: string | null) => {
    const choice = word === null ? null : (whyNotLeavingChoice(word) ?? null);
    if (word !== null && choice === null) return;
    const writes = whyNotLeavingWrites(choice, stored, can);
    const next: WhyNotLeavingStored = {
      dischargeBarrier: writes.barrier !== undefined ? writes.barrier : stored.dischargeBarrier,
      blockReason: writes.blocker !== undefined ? writes.blocker : stored.blockReason,
    };
    if (ready && delayItems.length > 0 && !whyNotLeavingDelayReason(next)) {
      // Nothing is saved yet: the word is held, and the one question is asked once.
      focusAsk.current = true;
      setBacked(false);
      setAsk({ held: word });
      return;
    }
    commit(writes);
  };

  // A delay chip in the question saves the delay reason and, when its field is separate, the held word too.
  const applyDelay = (word: string) => {
    const delayChoice = whyNotLeavingChoice(word);
    if (!delayChoice) return;
    const writes = whyNotLeavingWrites(delayChoice, stored, can);
    if (heldKept && heldChoice?.blocker) {
      if (whyNotLeavingWord(stored.blockReason ?? "") === heldChoice.word) delete writes.blocker;
      else writes.blocker = heldChoice.blocker;
    }
    commit(writes);
  };

  const canClear = answer.length > 0 && (can.barrier || stored.blockReason != null);

  const back = () => {
    focusList.current = true;
    setAsk(null);
    setBacked(true);
  };

  return (
    <div className={cx(styles.editor, styles.editorStack)} data-testid="ward-why-not-leaving-picker">
      <span className={styles.liveNote} role="status" aria-live="polite">
        {asksReason ? question : ""}
      </span>
      {asksReason ? (
        <div
          ref={askRef}
          className={cx(styles.editor, styles.editorStack, styles.editorFlush)}
          data-testid="ward-why-not-leaving-ask-block"
        >
          <span className={styles.choiceLabel} id={askId} data-testid="ward-why-not-leaving-ask">
            {question}
          </span>
          <ChoiceChips
            label={question}
            labelledBy={askId}
            items={delayItems}
            value=""
            onChange={applyDelay}
            groupRef={groupRef}
            testId="ward-why-not-leaving-delay-choice"
          />
          <Button
            variant="ghost"
            size="sm"
            className={styles.quiet}
            onClick={back}
            data-testid="ward-why-not-leaving-back"
          >
            Back
          </Button>
        </div>
      ) : (
        <>
          <span className={styles.choiceLabel}>Why are they not leaving?</span>
          <ChoiceChips
            label="Why are they not leaving?"
            items={items}
            value={value}
            onChange={apply}
            groupRef={groupRef}
            testId="ward-why-not-leaving-choice"
          />
          {canClear ? (
            <Button variant="ghost" size="sm" className={styles.quiet} aria-disabled={busy} onClick={() => apply(null)}>
              Clear the reason
            </Button>
          ) : null}
        </>
      )}
      {blockerSave.status}
    </div>
  );
}
