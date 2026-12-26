"use client";

// "ED psychiatry": the department's board, with its filters, search and sort, as a table on wider
// screens and a list on a phone. Split out of `ed-screen.tsx` unchanged (fix list 2.5 and 9.6,
// 15 Oct 2026).
import { Maximize2, Minimize } from "lucide-react";
import type { ReactNode } from "react";
import { SearchField, Segmented, FullScreenFrame, FullScreenMarkSlot } from "@/components/wf";
import { EdBoardChips } from "./ed-board-chips";
import { renderEdBoardRow } from "./ed-screen-board-row";
import { EdTier } from "./ed-handover-cells";
import type { EdScreenContext } from "./ed-screen-context";
import { edBoardRowsInGroups, SameNameTag } from "./ed-standing-groups";
import styles from "./ed.module.css";
import { TierKey } from "../tier-key";
import { EdHandoverBoard } from "./ed-handover-board";
import { EdCrewsWaitingLine } from "@/components/ward-management/ed-crews-waiting-line";
import { formatInstantWithDay, splitDuration } from "@/components/ward-management/ward-clock";
import { patientIdentityLine } from "@/components/ward-management/ward-patient-resolver";

export function EdBoardSection({ ctx }: { ctx: EdScreenContext }) {
  const {
    boardTable,
    isPhone,
    isTabletPortrait,
    fullscreenBoard,
    setFullscreenBoard,
    patients,
    visiblePatients,
    patientQuery,
    setPatientQuery,
    patientSort,
    setPatientSort,
    hasBoardDrafts,
    boardMatchCount,
    acceptedNotPulled,
    now,
  } = ctx;
  const sentForBed = ctx.sentForBed.filter((sent) => !acceptedNotPulled.includes(sent));
  // A-11: the same people the hero counts, so the two figures agree.
  const listed = patients.length + acceptedNotPulled.length;
  // Handover mock-up (Josh, 1 Nov 2026): the wider-screen table is the department's handover table.
  if (boardTable && !isTabletPortrait) return <EdHandoverBoard ctx={ctx} />;
  return (
    // D-192 (shared design parts item 7, F-39): the handover view and larger screen mode carry the
    // synthetic-data mark, in the title row left of the exit control.
    <FullScreenFrame
      as="section"
      enlarged={fullscreenBoard}
      aria-label="This department's patients"
      data-pane="board"
      className={`${styles.panel} ${styles.full} ${styles.listSection}${!boardTable && fullscreenBoard ? ` ${styles.fullscreenBoard}` : ""}`}
      data-handover-view={boardTable && fullscreenBoard ? "true" : undefined}
    >
      <div className={styles.ph}>
        <h2>ED psychiatry</h2>
        <div className={styles.phActions}>
          <FullScreenMarkSlot />
          {/* Audit four 64: one Enlarge, on the tab row. This head control stays only as the way back out. */}
          {fullscreenBoard ? (
            <button
              type="button"
              className={styles.fullscreenToggleBtn}
              onClick={() => setFullscreenBoard((prev) => !prev)}
              aria-label={
                boardTable
                  ? fullscreenBoard
                    ? "Exit handover view"
                    : "Handover view, full width"
                  : fullscreenBoard
                    ? "Exit larger screen mode"
                    : "Larger screen mode"
              }
              title={fullscreenBoard ? "Exit larger screen mode (Esc)" : "Expand board to larger screen mode"}
            >
              {fullscreenBoard ? (
                <Minimize className={styles.expandIcon} size={14} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Maximize2 className={styles.expandIcon} size={14} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {boardTable
                  ? fullscreenBoard
                    ? "Exit handover view"
                    : "Handover view"
                  : fullscreenBoard
                    ? "Exit larger screen"
                    : "Larger screen mode"}
              </span>
            </button>
          ) : null}
          <span className={styles.count}>
            <b>{listed}</b> {listed === 1 ? "person" : "people"}
          </span>
        </div>
        <EdCrewsWaitingLine movements={patients} now={now} wide />
      </div>
      {/* C1 (phone simplification, 19 Oct 2026): on a phone the chips fold into the Filter button
          beside Board, Needs you and Lists (ed-screen-phone.tsx). */}
      {isPhone ? null : <EdBoardChips ctx={ctx} />}
      <div className={styles.boardTools}>
        {/* D-91: the kit's one page search field. Search highlights like the chips, so the "of … match"
            line beside it stays the count; the placeholder names what is searched, with no "…". */}
        <SearchField
          className={styles.patientSearch}
          label="Find a patient or UMRN"
          placeholder="Name or UMRN"
          value={patientQuery}
          onValueChange={setPatientQuery}
        />
        {boardTable ? (
          // Final round (31 Oct 2026): the kit's Segmented sort, as the other redesigned pages' sorts
          // (Patients, Transport), in place of a browser-default select. Same three orders.
          <span className={styles.patientSort}>
            <span aria-hidden="true">Sort</span>
            <Segmented<string>
              label="Sort patients"
              size="sm"
              value={patientSort}
              onChange={setPatientSort}
              // D-276: the same two orders as the laptop board's column heads (D-270 dropped "Current order").
              items={[
                { id: "longest", label: "Longest in ED" },
                { id: "name", label: "Patient name" },
              ]}
            />
          </span>
        ) : null}
        <span className={styles.draftNote} role="status">
          {/* Overall review (20 Oct 2026): says something only when there is something unsaved;
              "Draft fields · This screen only" meant nothing to a clinician. */}
          {hasBoardDrafts ? "Unsaved changes · This screen only" : null}
        </span>
        <span className={styles.boardResult} role="status">
          {boardMatchCount !== patients.length ? (
            <>
              <span className={styles.boardHint}>Filters highlight, everyone stays</span>{" "}
            </>
          ) : null}
          <b>{boardMatchCount}</b> of {patients.length} match<span className="sr-only"> · Synthetic data</span>
        </span>
      </div>
      {sentForBed.length > 0 ? (
        // WT-04 (walk-through, 26 Oct 2026): a bed request shows from Send, before any journey.
        <div className={styles.sentForBed} data-testid="ed-sent-for-bed">
          <h3 className={styles.sentForBedHeading}>
            Asked for a ward bed, no movement yet <b>{sentForBed.length}</b>
          </h3>
          <ul aria-label="Asked for a ward bed, no movement yet">
            {sentForBed.map((sent) => (
              <li key={sent.id}>
                <span className={styles.sentForBedName}>
                  {patientIdentityLine(sent.person)}{" "}
                  <SameNameTag show={ctx.sameNames.has(sent.id)} testId={`ward-ed-same-name-${sent.id}`} />
                </span>
                <span>{sent.wards.map((ward) => `${ward.name}, ${ward.state}`).join(" · ")}</span>
                <span className={styles.sentForBedClock}>
                  Sent {formatInstantWithDay(sent.sentAt, now)} · {splitDuration(sent.waitedMinutes)} since sent
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {listed === 0 ? (
        <p className={styles.placeholder}>Nobody recorded on this department&apos;s psychiatry list.</p>
      ) : (
        (() => {
          /** A2: the open person sheet renders after the table, never inside a table row. */
          let a2Sheet: ReactNode = null;
          const renderBoardRow = (movement: (typeof visiblePatients)[number]) =>
            renderEdBoardRow(movement, ctx, (sheet) => {
              a2Sheet = sheet;
            });
          if (boardTable) {
            const columns = isTabletPortrait
              ? ["T", "Patient", "In ED", "Referral", "Next"]
              : ["T", "Patient", "In ED", "Form", "Cleared", "Review", "Referral", "Next"];
            return (
              <>
                {boardMatchCount === 0 ? (
                  <p className={styles.noPatientMatches}>Nobody matches. Everyone stays below, dimmed.</p>
                ) : null}
                <TierKey />
                <table
                  className={styles.a2Table}
                  data-columns={isTabletPortrait ? "priority" : "all"}
                  // Item 4: the name follows the Sort choice, so it never claims an order the rows lack.
                  aria-label={`Emergency department board, ${
                    patientSort === "longest"
                      ? "longest in ED first"
                      : patientSort === "name"
                        ? "A to Z by patient name"
                        : "in current order"
                  }`}
                >
                  <colgroup>
                    {columns.map((column) => (
                      <col key={column} data-col={column} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      {columns.map((column) => (
                        <th key={column} scope="col">
                          {column === "T" ? <abbr title="Tier">T</abbr> : column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {edBoardRowsInGroups(visiblePatients, renderBoardRow, ({ id, title, count }) => (
                      <tr key={`group-${id}`} data-testid={`ward-ed-group-${id}`}>
                        <th colSpan={columns.length} scope="colgroup" className={styles.standingHead}>
                          {title} <b>{count}</b>
                        </th>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {a2Sheet}
              </>
            );
          }
          return (
            <>
              {boardMatchCount === 0 ? (
                <p className={styles.noPatientMatches}>Nobody matches. Everyone stays below, dimmed.</p>
              ) : null}
              <div>
                <div className={styles.phoneListHead}>
                  <span>On the board {listed}</span>
                  <small data-testid="ward-tier-key">
                    <b>T1</b> most urgent to <b>T3</b> least
                  </small>
                </div>
                <ul className={styles.phoneBoardList} aria-label="Emergency department board">
                  {edBoardRowsInGroups(visiblePatients, renderBoardRow, ({ id, title, count }) => (
                    <li key={`group-${id}`} className={styles.standingHead} data-testid={`ward-ed-group-${id}`}>
                      {title} <b>{count}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          );
        })()
      )}
      {acceptedNotPulled.length > 0 ? (
        // DA-064: the group the laptop board already has, under the same words.
        <div className={styles.sentForBed} data-testid="ed-accepted-not-pulled">
          <h3 className={styles.sentForBedHeading}>
            Accepted, bed not pulled yet <b>{acceptedNotPulled.length}</b>
          </h3>
          <ul aria-label="Accepted, bed not pulled yet">
            {acceptedNotPulled.map((sent) => (
              <li key={sent.id} data-testid={`ward-ed-accepted-${sent.id}`}>
                <EdTier urgency={sent.urgency} />
                <span className={styles.sentForBedName}>{patientIdentityLine(sent.person)}</span>
                <span>{sent.acceptedBy}</span>
                <span className={styles.sentForBedClock}>
                  Sent {formatInstantWithDay(sent.sentAt, now)} · {splitDuration(sent.waitedMinutes)} since sent
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </FullScreenFrame>
  );
}
