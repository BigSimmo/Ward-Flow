// Item 28 (Josh, 9 Nov 2026, care plans and safety flags thread: defaults approved): every
// escalation on a movement, oldest first, with what happened next. D9-2 still holds: recording an
// escalation records it and marks screens, nothing else. "What happened next" is read from the
// movement's own records (an acceptance, a closure or a later escalation), never typed.
import { escalationContactLabel } from "@/components/ward-management/ward-change-reasons";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { EscalationRecord, Movement } from "@/components/ward-management/ward-model";

/** Every escalation on the movement, oldest first. A record saved before the list began has one. */
export function escalationRecords(movement: Pick<Movement, "escalation" | "escalations">): EscalationRecord[] {
  if (movement.escalations && movement.escalations.length > 0) return movement.escalations;
  return movement.escalation ? [{ ...movement.escalation }] : [];
}

export type EscalationNext =
  | { kind: "accepted"; at: Instant; unitId?: string }
  | { kind: "arrived"; at: Instant }
  | { kind: "did_not_proceed"; at: Instant }
  | { kind: "escalated_again"; at: Instant }
  | { kind: "none" };

export type EscalationHistoryEntry = EscalationRecord & { next: EscalationNext };

/**
 * Each escalation with the first thing that followed it before the next escalation: a ward's
 * acceptance, the journey's closure, or the next escalation. `none` means nothing is recorded yet.
 */
export function escalationHistory(
  movement: Pick<Movement, "escalation" | "escalations" | "acceptedAt" | "acceptedUnitId" | "closure">,
): EscalationHistoryEntry[] {
  const records = escalationRecords(movement);
  return records.map((record, index) => {
    const following = records[index + 1];
    const until = following?.at ?? Number.POSITIVE_INFINITY;
    const candidates: Exclude<EscalationNext, { kind: "none" }>[] = [];
    // Scoping strips `acceptedUnitId` for a ward the desk cannot see, but `acceptedAt` stays, so the
    // acceptance still counts and reads without a ward name.
    if (movement.acceptedAt !== undefined && movement.acceptedAt >= record.at && movement.acceptedAt < until)
      candidates.push({
        kind: "accepted",
        at: movement.acceptedAt,
        ...(movement.acceptedUnitId === undefined ? {} : { unitId: movement.acceptedUnitId }),
      });
    const closure = movement.closure;
    if (closure && closure.at >= record.at && closure.at < until)
      candidates.push({ kind: closure.outcome === "arrived" ? "arrived" : "did_not_proceed", at: closure.at });
    if (following) candidates.push({ kind: "escalated_again", at: following.at });
    const next: EscalationNext = candidates.sort((a, b) => a.at - b.at)[0] ?? { kind: "none" };
    return { ...record, next };
  });
}

/**
 * Who recorded the escalation and to whom, as one sentence. R2-7-08: it sends nothing, so it never reads
 * as if they were told. An escalation carried over from an older save has no raising role recorded.
 */
export function escalationSentence(record: Pick<EscalationRecord, "by" | "contact">): string {
  const sentence = `Escalation to ${escalationContactLabel(record.contact)} recorded only`;
  return record.by ? `${sentence}, by ${WARD_FLOW_ROLE_LABELS[record.by]}` : sentence;
}

/** What happened next, in words. `unitName` resolves a ward the desk can see. */
export function escalationNextLabel(
  next: EscalationNext,
  unitName: (unitId: string) => string,
  when: (at: Instant) => string,
): string {
  switch (next.kind) {
    case "accepted":
      return next.unitId === undefined
        ? `Accepted by a ward outside your view, ${when(next.at)}`
        : `Accepted by ${unitName(next.unitId)}, ${when(next.at)}`;
    case "arrived":
      return `Arrived, ${when(next.at)}`;
    case "did_not_proceed":
      return `Closed, did not proceed, ${when(next.at)}`;
    case "escalated_again":
      return `Escalated again, ${when(next.at)}`;
    case "none":
      return "No answer recorded yet";
  }
}
