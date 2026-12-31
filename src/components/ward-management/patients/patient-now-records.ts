/**
 * Patient Now Clinical Scenario Data and Derivations.
 *
 * Authored from design/third-edition-mockups/patient-now-original-third-edition.html.
 * Supplies rich clinical trajectories for demonstrated patients (WF-009 "Stuck" and WF-004 "Moving well"),
 * as well as dynamic fallback structures for any patient or movement in the system.
 */

import {
  dayOf,
  formatClock24,
  formatInstant,
  formatInstantWithDay,
  minuteOfDay,
  splitDuration,
} from "@/components/ward-management/ward-clock";

interface ClinicalGate {
  label: string;
  verdict: string;
  detail: string;
  passed?: boolean;
}

interface ContactCard {
  who: string;
  role: string;
  note: string;
  tone: "warn" | "danger" | "good" | null;
}

interface NextStepItem {
  w: string;
  d: string;
  tone: "warn" | "danger" | "good" | null;
  chase?: boolean;
}

interface HistoricalPresentation {
  kind?: "admission" | "ed" | "community";
  date: string;
  year: number;
  where: string;
  to: string;
  los: string;
  losFull: string;
  source: string;
  route: string;
  tier: number;
  legal: string;
  forms: DocumentRecord[];
  asked: Array<{ ward: string; outcome: string; why: string }>;
  outcome: string;
  team: string;
  story: string | null;
  current?: boolean;
}

interface CommunityTeamRecord {
  name: string;
  state: string;
  note: string;
}

export interface DocumentRecord {
  code: string;
  name: string;
  from: string;
  by: string;
  when: string;
  status: string;
}

export interface PatientNowRecord {
  id: string;
  example: string;
  exampleNote: string;
  known: string;
  arrival: string;
  early: Array<{ off: number; what: string; tone?: string; st?: number }>;
  late: Array<{ off: number; what: string; tone?: string; st?: number; key?: string }>;
  blockerQuote: string | null;
  lastSeen: number | null;
  verdict: {
    tone: "danger" | "good" | "warn";
    short: string;
    title: string;
    gates: ClinicalGate[];
    none?: string;
  };
  reason: string;
  ring: ContactCard[];
  ladder: string;
  next: NextStepItem[];
  transport: Array<[string, string]>;
  transportNote: string;
  transportBooked?: boolean;
  cadNumber?: string;
  eta?: string;
  transportProvider?: string;
  transportLegalStatus?: string;
  escortRequired?: boolean;
  presentations: HistoricalPresentation[];
  presentationsAbsent?: string;
  community: {
    teams: CommunityTeamRecord[];
    absent?: string;
    followUp: string;
  };
  documents: DocumentRecord[];
  documentsAbsent: string;
}

export const STAGES = [
  { id: "placement_requested", label: "Referred" },
  { id: "destination_review", label: "Destination review" },
  { id: "accepted_awaiting_bed", label: "Accepted, awaiting bed" },
  { id: "pulled", label: "Bed pulled" },
  { id: "handover_ready", label: "Ready to move" },
  { id: "moving", label: "Moving" },
  { id: "arrived", label: "Arrived" },
] as const;

export function dur(min: number): string {
  // UX audit 21 Oct 2026: "169h 0m" here read as a different wait from "7d 1h" on every other screen.
  // RC 2.5 (F-35, 13 Nov 2026): one formatter, so "6h 05m" here as everywhere, never "6h 5m".
  return splitDuration(min);
}

export function clock(min: number): string {
  // Demo instants run past 1440 (680:51 is day 28). The face of the clock wraps; callers that need
  // the day use `clockOn`, formatInstantWithDay or dayLabel beside it.
  return formatInstant(min);
}

/**
 * Coordinator item 8 (14 Nov 2026): a patient-page time on screen, am/pm, with its day said when it
 * is not today ("9:15 pm yesterday"). Without `now` only the clock face can be said.
 */
export function clockOn(min: number, now: number | undefined): string {
  return now === undefined ? formatInstant(min) : formatInstantWithDay(min, now);
}

/**
 * The text an ETA preset puts in the field. A preset that crosses midnight is written "00:10 tomorrow"
 * so it parses back to the right moment; "24:10" is not a time the field accepts.
 */
export function etaPresetText(now: number, offset: number): string {
  const target = now + offset;
  // The field reads the 24-hour face back (`minuteOfDayFromClockText`), so the preset writes it.
  return `${formatClock24(minuteOfDay(target))}${dayOf(target) > dayOf(now) ? " tomorrow" : ""}`;
}

export function fillTemplate(
  text: string,
  context: {
    due?: number | null;
    escalated?: number | null;
    handover?: number;
    pulled?: number | null;
    transport?: number | null;
    fit?: number | null;
    dest?: string;
    formname?: string;
    formcode?: string;
    declined?: Record<string, number>;
  },
): string {
  if (!text) return text;
  return text.replace(/\{\{([a-z]+)(?::([a-z0-9-]+))?\}\}/g, (_, key, arg) => {
    let at: number | null | undefined = null;
    if (key === "due") at = context.due;
    else if (key === "escalated") at = context.escalated;
    else if (key === "handover") at = context.handover ?? 14 * 60;
    else if (key === "pulled") at = context.pulled;
    else if (key === "transport") at = context.transport;
    else if (key === "fit") at = context.fit;
    else if (key === "declined" && arg && context.declined) at = context.declined[arg];
    else if (key === "dest") return context.dest ?? "";
    else if (key === "formname") return context.formname ?? "No legal form recorded";
    else if (key === "formcode") return context.formcode ?? "—";

    return at === null || at === undefined ? "no time recorded" : clock(at);
  });
}
