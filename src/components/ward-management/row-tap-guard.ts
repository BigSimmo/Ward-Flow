import { ACCEPT_SECOND_TAP_GUARD_MS } from "./referrals/referral-tap-guard";

/**
 * MR-01: a one-tap row button makes its row leave the list and the next patient's row slides under the
 * finger, so the second tap of a double tap acted on the next patient. Shared by every such button,
 * whatever the row; never put it on an Undo button or in the shared dispatcher. An ignored press does
 * not start the wait again.
 */
let lastPressAt = Number.NEGATIVE_INFINITY;

/** True while a press is still the second tap of the last row press. */
export function isSecondRowTap(): boolean {
  const since = Date.now() - lastPressAt;
  return since >= 0 && since < ACCEPT_SECOND_TAP_GUARD_MS;
}

/** Runs a one-tap row action and answers true, unless this press is the second tap of the last one. */
export function onRowTap(run?: () => void): boolean {
  if (isSecondRowTap()) return false;
  lastPressAt = Date.now();
  run?.();
  return true;
}
