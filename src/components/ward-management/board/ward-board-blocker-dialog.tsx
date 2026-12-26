"use client";

// The bed board's "Record a blocker" dialog, opened from a Needs you tile in the work band. Split
// out of ward-board-work-band.tsx; WardBoard still owns the page state and the save path.
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { holdUpReasonsFor, type BedReleaseBlocker } from "@/components/ward-management/ward-change-reasons";
import type { DelayOwner } from "@/components/ward-management/ward-admissions";
import { holdUpChaseOf } from "@/components/ward-management/ward-delayed-discharge";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import type { ActionToast } from "@/components/ward-management/ward-action-toast";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import { ColleagueEntryLine, holdUpEntry, REPLACE_LABEL } from "@/components/ward-management/ward-colleague-entry";
import { Button, Dialog, Radio } from "@/components/wf";
import { useCallback, useState, type Dispatch, type RefObject, type SetStateAction } from "react";

import { type ShiftTileItem } from "./ward-board-model";
import { ChaseByField, OptionalOwnerChips, useChaseBy } from "./ward-hold-up-chase";
import blocker from "./ward-board-blocker-dialog.module.css";

/**
 * The bed board's "Record a blocker" dialog on the kit Dialog (redesign approved by Josh, 31 Oct
 * 2026), in place of the hand-built "Record a blocker for …" panel. The save is unchanged: the
 * blocker goes on this person's own live release (`BLOCK_BED_RELEASE`), or nothing is recorded.
 * No reason starts chosen: `chosen` is local, the page's `selectedBlocker` is set only on a tap, and
 * Confirm stays unavailable ("Choose a reason first") until then. Mount it per open, so no reason
 * carries over from the last one.
 */
/**
 * A16-06: the hold-up here goes on this person's own live release, which names somebody still in
 * the bed (a released bed is refused), so only the reasons for an occupied bed are offered.
 * The lists are signed (D-181 item 6, `BED_RELEASE_BLOCKER_BED_STATE`).
 */
const OCCUPIED_BED_REASONS = holdUpReasonsFor("occupied");

