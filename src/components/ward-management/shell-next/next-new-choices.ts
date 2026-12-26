/**
 * The one list of what New starts, shared by the desktop New menu (`next-new-menu.tsx`) and the phone's
 * New sheet (`next-phone-menu-sheet.tsx`), so both show the same words in the same order.
 */
import { BedSingle, ClipboardList, Clock3, Inbox, UserPlus, type LucideIcon } from "lucide-react";

export type NewMenuKind = "triage" | "referral" | "delay" | "bed" | "patient";

/** `hint` is the tooltip: detail a row does not need on its face (V5-20, D-436: form codes). */
export type NewChoice = { kind: NewMenuKind; icon: LucideIcon; title: string; line: string; hint?: string };

/** The kinds a desk that triages and refers is offered (the default menu). */
export const TRIAGE_REFERRAL_KINDS: readonly NewMenuKind[] = ["triage", "referral"];

/** The kinds that go to a page rather than start something new: the menu draws a line before them. */
export const NEW_PAGE_KINDS: readonly NewMenuKind[] = ["delay", "bed"];

/** One order on phone and computer (Josh, 26 Dec 2026): what starts something new, then the pages. U20 (Q6, Josh 30 Nov 2026): the same words as the phone's + sheet for a delay and a bed. */
export const NEW_CHOICES: readonly NewChoice[] = [
  {
    kind: "triage",
    icon: ClipboardList,
    title: "Triage",
    line: "Mental health triage and risk assessment",
    hint: "SMHMR900 and SMHMR905",
  },
  { kind: "referral", icon: Inbox, title: "Referral", line: "Refer to a ward, community team or ED" },
  { kind: "patient", icon: UserPlus, title: "Add patient", line: "New record" },
  {
    kind: "delay",
    icon: Clock3,
    title: "Go to Waiting",
    line: "To record a delay: choose the patient, then the reason",
  },
  { kind: "bed", icon: BedSingle, title: "Update a bed", line: "Choose the ward, then open or close the bed" },
];

/** The subtitle of the phone sheet: it never repeats the title ("New"). */
export const NEW_SHEET_DESCRIPTION = "Choose what to start";
