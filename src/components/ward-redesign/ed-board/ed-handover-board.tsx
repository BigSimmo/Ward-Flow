"use client";

// ED handover table, mock-up round 2 (Josh, 1 Nov 2026). The desktop board as the department's
// handover table, in the pattern of the rebuilt Waiting page: a card head with the title, count,
// search and order; the filter chips and tier key under it; quiet capital column heads; rows grouped
// by time in the department; and an Enlarge button that gives the table the whole screen.
import { ChevronDown, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button, PortraitRail, Segmented, StatusGlyph } from "@/components/wf";
import { EdBoardChips } from "@/components/ward-management/ed/ed-board-chips";
import { EdNeedsYou } from "@/components/ward-management/ed/ed-needs-you";
import type { EdScreenContext } from "@/components/ward-management/ed/ed-screen-context";
import styles from "@/components/ward-management/ed/ed.module.css";
import { recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { splitDuration } from "@/components/ward-management/ward-clock";
import { SearchField } from "@/components/ward-redesign/parts/search-field";
import { renderEdBoardRow } from "./ed-screen-board-row";
import { HandoverPreviewProvider, TierBarsKey } from "./ed-handover-preview";
import redesign from "./ed-board-redesign.module.css";
import { minutesInEdUntil } from "@/components/ward-management/ward-shared-figures";

const COLUMNS = ["Patient", "In ED", "Bay", "Presentation", "Form", "Checks", "Referral", "Next"] as const;

type Band = {
  id: string;
  title: string;
  note?: string;
  tone?: "danger" | "warning";
  test: (minutes: number | undefined) => boolean;
};

export function EdHandoverBoard({ ctx }: { ctx: EdScreenContext }) {
  const {
    needsRailSlides,
    needsYouItems,
    needsRailOpen,
    setNeedsRailOpen,
    fullscreenBoard,
    setFullscreenBoard,
    patients,
    visiblePatients,
    patientQuery,
    setPatientQuery,
    patientSort,
    setPatientSort,
    boardMatchCount,
    accessTarget,
    now,
  } = ctx;
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  // The enlarged table covers the page; Escape gives the page back.
  useEffect(() => {
    if (!fullscreenBoard) return;
    const onKey = (event: KeyboardEvent) => {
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

  // Item 2c (D-296): undefined when no ED arrival time is recorded. Such a person sits in the
  // lowest band (leaving them out would drop them from the table) and never counts as its longest.
  const minutesOf = (movement: (typeof visiblePatients)[number]) =>
    minutesInEdUntil(movement, Math.min(now, recordedEdDeparture(movement) ?? now));
  const bands: Band[] = [
    {
      id: "over",
      title: `Over ${Math.round(accessTarget / 60)} hours`,
      note: "past the access target",
      tone: "danger",
      test: (minutes) => minutes !== undefined && minutes >= accessTarget,
    },
    {
      id: "eight",
      title: `8 to ${Math.round(accessTarget / 60)} hours`,
      tone: "warning",
      test: (m) => m !== undefined && m >= 480 && m < accessTarget,
    },
    { id: "under", title: "Under 8 hours", test: (minutes) => minutes === undefined || minutes < 480 },
  ];

  /** A2: the open person sheet renders after the table, never inside a table row. */
  let sheet: ReactNode = null;
  const renderRow = (movement: (typeof visiblePatients)[number]) =>
    renderEdBoardRow(movement, ctx, (next) => {
      sheet = next;
    });

  const body: ReactNode[] = [];
  if (patientSort === "longest") {
    for (const band of bands) {
      const list = visiblePatients.filter((movement) => band.test(minutesOf(movement)));
      if (list.length === 0) continue;
      // The first recorded wait in the band's order, as before; an unknown arrival is skipped.
      const bandLongest = list.map(minutesOf).find((minutes) => minutes !== undefined);
      const open = !folded[band.id];
      body.push(
        <tr key={`band-${band.id}`} className={redesign.bandRow} data-open={open || undefined}>
          <td colSpan={COLUMNS.length}>
            <button
              type="button"
              className={redesign.bandButton}
              aria-expanded={open}
              onClick={() => setFolded((current) => ({ ...current, [band.id]: open }))}
            >
              <ChevronDown size={14} aria-hidden="true" className={open ? undefined : redesign.bandFolded} />
              {band.tone ? <StatusGlyph tone={band.tone} size={9} /> : null}
              <span className={redesign.bandTitle}>{band.title}</span>
              <span className={redesign.bandCount}>{list.length}</span>
              {band.note ? <span className={redesign.bandNote}>{band.note}</span> : null}
              {bandLongest === undefined ? null : (
                <span className={redesign.bandLongest}>
                  Longest <b>{splitDuration(bandLongest)}</b>
                </span>
              )}
            </button>
          </td>
        </tr>,
      );
      if (open) body.push(...list.map(renderRow));
    }
  } else {
    body.push(...visiblePatients.map(renderRow));
  }

  const filtered = boardMatchCount !== patients.length;
  const orderWords =
    patientSort === "longest"
      ? "Longest in ED first"
      : patientSort === "name"
        ? "A to Z by surname"
        : "In current order";

  return (
    <section
      aria-label="This department's patients"
      data-pane="board"
      className={`${styles.panel} ${styles.full} ${styles.listSection} ${redesign.handover}`}
      data-enlarged={fullscreenBoard ? "true" : undefined}
    >
      <div className={redesign.handoverHead}>
        <div className={redesign.handoverTitle}>
          <h2>
            ED handover{" "}
            <span className={redesign.handoverCount}>
              {filtered ? `${boardMatchCount} of ${patients.length}` : patients.length}
            </span>
          </h2>
          <p>{orderWords}</p>
        </div>
        <div className={redesign.handoverTools}>
          {/* D-91: the one page search field. */}
          <SearchField
            className={redesign.handoverSearch}
            label="Find a patient or UMRN"
            placeholder="Name or UMRN"
            value={patientQuery}
            onValueChange={setPatientQuery}
          />
          <Segmented<string>
            label="Order"
            size="sm"
            value={patientSort}
            onChange={setPatientSort}
            items={[
              { id: "longest", label: "Longest in ED" },
              { id: "name", label: "Name" },
              { id: "current", label: "Current order" },
            ]}
          />
          {needsRailSlides && !fullscreenBoard ? (
            <PortraitRail
              title="My list"
              summary={String(needsYouItems.length)}
              open={needsRailOpen}
              onOpenChange={setNeedsRailOpen}
            >
              <EdNeedsYou items={needsYouItems} framed={false} />
            </PortraitRail>
          ) : null}
          <Button
            variant={fullscreenBoard ? "pri" : "sec"}
            size="md"
            icon={fullscreenBoard ? Minimize2 : Maximize2}
            aria-pressed={fullscreenBoard}
            onClick={() => setFullscreenBoard((previous) => !previous)}
            title={fullscreenBoard ? "Back to the page (Esc)" : "Show the table on the whole screen"}
          >
            {fullscreenBoard ? "Exit full screen" : "Enlarge"}
          </Button>
        </div>
      </div>
      <div className={redesign.handoverFilters}>
        <EdBoardChips ctx={ctx} />
      </div>
      <div className={redesign.handoverKey}>
        <TierBarsKey />
        {filtered ? <span>Filters highlight; everyone stays on the table</span> : null}
      </div>
      {patients.length === 0 ? (
        <p className={styles.placeholder}>
          Nobody is on this department&apos;s psychiatry list. Absence here means none is recorded, not that the
          department is empty.
        </p>
      ) : (
        <HandoverPreviewProvider>
          {boardMatchCount === 0 ? (
            <p className={styles.noPatientMatches}>
              Nobody matches this search and filter. Everyone stays below, dimmed.
            </p>
          ) : null}
          <div className={redesign.handoverScroll}>
            <table
              className={`${styles.a2Table} ${redesign.handoverTable}`}
              data-columns="handover"
              aria-label={`Emergency department handover, ${orderWords.toLowerCase()}`}
            >
              <colgroup>
                {COLUMNS.map((column) => (
                  <col key={column} data-col={column} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {COLUMNS.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>{body}</tbody>
            </table>
          </div>
          {sheet}
        </HandoverPreviewProvider>
      )}
    </section>
  );
}
