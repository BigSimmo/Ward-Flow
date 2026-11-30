"use client";

// The Broadcast tab's cards (Alerts redesign, 1 Nov 2026, BUILD-SPEC "Broadcast tab"): each live
// broadcast as a card with its answers or acknowledgements, an action bar along the bottom, the
// earlier broadcasts and an empty state. Built from the approved mock-up (`bcPanel()`, `earlier()`).
import { Check, Clock, Copy, Radio, Users } from "lucide-react";

import { Button, durMinutes } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";

import { minutesText } from "./alerts-model";
import { useConfirmBroadcastStandDown } from "./confirm-broadcast-stand-down";
import { replyBoard } from "./global-alert-view";
import {
  DEFAULT_BROADCAST_EXTENSION_MINUTES,
  broadcastKind,
  type BroadcastAlert,
  type BroadcastReply,
} from "./ward-broadcast-model";
import css from "./broadcast-tab.module.css";

type Answer = "take" | "after" | "cant" | "none";
const ANSWERS: Record<Answer, { label: string; tone?: "success" | "accent" }> = {
  take: { label: "Can take", tone: "success" },
  after: { label: "After a discharge", tone: "accent" },
  cant: { label: "Can't" },
  none: { label: "No answer yet" },
};
const SEVERITY: Record<BroadcastAlert["severity"], { label: string; tone?: "warning" | "danger" }> = {
  advisory: { label: "Advisory" },
  warning: { label: "Warning", tone: "warning" },
  critical: { label: "Critical", tone: "danger" },
};

const answerOf = (reply: BroadcastReply | undefined): Answer =>
  !reply ? "none" : reply.answer === "can_take" ? "take" : reply.answer === "after_discharge" ? "after" : "cant";
const detailOf = (reply: BroadcastReply | undefined, now: Instant) =>
  reply?.beds !== undefined
    ? `${reply.beds} ${reply.beds === 1 ? "bed" : "beds"}`
    : reply?.readyAt !== undefined
      ? `Ready at ${formatInstantWithDay(reply.readyAt, now)}`
      : "";

/** A stacked bar and its key: what each answer counts, or who has acknowledged. */
function AnswerStack({
  counts,
  keys,
  done,
  of,
  verb,
}: {
  counts: Partial<Record<Answer, number>>;
  keys: { answer: Answer; label: string }[];
  done: number;
  of: number;
  verb: string;
}) {
  const label = keys.map(({ answer, label: name }) => `${counts[answer] ?? 0} ${name.toLowerCase()}`).join(", ");
  return (
    <>
      <div className={css.stack} role="img" aria-label={label}>
        {keys.map(({ answer }) =>
          counts[answer] ? <i key={answer} data-a={answer} style={{ flex: counts[answer] }} /> : null,
        )}
      </div>
      <div className={css.stackKey}>
        {keys.map(({ answer, label: name }) => (
          <span key={answer}>
            <i className={css.sw} data-a={answer} aria-hidden="true" />
            {name} <b>{counts[answer] ?? 0}</b>
          </span>
        ))}
        <span className={css.keyTotal}>
          {done} of {of} {verb}
        </span>
      </div>
    </>
  );
}

