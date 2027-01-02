"use client";

// My ward's Confirm capacity figures dialog (redesign approved 31 Oct 2026), in the shared dialog.
// The ward screen keeps the draft figure and the two confirm handlers; this draws them: the facts
// first as four tiles, then the free-bed control, then one filled button in the dialog's footer.

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

import { confirmedByText } from "@/components/ward-management/ward-capacity-confirmer";
import { BED_STATE_LABELS, networkNamedHolds, type BedStateCounts } from "@/components/ward-management/ward-bed-states";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import type { unitCapacity } from "@/components/ward-management/ward-derivations";
import type { Unit } from "@/components/ward-management/ward-model";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { formatWardOccupancy, type OccupancyFigure } from "@/components/ward-management/ward-occupancy";
import { plural } from "@/components/ward-management/ward-plural";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";
import { offeredForReady, readyIfOffered } from "@/components/ward-management/ward-shared-ready";
import { heldUpCountLabel, type MorningDischargeCounts } from "@/components/ward-management/ward-morning-discharges";
import { wardBoardHref } from "@/components/ward-management/shell/ward-facade";
import { Button, Dialog, StateLine } from "@/components/wf";

import styles from "./ward-confirm-beds-dialog.module.css";
import { useOptionalRouter } from "./ward-screen-helpers";

const beds = (count: number) => plural(count, "bed", "beds");

/** One footer button, as the kit Dialog takes it. */
type DialogAction = NonNullable<Parameters<typeof Dialog>[0]["secondary"]>[number];

export type WardConfirmBedsDialogProps = {
  open: boolean;
  onClose: () => void;
  unit: Unit;
  occupancy: OccupancyFigure;
  capacity: ReturnType<typeof unitCapacity>;
  states: BedStateCounts;
  /** The offered count this draft would save (`allocatable`). The box shows and takes Ready instead. */
  capacityValue: string;
  setCapacityValue: (next: string) => void;
  /** True when the confirmed figure changed after this draft began. */
  staleRevision: boolean;
  /** Starts a new draft from the current confirmed figure. */
  onStartFromCurrent: () => void;
  isRollupConfirmedToday: boolean;
  morningRollupTimeLabel: string;
  /** Due today, overdue, held up and due tomorrow, each its own number (sitting 26 Dec 2026, Q20). */
  morningDischarges: MorningDischargeCounts;
  /** Confirms the free beds alone, given the Ready figure it will show and the one typed. */
  onConfirmBeds: (ready: number, typed: number) => void;
  /** Confirms the free beds and the morning bed numbers together. */
  onConfirmBedsAndRollup: () => void;
};

