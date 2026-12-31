"use client";

import type { Unit } from "@/components/ward-management/ward-model";
import { Button, SrOnly } from "@/components/wf";
import { holdLiveRowPress } from "../ward-live-row-press";
import { type HeldUpStay, healthServiceLabel, recordName, recordedDate, unitLabel } from "./discharge-board-model";
import { HoldUpTag } from "./discharge-hold-up-cell";
import { holdUpLine, recordHoldUps } from "./discharge-hold-ups";
import pageStyles from "./discharges-third-edition.module.css";
import releaseList from "./discharge-release-list.module.css";

/**
 * N-07: a held-up person with no bed release, listed in Discharges' Held up group with "No date".
 * There is no release to confirm, clear or record a departure on, so the row and its one button open
 * this stay's own discharge record, by its admission. The button also records the chase (FE-06).
 */
export function DischargeHeldStayRow({
  stay,
  unit,
  dayZero,
  ownWard,
  isPhone,
  place,
  first,
  selected,
  lit,
  dim,
  onOpen,
  onChase,
}: {
  stay: HeldUpStay;
  unit: Unit | undefined;
  dayZero: Date;
  ownWard: boolean;
  isPhone: boolean;
  /** The phone's ward line, in the desk's own words. */
  place: string;
  /** The group's first row takes the page's one tint, as a held-up release does. */
  first: boolean;
  selected: boolean;
  lit: boolean;
  dim: "true" | undefined;
  onOpen: (stay: HeldUpStay, opener: HTMLElement, part: "milestones" | "barriers") => void;
  /** FE-06: record that the hold-up was chased. */
  onChase: (stay: HeldUpStay) => void;
}) {
  // PJ-11 (D-764): every kind of recorded reason, listed words only.
  const holdUps = recordHoldUps(stay);
  const date = stay.expectedDischargeAt === null ? "No date" : recordedDate(stay.expectedDischargeAt, dayZero);
  const person = (
    <button
      type="button"
      className={pageStyles.recordButton}
      aria-pressed={selected}
      onPointerDown={holdLiveRowPress}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(stay, e.currentTarget, "milestones");
      }}
    >
      {recordName(stay)}
    </button>
  );
  return (
    <tr
      data-record-key={stay.id}
      data-testid="ward-discharge-held-stay-row"
      data-selected={selected}
      data-highlighted={lit || undefined}
      data-dim={dim}
      data-act={first || undefined}
      onClick={(e) => onOpen(stay, e.currentTarget, "milestones")}
      onKeyDown={(e) => {
        // Only the row's own key press: Enter on the button must reach that button.
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(stay, e.currentTarget, "milestones");
        }
      }}
      className={pageStyles.interactiveRow}
      tabIndex={0}
    >
      {isPhone ? (
        <>
          <td data-label={ownWard ? "Patient" : "Patient / ward"}>
            {person}
            {ownWard ? null : <span className={pageStyles.secondary}>{place}</span>}
          </td>
          <td data-label="Timing" className={`${pageStyles.timingCell} ${releaseList.timing}`}>
            <strong className={pageStyles.band}>{date}</strong>
          </td>
          <td data-label="Hold-up">
            <div className={pageStyles.stageCluster}>
              <SrOnly>Held up: </SrOnly>
              <span className={pageStyles.blocker}>{holdUpLine(holdUps)}</span>
            </div>
          </td>
        </>
      ) : (
        <>
          <td className={pageStyles.colPerson}>
            {person}
            <span className={pageStyles.personMeta}>
              {stay.identity.kind === "linked" ? (
                <span className={pageStyles.mono}>{stay.identity.patient.umrn}</span>
              ) : null}
              <span>{ownWard ? healthServiceLabel(unit) : unitLabel(unit, stay.unitId)}</span>
            </span>
          </td>
          <td className={`${pageStyles.colOut} ${pageStyles.timingCell}`}>
            <span className={pageStyles.outBand}>{date}</span>
          </td>
          <td className={pageStyles.colBlocker}>
            <span className={pageStyles.blockerCell}>
              <HoldUpTag holdUps={holdUps} />
            </span>
          </td>
        </>
      )}
      <td className={releaseList.actionCell}>
        <Button
          size="sm"
          variant="sec"
          className={releaseList.rowAction}
          onClick={(e) => {
            e.stopPropagation();
            onChase(stay);
            onOpen(stay, e.currentTarget, "barriers");
          }}
        >
          Chase blocker
        </Button>
      </td>
    </tr>
  );
}
