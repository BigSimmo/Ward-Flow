// src/components/ward-management/forecast/forecast-brief.ts
//
// "Brief for this meeting" on the bed meeting screen (forecasting build, Josh, 23 Oct 2026,
// screen 5). Four fixed sentence templates filled with counts already on screen. Nothing is
// generated, ranked by a model or worded freely, so the brief can never say more than the records.
import type { BedReleaseBlocker } from "@/components/ward-management/ward-change-reasons";
import { bedsFitWords } from "@/components/ward-management/capacity/capacity-gap-words";
import { targetText, type EdAccessRisk } from "./ed-access-risk";
import { BED_KIND_LABEL, kindRangeWord, type ForecastByKind } from "./forecast-by-kind";
import { forecastLead } from "../ward-forecast-range";
import { shortBlocker, type ForecastLever } from "./forecast-levers";

export type BriefLine = { label: string; text: string };

export function forecastBrief(
  tomorrow: ForecastByKind,
  levers: readonly ForecastLever[],
  risk: EdAccessRisk,
  edName: (edId: string) => string,
): BriefLine[] {
  return [
    { label: "Tightest bed type", text: tightest(tomorrow) },
    { label: "Most held-up discharges", text: biggestBlocker(levers) },
    { label: "ED waits", text: edRisk(risk, edName) },
    { label: "What would free most beds", text: bestAction(levers) },
  ];
}

function tightest(tomorrow: ForecastByKind): string {
  const worst = [...tomorrow.kinds].sort((a, b) => a.likely - b.likely)[0];
  if (!worst || worst.likely >= 0) {
    // D-710: a range that runs from short to spare never reads as a firm "not short".
    const maybe = tomorrow.kinds.filter((kind) => kind.low < 0).sort((a, b) => a.low - b.low || a.high - b.high)[0];
    if (!maybe) return "No bed type is short tomorrow on what wards have recorded.";
    return `${BED_KIND_LABEL[maybe.id]} beds may be short tomorrow: ${-maybe.low} short to ${maybe.high > 0 ? maybe.high : "none"} spare, from ward dates. Now: ${maybe.waiting}\u00a0waiting, ${bedsFitWords(maybe.bedsThatFit)}.`;
  }
  return `${BED_KIND_LABEL[worst.id]} beds. ${worst.waiting} waiting, ${bedsFitWords(worst.bedsThatFit)} now, ${forecastLead(worst, kindRangeWord)} tomorrow, from ward dates.`; // D-192 item 4: no "likely".
}

function biggestBlocker(levers: readonly ForecastLever[]): string {
  const held = levers.find((lever) => lever.kind === "clear_held_up");
  // A9-04: "discharges", never "releases" (words list), and the span the lever counts: due by tomorrow.
  if (!held || held.kind !== "clear_held_up") return "No discharge due by tomorrow is held up.";
  const named = held.reasons.slice(0, 2).map((entry) => `${entry.count} for ${reasonWord(entry.reason)}`);
  const list = named.length === 2 ? `${named[0]} and ${named[1]}` : named[0];
  return `${held.beds} held-up ${held.beds === 1 ? "discharge" : "discharges"} due by tomorrow, ${list}.`;
}

function edRisk(risk: EdAccessRisk, edName: (edId: string) => string): string {
  // H-0361: the target as Settings states it, never rounded to whole hours.
  const target = `the ${targetText(risk.targetMinutes)} access target`;
  const first = [...risk.byEd].sort(
    (a, b) => b.atRisk - a.atRisk || (a.firstMinutesLeft ?? 0) - (b.firstMinutesLeft ?? 0),
  )[0];
  if (!first || first.atRisk === 0) {
    return risk.alreadyOver > 0
      ? `${risk.alreadyOver} ${risk.alreadyOver === 1 ? "person has" : "people have"} already passed ${target} in ED.`
      : `Nobody in ED will pass ${target} in the next day on what is recorded.`;
  }
  // Audit four item 29: "more" and "will" keep this forecast apart from the banner's count of people
  // already over 24 hours; the panel's "Not a prediction" caveat stays (D-129).
  return `${first.atRisk} more at ${edName(first.edId)} will pass ${target} before a suitable bed is due.`;
}

function bestAction(levers: readonly ForecastLever[]): string {
  const top = levers[0];
  if (!top) return "Nothing on record would move tomorrow's figure.";
  const upTo =
    top.kind === "review_overdue" || top.likelyUplift === 0
      ? "Widens the range only."
      : `Up to ${top.likelyUplift} ${top.likelyUplift === 1 ? "bed" : "beds"}.`;
  switch (top.kind) {
    case "confirm_dates":
      return `Ask ${top.wards.length} ${top.wards.length === 1 ? "ward" : "wards"} to confirm tomorrow's discharges. ${upTo}`;
    case "clear_held_up":
      return `Clear held-up discharges, starting with ${reasonWord(top.reasons[0]!.reason)}. ${upTo}`;
    case "review_overdue":
      return `Check ${top.beds} overdue ${top.beds === 1 ? "discharge" : "discharges"} not held up with wards. It widens the range only.`;
  }
}

/** A blocker as it reads after "held up for": "a clean", "transport". */
function reasonWord(reason: BedReleaseBlocker): string {
  if (reason === "Awaiting clean") return "a clean";
  return shortBlocker(reason).toLowerCase();
}