export function WardConfirmBedsDialog({
  open,
  onClose,
  unit,
  occupancy,
  capacity,
  states,
  capacityValue,
  setCapacityValue,
  staleRevision,
  onStartFromCurrent,
  isRollupConfirmedToday,
  morningRollupTimeLabel,
  morningDischarges,
  onConfirmBeds,
  onConfirmBedsAndRollup,
}: WardConfirmBedsDialogProps) {
  const router = useOptionalRouter();
  const now = useWardFlowClock();
  const { admissions, bedReleases, movements, wardReferralInbox } = useWardFlowSelect(
    "admissions",
    "bedReleases",
    "movements",
    "wardReferralInbox",
  );
  // D-496 item 3: the box means Ready now, the tile beside it. The screen holds the offered count, so
  // a typed Ready is turned into that count here, and the count on record is shown back as Ready.
  const holds = networkNamedHolds(movements, wardReferralInbox?.(unit.id) ?? []);
  const inRange = (count: number) => Number.isInteger(count) && count >= 0 && count <= unit.beds;
  const toOffered = (shown: string) =>
    shown.trim() !== "" && inRange(Number(shown))
      ? String(offeredForReady(unit, admissions, bedReleases, holds, Number(shown)))
      : shown;
  const [typed, setTyped] = useState<string>();
  const shownValue =
    typed !== undefined && toOffered(typed) === capacityValue
      ? typed
      : capacityValue.trim() !== "" && inRange(Number(capacityValue))
        ? String(readyIfOffered(unit, admissions, bedReleases, holds, Number(capacityValue)))
        : capacityValue;
  const [triedBadFigure, setTriedBadFigure] = useState(false);
  const setShownValue = (next: string) => {
    setTriedBadFigure(false);
    setTyped(next);
    setCapacityValue(toOffered(next));
  };
  // Kept from the Ward answer page (F69): leaving the page with a changed count asks first. Only a count the
  // person typed while this is open: the figures also move when a bed is pulled or someone leaves.
  useDirtyStateGuard({ isDirty: open && typed !== undefined && shownValue !== String(states.ready) });
  const openVacant = Math.max(0, unit.beds - capacity.occupied - states.closed);
  const parsedValue = shownValue.trim() === "" ? NaN : Number(shownValue);
  const validValue = inRange(parsedValue);
  // The record keeps a figure above the beds free on the board (the feed may be behind), but no
  // screen shows more Ready than that, so the box says what will show before it is confirmed.
  const showing = validValue
    ? Math.min(parsedValue, readyIfOffered(unit, admissions, bedReleases, holds, Number(capacityValue)))
    : parsedValue;
  const change = (() => {
    if (!validValue) return "Not recorded";
    const delta = parsedValue - states.ready;
    const word = Math.abs(delta) === 1 ? "bed" : "beds";
    return delta > 0 ? `+${delta} ${word}` : delta < 0 ? `${delta} ${word}` : "No change";
  })();
  // Item 158: the sheet closes once its job is done; the screen's toast says what was confirmed. It
  // stays open when the figure is not a whole number in range, or the count is stale (the screen
  // refuses that with its own message and "Use current count" is on the sheet).
  const closesAfter = (confirm: () => void) => () => {
    // REG-262: a figure that cannot be saved is said under the box, and nothing is sent.
    const refused = !validValue;
    setTriedBadFigure(refused);
    if (refused) return;
    confirm();
    if (!staleRevision) onClose();
  };
  const confirmBeds = closesAfter(() => onConfirmBeds(showing, parsedValue));
  const confirmBedsAndRollup = closesAfter(onConfirmBedsAndRollup);
  const step = (by: number) => {
    const base = !validValue ? states.ready : parsedValue;
    setShownValue(String(Math.min(unit.beds, Math.max(0, base + by))));
  };
  // One filled button. With the morning numbers still due, it confirms both together; once they are
  // in, it confirms the beds alone. Item 29 (30 Nov 2026 rulings, friction challenge Q6): "Confirm
  // beds only" leaves the footer for a small link under the bed count, and the due time moves there.
  const primary: DialogAction = isRollupConfirmedToday
    ? { label: "Confirm beds", onAction: confirmBeds }
    : { label: "Confirm beds and morning numbers", onAction: confirmBedsAndRollup };
  const secondary: DialogAction[] = [{ label: "Cancel", onAction: onClose }];
  const facts = [
    { label: "Staffed beds", value: String(unit.beds), sub: null },
    { label: "In use", value: `${occupancy.inUse} of ${unit.beds}`, sub: formatWardOccupancy(occupancy) },
    {
      label: "Ready",
      value: String(states.ready),
      sub: states.beingMadeReady > 0 ? `${states.beingMadeReady} still being made ready` : "ready to offer",
    },
    { label: BED_STATE_LABELS.closed, value: String(states.closed), sub: "not offered" },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      // Wide enough for the three footer buttons on one row.
      size="lg"
      // The ward is named once, in the title.
      title={`Confirm capacity figures — ${unit.name}`}
      primary={primary}
      secondary={secondary}
      closeLabel="Close capacity confirmation"
      data-testid="ward-capacity-form"
    >
      <div className={styles.body}>
        <section aria-label="Bed roster and census">
          <dl className={styles.tiles}>
            {facts.map((fact) => (
              <div key={fact.label} className={styles.tile}>
                <dt className={styles.tileLabel}>{fact.label}</dt>
                <dd className={styles.tileValue}>{fact.value}</dd>
                {fact.sub ? <dd className={styles.tileSub}>{fact.sub}</dd> : null}
              </div>
            ))}
          </dl>
          <p className={styles.more}>
            {BED_STATE_LABELS.pulled}, not arrived: <b>{beds(states.pulled)}</b> · Open and vacant:{" "}
            <b>{beds(openVacant)}</b>
          </p>
        </section>

        <div className={styles.control}>
          <label className={styles.controlLabel} htmlFor="ward-capacity-input">
            Ready beds now
          </label>
          <div className={styles.stepper}>
            <Button
              variant="sec"
              size="lg"
              iconOnly
              icon={Minus}
              aria-label="One bed fewer"
              reasonDisplay="tooltip"
              disabledReason={validValue && parsedValue <= 0 ? "Already 0 beds." : undefined}
              onClick={() => step(-1)}
            />
            <input
              id="ward-capacity-input"
              data-testid="ward-capacity-input"
              type="number"
              inputMode="numeric"
              min={0}
              max={unit.beds}
              value={shownValue}
              onChange={(event) => setShownValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                primary.onAction?.();
              }}
              aria-invalid={triedBadFigure || undefined}
              aria-describedby={triedBadFigure ? "ward-capacity-problem ward-capacity-now" : "ward-capacity-now"}
              className={styles.input}
            />
            <Button
              variant="sec"
              size="lg"
              iconOnly
              icon={Plus}
              aria-label="One bed more"
              reasonDisplay="tooltip"
              disabledReason={validValue && parsedValue >= unit.beds ? `All ${unit.beds} beds.` : undefined}
              onClick={() => step(1)}
            />
            <span className={styles.change} aria-live="polite">
              {change}
            </span>
          </div>
          {triedBadFigure ? (
            <div id="ward-capacity-problem">
              <StateLine kind="error" compact title={`Enter a whole number from 0 to ${unit.beds} beds.`} />
            </div>
          ) : null}
          {showing < parsedValue ? (
            <StateLine
              kind="stale"
              compact
              title={
                unit.isClosed
                  ? "The ward is closed to admissions, so 0 beds will show as ready."
                  : `Only ${beds(showing)} will show as ready. The others are in use, held, being made ready or closed.`
              }
            />
          ) : null}
          <p id="ward-capacity-now" className={styles.now}>
            {states.ready} ready now, last confirmed at {formatInstantWithDay(unit.allocatable.confirmedAt, now)}
            {confirmedByText(unit)}. Writes to {unit.name} only &mdash; never any other ward.
          </p>
          {staleRevision ? (
            <button type="button" className={styles.linkish} onClick={onStartFromCurrent}>
              Use current count
            </button>
          ) : null}
        </div>

        {/* Psychology audit P15 (group B, 30 Nov 2026 mock-up): while the filled button also confirms
            the morning numbers, the dialog shows what those numbers are and when they were due. */}
        {isRollupConfirmedToday ? null : (
          <p className={styles.now} data-testid="ward-capacity-rollup-line">
            <span data-testid="ward-capacity-rollup-due">
              Morning numbers, due {morningRollupTimeLabel}:{" "}
              <b>{plural(morningDischarges.dueToday, "discharge", "discharges")} due today</b>.
            </span>{" "}
            <button
              type="button"
              className={styles.linkish}
              onClick={confirmBeds}
              data-testid="ward-capacity-beds-only"
            >
              Confirm beds only
            </button>
          </p>
        )}

        <dl className={styles.morning} data-testid="ward-capacity-morning-counts">
          {[
            { label: "due today", value: morningDischarges.dueToday },
            { label: "overdue", value: morningDischarges.overdue },
            { label: heldUpCountLabel(morningDischarges), value: morningDischarges.heldUp },
            { label: "due tomorrow", value: morningDischarges.dueTomorrow },
          ].map((fact) => (
            <div key={fact.label} className={styles.morningCell}>
              <dt className={styles.morningLabel}>{fact.label}</dt>
              <dd className={styles.tileValue}>{fact.value}</dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          data-testid="ward-capacity-review-discharges-btn"
          className={styles.linkish}
          onClick={() => {
            onClose();
            const href = wardBoardHref(unit.id);
            if (router) router.push(href);
            else window.location.assign(href);
          }}
        >
          {morningDischarges.notDueToday > 0
            ? `Review the ${morningDischarges.notDueToday} not due today`
            : "Review discharges"}
        </button>
      </div>
    </Dialog>
  );
}
