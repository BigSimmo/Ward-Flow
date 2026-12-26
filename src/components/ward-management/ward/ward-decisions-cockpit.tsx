"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CalendarClock } from "lucide-react";
import type { Unit } from "@/components/ward-management/ward-model";
import { CountBubble, Dialog, Icon, StatusGlyph, buttonClass, cx, useIsPhone, type WfTone } from "@/components/wf";
import bulkStyles from "./ward-decisions-bulk-confirm.module.css";
import styles from "./ward-decisions-cockpit.module.css";
import { openDecisionCount } from "./ward-decision-count";
import { isSecondRowTap, onRowTap } from "../row-tap-guard";
import { UNDO_WINDOW_TOAST_MS } from "../ward-operational-defaults";
import type { Instant } from "../ward-clock";
import { FROM_EARLIER_SHIFT, windowInShift } from "./ward-shift-decisions";

export { openDecisionCount };

/**
 * Called once the screen's command has its answer: true recorded, false not recorded. Called with
 * nothing when there is no command answer (the local engine), so the cockpit reads the rows instead.
 * M37 (D-129): a sign-off the screen can take back passes `undo`, which sends the Undo and reports it.
 */
export type DecisionReport = (recorded?: boolean, undo?: (report: DecisionReport) => void) => void;

export interface DepartureDecision {
  id: string;
  title: string;
  badge: "Ready" | "Blocked" | "Done";
  /** REG-89: its date passed before this shift began, so the row says it is from the earlier shift. */
  earlier?: boolean;
  /** UMRN and date of birth, shown under the name before a bulk sign-off (Q93). */
  identity?: string;
  onConfirm?: (report?: DecisionReport) => void;
  onClear?: (report?: DecisionReport) => void;
}

export interface LeaveDecision {
  id: string;
  title: string;
}

export interface IntakeDecision {
  id: string;
  title: string;
  /** REG-89: referred before this shift began. */
  earlier?: boolean;
  /**
   * Opens the screen's named accept dialog (Q93): the cockpit never accepts in one tap. The screen
   * calls `report` once the person has confirmed and the command has its answer.
   */
  onAccept?: (report: DecisionReport) => void;
}

/**
 * Bed projection for the Departures window. Shown only when the screen supplies it: the cockpit
 * never works out a bed figure of its own.
 */
export interface DecisionBedProjection {
  freeNow: number;
  freeBy: number;
  /** Clock time the second figure is for, such as "14:00". */
  byLabel: string;
}

export interface WardDecisionsCockpitProps {
  unit: Unit;
  demonstration?: boolean;
  /** The time now, so a window's hours show only in the shift they belong to (REG-89). */
  now?: Instant;
  rollupOverdue?: boolean;
  /** REG-89: the morning numbers an earlier shift missed. Listed, never as this shift's overdue job. */
  rollupEarlier?: boolean;
  rollupConfirmed?: boolean;
  rollupTimeLabel?: string;
  rollupConfirmedAtLabel?: string;
  plannedDischarges?: number;
  onConfirmRollup?: () => void;
  staffingFact?: string;
  intakes?: IntakeDecision[];
  departures?: DepartureDecision[];
  leaves?: LeaveDecision[];
  projection?: DecisionBedProjection;
  children?: ReactNode;
}

type WindowId = "staffing" | "intake" | "departures" | "leave";
type Group = "act" | "wait" | "ready" | "done";
/** "unsign" is a sign-off and "unclear" a cleared hold-up taken back with Undo (M37; FE-68, D-707). */
type ActionKind = "sign" | "clear" | "accept" | "unsign" | "unclear";

interface DecisionItem {
  id: string;
  group: Group;
  tone: WfTone;
  title: string;
  sub?: string;
  testId?: string;
  actions?: ReactNode;
  /** Shown for awareness only. Nothing here can be decided, so it never counts as open. */
  info?: boolean;
  /** Phone list (v10): the kind of decision leads the title ("Held up · name"). */
  kind?: string;
  /** Phone list: the second line without the kind repeated. */
  detail?: string;
  /** Phone list: a title of its own where kind and title would repeat each other. */
  phoneTitle?: string;
  /** Phone list (v10 glyphs): planned work reads as a bar, a referral as an open ring. */
  phoneTone?: WfTone;
}

interface WindowSpec {
  id: WindowId;
  title: string;
  hours: string;
  /** Start and end, as minutes of the day. */
  span: readonly [number, number];
}

const WINDOWS: readonly WindowSpec[] = [
  { id: "staffing", title: "Staffing", hours: "07:00–09:30", span: [420, 570] },
  { id: "intake", title: "Intake", hours: "09:30–13:00", span: [570, 780] },
  { id: "departures", title: "Discharges", hours: "11:00–14:00", span: [660, 840] },
  { id: "leave", title: "Leave", hours: "14:00–18:00", span: [840, 1080] },
];

