import { useContext } from "react";

import { CHROME_ROLE_LABELS, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import { SIGNED_IN_COORDINATOR_NAME } from "@/components/ward-management/ward-staff-names-seed";

import { SharedSessionContext } from "./ward-shared-session-context";

export type DeskPersona = {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly role: string;
  /** How the tour greets them: the name without a title or post-nominal, a doctor keeping "Dr". */
  readonly greeting: string;
};

/**
 * B6 (Josh, 19 Oct 2026): one switcher. The person on the rail follows the desk ("Go to a desk"
 * sets both the person and the place), so there is no separate persona list to fall out of step
 * with the menu. Demo personas, synthetic. A desk with no drawn persona shows its role alone.
 * Kept apart from the rail so the tour reads the same people without loading the rail.
 */
/** The role line of a desk with no drawn persona in the public, browser-only demo. */
export const DEMO_DESK_ROLE = "Demo desk";

const COORDINATOR_PERSONA_NAME = SIGNED_IN_COORDINATOR_NAME || CHROME_ROLE_LABELS.coordinator;

export const DESK_PERSONAS: Record<WardChromeRole, DeskPersona> = {
  // A15-06 (Audit 15, Josh 13 Nov 2026): an invented name from the one staff list, not a title, an
  // initial and a common surname that a clinician in the room could carry. The id stays "chen" so a
  // saved desk choice still finds this persona.
  coordinator: {
    id: "chen",
    name: COORDINATOR_PERSONA_NAME,
    initials: "SO",
    role: "Bed coordinator",
    greeting: COORDINATOR_PERSONA_NAME,
  },
  ed: {
    id: "gallagher",
    name: "Sr M. Gallagher",
    initials: "MG",
    role: "Triage liaison nurse",
    greeting: "M. Gallagher",
  },
  ward: { id: "vance", name: "K. Vance RN", initials: "KV", role: "Nurse in charge", greeting: "K. Vance" },
  officer: { id: "okafor", name: "A. Okafor", initials: "AO", role: "Transport officer", greeting: "A. Okafor" },
  community: { id: "hart", name: "L. Hart", initials: "LH", role: "Community team clinician", greeting: "L. Hart" },
  bed_manager: {
    id: "bed_manager",
    name: CHROME_ROLE_LABELS.bed_manager,
    initials: "BM",
    role: DEMO_DESK_ROLE,
    greeting: CHROME_ROLE_LABELS.bed_manager,
  },
  executive: {
    id: "executive",
    name: CHROME_ROLE_LABELS.executive,
    initials: "EX",
    role: DEMO_DESK_ROLE,
    greeting: CHROME_ROLE_LABELS.executive,
  },
};

/** An access admin gives roles and sees no patients, so it has no clinical persona (#790). */
export const ACCESS_ADMIN_PERSONA: DeskPersona = {
  id: "admin",
  name: "Access admin",
  initials: "AA",
  role: DEMO_DESK_ROLE,
  greeting: "Access admin",
};

/** The account's own short name: the part of its email before the "@", or null when there is none. */
function emailLocalPart(email: string | undefined): string | null {
  const local = email?.split("@")[0]?.trim();
  return local ? local : null;
}

/** Two letters for the avatar, from the first two words of a name ("bed-manager" reads "BM"). */
function initialsOf(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? "").slice(0, 2)).toUpperCase();
}

/** The role a drawn desk holds, whoever the demo draws on it. */
function personaRoleLabel(persona: DeskPersona): string {
  const desk = (Object.keys(DESK_PERSONAS) as WardChromeRole[]).find((role) => DESK_PERSONAS[role].id === persona.id);
  return desk ? CHROME_ROLE_LABELS[desk] : ACCESS_ADMIN_PERSONA.name;
}

/**
 * The shared signed-in site (a session in `SharedSessionContext`) is not the public demo, so no desk
 * is ever named as a demo person there (REG-208), nor as "Demo desk". Role audit 14 Dec 2026 (D-446):
 * it never reads a generic "Signed in" as if it were a name either. The account's name (its email's
 * local part) leads, with its own initials, and the role follows; with no email the role stands alone
 * (name and role are the same words, which `personaRoleLine` shows once). The public demo, with no
 * session, is unchanged.
 */
export function deskPersonaFor(persona: DeskPersona, signedIn: boolean, accountEmail?: string): DeskPersona {
  if (!signedIn) return persona;
  const role = personaRoleLabel(persona);
  const name = emailLocalPart(accountEmail) ?? role;
  return { id: persona.id, name, initials: initialsOf(name), role, greeting: role };
}

/** The role to show beside a name, or null when it would repeat the name or is the demo placeholder. */
export function personaRoleLine(persona: Pick<DeskPersona, "name" | "role">): string | null {
  return persona.role === DEMO_DESK_ROLE || persona.role === persona.name ? null : persona.role;
}

/** `deskPersonaFor` for the current session: signed in when the shared workspace supplies one. */
export function useDeskPersona(persona: DeskPersona): DeskPersona {
  const session = useContext(SharedSessionContext);
  return deskPersonaFor(persona, session !== null, session?.accountEmail);
}
