/**
 * Audit 19 Nov 2026 (item 11): the recorded hold-up in plain words. The stored "nothing is blocking"
 * values ("None — in transit") read as jargon under the receiving ward; a typed hold-up shows as typed.
 */
const NO_HOLD_UP_WORDS: Record<string, string> = {
  "": "No hold-up recorded",
  "No blocker": "No hold-up recorded",
  "None — in transit": "No hold-up, in transit",
  "None — handover complete": "No hold-up, handover complete",
  "None — the movement did not proceed": "No hold-up, the movement did not proceed",
  "None — cleared": "Hold-up cleared",
};

export function holdUpWords(blocker: string | undefined): string {
  const recorded = (blocker ?? "").trim();
  return NO_HOLD_UP_WORDS[recorded] ?? recorded;
}
