import { workingDayOf, type Instant } from "@/components/ward-management/ward-clock";
import type { DeclineEntry, InboxItem } from "@/components/ward-management/ward-derivations";
import type { AuditEvent, AuditReview } from "@/components/ward-management/ward-audit";
import type { Rejection } from "@/components/ward-management/ward-model";

/**
 * TODAY'S REVIEW (Josh, Home notes 4, issue 4, 9 Nov 2026): the four Home registers (Exceptions,
 * Declines, Overrides, Refused) become one page with two parts: what to settle before handover, and
 * everything off-plan today in one list, newest first, with repeats grouped so patterns stand out.
 *
 * Everything here is read from records the app already keeps. Nothing is authored and nothing is
 * stored by this file: an override's "Reviewed" is the governance review the coordinator already
 * records (`REVIEW_AUDIT_EVENT`, coordinator only, which matches Josh's ruling of 9 Nov 2026 that
 * any coordinator on shift may mark an override reviewed).
 */

type ReviewKind = "decline" | "override" | "stopped" | "problem";

export type ReviewFilter = "all" | ReviewKind;

/** One line in "Everything today". `members` is set on a grouped line (two or more from one ward). */
export type ReviewEvent =
  | { kind: "decline"; id: string; at: Instant; unitId: string; members: DeclineEntry[] }
  | { kind: "override"; id: string; at: Instant; event: AuditEvent; reviewed: boolean; undone: boolean }
  | { kind: "stopped"; id: string; at: Instant; rejection: Rejection }
  | {
      kind: "problem";
      id: string;
      at: Instant | undefined;
      item: InboxItem;
      /** V2-20 (13 Dec 2026 audit): the other open problems with the same title, shown on this one row. */
      repeats: InboxItem[];
    };

export type DeclineReasonCount = { reason: string | undefined; count: number };

export type ReviewTodo =
  | { kind: "override"; id: string; event: AuditEvent; done: boolean }
  /** R2-29-03: every decline the ward made today and all its reasons, not only the repeated one. */
  | { kind: "repeat-declines"; id: string; unitId: string; count: number; reasons: DeclineReasonCount[] }
  | { kind: "open-problems"; id: string; count: number };

export type TodaysReviewInput = {
  declines: readonly DeclineEntry[];
  /** The governance log as the coordinator reads it (captured and synthetic seed entries). */
  auditEvents: readonly AuditEvent[];
  auditReviews: readonly AuditReview[];
  rejections: readonly Rejection[];
  /** The open task list, as Home's own count reads it. These are open now, not "today". */
  problems: readonly InboxItem[];
  /** The world generation the reviews belong to: a review from an earlier generation does not count. */
  generation: number;
  now: Instant;
};

export type TodaysReview = {
  todos: ReviewTodo[];
  events: ReviewEvent[];
  /** Lines per filter chip: a ward's declines are one grouped line. */
  counts: Record<ReviewFilter, number>;
  /** Today's declines one by one, for the headline figure (a grouped line holds several). */
  declineCount: number;
};

/** A ward declining this many times today for the same reason is worth raising at the bed meeting. */
export const REPEAT_DECLINE_THRESHOLD = 3;

const isToday = (at: Instant | null | undefined, now: Instant): at is Instant =>
  typeof at === "number" && at <= now && workingDayOf(at) === workingDayOf(now);

/** The review that stands for this override, when its latest decision is "reviewed". */
function standingReview(event: AuditEvent, reviews: readonly AuditReview[]): AuditReview | undefined {
  // Reviews are appended, so the latest decision for this event and generation is the one that stands.
  const latest = reviews
    .filter((review) => review.eventId === event.id && review.generation === event.generation)
    .at(-1);
  return latest?.decision === "reviewed" ? latest : undefined;
}

const isReviewed = (event: AuditEvent, reviews: readonly AuditReview[]): boolean =>
  standingReview(event, reviews) !== undefined;

/**
 * R21 (1 Dec audit): an override taken back with Undo is no longer an override to review. The undo's
 * own line names the action it took back and the decision time, on the same record as the override.
 */
function undoKey(generation: AuditEvent["generation"], action: unknown, decidedAt: unknown, subject: unknown): string {
  return JSON.stringify([generation, action, decidedAt, subject]);
}

/** One pass over the audit log: the keys of every accepted undo, so each override is a set lookup. */
function undoKeysOf(auditEvents: readonly AuditEvent[]): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const other of auditEvents)
    if (other.category === "undo" && other.outcome === "accepted")
      keys.add(undoKey(other.generation, other.details.undoneAction, other.details.decidedAt, other.subject));
  return keys;
}

function undoneOverride(event: AuditEvent, undoKeys: ReadonlySet<string>): boolean {
  return (
    event.category === "override" && undoKeys.has(undoKey(event.generation, event.action, event.at, event.subject))
  );
}

