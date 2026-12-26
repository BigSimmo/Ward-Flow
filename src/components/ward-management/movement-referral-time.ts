import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral } from "@/components/ward-management/ward-model";

/**
 * REG-136: when a ward was first asked for this person, read one way. The journey's own time, else
 * the ward request on the referral it came from. A referral to an ED for review asks no ward, so it
 * gives no time, and the ED arrival never stands in for one (D-210 item 4).
 */
export function wardAskedAt(
  movement: Pick<Movement, "referredAt">,
  referral: Pick<Referral, "raisedAt" | "destinations"> | undefined,
): Instant | undefined {
  if (movement.referredAt !== undefined || referral === undefined) return movement.referredAt;
  const asked = referral.destinations
    .filter((arm) => arm.destination.kind === "psychiatric_ward")
    .map((arm) => arm.referredAt ?? referral.raisedAt);
  return asked.length === 0 ? undefined : Math.min(...asked);
}
