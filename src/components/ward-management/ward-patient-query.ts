/**
 * How a typed patient search is read before it is matched (Josh, card 27, 26 Dec 2026). Exact
 * readings only: nothing here guesses, and a near spelling still finds nobody.
 *
 *   - A leading "UMRN" or "URN" label is dropped when a number follows, so a pasted "URN: UM100047"
 *     is the same search as the number alone.
 *   - A whole date with its month in words ("3 March 1985", "3rd Mar 1985", "March 3, 1985") reads as
 *     that same date in figures. Half a date is left as typed.
 *
 * Pure text in, text out: what was typed is never stored, logged or put in an address here.
 */
const MONTH_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
] as const;

/** A month's number from its full name, its first three letters or "sept"; 0 when it is none of them. */
function monthNumber(word: string): number {
  const typed = word.toLowerCase().replace(/\.$/u, "");
  return (
    MONTH_NAMES.findIndex(
      (name) => name === typed || name.slice(0, 3) === typed || (typed === "sept" && name === "september"),
    ) + 1
  );
}

const DAY_FIRST = /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+(?:of\s+)?([a-z]{3,9}\.?)[\s,-]+(\d{4})\b/giu;
const MONTH_FIRST = /\b([a-z]{3,9}\.?)\s+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})\b/giu;

export function readPatientQuery(query: string): string {
  const figures = (whole: string, day: string, month: string, year: string) => {
    const number = monthNumber(month);
    return number === 0 ? whole : `${day.padStart(2, "0")}/${String(number).padStart(2, "0")}/${year}`;
  };
  return query
    .replace(/^\s*(?:umrn|urn)[\s:.#-]*(?=\S*\d)/iu, "")
    .replace(DAY_FIRST, (whole, day: string, month: string, year: string) => figures(whole, day, month, year))
    .replace(MONTH_FIRST, (whole, month: string, day: string, year: string) => figures(whole, day, month, year));
}

/** True when every typed word is a whole word of the name, in any order. Both sides already folded. */
export function everyWordIsWhole(needle: string, foldedName: string): boolean {
  const words = foldedName.split(/[^\p{L}\p{N}]+/u);
  const typed = needle.split(/[\s,]+/u).filter((word) => word.length > 0);
  return typed.length > 0 && typed.every((word) => words.includes(word));
}