/** A ward's declines by reason, most first; equal counts keep the order given. */
export function declineReasonCounts(members: readonly DeclineEntry[]): DeclineReasonCount[] {
  const counts = new Map<string | undefined, number>();
  for (const { decline } of members) counts.set(decline.reason, (counts.get(decline.reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

export function todaysReview(input: TodaysReviewInput): TodaysReview {
  const { now } = input;

  const declinesToday = input.declines.filter((entry) => isToday(entry.decline.at, now));
  const byUnit = new Map<string, DeclineEntry[]>();
  for (const entry of declinesToday) {
    const list = byUnit.get(entry.decline.unitId) ?? [];
    list.push(entry);
    byUnit.set(entry.decline.unitId, list);
  }

  const undoKeys = undoKeysOf(input.auditEvents);
  const overridesSoFar = input.auditEvents.filter(
    (event) =>
      event.category === "override" &&
      event.generation === input.generation &&
      typeof event.at === "number" &&
      event.at <= now,
  );
  const overridesToday = overridesSoFar.filter((event) => isToday(event.at, now));
  // D-716: 7 am is not a review. An override nobody reviewed stays on the list, and one from an
  // earlier day that was reviewed today stays for the rest of today, ticked.
  const overridesToSettle = overridesSoFar.filter((event) => {
    const review = standingReview(event, input.auditReviews);
    return review === undefined || isToday(event.at, now) || isToday(review.at, now);
  });
  const stoppedToday = input.rejections.filter((rejection) => isToday(rejection.at, now));

  const events: ReviewEvent[] = [];
  for (const [unitId, members] of byUnit) {
    const newestFirst = [...members].sort((a, b) => b.decline.at - a.decline.at);
    events.push({
      kind: "decline",
      // Keyed by ward and its newest decline, never by a patient link (archived D-14).
      id: `decline-${unitId}-${newestFirst[0]!.decline.at}`,
      at: newestFirst[0]!.decline.at,
      unitId,
      members: newestFirst,
    });
  }
  for (const event of overridesToday) {
    events.push({
      kind: "override",
      id: `override-${event.id}`,
      at: event.at as Instant,
      event,
      reviewed: isReviewed(event, input.auditReviews),
      undone: undoneOverride(event, undoKeys),
    });
  }
  for (const rejection of stoppedToday) {
    events.push({ kind: "stopped", id: `stopped-${rejection.id}`, at: rejection.at, rejection });
  }
  // V2-20 (13 Dec 2026 audit): open problems with the same title share one row ("Transport awaiting
  // departure ×5"), led by the newest, so repeats do not hide the different items around them.
  const problemsByTitle = new Map<string, InboxItem[]>();
  for (const item of input.problems) {
    const same = problemsByTitle.get(item.title);
    if (same) same.push(item);
    else problemsByTitle.set(item.title, [item]);
  }
  for (const same of problemsByTitle.values()) {
    const [lead, ...repeats] = [...same].sort(
      (a, b) => (b.since ?? Number.NEGATIVE_INFINITY) - (a.since ?? Number.NEGATIVE_INFINITY),
    );
    events.push({ kind: "problem", id: `problem-${lead!.id}`, at: lead!.since, item: lead!, repeats });
  }
  // Newest first; an open problem with no recorded start sits after the timed lines, in list order.
  events.sort((a, b) => (b.at ?? Number.NEGATIVE_INFINITY) - (a.at ?? Number.NEGATIVE_INFINITY));

  const todos: ReviewTodo[] = [];
  for (const event of [...overridesToSettle].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))) {
    if (undoneOverride(event, undoKeys)) continue;
    todos.push({
      kind: "override",
      id: `todo-override-${event.id}`,
      event,
      done: isReviewed(event, input.auditReviews),
    });
  }
  for (const [unitId, members] of byUnit) {
    const reasons = declineReasonCounts(members);
    // An ED's copy carries no reason (D-80), so only a recorded reason can reach the threshold.
    if (reasons.some(({ reason, count }) => reason !== undefined && count >= REPEAT_DECLINE_THRESHOLD)) {
      todos.push({ kind: "repeat-declines", id: `todo-declines-${unitId}`, unitId, count: members.length, reasons });
    }
  }
  if (input.problems.length > 0) {
    todos.push({ kind: "open-problems", id: "todo-open-problems", count: input.problems.length });
  }

  const counts: Record<ReviewFilter, number> = { all: events.length, decline: 0, override: 0, stopped: 0, problem: 0 };
  let declineCount = 0;
  for (const event of events) {
    // Chips count rows: repeated problem titles already merge into one row (x N), so the chip agrees with the list.
    counts[event.kind] += 1;
    if (event.kind === "decline") declineCount += event.members.length;
  }

  return { todos, events, counts, declineCount };
}

/**
 * Overrides still waiting for a review. Only an override has a recorded "done": repeated declines and
 * open problems are pointers to the bed meeting and Handover, and stay until the records change.
 */
export function overridesToReview(todos: readonly ReviewTodo[]): number {
  return todos.filter((todo) => todo.kind === "override" && !todo.done).length;
}

/** D-716: the "Overrides reviewed" tick needs an override someone reviewed, and none left waiting. */
export function overridesAllReviewed(todos: readonly ReviewTodo[]): boolean {
  return overridesToReview(todos) === 0 && todos.some((todo) => todo.kind === "override" && todo.done);
}
