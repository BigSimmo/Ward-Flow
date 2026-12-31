"use client";

/**
 * Waiting redesign, round 4 (Josh, 31 Oct 2026): "Next 4 hours" as a named list rather than a
 * column chart. The old chart counted people per half hour and drew an "if nobody moves" line on a
 * second, unlabelled scale; a count does not say who to ring. This lists each person who passes
 * 8h or 24h in the next four hours, and each recorded legal time as typed that falls in the same
 * window, in time order, with a marker on a shared 0 to 4h track. A row opens that person.
 *
 * Positions are the clock compared with the recorded times. Nothing here is a countdown, and the
 * legal times are as typed, not legally checked.
 */
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { Clock8, FileClock, FileQuestion, Hourglass } from "lucide-react";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { StatusGlyph } from "@/components/wf";
import { H24, H8, OVER_24H, OVER_8H, RUNWAY_WINDOW, waitText, type BoardRow } from "./delays-board-model";
import { rowReason } from "./delays-board-stores";
import { ShowMoreRow } from "@/components/wf";
import { useWaitingDeskWords } from "./waiting-desk-words";
import { typedTimePhrase } from "@/components/ward-management/ward-legal-time-as-typed";
import { legalEndMissing, NO_END_TIME_RECORDED } from "@/components/ward-management/ward-legal-form-progression";
import styles from "./waiting-polish.module.css";
import { useShowAll } from "@/components/ward-management/use-printing";

type Crossing = {
  key: string;
  row: BoardRow;
  /** Minutes from now. */
  at: number;
  kind: "8h" | "24h" | "form";
};

const LIMIT = 8;

function nextCrossings(rows: readonly BoardRow[], window = RUNWAY_WINDOW): Crossing[] {
  const out: Crossing[] = [];
  for (const row of rows) {
    // BUGFIX (item 76): the 8h and 24h marks are time in ED, so only people still waiting in an ED
    // pass them, as the hero's "over 8h in ED" counts. A form's typed time counts for everyone.
    const inEd = isWaitingInEd(row.movement);
    if (inEd && !row.arrivalNotRecorded && row.waited < OVER_8H && OVER_8H - row.waited <= window)
      out.push({ key: `${row.movement.id}-8`, row, at: OVER_8H - row.waited, kind: "8h" });
    if (inEd && !row.arrivalNotRecorded && row.waited < OVER_24H && OVER_24H - row.waited <= window)
      out.push({ key: `${row.movement.id}-24`, row, at: OVER_24H - row.waited, kind: "24h" });
    if (row.dueIn !== undefined && row.dueIn > 0 && row.dueIn <= window && row.movement.legalForm)
      out.push({ key: `${row.movement.id}-form`, row, at: row.dueIn, kind: "form" });
  }
  return out.sort((a, b) => a.at - b.at || byRecordOrder(a.row.movement, b.row.movement));
}

// D-194 item 3 (review R5): reaching 24 hours is neutral, never act-now red. The count's words stay for the walk.
// Q15 (26 Dec 2026): nor is reaching 8 hours amber.
const TONE = { "8h": "neutral", "24h": "neutral", form: "info" } as const;

