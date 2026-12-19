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
