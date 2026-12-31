"use client";

// ED handover table (Josh, 1 Nov 2026), built from the approved mock-up in
// `ward-redesign/ed-board/ed-handover-board.tsx`. The desktop board as the department's
// handover table, in the pattern of the rebuilt Waiting page: a card head with the title, count,
// search and order; the filter chips and tier key under it; quiet capital column heads; rows grouped
// by time in the department; and an Enlarge button that gives the table the whole screen.
import { ChevronDown, ChevronUp, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, SearchField, FullScreenFrame, FullScreenMarkSlot, Units } from "@/components/wf";
import { hasOpenSheet } from "@/components/wf/sheet-focus";
import { EdInDepartment, EdSentForBed } from "./ed-sent-for-bed";
import { EdBoardChips } from "./ed-board-chips";
import { EdTier } from "./ed-handover-cells";
import type { EdScreenContext } from "./ed-screen-context";
import styles from "./ed.module.css";
import { recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { formatInstantWithDay, formatSheetMoment, splitDuration } from "@/components/ward-management/ward-clock";
import { ED_SEVERE_PRESSURE_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { movementUmrn } from "@/components/ward-management/ward-patient-resolver";
import { edStageLabel } from "./ed-referral-status";
import { ListShareMenu } from "../ward-list-share-menu-lazy";
import { renderEdBoardRow } from "./ed-screen-board-row";
import { edBoardGroups } from "./ed-standing-groups";
import { TierKeyTip } from "../tier-key";
import { patientAgeText } from "@/components/ward-management/ward-patients";
import handover from "./ed-handover.module.css";
import { EdCrewsWaitingLine } from "@/components/ward-management/ed-crews-waiting-line";
import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import { usePrinting } from "@/components/ward-management/use-printing";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { ED_ARRIVAL_NOT_RECORDED, minutesInEdUntil } from "@/components/ward-management/ward-shared-figures";

const COLUMNS = ["Patient", "In ED", "Presentation", "Form", "Checks", "Referral", "Next"] as const;

type Band = {
  id: string;
  title: string;
  note?: string;
  test: (minutes: number | undefined) => boolean;
};

/** The longest-first bands, top to bottom; each person sits in exactly one. */
export function edHandoverBands(accessTarget: number): readonly Band[] {
  return [
    {
      id: "unrecorded",
      title: ED_ARRIVAL_NOT_RECORDED,
      note: "wait unknown",
      test: (minutes) => minutes === undefined,
    },
    {
      id: "over",
      title: `Over ${Math.round(accessTarget / 60)} hours`,
      note: "over the access target",
      test: (minutes) => minutes !== undefined && minutes >= accessTarget,
    },
    {
      id: "eight",
      title: `${ED_SEVERE_PRESSURE_WAIT_MINUTES / 60} to ${Math.round(accessTarget / 60)} hours`,
      test: (m) => m !== undefined && m >= ED_SEVERE_PRESSURE_WAIT_MINUTES && m < accessTarget,
    },
    {
      id: "under",
      title: `Under ${ED_SEVERE_PRESSURE_WAIT_MINUTES / 60} hours`,
      test: (minutes) => minutes !== undefined && minutes < ED_SEVERE_PRESSURE_WAIT_MINUTES,
    },
  ];
}

export function EdHandoverBoard({ ctx }: { ctx: EdScreenContext }) {
  const zone = useClockZoneLabel();
  const {
    fullscreenBoard,
    setFullscreenBoard,
    patients,
    visiblePatients,
    patientQuery,
    setPatientQuery,
    patientSort,
    setPatientSort,
    boardMatchCount,
    isBoardRowDim,
    accessTarget,
    now,
  } = ctx;
  const printing = usePrinting();
  const searching = patientQuery.trim() !== "";
  // REG-237: a search moves to its first match, which can sit below the fold of a long board.
  const rowsRef = useRef<HTMLTableSectionElement>(null);
  useEffect(() => {
    if (!searching) return;
    rowsRef.current
      ?.querySelector('tr[data-testid^="ward-ed-patient-"]:not([data-dim])')
      ?.scrollIntoView({ block: "nearest", behavior: wardScrollBehavior() });
  }, [patientQuery, searching]);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  // The enlarged table covers the page; Escape gives the page back.
  useEffect(() => {
    if (!fullscreenBoard) return;
    const onKey = (event: KeyboardEvent) => {
      // An Escape a sheet on top (the person sheet) takes is not the board's: one Escape, one layer.
      if (event.defaultPrevented || hasOpenSheet()) return;
      if (event.key === "Escape" && !document.querySelector("[role=alertdialog],[role=menu]"))
        setFullscreenBoard(false);
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [fullscreenBoard, setFullscreenBoard]);

  // Item 2c (D-296): undefined when no ED arrival time is recorded. D-331 (Josh, 2 Dec 2026): such a
  // person gets their own band at the top, so a printed list never files them under the calm band.
  const minutesOf = (movement: (typeof visiblePatients)[number]) =>
    minutesInEdUntil(movement, Math.min(now, recordedEdDeparture(movement) ?? now));
  const bands = edHandoverBands(accessTarget);

  // Export (feature 44): everyone on the table (filters only highlight), never names; the builder
  // loads on the click.
  const exportList = async () => {
    const lookup = { patients: ctx.registryPatients, referrals: ctx.referrals, movements: ctx.movements };
    (await import("./ed-export")).downloadEdList(
      visiblePatients,
      {
        department: ctx.department.name,
        umrnOf: (movement) => movementUmrn(movement, lookup),
        // B3 (D-21): no ED bay is recorded, so the Bay column says so rather than inventing one.
        bayOf: () => "Not recorded",
        stageOf: (movement) => edStageLabel(movement.stage),
        minutesOf,
        at: (instant) => formatSheetMoment(instant, ctx.dayZero),
      },
      {
        asAt: formatSheetMoment(now, ctx.dayZero, { includeYearAndZone: true, zone }),
        scope: `${ctx.department.name} psychiatry list; everyone on the table, regardless of search or highlights`,
      },
    );
  };

  /** A2: the open person sheet renders after the table, never inside a table row. */
  let sheet: ReactNode = null;
  const renderRow = (movement: (typeof visiblePatients)[number]) =>
    renderEdBoardRow(movement, ctx, (next) => {
      sheet = next;
    });

  const isOpen = (id: string) => printing || !folded[id];
  const bandHead = ({ id, title, note }: Omit<Band, "test">, count: number, longest?: number, holdsMatch = false) => {
    const open = holdsMatch || isOpen(id);
    return (
      <tr key={`band-${id}`} className={handover.bandRow} data-open={open || undefined}>
        <td colSpan={COLUMNS.length}>
          <button
            type="button"
            className={handover.bandButton}
            aria-expanded={open}
            onClick={() => setFolded((current) => ({ ...current, [id]: open }))}
          >
            <ChevronDown size={14} aria-hidden="true" className={open ? undefined : handover.bandFolded} />
            <span className={handover.bandTitle}>{title}</span>
            <span className={handover.bandCount}>{count}</span>
            {note ? <span className={handover.bandNote}>{note}</span> : null}
            {longest === undefined ? null : (
              <span className={handover.bandLongest}>
                Longest in ED{" "}
                <b>
                  <Units>{splitDuration(longest)}</Units>
                </b>
              </span>
            )}
          </button>
        </td>
      </tr>
    );
  };

  const body: ReactNode[] = [];
  // Q13 (26 Dec 2026): the bands are waits, so only people waiting here are in them.
  const { waiting, groups } = edBoardGroups(visiblePatients);
  if (patientSort === "longest") {
    for (const band of bands) {
      const list = waiting.filter((movement) => band.test(minutesOf(movement)));
      if (list.length === 0) continue;
      // The first recorded wait in the band's order, as before; an unknown arrival is skipped.
      const bandLongest = list.map(minutesOf).find((minutes) => minutes !== undefined);
      // REG-237: a search opens a folded band that holds a match, so the match can be reached.
      const holdsMatch = searching && list.some((movement) => !isBoardRowDim(movement));
      body.push(bandHead(band, list.length, bandLongest, holdsMatch));
      if (holdsMatch || isOpen(band.id)) body.push(...list.map(renderRow));
    }
  } else {
    body.push(...waiting.map(renderRow));
  }
  // DA-064: a ward has accepted them and no bed is pulled, so no movement (and no row above) exists
  // yet. The hero counts them, so the board lists them too.
  const accepted = ctx.sentForBed.filter((sent) => sent.acceptedBy !== undefined);
  if (accepted.length > 0) {
    body.push(bandHead({ id: "accepted", title: "Accepted, bed not pulled yet" }, accepted.length));
    if (isOpen("accepted"))
      body.push(
        ...accepted.map(({ id, person, urgency, acceptedBy, sentAt, waitedMinutes }) => (
          <tr key={id} className={styles.a2Row} data-testid={`ward-ed-accepted-${id}`}>
            <td className={styles.a2Patient}>
              <span className={handover.nameLine}>
                <EdTier urgency={urgency} />
                <b className={handover.acceptedName}>{person.formalName}</b>
              </span>
              <span className={styles.a2Sub}>
                {person.umrn}
                {person.patient ? patientAgeText(person.patient, ctx.dayZero, now) : null}
                {person.genderOrSex ? ` · ${person.genderOrSex}` : null}
              </span>
            </td>
            <td className={styles.a2Wait}>
              <span className={styles.a2Sub}>Sent {formatInstantWithDay(sentAt, now)}</span>
              <span className={styles.a2Sub}>{splitDuration(waitedMinutes)} since sent</span>
            </td>
            <td colSpan={3} />
            <td>
              <span className={styles.a2Referral}>
                <span className={styles.a2ReferralTitle}>{acceptedBy}</span>
                <span className={styles.a2ReferralLine}>Accepted, bed not pulled yet</span>
              </span>
            </td>
            <td className={handover.acceptedNext}>Pull the bed from Home</td>
          </tr>
        )),
      );
  }
  // Q13: "Left, on the way" is always at the foot, so these groups follow everybody still here.
  for (const group of groups) {
    body.push(
      <tr key={`group-${group.id}`} className={handover.bandRow} data-testid={`ward-ed-group-${group.id}`}>
        <th colSpan={COLUMNS.length} scope="colgroup" className={styles.standingHead}>
          {group.title} <b>{group.people.length}</b>
        </th>
      </tr>,
      ...group.people.map(renderRow),
    );
  }

  const filtered = boardMatchCount !== patients.length;
  const ORDER_NAME: Record<string, string> = {
    longest: "longest in ED first",
    name: "A to Z by surname",
    current: "in current order",
  };

  return (
    // D-192 (shared design parts item 7, F-39): enlarged, the table covers the page footer, so the
    // frame draws the synthetic-data mark (on the filter row, under Exit full screen).
    <FullScreenFrame
      as="section"
      enlarged={fullscreenBoard}
      aria-label="This department's patients"
      data-pane="board"
      className={`${styles.panel} ${styles.full} ${styles.listSection} ${handover.handover}`}
      data-enlarged={fullscreenBoard ? "true" : undefined}
    >
      {/* UX review (D-270, pattern E): one row for the title, search and Export; one row of
          filters. Sort moves to the column heads, the key behind "?", Enlarge stays on the tab row. */}
      <div className={handover.handoverHead}>
        <div className={handover.handoverTitle}>
          {/* UX review 20 Nov 2026 (Josh "yes"): "On the board", since the page is already the ED's
              and "handover" is the print's word. */}
          {/* Audit two #61: the head carries no count; the chips and the table rows say who is here. */}
          <h2>On the board</h2>
          <EdCrewsWaitingLine movements={patients} now={now} />
        </div>
        <div className={handover.handoverTools}>
          {/* D-91: the one page search field. */}
          <SearchField
            className={handover.handoverSearch}
            label="Find a patient or UMRN"
            placeholder="Name or UMRN"
            value={patientQuery}
            onValueChange={setPatientQuery}
          />
          <ListShareMenu load={exportList} disabled={patients.length === 0} testId="ed-handover-share" />
          {/* Enlarge sits on the tab row; enlarged, the tab row is covered, so the way back sits here. */}
          {fullscreenBoard ? (
            <Button
              variant="pri"
              size="md"
              icon={Minimize2}
              aria-pressed
              onClick={() => setFullscreenBoard(false)}
              title="Back to the page (Esc)"
            >
              Exit full screen
            </Button>
          ) : null}
          {/* Audit two #77: the tier key is the kit's one InfoTip at the list head. */}
          <TierKeyTip />
        </div>
      </div>
      <div className={handover.handoverFilters}>
        <EdBoardChips ctx={ctx} />
        {filtered ? <span className={handover.filterNote}>Filters highlight; everyone stays on the table</span> : null}
        <span className={styles.boardResult} role="status">
          {filtered ? (
            <>
              <b>{boardMatchCount}</b> of {patients.length} match<span className="sr-only"> · Synthetic data</span>
            </>
          ) : null}
        </span>
        <FullScreenMarkSlot />
      </div>
      <EdInDepartment ctx={ctx} />
      {/* The accepted people have rows of their own in the table (DA-064), so they are left out here. */}
      <EdSentForBed ctx={ctx} omitAccepted />
      {body.length === 0 && ctx.boardTotal === 0 ? (
        <p className={styles.placeholder}>Nobody recorded on this department&apos;s psychiatry list.</p>
      ) : (
        <>
          {boardMatchCount === 0 && patients.length > 0 ? (
            <p className={styles.noPatientMatches}>Nobody matches. Everyone stays below, dimmed.</p>
          ) : null}
          <div className={handover.handoverScroll}>
            <table
              className={`${styles.a2Table} ${handover.handoverTable}`}
              data-columns="handover"
              aria-label={`Emergency department handover, ${ORDER_NAME[patientSort]}`}
            >
              <colgroup>
                {COLUMNS.map((column) => (
                  <col key={column} data-col={column} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {COLUMNS.map((column) => {
                    const sortId = column === "Patient" ? "name" : column === "In ED" ? "longest" : null;
                    // P-157: a repeated print heading drops buttons, so paper gets the plain word.
                    if (!sortId || printing) {
                      return (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      );
                    }
                    const active = patientSort === sortId;
                    return (
                      <th
                        key={column}
                        scope="col"
                        aria-sort={active ? (sortId === "name" ? "ascending" : "descending") : "none"}
                      >
                        <button
                          type="button"
                          className={handover.sortHead}
                          data-active={active ? "true" : undefined}
                          // D-270: "Current order" goes, so a head always picks its own order.
                          onClick={() => setPatientSort(sortId)}
                        >
                          {column}
                          {/* D-276: the arrow shows the order's direction: up for A to Z, down for longest first. */}
                          {sortId === "name" ? (
                            <ChevronUp size={12} strokeWidth={2} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody ref={rowsRef}>{body}</tbody>
            </table>
          </div>
          {sheet}
        </>
      )}
    </FullScreenFrame>
  );
}
