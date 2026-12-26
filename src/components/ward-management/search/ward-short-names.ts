/**
 * WARD SHORT NAMES FOR SEARCH (item 69, 18 Dec 2026).
 *
 * Staff say "RPH OA" or "GRY AS", not "RPH Older Adult". The short names come from the ward's own
 * code (its id, for example "gry-older-adult"): the site code, then the first letter of each word
 * after it. Nothing is listed by hand, so a new ward gets its short names with its code. A code with
 * one word after the site ("bty-youth") has nothing to shorten and adds none; its full code and name
 * already match.
 *
 * This finds a ward only. It never matches a suburb to a hospital (D-71: no suggested ward).
 */
export function wardShortNames(unit: { id: string; siteCode: string }): string[] {
  const words = unit.id.toLowerCase().split("-").filter(Boolean);
  const site = unit.siteCode.toLowerCase();
  const rest = words[0] === site ? words.slice(1) : words;
  if (rest.length < 2) return [];
  const initials = rest.map((word) => word[0]).join("");
  return [`${site} ${initials}`, `${site}${initials}`];
}

/**
 * A ward's code and short names, as matched against `query`. Two forms count only when typed whole,
 * because part of one matches by accident: the run-together short name ("freoa"), and the code read
 * as one word ("freolderadult", which the search folds from "fre-older-adult"). "freo" is the start
 * of both, so it showed one of Fremantle's two wards as if it were the only one (R2-30-6).
 */
export function wardCodeNames(unit: { id: string; siteCode: string }, query: string): string[] {
  const typed = new Set(query.toLowerCase().split(/[^a-z0-9]+/u));
  return [
    query.includes("-") ? unit.id : unit.id.replaceAll("-", " "),
    ...wardShortNames(unit).filter((name) => name.includes(" ") || typed.has(name)),
  ];
}
