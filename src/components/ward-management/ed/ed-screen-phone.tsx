"use client";

// The ED screen's phone-only pieces: the Board, Needs you and Lists switch, and a board row as a
// phone list row. Split out of `ed-screen.tsx` unchanged (fix list 2.5 and 9.6, 15 Oct 2026).
import { leftForWardWords } from "@/components/ward-management/ward-stage-copy";
import { ED_ARRIVAL_NOT_RECORDED } from "@/components/ward-management/ward-shared-figures";
import { Fragment, type ReactNode } from "react";
import { splitDuration } from "@/components/ward-management/ward-clock";
import { Maximize2, Minimize } from "lucide-react";
import {
  FolderTabs,
  PhoneFilterFold,
  PhoneListRow,
  Segmented,
  StatusGlyph,
  folderTabClasses,
  Units,
} from "@/components/wf";
import type { EdBoardRowModel } from "./ed-screen-board-row";
import { edJourneyState, edJourneyWords, EVERY_WARD_DECLINED, wardReferralAllDeclined } from "./ed-bed-search-step";
import { EdBoardChips } from "./ed-board-chips";
import { edMyListCount } from "./ed-lists-desktop";
import { edRowReferralStatus } from "./ed-referral-status";
import type { EdScreenContext } from "./ed-screen-context";
import { SameNameTag } from "./ed-standing-groups";
import { moveLateWords } from "@/components/ward-management/ward-wait-colour";
import { stillInEdAfterClosure } from "@/components/ward-management/ward-still-listed";
import { legalEndMissing } from "@/components/ward-management/ward-legal-form-progression";
import { EdFormLine } from "./ed-form-line";
import { noFormWords } from "@/components/ward-management/ward-legal-status";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { EdTier } from "./ed-handover-cells";
import styles from "./ed.module.css";
import foldRow from "./ed-phone-fold.module.css";

/**
 * The Board, My list and Lists switch with the board's Filter fold, as one phone row. The ED page now
 * uses `EdBoardTabs`; the redesigned ED board (`ed-board-redesign.tsx`) keeps this row.
 */
export function EdPhonePanes({ ctx }: { ctx: EdScreenContext }) {
  const { phonePane, setPhonePane, patients, boardFilter } = ctx;
  return (
    <div className={`${styles.phonePanes} ${foldRow.paneRow}`}>
      <div>
        <Segmented
          label="Show"
          size="md"
          value={phonePane}
          onChange={setPhonePane}
          items={[
            { id: "board" as const, label: "Board", count: patients.length },
            { id: "needs" as const, label: "My list", count: edMyListCount(ctx) },
            { id: "lists" as const, label: "Lists" },
          ]}
        />
      </div>
      {phonePane === "board" ? (
        <PhoneFilterFold
          count={boardFilter === "all" ? 0 : 1}
          title="Filter the board"
          description="Everyone stays on the board."
          data-testid="ward-ed-filter-fold"
        >
          <EdBoardChips ctx={ctx} className={foldRow.sheetChips} />
        </PhoneFilterFold>
      ) : null}
    </div>
  );
}

/**
 * The ED board's tabs (page tops, Josh 9 Nov 2026): Board and My list on every size (Lists joined My
 * list, 26 Nov 2026), as curved folder tabs under the hero (underline tabs on a desktop). C1 (19 Oct 2026): on a
 * phone the board's filter chips fold into one Filter button at the row's end, shown on the Board
 * only, where they apply. Wider screens end the row with Enlarge (the handover view).
 */