export function NextCrossings({
  rows,
  now,
  selectedId,
  onPick,
}: {
  rows: BoardRow[];
  now: Instant;
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  const patientOf = usePatientOf();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  // Role views (`waiting-desk-words.ts`): "on you" is said from the desk's side.
  const desk = useWaitingDeskWords();
  const [all, setAll] = useShowAll();
  const list = nextCrossings(rows);
  const pass8 = list.filter((item) => item.kind === "8h").length;
  const pass24 = list.filter((item) => item.kind === "24h").length;
  const forms = list.filter((item) => item.kind === "form").length;
  // P-251: a form with no end time typed can never fall in the window, so it is counted beside it.
  const noEnd = rows.filter((row) => legalEndMissing(row.movement)).length;
  const shown = all ? list : list.slice(0, LIMIT);
  // V1-49: the axis fits the data, now to the latest crossing rounded up to the hour, at least 2 h,
  // never past the 4 h window, so a short list does not sit in the first fifth of an empty track.
  const latest = list.length === 0 ? 0 : list[list.length - 1].at;
  const span = Math.min(RUNWAY_WINDOW, Math.max(120, Math.ceil(latest / 60) * 60));
  const hours = Array.from({ length: span / 60 + 1 }, (_, index) => index * 60);
  const x = (minutes: number) => `${(minutes / span) * 100}%`;
  const what = (item: Crossing) =>
    item.kind === "form"
      ? `Form ${item.row.movement.legalForm?.code ?? ""} ${typedTimePhrase(now + item.at, now, dayZero)}`
      : `Passes ${item.kind === "8h" ? H8 : H24} at ${formatInstantWithDay(now + item.at, now)}`;

  return (
    <div className={styles.nx} data-testid="delays-next-crossings">
      {/* Round 6 (Josh, 31 Oct 2026): one quiet summary row, each figure with its own icon. */}
      <div className={styles.nxSum} role="group" aria-label={`Next ${RUNWAY_WINDOW / 60} hours, if nobody moves`}>
        <span className={styles.nxStat} data-tone="neutral">
          <span className={styles.nxStatIcon} aria-hidden="true">
            <Clock8 size={15} aria-hidden="true" />
          </span>
          <b className={styles.nxSumN}>{pass8}</b>
          <span className={styles.nxSumL}>{`pass ${H8}`}</span>
        </span>
        <span className={styles.nxStat} data-tone="neutral">
          <span className={styles.nxStatIcon} aria-hidden="true">
            <Hourglass size={15} aria-hidden="true" />
          </span>
          <b className={styles.nxSumN}>{pass24}</b>
          <span className={styles.nxSumL}>{`pass ${H24}`}</span>
        </span>
        <span className={styles.nxStat} data-tone="info">
          <span className={styles.nxStatIcon} aria-hidden="true">
            <FileClock size={15} aria-hidden="true" />
          </span>
          <b className={styles.nxSumN}>{forms}</b>
          <span className={styles.nxSumL}>{forms === 1 ? "legal time" : "legal times"}</span>
        </span>
        {noEnd > 0 ? (
          <span className={styles.nxStat} data-tone="warning" data-testid="delays-no-end-time">
            <span className={styles.nxStatIcon} aria-hidden="true">
              <FileQuestion size={15} aria-hidden="true" />
            </span>
            <b className={styles.nxSumN}>{noEnd}</b>
            <span className={styles.nxSumL}>{NO_END_TIME_RECORDED.toLowerCase()}</span>
          </span>
        ) : null}
      </div>
      {list.length === 0 ? (
        <p
          className={styles.nxEmpty}
        >{`Nobody passes ${H8} or ${H24}, and no recorded legal time falls, in the next ${RUNWAY_WINDOW / 60} hours.`}</p>
      ) : (
        <ol className={styles.nxList} aria-label={`Next ${RUNWAY_WINDOW / 60} hours, in time order`}>
          <li className={styles.nxAxis} aria-hidden="true">
            <span />
            <span className={styles.nxTrack}>
              {hours.map((minutes) => (
                <span key={minutes} className={styles.nxTick} style={{ left: x(minutes) }}>
                  {minutes === 0 ? "Now" : formatInstantWithDay(now + minutes, now)}
                </span>
              ))}
            </span>
            <span />
          </li>
          {shown.map((item) => {
            const patient = patientOf(item.row.movement);
            return (
              <li key={item.key}>
                <button
                  type="button"
                  className={styles.nxRow}
                  aria-pressed={selectedId === item.row.movement.id}
                  onClick={() => onPick(item.row.movement.id)}
                >
                  <span className={styles.nxWho}>
                    <b>{patient.formalName}</b>
                    <small>{`${waitText(item.row)} now · ${rowReason(item.row, now, desk.causeTitle)}`}</small>
                  </span>
                  <span className={styles.nxTrack} aria-hidden="true">
                    {hours.map((minutes) => (
                      <span key={minutes} className={styles.nxGrid} style={{ left: x(minutes) }} />
                    ))}
                    <span className={styles.nxRun} data-tone={TONE[item.kind]} style={{ width: x(item.at) }} />
                    <span className={styles.nxMark} style={{ left: x(item.at) }}>
                      <StatusGlyph tone={TONE[item.kind]} size={10} />
                    </span>
                  </span>
                  <span className={styles.nxWhat}>
                    <StatusGlyph tone={TONE[item.kind]} size={9} />
                    {what(item)}
                  </span>
                  {/* Named by its visible text plus this (axe label-content-name-mismatch, A6-F04). */}
                  <span className="sr-only">. Open their row</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {list.length > LIMIT ? (
        <ShowMoreRow onClick={() => setAll((current) => !current)} expanded={all}>
          {all ? "Show fewer" : `Show all ${list.length}`}
        </ShowMoreRow>
      ) : null}
    </div>
  );
}
