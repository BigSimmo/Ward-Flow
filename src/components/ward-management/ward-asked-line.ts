import { ASK_WARDS_WINDOW_TEXT } from "./ward-operational-defaults";

/** "1 ward" or "3 wards". */
export const wardCount = (count: number) => `${count} ${count === 1 ? "ward" : "wards"}`;

/** S5 (friction challenge, 30 Nov 2026): offline, the ask is saved here and has not reached the ward yet. */
function askSavedOffline(count: number): string {
  return `Saved here. ${count === 1 ? "The ward is" : "The wards are"} told when you're back online.`;
}

/**
 * The one wording every ask button uses once it has sent (M6). It sits at the ward root so Quick actions,
 * Alerts and Discharges share it without one screen importing another.
 */
export function askedLine(sent: number, skipped: number, online = true): string {
  const head =
    sent === 0
      ? "Nobody asked."
      : online
        ? `Asked ${wardCount(sent)}. It shows on their screen for ${ASK_WARDS_WINDOW_TEXT}.`
        : askSavedOffline(sent);
  const tail =
    skipped > 0 ? ` ${wardCount(skipped)} already asked in the last ${ASK_WARDS_WINDOW_TEXT}, so skipped.` : "";
  return head + tail;
}
