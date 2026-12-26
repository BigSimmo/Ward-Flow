"use client";

import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { edWaitStart, edWaitWords } from "@/components/ward-management/ward-shared-figures";
import { StatusGlyph, durMinutes, Units } from "@/components/wf";

import { rowTone, type HandoverColumn, type HandoverColumnId } from "./handover-columns";
import { handoverStatusLabel, dueParts, nextStep } from "./handover-model";
import { handoverFormEnd } from "./handover-form-warning";
import styles from "./handover-refined.module.css";

/**
 * Handover redesign (Josh, 1 Nov 2026): the on-screen columns. Status and Next step merge into one
 * "Next step" column (the action, then the stage and owner), and what is due rides under the wait,
 * so the eye reads one time column, not two. The print sheet keeps every chosen column as it was.
 */
export function screenColumnsFor(columns: HandoverColumn[], columnIds: readonly HandoverColumnId[]): HandoverColumn[] {
  if (!(columnIds.includes("st") && columnIds.includes("next"))) return columns;
  const merged: HandoverColumn[] = [
    ...columns.filter((column) => column.id === "pt"),
    {
      id: "next",
      header: "Next step",
      width: 330,
      cell: (row, cellCtx) => {
        const step = nextStep(row, cellCtx.now, cellCtx.cutoff, cellCtx.readyBeds, cellCtx.face);
        const end = handoverFormEnd(row, cellCtx.now, cellCtx.thresholds);
        return (
          <span className={styles.two}>
            <span className={styles.stepLine} title={step.text}>
              <StatusGlyph tone={rowTone(row, cellCtx)} size={9} />
              <span className={styles.trunc}>{step.text}</span>
            </span>
            <span
              className={`${styles.sub} ${styles.trunc}`}
              title={`${end?.text ?? handoverStatusLabel(row)} · ${row.ownerShort}`}
            >
              {end ? (
                <>
                  <StatusGlyph tone={end.tone} size={8} /> {end.text}
                </>
              ) : (
                handoverStatusLabel(row)
              )}{" "}
              · <SpelledCodes text={row.ownerShort} />
            </span>
          </span>
        );
      },
      paper: () => "",
    },
    ...columns.filter((column) => column.id !== "pt" && column.id !== "st" && column.id !== "next"),
  ];
  // Round 5: what is due rides under the wait, so the eye reads one time column, not two. Only
  // when both are chosen: with Waiting hidden, Due keeps its own column; with Due hidden, no due line.
  const dueUnderWait = columnIds.includes("wait") && columnIds.includes("due");
  return merged
    .filter((column) => !(dueUnderWait && column.id === "due"))
    .map((column) =>
      column.id === "wait"
        ? {
            ...column,
            header: "Waiting",
            // B-8, A-13: wide enough that "since 11:46 pm yesterday" and "Pull expired 10 min" keep one line.
            width: 205,
            cell: (row, cellCtx) => {
              const due = dueUnderWait
                ? dueParts(row, cellCtx.now, cellCtx.dayZero, cellCtx.thresholds, cellCtx.face)
                : null;
              const start = edWaitStart(row);
              return (
                <span className={styles.two}>
                  <b className={styles.mono}>
                    <Units>{edWaitWords(row.movement, cellCtx.now, durMinutes)}</Units>
                  </b>
                  {due ? (
                    <span className={`${styles.sub} ${styles.dueSub}`} title={`${due.what} ${due.when}`}>
                      <StatusGlyph
                        tone={
                          due.what.startsWith("Pull")
                            ? "warning"
                            : (handoverFormEnd(row, cellCtx.now, cellCtx.thresholds)?.tone ?? "neutral")
                        }
                        size={8}
                      />
                      <span className={styles.trunc}>
                        {due.what} <b className={styles.mono}>{due.when}</b>
                      </span>
                    </span>
                  ) : start === undefined ? null : (
                    <span className={`${styles.sub} ${styles.mono} ${styles.trunc} ${styles.sinceWrap}`}>
                      {/* The time keeps its am/pm when the line wraps ("since 10:32 pm / yesterday"). */}
                      since {formatInstantWithDay(start, cellCtx.now).replace(/ (am|pm)\b/u, "\u00a0$1")}
                    </span>
                  )}
                </span>
              );
            },
          }
        : column.id === "route"
          ? { ...column, header: "From → to", width: 200 }
          : column,
    );
}
