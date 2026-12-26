import {
  auditActor,
  auditSubject,
  classifyAuditEvent,
  otherSubject,
  type AuditEvent,
  type HistoryLineAuditEvent,
} from "./ward-audit";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { Rejection } from "./ward-model";

/**
 * R2-15-04: a refused save as one Governance line: who, which patient, what was tried and why the app
 * said no. Coordinator only. It is never written to `auditEvents`: the signed-in workspace keeps it
 * with the audit row the server already writes, and the demo holds it for the session with its
 * rejection.
 */
export type RefusedLine = HistoryLineAuditEvent & { outcome: "denied" | "stale" };

/** A rejection with the same refusal as Governance lists it. Held for the session only. The line is
 *  added here, not on `Rejection`, so the shared model never imports the audit trail. */
export type RecordedRejection = Rejection & { line?: RefusedLine };

/** Shown when the app's own sentence repeats something the person typed (D-222: typed words are not kept). */
export const TYPED_REFUSAL_WORDS = "Something typed on the form was not accepted.";
/** Fields that hold a record id or a fixed code, never typed words. */
const NOT_TYPED = /^(type|role|formCode|now)$|Id$|Ids$|Kind$|Code$|Namespace$/;

function repeatsTyped(value: unknown, words: string, key = ""): boolean {
  if (typeof value === "string")
    return !NOT_TYPED.test(key) && value.trim() !== "" && words.includes(value.trim().toLowerCase());
  if (Array.isArray(value)) return value.some((entry) => repeatsTyped(entry, words, key));
  if (value && typeof value === "object")
    return Object.entries(value).some(([field, entry]) => repeatsTyped(entry, words, field));
  return false;
}

export function refusedLine(
  state: WardFlowState,
  event: WardFlowEvent,
  reason: string,
  outcome: RefusedLine["outcome"],
): RefusedLine | null {
  const category = classifyAuditEvent(event);
  if (category === null) return null;
  // A command made against an earlier world never names a record in this one.
  const generation = (event as { expectedGeneration?: unknown }).expectedGeneration;
  const sameWorld = generation === undefined || generation === state.worldGeneration;
  const found = sameWorld ? auditSubject(state, event) : ({ kind: "unresolved" } as const);
  return {
    id: "refused",
    sequence: 0,
    generation: state.worldGeneration,
    at: Number.isFinite(event.now) ? event.now : null,
    actor: auditActor(state, event),
    subject: sameWorld && found.kind === "unresolved" ? otherSubject(state, event) : found,
    outcome,
    reasonCode: "none",
    origin: "captured-this-session",
    category: category as HistoryLineAuditEvent["category"],
    action: event.type as HistoryLineAuditEvent["action"],
    details: {
      kind: "history-line",
      line: {
        facts: [{ t: "refused", words: repeatsTyped(event, reason.toLowerCase()) ? TYPED_REFUSAL_WORDS : reason }],
      },
    },
  };
}

/** The demo's refusals this session, leaving out any the audit trail already lists as refused. */
export function sessionRefusedLines(
  rejections: readonly RecordedRejection[],
  listed: readonly AuditEvent[],
): RefusedLine[] {
  return rejections.flatMap((rejection) => {
    const line = rejection.line;
    if (!line) return [];
    if (listed.some((event) => event.outcome !== "accepted" && event.action === line.action && event.at === line.at))
      return [];
    return [{ ...line, id: rejection.id }];
  });
}
