"use client";

/*
 * The Referrals tab's Answered list. An accepted referral nobody has taken yet is allocated from its
 * own row. The choice is kept in this browser with the team's answers (midland-decisions.ts).
 */

import { useState } from "react";
import { Button, Dialog, Radio, SrOnly, useOptionalToast } from "@/components/wf";
import { perthWeekdayTime } from "@/components/ward-management/ward-clock";
import { useWardClock } from "@/components/ward-management/ward-flow-provider";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { undoWindowUntil } from "@/components/ward-management/ward-undo-until";
import wt from "@/components/ward-management/ward-table/ward-table.module.css";
import {
  midlandClearCount,
  midlandSavedLine,
  onNextMidlandClear,
  recordMidlandDecision,
  undoMidlandDecision,
  useMidlandDecisions,
  type MidlandDecision,
} from "./midland-decisions";
import { STAFF } from "./midland-demo";
import { Person, Tag } from "./parts";
import { useMidlandBoardMoment } from "./use-midland-board-moment";
import { useMidlandDemo } from "./use-midland-demo";
import t from "./team-2026.module.css";

const NOT_ALLOCATED = "Not allocated yet";
const ACCEPTED_NOT_ALLOCATED = "Accepted, not allocated yet";
const ROOM = STAFF.filter((s) => s.load && s.today !== "leave");

type AnsweredRow = {
  key: string;
  n: string;
  u: string;
  ask: string;
  accepted: boolean;
  by: string;
  when: string;
  /** The answer in one line, as the phone row reads it. */
  line: string;
  /** Who has the client, or why the referral was declined; null while nobody does. */
  to: string | null;
  /** Writes the allocation; false when this browser could not store it. */
  allocate: (caseManager: string, now: number | undefined) => boolean;
  undo: () => void;
};

/** An answer given in this browser, as its row reads: "Accepted. Case manager: Byrne, Tom". */
function answerOf(decision: MidlandDecision): Pick<AnsweredRow, "accepted" | "to"> {
  if (decision.line.startsWith("Declined")) return { accepted: false, to: decision.line.replace(/^Declined:\s*/, "") };
  if (decision.line === ACCEPTED_NOT_ALLOCATED) return { accepted: true, to: null };
  return { accepted: true, to: decision.line.replace(/^Accepted\. [^:]+:\s*/, "") };
}

export function useAnsweredRows(): AnsweredRow[] {
  const { REFERRALS, ANSWERED } = useMidlandDemo();
  const decisions = useMidlandDecisions();
  return [
    ...REFERRALS.flatMap((r) => {
      const decision = decisions[r.id];
      if (!decision) return [];
      return {
        key: r.id,
        n: r.n,
        u: r.u,
        ask: r.ask,
        ...answerOf(decision),
        by: "You",
        when: perthWeekdayTime(new Date(decision.at)),
        line: decision.line,
        allocate: (caseManager: string) =>
          recordMidlandDecision(r.id, `Accepted. Case manager: ${caseManager}`, decision.at),
        undo: () => void recordMidlandDecision(r.id, decision.line, decision.at),
      };
    }),
    ...ANSWERED.map((s, index) => {
      const id = `allocated:${index}`;
      const allocatedTo = decisions[id]?.line;
      const waiting = s.to === NOT_ALLOCATED;
      return {
        key: s.u,
        n: s.n,
        u: s.u,
        ask: s.ask,
        accepted: s.ans === "Accepted",
        by: s.by,
        when: s.when,
        to: waiting ? (allocatedTo ?? null) : s.to,
        line: !waiting ? s.ans : allocatedTo ? `Accepted. Case manager: ${allocatedTo}` : ACCEPTED_NOT_ALLOCATED,
        allocate: (caseManager: string, now: number | undefined) => recordMidlandDecision(id, caseManager, now),
        undo: () => undoMidlandDecision(id),
      };
    }),
  ];
}

function AllocateDialog({ row, onClose }: { row: AnsweredRow; onClose: () => void }) {
  const [caseManager, setCaseManager] = useState<string | null>(null);
  const toast = useOptionalToast();
  const clock = useWardClock(Number.NaN);
  const boardMoment = useMidlandBoardMoment();
  const allocate = () => {
    if (caseManager === null) return;
    const persisted = row.allocate(caseManager, boardMoment);
    const offeredAt = midlandClearCount();
    const pushed = toast?.push({
      tone: persisted ? "success" : "warning",
      title: `Allocated ${row.n} to ${caseManager}`,
      body: midlandSavedLine(false, persisted),
      undo: {
        ...(Number.isFinite(clock) ? { until: undoWindowUntil(clock) } : {}),
        durationMs: UNDO_WINDOW_TOAST_MS,
        onUndo: () => {
          if (midlandClearCount() === offeredAt) row.undo();
        },
      },
    });
    if (pushed && toast) onNextMidlandClear(() => toast.dismiss(pushed));
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Allocate ${row.n}`}
      size="sm"
      primary={{
        label: "Allocate",
        onAction: allocate,
        disabledReason: caseManager ? undefined : "Choose a case manager first",
      }}
    >
      <fieldset className={t.field}>
        <legend>Case manager</legend>
        {ROOM.map((s) => (
          <Radio
            key={s.id}
            name="allocate-case-manager"
            value={s.name}
            checked={caseManager === s.name}
            onChange={() => setCaseManager(s.name)}
            label={`${s.name} · ${s.load} of ${s.cap}`}
          />
        ))}
      </fieldset>
    </Dialog>
  );
}

/** The Allocate dialog for one of these rows, and the way to open it. Shared by the table and the phone list. */
export function useAllocateDialog(rows: AnsweredRow[]) {
  const [allocating, setAllocating] = useState<string | null>(null);
  const chosen = rows.find((row) => row.key === allocating && row.accepted && row.to === null);
  return {
    openAllocate: setAllocating,
    allocateDialog: chosen ? <AllocateDialog row={chosen} onClose={() => setAllocating(null)} /> : null,
  };
}

export function TeamAnswered() {
  const rows = useAnsweredRows();
  const { openAllocate, allocateDialog } = useAllocateDialog(rows);
  return (
    <>
      <div className={`${wt.tableScroll} ${t.tableWrap}`}>
        <table className={`${wt.table} ${t.table} ${t.answeredTable}`}>
          <thead>
            <tr>
              <th scope="col">Client</th>
              <th scope="col">Asked for</th>
              <th scope="col">Answer</th>
              <th scope="col">Allocated to</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>
                  <Person name={row.n} umrn={row.u} />
                </td>
                <td>{row.ask}</td>
                <td>
                  <Tag tone={row.accepted ? "success" : "neutral"}>{row.accepted ? "Accepted" : "Declined"}</Tag>
                  <span className={t.sub}>
                    {row.by} · {row.when}
                  </span>
                </td>
                <td>
                  {row.to === null ? (
                    <span className={t.allocateCell}>
                      Not yet
                      <Button size="sm" onClick={() => openAllocate(row.key)}>
                        Allocate<SrOnly> {row.n}</SrOnly>
                      </Button>
                    </span>
                  ) : (
                    row.to
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {allocateDialog}
    </>
  );
}
