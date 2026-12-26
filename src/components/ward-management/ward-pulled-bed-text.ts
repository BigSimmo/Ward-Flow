import { PULL_NO_LIMIT_RECORDED } from "@/components/ward-management/ward-bed-hold";
import {
  formatClock24WithDay,
  formatInstantWithDay,
  isTimePassed,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { LegalClockFace } from "@/components/ward-management/ward-legal-time-as-typed";
import { durMinutes } from "@/components/wf";

/**
 * The words for a pulled bed, shared by the Situation line and Night's "Beds promised" so both say it
 * the same way. D-187 (F-46): a pull with no limit recorded says so.
 */
export function pulledBedText(
  to: string,
  pullExpiresAt: Instant | undefined,
  now: Instant,
  face: LegalClockFace = "screen",
): string {
  if (pullExpiresAt === undefined) return `Bed pulled at ${to} · ${PULL_NO_LIMIT_RECORDED}`;
  return isTimePassed(pullExpiresAt, now)
    ? `Bed pull at ${to} expired ${durMinutes(now - pullExpiresAt)} ago`
    : `Bed pulled at ${to} until ${(face === "sheet" ? formatClock24WithDay : formatInstantWithDay)(pullExpiresAt, now)}`;
}
