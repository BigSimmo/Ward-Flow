import type { EscalationCallRecord, InterimPlanOwner } from "./escalation/escalation-call-record";
import type { Movement } from "./ward-model";

/**
 * Item 127 mock-up: "Interim plan in place", with its owner and time, or nothing. Step 3's latest
 * escalation record, when it carries a plan owner. Read by the ED board row and the escalation
 * parts, so it lives at the ward root rather than in either screen's folder.
 */
export function interimPlanOf(
  movement: Pick<Movement, "escalationCalls">,
): (EscalationCallRecord & { planOwner: InterimPlanOwner }) | undefined {
  const call = movement.escalationCalls?.find((entry) => entry.step === 3);
  return call?.planOwner ? (call as EscalationCallRecord & { planOwner: InterimPlanOwner }) : undefined;
}
