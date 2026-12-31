/** Short sentences the discharge board says about its own figures and place. Pure. */

/** Recorded's Copy summary: its own figures, the same ones its headline and list show (Codex review, #1374). */
export function recordedSummaryText(input: {
  count: number;
  olderOpen?: number;
  toCheck: number;
  days: number;
  asOf: string;
}): string {
  const { count, olderOpen = 0, toCheck, days, asOf } = input;
  return (
    `Recorded discharges, last ${days} days, as of ${asOf}. ` +
    `${count} ${count === 1 ? "discharge" : "discharges"} recorded, ` +
    (olderOpen > 0 ? `${olderOpen} older still open, ` : "") +
    `${toCheck} ${toCheck === 1 ? "follow-up" : "follow-ups"} to check.`
  );
}

type BoardPlace = { wardName?: string; siteName?: string | null; service: string };

/** The place the hero's counts cover, in its spoken heading: "statewide", as the header's service chip says. */
export function heroPlaceWords({ wardName, siteName, deskPlace, service }: BoardPlace & { deskPlace?: string | null }) {
  return `Discharges · ${wardName ?? siteName ?? deskPlace ?? (service === "all" ? "statewide" : service)}`;
}

/** The same place inside the hero's next step: " on 4B", " at Armadale", " in East Metro", or nothing statewide. */
export function nextStepPlaceWords({ wardName, siteName, service }: BoardPlace): string {
  if (wardName) return ` on ${wardName}`;
  if (siteName) return ` at ${siteName}`;
  return service === "all" ? "" : ` in ${service}`;
}