export function EdBoardTabs({ ctx }: { ctx: EdScreenContext }) {
  const { phonePane, setPhonePane, patients, acceptedNotPulled, boardFilter, isPhone, fullscreenBoard } = ctx;
  const { setFullscreenBoard } = ctx;
  // Batch 1 item 14 (26 Nov 2026): Lists joined My list, so a stale "lists" pane reads as My list.
  const pane = phonePane === "lists" ? "needs" : phonePane;
  return (
    <FolderTabs
      label="ED board views"
      value={pane}
      className={foldRow.pageTabs}
      testId="ward-ed-tabs"
      more={
        isPhone ? (
          pane === "board" ? (
            <PhoneFilterFold
              count={boardFilter === "all" ? 0 : 1}
              title="Filter the board"
              description="Everyone stays on the board."
              data-testid="ward-ed-filter-fold"
              className={`${folderTabClasses.more} ${foldRow.tabButton}`}
            >
              <EdBoardChips ctx={ctx} className={foldRow.sheetChips} />
            </PhoneFilterFold>
          ) : null
        ) : (
          <button
            type="button"
            className={`${folderTabClasses.more} ${foldRow.tabButton}`}
            aria-pressed={fullscreenBoard}
            onClick={() => {
              setPhonePane("board");
              setFullscreenBoard((prev) => !prev);
            }}
            data-testid="ward-ed-tabs-enlarge"
          >
            {fullscreenBoard ? (
              <Minimize size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Maximize2 size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
            {fullscreenBoard ? "Exit enlarge" : "Enlarge"}
          </button>
        )
      }
    >
      <Segmented
        className={folderTabClasses.switch}
        label="Show"
        size="md"
        value={pane}
        onChange={setPhonePane}
        items={[
          { id: "board" as const, label: "Board", count: patients.length + acceptedNotPulled.length },
          { id: "needs" as const, label: "My list", count: edMyListCount(ctx) },
        ]}
      />
    </FolderTabs>
  );
}

/** One board row as a phone list row, with its person sheet after it. */
export function renderEdBoardPhoneRow(
  row: EdBoardRowModel,
  ctx: EdScreenContext,
  { personSheet }: { personSheet: ReactNode },
): ReactNode {
  const { movement, minutesInDepartment, medicalClearance, patientInfo, nextAction, formExpiryTone, pullExpired } = row;
  const { accessTarget, isBoardRowDim, isPhone, now, setPhoneSheetReason, setPhoneSheetFor } = ctx;
  // At or over, never strictly over: the one ED long-wait rule (ward-pressure.ts, ops-16, 13 Oct
  // 2026) is red "once the longest wait reaches the ED access target".
  const phoneOverTarget = minutesInDepartment !== undefined && minutesInDepartment >= accessTarget;
  // Q15 and DA-067: the wait itself is plain; amber stands only beside words saying what is late.
  const moveLate = moveLateWords(movement, now);
  const journey = edJourneyState(movement, row.openWardReferral !== undefined);
  const phoneNextLabel = stillInEdAfterClosure(movement)
    ? "Close"
    : row.standing === "left"
      ? leftForWardWords(movement)
      : movement.edOutcome !== undefined && !movement.leftDepartmentAt
        ? "Left the department"
        : movement.closure
          ? "Withdrawn"
          : pullExpired
            ? "Pull expired"
            : [nextAction?.label, row.readyAction?.label].filter(Boolean).join(" · ") || undefined;
  const metaWords = [
    // No em-dash and no truncated destination; the form lives in the sheet. Change 2 (D-77):
    // the second line says where the referral stands, the same words as the board.
    // R2-23-5: "Pull expired" takes the next-step slot, so the booking still owed is said here.
    pullExpired && movement.transportNeed?.needed !== false ? "No transport is booked" : undefined,
    edRowReferralStatus(row, ctx).phone,
    journey !== "not_asked"
      ? undefined
      : wardReferralAllDeclined(row.patientInfo.patient?.id, ctx.referrals)
        ? EVERY_WARD_DECLINED
        : edJourneyWords(journey),
    ...(isPhone
      ? []
      : [
          // Audit CS3-04: the desktop rule, "No form" only for a recorded Voluntary status.
          legalFormNowWords(movement) ? undefined : noFormWords(movement.legalStatus),
          medicalClearance === undefined ? "Clearance pending" : medicalClearance.cleared ? "Cleared" : "Not cleared",
          movement.examination ? "Reviewed" : "Not reviewed",
        ]),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Fragment key={movement.id}>
      <PhoneListRow
        as="li"
        className={
          isBoardRowDim(movement) ? `${styles.phoneBoardRow} ${styles.phoneBoardRowDim}` : styles.phoneBoardRow
        }
        data-testid={`ward-ed-patient-${movement.id}`}
        // Master stress test RV1a-1: a typed form expiry within the urgent warning, or passed, is act
        // now too, as on Forms and Delays (D-210 ruling 3).
        // Live ED review (20 Dec 2026): a pull past its limit with no transport booked is act now too.
        data-no-end={legalEndMissing(movement) ? "true" : undefined}
        actNow={formExpiryTone === "danger" || (pullExpired && !movement.closure)}
        leading={<EdTier urgency={movement.urgency} testId={`ward-ed-tier-${movement.id}`} />}
        // Audit CS3-09: the UMRN under the name, so two look-alike names on
        // a phone are told apart by a second identifier before a row is opened.
        name={
          <>
            <span>{patientInfo.formalName}</span>
            {/* DA-055: the hospital number on its own line, with the same-name tag beside it. */}
            <span className={styles.phoneUmrnLine}>
              <span className={styles.phoneUmrn}>{patientInfo.umrn}</span>
              <SameNameTag show={ctx.sameNames.has(movement.id)} testId={`ward-ed-same-name-${movement.id}`} />
            </span>
          </>
        }
        meta={
          <>
            {/* DA-067: "Move late" leads the line under the time, with its amber mark. */}
            {moveLate ? (
              <span data-testid={`ward-ed-move-late-${movement.id}`}>
                <StatusGlyph tone="warning" size={8} /> {moveLate}
                {" · "}
              </span>
            ) : null}
            <EdFormLine movement={movement} ctx={ctx} />
            {metaWords}
          </>
        }
        value={
          <>
            <Units>
              {minutesInDepartment === undefined ? ED_ARRIVAL_NOT_RECORDED : splitDuration(minutesInDepartment)}
            </Units>
            {phoneOverTarget ? <span className="sr-only"> · at or over the access target</span> : null}
          </>
        }
        time={isPhone ? phoneNextLabel : undefined}
        action={
          !isPhone && nextAction && !movement.closure
            ? { label: nextAction.label, disabledReason: nextAction.blocked, onAction: nextAction.run }
            : undefined
        }
        onSelect={() => {
          setPhoneSheetReason(undefined);
          setPhoneSheetFor(movement.id);
        }}
      />
      {personSheet}
    </Fragment>
  );
}