export function WardBoardBlockerDialog({
  item,
  blockerDialogRef,
  closeBlockerDialog,
  dispatchAndReport,
  liveBedReleases,
  nameFor,
  raise,
  setSelectedBlocker,
  setToastMessage,
  unit,
}: {
  item: ShiftTileItem;
  blockerDialogRef: RefObject<HTMLDivElement | null>;
  closeBlockerDialog: () => void;
  dispatchAndReport: (record: () => ReturnType<WardCommandDispatch>, success: string, who?: string) => void;
  liveBedReleases: BedRelease[];
  nameFor: (admissionId: string | undefined) => string;
  raise: WardRaise;
  setSelectedBlocker: Dispatch<SetStateAction<BedReleaseBlocker>>;
  setToastMessage: Dispatch<SetStateAction<ActionToast | null>>;
  unit: Unit;
}) {
  const [chosen, setChosen] = useState<BedReleaseBlocker | null>(null);
  // FR-18 (D-708): who chases it and by when, both optional, starting from what the stay already has.
  const { admissions, dayZero } = useWardFlowSelect("admissions", "dayZero");
  const now = useWardFlowClock();
  const recordedChase = holdUpChaseOf(
    admissions.find((stay) => stay.id === item.selectableKey),
    now,
  );
  const [owner, setOwner] = useState<DelayOwner | null>(recordedChase?.owner ?? null);
  const chase = useChaseBy(recordedChase?.chaseBy, now, dayZero);
  const chaseUnready = chase.error !== null || (chase.chaseBy === null && chase.typed.trim() !== "");
  const chaseChanged = owner !== (recordedChase?.owner ?? null) || chase.chaseBy !== (recordedChase?.chaseBy ?? null);
  // Surname first (D-83): `nameFor` gives the resolved patient's formal name.
  const who = item.who || nameFor(item.selectableKey);
  // The page's own modal-focus hook (inert page, Tab wrap, Escape) holds `blockerDialogRef`; it
  // points at the kit Dialog's panel, so that hook keeps working round the new frame.
  const panelRef = useCallback(
    (node: HTMLDivElement | null) => {
      blockerDialogRef.current = node?.closest<HTMLDivElement>('[role="dialog"]') ?? null;
    },
    [blockerDialogRef],
  );

  // R2-11-2: this dialog closes on save, so it always says what a new hold-up would replace.
  const recorded = holdUpEntry(
    admissions.find((stay) => stay.id === item.selectableKey),
    liveBedReleases?.find((r) => r.admissionId === item.selectableKey && r.state !== "discharged"),
  );

  const confirm = () => {
    if (chosen === null || chaseUnready) return;
    // Walkthrough D3 (25 Sept 2026): a release names its stay (owner ruling),
    // so the blocker goes on THIS person's own live release, never the ward's
    // first release or a made-up id. With none, nothing is recorded.
    const ownRelease = liveBedReleases?.find((r) => r.admissionId === item.selectableKey && r.state !== "discharged");
    if (!ownRelease) {
      const msg = `No discharge is recorded for ${who}. Nothing was changed.`;
      setToastMessage({ warning: msg });
      announceToWardShell("No discharge is recorded for this patient. Nothing was changed.");
    } else {
      dispatchAndReport(
        () => {
          const saved = raise("BLOCK_BED_RELEASE", {
            releaseId: ownRelease.id,
            actingUnitId: unit.id,
            blocker: chosen,
          });
          if (!chaseChanged) return saved;
          const chased = raise("SET_HOLD_UP_CHASE", {
            admissionId: ownRelease.admissionId,
            actingUnitId: unit.id,
            owner,
            chaseBy: chase.chaseBy,
          });
          // One answer for the two saves: whichever was not accepted is the one the person must hear.
          if (saved && "then" in saved)
            return Promise.all([saved, chased]).then(([first, second]) =>
              first.status !== "accepted" || !second ? first : second,
            );
          return saved && saved.status !== "accepted" ? saved : chased;
        },
        `Hold-up recorded for ${who}: ${chosen}.`,
        who,
      );
    }
    closeBlockerDialog();
  };

  return (
    <Dialog
      open
      onClose={closeBlockerDialog}
      // The title is the tile's own action word; the person (not the tile's label) and the
      // tile's tag move to the line under it.
      title="Record held-up reason"
      description={
        <>
          <strong className={blocker.name}>{who}</strong> · {item.label}
          {item.chip ? ` · ${item.chip}` : null}
        </>
      }
      closeLabel="Close dialog"
      size="md"
      data-testid="ward-board-blocker-dialog"
    >
      <div ref={panelRef} className={blocker.body}>
        {item.text ? <p className={blocker.subject}>{item.text}</p> : null}
        <fieldset className={blocker.options}>
          <legend className={blocker.legend}>What is holding up the discharge?</legend>
          {OCCUPIED_BED_REASONS.map((b) => (
            <Radio
              key={b}
              className={blocker.option}
              name="ward-board-blocker-reason"
              value={b}
              checked={chosen === b}
              onChange={() => {
                setChosen(b);
                setSelectedBlocker(b);
              }}
              label={b}
            />
          ))}
        </fieldset>
        {chosen !== null ? (
          <>
            <OptionalOwnerChips owner={owner} onChange={setOwner} testId="ward-board-blocker-owner" />
            <ChaseByField id="ward-board-blocker-chase" chase={chase} now={now} dayZero={dayZero} />
          </>
        ) : null}
        <ColleagueEntryLine entry={recorded} now={now} />
        {/* One footer row, as the other popups: Cancel, then the reason and the one filled button. */}
        <div className={blocker.actions}>
          <Button variant="ghost" onClick={closeBlockerDialog}>
            Cancel
          </Button>
          <Button
            variant="pri"
            disabledReason={
              chosen === null ? "Choose a reason first" : chaseUnready ? "Check the chase by day" : undefined
            }
            onClick={confirm}
          >
            {recorded ? REPLACE_LABEL : "Confirm blocker"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
