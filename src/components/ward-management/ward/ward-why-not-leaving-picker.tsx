"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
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
  whyNotLeavingWrites,
  type WhyNotLeavingStored,
} from "@/components/ward-management/ward-why-not-leaving";
import type { BlockerSave } from "./ward-bed-blocker-editor";
import type { WardBedBoardTools } from "./ward-bed-board-tools";
import styles from "./ward-bed-dossier-drawer.module.css";
import { ChoiceChips } from "./ward-bed-dossier-bits";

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
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  admissionId: string;
  /** The stay as the store holds it; without it only the hold-up can be recorded, as before. */
  admission: Admission | undefined;
  stored: WhyNotLeavingStored;
  blockerSave: BlockerSave;
  onSetBarrier?: (admissionId: string, barrier: DischargeBarrier | null) => void;
  boardTools?: WardBedBoardTools;
  unitId: string;
  groupRef: RefObject<HTMLDivElement | null>;
}) {
  // Josh, 6 Dec 2026: a clinically ready stay is never saved without a delay reason, so a word or
  // Clear that would leave none asks for one instead of keeping the old reason silently.
  const [asking, setAsking] = useState(false);
  const askRef = useRef<HTMLDivElement>(null);
  // The question comes in below a long list of words: bring it into view when a pick raises it.
  useEffect(() => {
    if (asking) askRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [asking]);
  const can = { barrier: Boolean(onSetBarrier && admission), blocker: Boolean(blockerSave.submit) };
  if (!open || (!can.barrier && !can.blocker)) return blockerSave.status;
  const answer = whyNotLeavingAnswer(stored);
  const items = whyNotLeavingChoicesFor(can).map(({ word }) => ({ id: word, label: word }));
  const value = answer.length === 1 && items.some((item) => item.id === answer[0]) ? answer[0] : "";
  const busy = blockerSave.pending ? "true" : undefined;

  const since = admission?.clinicallyReadySince;
  const ready = since != null;
  const delayItems = items.filter((item) => (DELAYED_DISCHARGE_REASONS as readonly string[]).includes(item.id));
  const delayValue = admission?.delayedDischargeReason ?? "";
  const asksReason = ready && delayItems.length > 0 && (asking || delayValue === "");

  const apply = (word: string | null) => {
    const choice = word === null ? null : (whyNotLeavingChoice(word) ?? null);
    if (word !== null && choice === null) return;
    const writes = whyNotLeavingWrites(choice, stored, can);
    // The clinically ready record keeps its day, owner and chase-by; only its reason follows.
    const next: WhyNotLeavingStored = {
      dischargeBarrier: writes.barrier !== undefined ? writes.barrier : stored.dischargeBarrier,
      blockReason: writes.blocker !== undefined ? writes.blocker : stored.blockReason,
    };
    const reason = whyNotLeavingDelayReason(next);
    if (ready && delayItems.length > 0 && !reason) {
      setAsking(true);
      return;
    }
    setAsking(false);
    if (writes.barrier !== undefined) onSetBarrier?.(admissionId, writes.barrier);
    if (admission && boardTools && since != null && reason && reason !== admission.delayedDischargeReason) {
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

  return (
    <div className={cx(styles.editor, styles.editorStack)} data-testid="ward-why-not-leaving-picker">
      <span className={styles.choiceLabel}>Why are they not leaving?</span>
      <ChoiceChips
        label="Why are they not leaving?"
        items={items}
        value={value}
        onChange={apply}
        groupRef={groupRef}
        testId="ward-why-not-leaving-choice"
      />
      {asksReason ? (
        <div
          ref={askRef}
          className={cx(styles.editor, styles.editorStack, styles.editorFlush)}
          data-testid="ward-why-not-leaving-ask-block"
        >
          <span className={styles.choiceLabel} data-testid="ward-why-not-leaving-ask">
            They&apos;re clinically ready. What is holding them up?
          </span>
          <ChoiceChips
            label="What is holding them up?"
            items={delayItems}
            value={delayValue}
            onChange={apply}
            testId="ward-why-not-leaving-delay-choice"
          />
        </div>
      ) : null}
      {answer.length > 0 ? (
        <Button variant="ghost" size="sm" className={styles.quiet} aria-disabled={busy} onClick={() => apply(null)}>
          Clear the reason
        </Button>
      ) : null}
      {blockerSave.status}
    </div>
  );
}
