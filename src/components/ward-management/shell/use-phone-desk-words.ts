import { SEED_UNITS, sharedDeskLabel } from "./ward-access-labels";
import { parseStoredAccess, useEffectiveWardAccess } from "./ward-access-store";
import { usePhonePushDesk } from "./ward-phone-push-desk";
import type { PhonePushState } from "./ward-phone-push";

/** Card 26 (R2-24-4): the open desk in words, and the desk this phone buzzes for, if any. */
export function usePhoneDeskWords(state: PhonePushState): { here: string; buzzesFor: string | null } {
  const here = sharedDeskLabel(useEffectiveWardAccess(), SEED_UNITS);
  const stored = usePhonePushDesk();
  if (state === "on") return { here, buzzesFor: here };
  const other = state === "off" && stored ? parseStoredAccess(stored, { shared: true }) : null;
  return { here, buzzesFor: other ? sharedDeskLabel(other, SEED_UNITS) : null };
}