export function BroadcastLiveCard({
  alert,
  units,
  now,
  sentByYou,
  acknowledgements,
  onExtend,
  onAddUnits,
  addUnitsDisabledReason,
  onCopyAnswers,
  onStandDown,
  onAcknowledge,
}: {
  alert: BroadcastAlert;
  units: readonly { id: string; name: string }[];
  now: Instant;
  sentByYou: boolean;
  /** A directive's acknowledgements against the desks this desk can see; undefined shows none. */
  acknowledgements: { acknowledged: number; of: number } | undefined;
  /** Together-X2-6: each lifecycle step is absent for a desk whose role may not take it (a ward). */
  onExtend?: () => void;
  onAddUnits?: () => void;
  addUnitsDisabledReason?: string;
  onCopyAnswers: (text: string) => void;
  onStandDown?: () => void;
  /** Together-X2-6: set while this desk has a directive to acknowledge. */
  onAcknowledge?: () => void;
}) {
  const confirmStandDown = useConfirmBroadcastStandDown(alert, onStandDown);
  const bedCall = broadcastKind(alert) === "bed_call";
  const board = bedCall ? replyBoard(alert, units) : undefined;
  const severity = SEVERITY[alert.severity];
  const asked = board ? board.rows.length : (acknowledgements?.of ?? 0);
  const counts: Partial<Record<Answer, number>> = {};
  for (const row of board?.rows ?? []) {
    const answer = answerOf(row.reply);
    counts[answer] = (counts[answer] ?? 0) + 1;
  }
  const copyText = board
    ? [
        alert.title,
        ...board.rows.map((row) =>
          `${row.name}: ${ANSWERS[answerOf(row.reply)].label} ${detailOf(row.reply, now)}`.trim(),
        ),
      ].join("\n")
    : "";
  return (
    <article
      className={css.card}
      data-severity={alert.severity}
      aria-live="assertive"
      aria-atomic="true"
      aria-label="Current broadcast"
    >
      {/* The counts below are announced; this sentence travels with them
          (tests/ward-announced-figures-carry-their-marker, tier b). Screen readers only. */}
      <span className="sr-only">These counts are invented figures.</span>
      <div className={css.head}>
        <span className={css.livePulse} aria-hidden="true" />
        <strong>Live</strong>
        <span className={css.tag} data-tone={severity.tone}>
          {severity.label}
        </span>
        <span className={css.tag}>{bedCall ? "Bed call" : "Message"}</span>
        <span>
          {alert.targetScopeLabel}
          {asked > 0 ? ` (${asked})` : ""} · sent {formatInstantWithDay(alert.dispatchedAt, now)} by{" "}
          {sentByYou ? "you" : alert.dispatchedByName}
        </span>
        <span className={css.left}>
          <b>{minutesText(Math.max(0, alert.expiresAt - now))}</b> left, ends{" "}
          {formatInstantWithDay(alert.expiresAt, now)}
        </span>
      </div>
      <div className={css.body}>
        <h3>{alert.title}</h3>
        <p>{alert.message}</p>
        {/* Item 22 (30 Nov 2026 rulings): a Critical send says why, in the sender's one line. */}
        {alert.criticalReason ? (
          <p className={css.left} data-testid="ward-broadcast-critical-reason">
            Why Critical: {alert.criticalReason}
          </p>
        ) : null}
        {board ? (
          <>
            <AnswerStack
              counts={counts}
              keys={(["take", "after", "cant", "none"] as const).map((answer) => ({
                answer,
                label: ANSWERS[answer].label,
              }))}
              done={board.answered}
              of={board.rows.length}
              verb="answered"
            />
            <table className={css.table}>
              <thead>
                <tr>
                  <th scope="col">Ward</th>
                  <th scope="col">Answer</th>
                  <th scope="col">Detail</th>
                  <th scope="col">Answered</th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((row) => {
                  const answer = answerOf(row.reply);
                  return (
                    <tr key={row.unitId}>
                      <td>{row.name}</td>
                      <td>
                        {answer === "none" ? (
                          <span className={css.dim}>No answer yet</span>
                        ) : (
                          <span className={css.tag} data-tone={ANSWERS[answer].tone}>
                            {ANSWERS[answer].label}
                          </span>
                        )}
                      </td>
                      <td>{detailOf(row.reply, now)}</td>
                      <td className={css.mono}>{row.reply ? formatInstantWithDay(row.reply.at, now) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        ) : acknowledgements ? (
          <AnswerStack
            counts={{
              take: acknowledgements.acknowledged,
              none: acknowledgements.of - acknowledgements.acknowledged,
            }}
            keys={[
              { answer: "take", label: "Acknowledged" },
              { answer: "none", label: "Not acknowledged yet" },
            ]}
            done={acknowledgements.acknowledged}
            of={acknowledgements.of}
            verb="acknowledged"
          />
        ) : null}
      </div>
      <div className={css.foot}>
        {onAcknowledge ? (
          <Button variant="pri" icon={Check} onClick={onAcknowledge} title="Acknowledge this directive for your desk">
            Acknowledge
          </Button>
        ) : null}
        {onExtend ? (
          <Button icon={Clock} onClick={onExtend}>
            Extend {durMinutes(DEFAULT_BROADCAST_EXTENSION_MINUTES)}
          </Button>
        ) : null}
        {onAddUnits ? (
          <Button icon={Users} onClick={onAddUnits} disabledReason={addUnitsDisabledReason} reasonDisplay="tooltip">
            Add desks
          </Button>
        ) : null}
        {board ? (
          <Button variant="ghost" icon={Copy} onClick={() => onCopyAnswers(copyText)}>
            Copy answers
          </Button>
        ) : null}
        <span className={css.spacer} />
        {onStandDown ? (
          <Button aria-label="Stand down this alert" onClick={confirmStandDown}>
            Stand down
          </Button>
        ) : null}
      </div>
    </article>
  );
}

/** Stood-down and ended broadcasts, newest first. */
export function EarlierBroadcasts({
  alerts,
  units,
  now,
  status,
}: {
  alerts: readonly BroadcastAlert[];
  now: Instant;
  units: readonly { id: string; name: string }[];
  status: (alert: BroadcastAlert) => string;
}) {
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Earlier broadcasts">
      <h3 className={css.secHead}>
        Earlier today <span className={css.count}>{alerts.length}</span>
      </h3>
      <ul className={css.plain}>
        {alerts.map((alert) => {
          const board = broadcastKind(alert) === "bed_call" ? replyBoard(alert, units) : undefined;
          const tally = board
            ? `${board.answered} of ${board.rows.length} answered`
            : alert.acknowledgedUnits.length > 0
              ? `${alert.acknowledgedUnits.length} acknowledged`
              : "";
          return (
            <li key={alert.id}>
              <time>{formatInstantWithDay(alert.dispatchedAt, now)}</time>
              <span className={css.iconTile} aria-hidden="true">
                <Radio size={14} aria-hidden="true" />
              </span>
              <span className={css.pl}>
                <strong>{alert.title}</strong>
                <span>
                  {[SEVERITY[alert.severity].label, alert.targetScopeLabel, status(alert), tally]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
