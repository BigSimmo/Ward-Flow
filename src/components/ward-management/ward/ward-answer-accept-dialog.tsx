"use client";

import { useCallback, useState, type RefObject } from "react";

import { MovementAcceptFactsLazy } from "@/components/ward-management/movement-accept-facts-lazy";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { sexNotRecordedOnly, type Movement, type Unit } from "@/components/ward-management/ward-model";
import { twoClocksText } from "@/components/ward-management/ward-two-clocks";
import { Button, Dialog, Radio } from "@/components/wf";

import styles from "./ward-answer-accept-dialog.module.css";
import { ACCEPT_NAMES_NO_BED, BedFromAbout, bedFromToSend } from "./ward-bed-from-about";
import { WardReferralNotices } from "./ward-referral-notices";

/**
 * The ward's accept dialog, moved out of `ward-answer-view.tsx` (H-0283, 27 Oct 2026).
 * The answer view keeps the state, the focus return and the dispatch, and passes them in.
 * Redesign (Josh, 31 Oct 2026), on the kit Dialog: the facts as a short list, the no-bed sentence
 * as a note, and the pull time limit as a choice; item 26 (30 Nov 2026 rulings) starts it on the
 * standard limit. The referral time is the referral's recorded time, not a legal time.
 */
export function WardAcceptDialog({
  movement,
  patientName,
  patientUmrn,
  unitId,
  unitName,
  unit,
  now,
  extended,
  holdChoices,
  dialogRef,
  onChooseHold,
  onCancel,
  onConfirm,
  canPullNow = false,
  onConfirmAndPull,
}: {
  movement: Movement;
  patientName: string;
  /** Audit 1 (#1564, Josh approved 9 Nov 2026): a second identifier beside the name. */
  patientUmrn?: string;
  /** The ward answering, whose own inbox the five facts are read from. */
  unitId: string;
  unitName: string;
  /** The same ward's record, for the locked ward reminder (R2-43-2, Q27d). */
  unit?: Unit;
  now: Instant;
  extended: boolean;
  holdChoices: readonly { extended: boolean; label: string }[];
  dialogRef: RefObject<HTMLDivElement | null>;
  onChooseHold: (extended: boolean) => void;
  onCancel: () => void;
  /** `bedFromAt` is the ward's "Bed from about", when it chose one (FE-27). */
  onConfirm: (said: { bedFromAt?: Instant }) => void;
  /**
   * Q4 (D-330): a ready bed fits now (`readyBedsNow`), the ward is open, nothing blocks the answer
   * and the observation level is recorded (D-188), so "Accept and pull bed" is offered.
   */
  canPullNow?: boolean;
  /** Q4 (D-330): records the accept, then the pull, as the two steps the ward would tap. */
  onConfirmAndPull?: () => void;
}) {
  const [bedFrom, setBedFrom] = useState<Instant | undefined>();
  const offerPull = canPullNow && onConfirmAndPull !== undefined;
  // Item 26 (30 Nov 2026 rulings): the standard pull time limit starts chosen (the page's `extended`
  // starts false), amending the 31 Oct "nothing starts chosen" rule for this choice only.
  // The page's own modal-focus hook holds `dialogRef` (capture-phase Escape and Tab, and the focus
  // return to the bed that opened it); it points at the kit Dialog's panel.
  const bodyRef = useCallback(
    (node: HTMLDivElement | null) => {
      dialogRef.current = node?.closest<HTMLDivElement>('[aria-modal="true"]') ?? null;
    },
    [dialogRef],
  );

  return (
    <Dialog
      open
      onClose={onCancel}
      title="Accept referral"
      closeLabel="Close accept referral"
      size="md"
      data-testid="ward-accept-dialog"
    >
      <div ref={bodyRef} className={styles.body}>
        {unit ? <WardReferralNotices movement={movement} unit={unit} /> : null}
        <dl className={styles.facts}>
          <div className={styles.fact}>
            <dt className={styles.factLabel}>Patient</dt>
            {/* Josh, 22 Oct 2026: the ward sees the name before it accepts. The tier and referral
                time still tell two waiting requests apart (D-39). Surname first (D-83). */}
            <dd className={styles.factValue} id="ward-answer-allocating-movement">
              <strong className={styles.name}>{patientName}</strong>
              <span className={styles.factSub}>
                {patientUmrn ? `${patientUmrn} · ` : null}
                {movement.cohort} · Tier {movement.urgency}
                {movement.referredAt === undefined
                  ? null
                  : ` · referred ${formatInstantWithDay(movement.referredAt, now)}`}
              </span>
              {/* R2-43-2: the bed asked for and the named waits, as on the card behind. */}
              <span className={styles.factSub} data-testid="ward-accept-dialog-needs">
                {movement.security === "Secure" ? "Locked bed" : "Open bed"} · {twoClocksText(movement, now)}
              </span>
            </dd>
          </div>
          {/* Clinical sitting 26 Dec 2026, Q4: the last step repeats the five facts the card shows. */}
          {unitId ? (
            <div className={styles.fact}>
              <dt className={styles.factLabel}>From the referral</dt>
              <dd className={styles.factValue}>
                <MovementAcceptFactsLazy movement={movement} unitId={unitId} testId="ward-accept-dialog-facts" />
              </dd>
            </div>
          ) : null}
          <div className={styles.fact}>
            <dt className={styles.factLabel}>Target unit</dt>
            <dd className={styles.factValue} id="ward-answer-target-unit">
              {unitName}
            </dd>
          </div>
        </dl>

        <p className={styles.note} data-testid="ward-answer-no-bed-named">
          {offerPull ? "Accept does not allocate a bed. Accept and pull bed pulls one now." : ACCEPT_NAMES_NO_BED}
        </p>
        {/* Q2 (D-330): a Female or Male gender with sex not recorded no longer needs a reason; it is said, never blocks. */}
        {sexNotRecordedOnly(movement.gender, movement.sex) ? (
          <p className={styles.note} data-testid="ward-answer-sex-not-recorded">
            Sex not recorded. Add it to the patient&apos;s details when known.
          </p>
        ) : null}

        <BedFromAbout now={now} value={bedFrom} onChange={setBedFrom} testId="ward-accept-bed-from" />

        <fieldset className={styles.options} id="hold-duration-select">
          <legend className={styles.legend}>Pull time limit</legend>
          {holdChoices.map((choice) => (
            <Radio
              key={choice.label}
              className={styles.option}
              name={`hold-duration-${movement.id}`}
              value={choice.extended ? "extended" : "standard"}
              checked={extended === choice.extended}
              onChange={() => onChooseHold(choice.extended)}
              label={choice.label}
            />
          ))}
        </fieldset>

        {/* One footer row, as the other popups: Cancel, then the reason and the one filled button. */}
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          {offerPull ? (
            <Button variant="sec" onClick={onConfirmAndPull} data-testid="ward-accept-and-pull">
              Accept and pull bed
            </Button>
          ) : null}
          <Button variant="pri" onClick={() => onConfirm(bedFromToSend(bedFrom, now))}>
            Accept
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