const GROUP_ORDER: readonly Group[] = ["act", "wait", "ready", "done"];

const GROUP_TONE = new Map<Group, WfTone>([
  ["act", "danger"],
  ["wait", "neutral"],
  ["ready", "warning"],
  ["done", "success"],
]);

/** An action the cockpit sent, read back against the next props to say whether it was recorded. */
interface SentAction {
  seq: number;
  kind: ActionKind;
  ids: string[];
  titles: Map<string, string>;
}

/** "Name (bed not recorded)" and "Bed on leave · back 15:42" read as a title over a short line. */
function splitTitle(title: string): { name: string; detail?: string } {
  const bracket = /^(.*\S)\s*\(([^()]+)\)$/.exec(title);
  if (bracket) {
    const detail = bracket[2];
    return { name: bracket[1], detail: detail.charAt(0).toUpperCase() + detail.slice(1) };
  }
  const dot = title.indexOf(" · ");
  if (dot > 0) {
    const detail = title.slice(dot + 3);
    return { name: title.slice(0, dot), detail: detail.charAt(0).toUpperCase() + detail.slice(1) };
  }
  return { name: title };
}

function joinSub(...parts: (string | undefined)[]): string | undefined {
  const kept = parts.filter((part): part is string => Boolean(part));
  return kept.length > 0 ? kept.join(" · ") : undefined;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Names are "SURNAME, Given", so a list of them is joined with semicolons. */
function nameList(names: string[]): string {
  return names.join("; ");
}

export function WardDecisionsCockpit({
  unit,
  demonstration = false,
  now,
  rollupOverdue = false,
  rollupEarlier = false,
  rollupConfirmed = false,
  rollupTimeLabel = "09:30",
  rollupConfirmedAtLabel,
  plannedDischarges = 0,
  onConfirmRollup,
  staffingFact,
  intakes = [],
  departures = [],
  leaves = [],
  projection,
  children,
}: WardDecisionsCockpitProps) {
  // A screen that supplies the rollup action or the bed projection is wired, even on a quiet ward
  // with nothing to decide yet.
  const live =
    demonstration ||
    children != null ||
    onConfirmRollup !== undefined ||
    projection !== undefined ||
    intakes.length > 0 ||
    departures.length > 0 ||
    leaves.length > 0;
  // A bare cockpit has nothing it can do, so it shows nothing (overall review, 20 Oct 2026).
  if (!live) return null;

  return (
    <Queue
      unitName={unit.name}
      now={now}
      rollupOverdue={rollupOverdue}
      rollupEarlier={rollupEarlier}
      rollupConfirmed={rollupConfirmed}
      rollupTimeLabel={rollupTimeLabel}
      rollupConfirmedAtLabel={rollupConfirmedAtLabel}
      plannedDischarges={plannedDischarges}
      onConfirmRollup={onConfirmRollup}
      staffingFact={staffingFact}
      intakes={intakes}
      departures={departures}
      leaves={leaves}
      projection={projection}
    >
      {children}
    </Queue>
  );
}

function Queue({
  unitName,
  now,
  rollupOverdue,
  rollupEarlier,
  rollupConfirmed,
  rollupTimeLabel,
  rollupConfirmedAtLabel,
  plannedDischarges,
  onConfirmRollup,
  staffingFact,
  intakes,
  departures,
  leaves,
  projection,
  children,
}: {
  unitName: string;
  now?: Instant;
  rollupOverdue: boolean;
  rollupEarlier: boolean;
  rollupConfirmed: boolean;
  rollupTimeLabel: string;
  rollupConfirmedAtLabel?: string;
  plannedDischarges: number;
  onConfirmRollup?: () => void;
  staffingFact?: string;
  intakes: IntakeDecision[];
  departures: DepartureDecision[];
  leaves: LeaveDecision[];
  projection?: DecisionBedProjection;
  children?: ReactNode;
}) {
  const baseId = useId();
  const isPhone = useIsPhone();
  const [sent, setSent] = useState<SentAction | null>(null);
  // The command's own answer for each row of the latest action, when the screen has one.
  const [answers, setAnswers] = useState<{ seq: number; id: string; recorded: boolean }[]>([]);
  // M37 (D-129): each signed-off or cleared row's Undo, offered for the whole 5-minute Undo window (D-192 (3)).
  const [undos, setUndos] = useState<{ seq: number; id: string; run: (report: DecisionReport) => void }[]>([]);
  const [undoSeq, setUndoSeq] = useState(0);
  const seqRef = useRef(0);
  const [history, setHistory] = useState<{ id: string; kind: ActionKind; title: string }[]>([]);
  const [dismissedSeq, setDismissedSeq] = useState(0);
  const [showDone, setShowDone] = useState(false);
  // Q93: Sign off N asks first, listing each person. Holds the ids shown when it opened.
  const [bulkIds, setBulkIds] = useState<string[] | null>(null);

  // Whether an action was recorded is read back from the live rows, never assumed: a sign-off is
  // recorded once the row no longer offers Sign off, a hold once the row is no longer held up, and
  // an accept once the referral has left the intake list.
  function recorded(kind: ActionKind, id: string): boolean {
    if (kind === "sign") return !departures.some((row) => row.id === id && row.onConfirm && row.badge !== "Done");
    if (kind === "clear") return !departures.some((row) => row.id === id && row.badge === "Blocked");
    if (kind === "unsign") return departures.some((row) => row.id === id && row.onConfirm && row.badge === "Ready");
    if (kind === "unclear") return departures.some((row) => row.id === id && row.badge === "Blocked");
    return !intakes.some((row) => row.id === id);
  }

  /** Starts a new action, replacing any message still showing, and returns its number. */
  function begin(kind: ActionKind, rows: { id: string; title: string }[]): number {
    seqRef.current += 1;
    const seq = seqRef.current;
    const titles = new Map(rows.map((row) => [row.id, splitTitle(row.title).name]));
    setSent({ seq, kind, ids: rows.map((row) => row.id), titles });
    setAnswers([]);
    setUndos([]);
    setUndoSeq(kind === "sign" || kind === "clear" ? seq : 0);
    if (kind === "unsign" || kind === "unclear") return seq;
    setHistory((current) => [
      ...current.filter((entry) => !rows.some((row) => row.id === entry.id && entry.kind === kind)),
      ...rows.map((row) => ({ id: row.id, kind, title: splitTitle(row.title).name })),
    ]);
    return seq;
  }

  function answer(seq: number, id: string, recordedHere?: boolean, undo?: (report: DecisionReport) => void) {
    if (undo && recordedHere !== false) setUndos((current) => [...current, { seq, id, run: undo }]);
    if (recordedHere === undefined) return;
    setAnswers((current) => [
      ...current.filter((entry) => !(entry.seq === seq && entry.id === id)),
      { seq, id, recorded: recordedHere },
    ]);
  }

  function send(kind: ActionKind, rows: { id: string; title: string; run: (report: DecisionReport) => void }[]) {
    if (rows.length === 0) return;
    const seq = begin(kind, rows);
    for (const row of rows) {
      row.run((recordedHere, undo) => {
        answer(seq, row.id, recordedHere, undo);
      });
    }
  }

  // The command's own answer wins; with none (the local engine), the live rows say.
  function settled(action: SentAction, id: string): boolean {
    const own = answers.find((entry) => entry.seq === action.seq && entry.id === id);
    return own ? own.recorded : recorded(action.kind, id);
  }

  const readyRows = departures.filter((row) => row.badge === "Ready");
  const heldRows = departures.filter((row) => row.badge === "Blocked");
  const doneRows = departures.filter((row) => row.badge === "Done");
  const signable = readyRows.filter(
    (row): row is DepartureDecision & { onConfirm: NonNullable<DepartureDecision["onConfirm"]> } => !!row.onConfirm,
  );

  const doneHere = (kind: ActionKind) =>
    history.filter(
      (entry) => entry.kind === kind && recorded(kind, entry.id) && !departures.some((row) => row.id === entry.id),
    );

  const items: Record<WindowId, DecisionItem[]> = {
    staffing: [],
    intake: [],
    departures: [],
    leave: [],
  };

  const confirmMorningNumbers = onConfirmRollup ? (
    <button
      type="button"
      className={cx(buttonClass({ variant: "sec", size: "sm" }), styles.pill)}
      data-testid="ward-confirm-morning-rollup-btn"
      onClick={() => onRowTap(onConfirmRollup)}
    >
      Confirm morning numbers
    </button>
  ) : undefined;
  if (rollupOverdue) {
    items.staffing.push({
      id: "rollup",
      group: "act",
      tone: "danger",
      // Overall review (20 Oct 2026): "morning bed rollup" was project jargon.
      title: `Morning bed numbers not confirmed, due ${rollupTimeLabel}`,
      sub: staffingFact,
      phoneTitle: `Bed numbers due ${rollupTimeLabel}`,
      detail: staffingFact,
      testId: "ward-morning-rollup-overdue-banner",
      actions: confirmMorningNumbers,
    });
  } else if (rollupEarlier && !rollupConfirmed) {
    items.staffing.push({
      id: "rollup",
      group: "wait",
      tone: "warning",
      title: `Morning bed numbers not confirmed, due ${rollupTimeLabel}`,
      sub: joinSub(FROM_EARLIER_SHIFT, staffingFact),
      testId: "ward-morning-rollup-earlier-row",
      actions: confirmMorningNumbers,
      info: onConfirmRollup === undefined,
    });
  } else if (!rollupConfirmed && onConfirmRollup) {
    items.staffing.push({
      id: "rollup",
      group: "wait",
      tone: "neutral",
      title: `Morning bed numbers due ${rollupTimeLabel}`,
      sub: staffingFact,
    });
  }
  if (rollupConfirmed) {
    items.staffing.push({
      id: "rollup-done",
      group: "done",
      tone: "success",
      title: `Morning bed numbers confirmed (due ${rollupTimeLabel})`,
      sub: joinSub(
        rollupConfirmedAtLabel ? `Recorded ${rollupConfirmedAtLabel}` : undefined,
        `${plannedDischarges} ${plannedDischarges === 1 ? "discharge" : "discharges"} planned today`,
      ),
      testId: "ward-morning-rollup-confirmed-banner",
    });
  }

  for (const row of intakes) {
    const { name, detail } = splitTitle(row.title);
    const { onAccept } = row;
    items.intake.push({
      id: row.id,
      group: "wait",
      tone: "warning",
      title: name,
      sub: joinSub(detail, "Referral to answer", row.earlier ? FROM_EARLIER_SHIFT : undefined),
      kind: "Referral to answer",
      detail: joinSub(detail, row.earlier ? FROM_EARLIER_SHIFT : undefined),
      phoneTone: "neutral",
      actions: onAccept ? (
        <button
          type="button"
          className={cx(buttonClass({ variant: "sec", size: "sm" }), styles.pill)}
          data-placement-action
          aria-haspopup="dialog"
          onClick={() => {
            // Q93: the screen's named accept dialog decides; the result is reported back here.
            if (isSecondRowTap()) return;
            onAccept((recordedHere) => {
              answer(begin("accept", [row]), row.id, recordedHere);
            });
          }}
        >
          Accept
        </button>
      ) : undefined,
    });
  }
  for (const entry of doneHere("accept")) {
    items.intake.push({ id: `done-${entry.id}`, group: "done", tone: "success", title: entry.title, sub: "Accepted" });
  }

  for (const row of heldRows) {
    const { name, detail } = splitTitle(row.title);
    const { onConfirm, onClear } = row;
    items.departures.push({
      id: row.id,
      group: "act",
      tone: "danger",
      title: name,
      sub: joinSub(detail, "Held up", row.earlier ? FROM_EARLIER_SHIFT : undefined),
      kind: "Held up",
      detail: joinSub(detail, row.earlier ? FROM_EARLIER_SHIFT : undefined),
      actions: (
        <>
          {onConfirm ? (
            <button
              type="button"
              className={cx(buttonClass({ variant: isPhone ? "sec" : "ghost", size: "sm" }), styles.pill)}
              onClick={() => {
                onRowTap(() => send("sign", [{ id: row.id, title: row.title, run: onConfirm }]));
              }}
            >
              Sign off
            </button>
          ) : null}
          {onClear ? (
            <button
              type="button"
              className={cx(buttonClass({ variant: "sec", size: "sm" }), styles.pill)}
              onClick={() => {
                onRowTap(() => send("clear", [{ id: row.id, title: row.title, run: onClear }]));
              }}
            >
              Clear
            </button>
          ) : null}
        </>
      ),
    });
  }
  for (const row of readyRows) {
    const { name, detail } = splitTitle(row.title);
    const { onConfirm } = row;
    items.departures.push({
      id: row.id,
      group: "ready",
      tone: "warning",
      title: name,
      sub: joinSub(detail ?? "Ready to sign off", row.earlier ? FROM_EARLIER_SHIFT : undefined),
      kind: "Ready to sign off",
      detail: joinSub(detail, row.earlier ? FROM_EARLIER_SHIFT : undefined),
      phoneTone: "info",
      actions: onConfirm ? (
        <button
          type="button"
          className={cx(buttonClass({ variant: isPhone ? "sec" : "ghost", size: "sm" }), styles.pill)}
          onClick={() => {
            onRowTap(() => send("sign", [{ id: row.id, title: row.title, run: onConfirm }]));
          }}
        >
          Sign off
        </button>
      ) : null,
    });
  }
  for (const row of doneRows) {
    const { name, detail } = splitTitle(row.title);
    items.departures.push({
      id: row.id,
      group: "done",
      tone: "success",
      title: name,
      sub: joinSub(detail, "Signed off"),
    });
  }
  for (const entry of doneHere("sign")) {
    items.departures.push({
      id: `done-${entry.id}`,
      group: "done",
      tone: "success",
      title: entry.title,
      sub: "Signed off",
    });
  }

  for (const row of leaves) {
    const { name, detail } = splitTitle(row.title);
    items.leave.push({
      id: row.id,
      group: "wait",
      tone: "neutral",
      title: name,
      sub: detail ?? "On leave",
      info: true,
    });
  }

  const isOpen = (item: DecisionItem) => item.group !== "done" && !item.info;
  const windowItems = new Map(Object.entries(items) as Array<[WindowId, DecisionItem[]]>);
  const itemsOf = (id: WindowId): DecisionItem[] => windowItems.get(id) ?? [];
  const openCount = (id: WindowId) => itemsOf(id).filter(isOpen).length;
  // The heading's total is the same count the Decisions tab badge shows, and it equals the windows'
  // own counts added up, so it never says Done beside a window that still has something to decide.
  const dueCount = openDecisionCount({
    intakes,
    departures,
    rollupOverdue,
    rollupConfirmed,
    rollupActionable: onConfirmRollup !== undefined,
  });
  const windowTone = (id: WindowId): WfTone => {
    const open = itemsOf(id).filter(isOpen);
    if (open.length === 0) return "success";
    if (open.some((item) => item.group === "act")) return "danger";
    if (open.some((item) => item.tone === "warning")) return "warning";
    return "neutral";
  };

  // REG-89 (D-702): a window's hours are said only in the shift they fall in.
  const hoursOf = (entry: WindowSpec) =>
    now === undefined || windowInShift(entry.span[0], entry.span[1], now) ? entry.hours : undefined;

  const [chosen, setChosen] = useState<WindowId>(() => {
    for (const group of ["act", "ready", "wait"] as const) {
      const found = WINDOWS.find((spec) => itemsOf(spec.id).some((item) => item.group === group));
      if (found) return found.id;
    }
    return "staffing";
  });

  const spec = WINDOWS.find((entry) => entry.id === chosen) ?? WINDOWS[0];
  const here = itemsOf(chosen);
  const open = openCount(chosen);
  const decidable = here.filter((item) => !item.info).length;
  const decided = decidable - open;
  const showBulk = chosen === "departures" && signable.length > 0;
  // Polish (1 Nov 2026): the side card sums the whole shift and lists only the other windows that
  // still need a decision; the track above already shows which windows are clear.
  const shiftDecidable = WINDOWS.reduce((sum, entry) => sum + itemsOf(entry.id).filter((item) => !item.info).length, 0);
  const shiftDecided = shiftDecidable - WINDOWS.reduce((sum, entry) => sum + openCount(entry.id), 0);

  function choose(id: WindowId) {
    setChosen(id);
    setShowDone(false);
  }

  // The notice belongs to the window the action was taken in, so another window never shows it.
  const sentWindow: WindowId | null = sent ? (sent.kind === "accept" ? "intake" : "departures") : null;
  // M37: Undo is offered only for the sign-offs, or the cleared hold-up, this action recorded, inside the Undo window.
  const undoable =
    (sent?.kind === "sign" || sent?.kind === "clear") && sent.seq === undoSeq
      ? undos.filter((entry) => entry.seq === sent.seq && settled(sent, entry.id))
      : [];
  let outcome: { tone: WfTone; text: string } | null = null;
  if (sent && sent.seq !== dismissedSeq) {
    const n = sent.ids.length;
    const nameOf = (id: string) => sent.titles.get(id) ?? "";
    const done = sent.ids.filter((id) => settled(sent, id));
    const notDone = sent.ids.filter((id) => !done.includes(id));
    const first = nameOf(sent.ids[0]);
    if (sent.kind === "sign") {
      // Q93: the message names who was signed off, and who was not.
      outcome =
        done.length === n
          ? {
              tone: "success",
              text:
                n === 1
                  ? `${first} signed off`
                  : `${plural(n, "discharge", "discharges")} signed off: ${nameList(done.map(nameOf))}`,
            }
          : done.length === 0
            ? {
                tone: "closed",
                text: `Sign off not recorded for ${nameList(notDone.map(nameOf))}. Nothing was changed.`,
              }
            : {
                tone: "closed",
                text: `${done.length} of ${n} signed off: ${nameList(done.map(nameOf))}. Not recorded, nothing changed for ${nameList(notDone.map(nameOf))}.`,
              };
    } else if (sent.kind === "unsign") {
      // M37: an Undo names who is back to sign off, and who was not taken back.
      outcome =
        done.length === n
          ? { tone: "success", text: `Sign off undone for ${nameList(done.map(nameOf))}` }
          : done.length === 0
            ? {
                tone: "closed",
                text: `Undo not recorded for ${nameList(notDone.map(nameOf))}. Nothing was changed.`,
              }
            : {
                tone: "closed",
                text: `Sign off undone for ${nameList(done.map(nameOf))}. Not undone, nothing changed for ${nameList(notDone.map(nameOf))}.`,
              };
    } else if (sent.kind === "unclear") {
      outcome =
        done.length === n
          ? { tone: "success", text: `Hold restored for ${first}` }
          : { tone: "closed", text: `Undo not recorded for ${first}. Nothing was changed.` };
    } else if (sent.kind === "clear") {
      outcome =
        done.length === n
          ? { tone: "success", text: `Hold cleared for ${first}` }
          : { tone: "closed", text: `Hold not cleared for ${first}. Nothing was changed.` };
    } else {
      outcome =
        done.length === n
          ? { tone: "success", text: `${first} accepted` }
          : { tone: "closed", text: `Accept not recorded for ${first}. Nothing was changed.` };
    }
  }
  // CT-09: a refusal stays until it is closed or replaced; only a recorded step clears itself.
  const clearingSeq = outcome?.tone === "success" ? sent?.seq : undefined;
  // Keyed to `undos` (cleared only by `begin`), not to the Undo window, so the window closing
  // does not restart this timer and keep the notice past the Undo window.
  const offeredUndo = sent !== null && undos.some((entry) => entry.seq === sent.seq);
  useEffect(() => {
    if (clearingSeq === undefined) return;
    const timer = window.setTimeout(
      () => {
        setDismissedSeq(clearingSeq);
      },
      offeredUndo ? UNDO_WINDOW_TOAST_MS : 6000,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [clearingSeq, offeredUndo]);
  // The Undo window closes on its own, as a toast's does; a refusal message stays without it.
  useEffect(() => {
    if (undoSeq === 0) return;
    const timer = window.setTimeout(() => {
      setUndoSeq(0);
    }, UNDO_WINDOW_TOAST_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [undoSeq]);
  // Phone shows every window in one list, so the notice shows whichever window the action came from.
  const notice = outcome && (isPhone || chosen === sentWindow) ? outcome : null;
  const noticeBody = notice ? (
    <>
      <StatusGlyph tone={notice.tone} />
      <span
        className={sent?.kind === "sign" || sent?.kind === "unsign" ? bulkStyles.result : undefined}
        title={notice.text}
      >
        {notice.text}
      </span>
      {sent && undoable.length > 0 ? (
        <button
          type="button"
          className={cx(buttonClass({ variant: "ghost", size: "sm" }), styles.pill)}
          aria-label={`Undo ${sent.kind === "clear" ? "clear" : "sign off"} for ${nameList(undoable.map((entry) => sent.titles.get(entry.id) ?? ""))}`}
          onClick={() => {
            send(
              sent.kind === "clear" ? "unclear" : "unsign",
              undoable.map((entry) => ({ id: entry.id, title: sent.titles.get(entry.id) ?? "", run: entry.run })),
            );
          }}
        >
          Undo
        </button>
      ) : null}
      {notice.tone === "success" || !sent ? null : (
        <button
          type="button"
          className={cx(buttonClass({ variant: "ghost", size: "sm" }), styles.pill)}
          aria-label="Close message"
          onClick={() => {
            setDismissedSeq(sent.seq);
          }}
        >
          Close
        </button>
      )}
    </>
  ) : null;

  // Q93: the people the bulk confirm lists, still ready to sign off as it is answered.
  const bulkRows = bulkIds ? signable.filter((row) => bulkIds.includes(row.id)) : [];
  function openBulk() {
    setBulkIds(signable.map((row) => row.id));
  }
  const bulkDialog = (
    <Dialog
      open={bulkIds !== null && bulkRows.length > 0}
      onClose={() => {
        setBulkIds(null);
      }}
      size="sm"
      role="alertdialog"
      title={`Sign off ${plural(bulkRows.length, "discharge", "discharges")}?`}
      description="Check each person before signing off. Each discharge is recorded on its own."
      secondary={[
        {
          label: "Cancel",
          autoFocus: true,
          onAction: () => {
            setBulkIds(null);
          },
        },
      ]}
      primary={{
        label: `Sign off ${bulkRows.length}`,
        onAction: () => {
          onRowTap(() => {
            setBulkIds(null);
            send(
              "sign",
              bulkRows.map((row) => ({ id: row.id, title: row.title, run: row.onConfirm })),
            );
          });
        },
      }}
      data-testid="ward-decisions-bulk-sign-off-confirm"
    >
      <ul className={bulkStyles.list} aria-label="Discharges to sign off">
        {bulkRows.map((row) => (
          <li key={row.id} className={bulkStyles.person}>
            <span className={bulkStyles.name}>{splitTitle(row.title).name}</span>
            {row.identity ? <span className={bulkStyles.identity}>{row.identity}</span> : null}
          </li>
        ))}
      </ul>
    </Dialog>
  );

  const groupLabel = new Map<Group, string>([
    // "Act now" is the Ward hero's and Home's own figure (L1, site review 12 Oct 2026), so a window
    // here names what its red rows are instead of printing a second, smaller "Act now" count.
    ["act", chosen === "departures" ? "Held up" : "Overdue"],
    ["wait", "Waiting"],
    ["ready", "Ready to sign off"],
    ["done", "Done"],
  ]);

  if (isPhone) {
    // Phone (v10): one flat list grouped Intake, Departures, Leave and away, Staffing. The same
    // rows and actions as the windows above it on desktop, without the window track.
    const sections: { id: WindowId; label: string }[] = [
      { id: "intake", label: "Intake" },
      { id: "departures", label: "Discharges" },
      { id: "leave", label: "Leave and away" },
      { id: "staffing", label: "Staffing" },
    ];
    return (
      <div className={styles.container}>
        <h2 className={styles.srOnly}>Decisions, {dueCount > 0 ? `${dueCount} due` : "Done"}</h2>
        <section className={styles.phoneList} aria-label="Decisions this shift">
          <p className={styles.notice} role="status" aria-live="polite">
            {noticeBody}
          </p>
          {sections.map((section) => {
            const list = [...itemsOf(section.id)].sort(
              (a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group),
            );
            const headingId = `${baseId}-phone-${section.id}`;
            const staffingChildren = section.id === "staffing" ? children : null;
            if (list.length === 0 && staffingChildren == null) return null;
            return (
              <div key={section.id} className={styles.phoneGroup} role="group" aria-labelledby={headingId}>
                <h3 id={headingId} className={styles.phoneHead}>
                  <span>{section.label}</span>
                  <span className={styles.phoneCount}>{list.length}</span>
                </h3>
                {list.length > 0 ? (
                  <ul className={styles.rows}>
                    {list.map((item) => (
                      <DecisionRow key={item.id} item={item} phone />
                    ))}
                  </ul>
                ) : null}
                {staffingChildren}
                {section.id === "departures" && signable.length > 1 ? (
                  <div className={styles.phoneBulk}>
                    <span className={styles.bulkMeta}>
                      <b>{signable.length}</b> ready to sign off
                    </span>
                    <button
                      type="button"
                      className={cx(buttonClass({ variant: "sec", size: "sm" }), styles.pill)}
                      aria-haspopup="dialog"
                      onClick={openBulk}
                    >
                      Sign off {signable.length}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
          {dueCount === 0 && sections.every((section) => itemsOf(section.id).length === 0) ? (
            <ul className={styles.rows}>
              <DecisionRow
                item={{ id: "none", group: "done", tone: "success", title: "Nothing due", sub: unitName }}
                phone
              />
            </ul>
          ) : null}
        </section>
        {bulkDialog}
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <h2 className={styles.srOnly}>Decisions, {dueCount > 0 ? `${dueCount} due` : "Done"}</h2>

      <div className={styles.steps} role="group" aria-label="Decision windows">
        {WINDOWS.map((entry) => {
          const count = openCount(entry.id);
          const tone = windowTone(entry.id);
          return (
            <button
              key={entry.id}
              type="button"
              className={styles.windowStep}
              data-on={chosen === entry.id}
              aria-pressed={chosen === entry.id}
              // The name carries every visible word in order, the state last (axe
              // label-content-name-mismatch): "Staffing, 07:00–09:30, Clear".
              aria-label={[entry.title, hoursOf(entry), count > 0 ? `${count} to decide` : "Clear"]
                .filter(Boolean)
                .join(", ")}
              onClick={() => {
                choose(entry.id);
              }}
            >
              <StatusGlyph tone={tone} />
              {/* The spaces between the parts keep the visible words apart for axe, which joins
                  text nodes as written; the flex rows draw no gap for them. */}
              <span className={styles.stepText}>
                <b>{entry.title}</b> {hoursOf(entry) ? <span>{hoursOf(entry)}</span> : null}
              </span>{" "}
              {/* The window's state in words, never a bare 0. */}
              <span className={styles.stepStatus} data-tone={count > 0 ? tone : "success"}>
                {count > 0 ? `${count} to decide` : "Clear"}
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.split}>
        <section className={styles.card} aria-label={spec.title} id={`gate-${chosen}`}>
          <header className={styles.head}>
            <Icon icon={CalendarClock} size={16} className={styles.headIcon} />
            <h3 className={styles.headTitle}>{spec.title}</h3>
            {/* Audit two #58 (P56): the head keeps the window's time; the strip cell above and the group
                heads below already count what is left to decide. */}
            {hoursOf(spec) ? <span className={cx(styles.headHours, styles.hideNarrow)}>{hoursOf(spec)}</span> : null}
          </header>
          {/* The staffing fact shows once: here, unless a row below already carries it. */}
          {chosen === "staffing" && staffingFact && !here.some((item) => item.sub?.includes(staffingFact)) ? (
            <p className={styles.headNote}>{staffingFact}</p>
          ) : null}

          <p className={styles.notice} role="status" aria-live="polite">
            {noticeBody}
          </p>

          {here.length === 0 && chosen !== "staffing" ? (
            <ul className={styles.rows}>
              <DecisionRow
                item={{
                  id: "none",
                  group: "done",
                  tone: "success",
                  title: "Nothing due",
                  sub: "Clear for this window",
                }}
              />
            </ul>
          ) : null}

          {GROUP_ORDER.map((group) => {
            const list = here.filter((item) => item.group === group);
            if (list.length === 0) return null;
            const collapsible = group === "done" && list.length > 2;
            const hidden = collapsible && !showDone;
            const listId = `${baseId}-${chosen}-${group}`;
            return (
              <div key={group} className={styles.group}>
                <div className={styles.sec}>
                  <StatusGlyph tone={GROUP_TONE.get(group) ?? "neutral"} />
                  <h4 className={styles.secTitle}>{groupLabel.get(group)}</h4>
                  <CountBubble n={list.length} className={cx(group === "act" && styles.countAct)} />
                  {collapsible ? (
                    <button
                      type="button"
                      className={cx(buttonClass({ variant: "ghost", size: "sm" }), styles.pill, styles.secToggle)}
                      aria-expanded={showDone}
                      aria-controls={listId}
                      onClick={() => {
                        setShowDone((value) => !value);
                      }}
                    >
                      {showDone ? "Hide" : "Show"}
                    </button>
                  ) : null}
                </div>
                {hidden ? null : (
                  <ul id={listId} className={cx(styles.rows, (group === "ready" || group === "done") && styles.grid2)}>
                    {list.map((item) => (
                      <DecisionRow key={item.id} item={item} />
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {chosen === "staffing" ? (
            <div className={styles.staffingBody}>
              {here.length === 0 ? (
                <ul className={styles.rows}>
                  <DecisionRow
                    item={{
                      id: "none",
                      group: "done",
                      tone: "success",
                      title: "Nothing due",
                      sub: staffingFact ?? unitName,
                    }}
                  />
                </ul>
              ) : null}
              {children}
            </div>
          ) : null}

          {showBulk ? (
            <div className={styles.bulk} data-wf-foot-bar="">
              <span className={styles.bulkMeta}>
                <b>{signable.length}</b> ready to sign off
              </span>
              <button
                type="button"
                className={cx(buttonClass({ variant: "pri", size: "lg" }), styles.pill)}
                aria-haspopup="dialog"
                onClick={openBulk}
              >
                Sign off {signable.length}
              </button>
            </div>
          ) : null}
        </section>

        <aside className={styles.card} aria-label="Window progress">
          <div className={styles.head}>
            <Icon icon={CalendarClock} size={16} className={styles.headIcon} />
            <span className={styles.headTitle}>Progress</span>
            <span className={styles.headMeta}>
              {shiftDecidable > 0 ? `${shiftDecided} of ${shiftDecidable} this shift` : "Nothing due this shift"}
            </span>
          </div>
          <div className={styles.progress}>
            <div className={styles.prow}>
              <b>{spec.title}</b>
              <span>{decidable > 0 ? `${decided} of ${decidable} decided` : "Nothing due"}</span>
            </div>
            {decidable > 0 ? (
              <div
                className={styles.bar}
                role="progressbar"
                aria-label={`${spec.title} decided`}
                aria-valuemin={0}
                aria-valuemax={decidable}
                aria-valuenow={decided}
              >
                <i style={{ width: `${(decided / decidable) * 100}%` }} />
              </div>
            ) : null}
            {chosen === "departures" && projection ? (
              <div className={styles.proj}>
                <div>
                  <b>{projection.freeNow}</b>
                  <span>Ready beds now</span>
                </div>
                <div>
                  <b>{projection.freeBy}</b>
                  <span>Ready by {projection.byLabel}</span>
                </div>
              </div>
            ) : null}
          </div>
          {/* Audit two #58 (P55): the other windows are the phase strip's cells above, so the card
              ends on its bar (and the free beds projection on Discharges). */}
        </aside>
      </div>
      {bulkDialog}
    </div>
  );
}

function DecisionRow({ item, phone = false }: { item: DecisionItem; phone?: boolean }) {
  const title = phone ? (item.phoneTitle ?? (item.kind ? `${item.kind} · ${item.title}` : item.title)) : item.title;
  const sub = phone && (item.kind || item.phoneTitle) ? item.detail : item.sub;
  const tone = phone ? (item.phoneTone ?? item.tone) : item.tone;
  return (
    <li
      className={cx(styles.row, phone && styles.phoneRow)}
      data-testid={item.testId}
      data-act={phone && item.group === "act" ? "true" : undefined}
    >
      <StatusGlyph tone={tone} />
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {sub ? <span className={styles.rowSub}>{sub}</span> : null}
      </span>
      {item.actions ? <span className={styles.rowActions}>{item.actions}</span> : null}
    </li>
  );
}
