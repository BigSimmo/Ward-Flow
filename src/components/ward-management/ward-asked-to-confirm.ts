import type { Instant } from "./ward-clock";
import type { CapacityRefreshRequest, Unit } from "./ward-model";
import { ASK_WARDS_MINUTES } from "./ward-operational-defaults";
import { capacityRequestIsOpen } from "./ward/ward-buzz-keys";
import { ASK_CONFIRM_BEDS } from "./ward-ask-confirm-beds";
import type { BroadcastAlert } from "./alerts/ward-broadcast-model";

/**
 * When this ward was last asked to confirm its beds, while that ask still stands: made in the last
 * four hours and not answered by a newer confirmation. Undefined when it may be asked (again).
 *
 * REG-117: a ward is asked two ways, a capacity request (Capacity) and a broadcast (Tools). Every Ask
 * button and every "Asked" line reads this one check, so neither way repeats the other.
 */
export function askedToConfirmAt(
  unit: Pick<Unit, "id" | "allocatable">,
  requests: readonly CapacityRefreshRequest[] | undefined,
  alerts: readonly BroadcastAlert[] | undefined,
  now: Instant,
): Instant | undefined {
  let asked: Instant | undefined;
  const note = (at: Instant) => {
    if (asked === undefined || at > asked) asked = at;
  };
  for (const request of requests ?? []) {
    if (request.unitId !== unit.id || now - request.at >= ASK_WARDS_MINUTES) continue;
    if (capacityRequestIsOpen(request, unit.allocatable)) note(request.at);
  }
  for (const alert of alerts ?? []) {
    if (alert.title !== ASK_CONFIRM_BEDS.title || alert.status !== "active" || alert.expiresAt <= now) continue;
    if (!(alert.targetUnitIds ?? []).includes(unit.id) || unit.allocatable.confirmedAt > alert.dispatchedAt) continue;
    note(alert.dispatchedAt);
  }
  return asked;
}
