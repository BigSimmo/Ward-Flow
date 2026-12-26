import { CHROME_ROLE_LABELS, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import {
  DESK_PERSONA_STAFF,
  SIGNED_IN_COORDINATOR_NAME,
  staffEmail,
} from "@/components/ward-management/ward-staff-names-seed";

/**
 * The demo profile Settings shows in its profile band (Workspaces, PR #134), held once so the
 * referral slide-out's "Use my details" fills from the same person. Synthetic: the phone number is
 * in a range reserved for fictional use and the email uses a reserved example domain.
 *
 * There is no sign-in, so the role is the route (`ward-chrome-role.ts`). The coordinator, ED and
 * community routes have a profile (WS-07, 26 Oct 2026: an ED clinician typed five contact fields at
 * the first Send); every other role has none, and says so.
 */
export type WorkspaceProfile = {
  name: string;
  initials: string;
  role: string;
  location: string;
  phone: string;
  email: string;
};

const coordinatorStaff = (DESK_PERSONA_STAFF as Partial<typeof DESK_PERSONA_STAFF> | undefined)?.coordinator;

export const SETTINGS_DEMO_PROFILE: WorkspaceProfile = {
  // Q226 (design review, 2 Nov 2026): one spelling of the signed-in name, the master's.
  // A15-06 (13 Nov 2026): the persona from the one staff name list.
  name: SIGNED_IN_COORDINATOR_NAME || CHROME_ROLE_LABELS.coordinator,
  initials: "SO",
  role: CHROME_ROLE_LABELS.coordinator,
  location: "Perth Central Desk",
  // Audit 2 E-06: the fictitious 08 5550 range in international form, which the synthetic-data
  // guard (`src/lib/synthetic-data-guard.ts`) does not mistake for a real WA number.
  phone: "+61 8 5550 0242",
  email: coordinatorStaff ? staffEmail(coordinatorStaff) : "",
};

/** Synthetic, like the coordinator's: the same fictional 08 5550 range and example domain. */
const ED_DEMO_PROFILE: WorkspaceProfile = {
  // WF-39 (live test, 4 Nov 2026): the same person the rail names as signed in (`DESK_PERSONAS`).
  name: "Sr M. Gallagher",
  initials: "MG",
  role: CHROME_ROLE_LABELS.ed,
  location: "Emergency department",
  phone: "+61 8 5550 0267",
  email: "m.gallagher@example.org",
};

const COMMUNITY_DEMO_PROFILE: WorkspaceProfile = {
  name: "L. Hart",
  initials: "LH",
  role: CHROME_ROLE_LABELS.community,
  location: "Community mental health team",
  phone: "+61 8 5550 0283",
  email: "l.hart@example.org",
};

const WARD_DEMO_PROFILE: WorkspaceProfile = {
  name: "K. Vance RN",
  initials: "KV",
  role: CHROME_ROLE_LABELS.ward,
  location: "Ward nurse in charge",
  phone: "+61 8 5550 0275",
  email: "k.vance@example.org",
};

const PROFILES: Partial<Record<WardChromeRole, WorkspaceProfile>> = {
  coordinator: SETTINGS_DEMO_PROFILE,
  ed: ED_DEMO_PROFILE,
  community: COMMUNITY_DEMO_PROFILE,
  ward: WARD_DEMO_PROFILE,
};

export type ProfileLookup =
  | { status: "available"; profile: WorkspaceProfile }
  /** `role` is the desk's own role, which a form may still fill when no person is known. */
  | { status: "unavailable"; reason: string; role?: string };

/**
 * REG-208: the demo profiles are invented people, so a signed-in desk never fills a referral from
 * one. Only its role is known; the person types their own name and phone number.
 */
export function signedInProfile(role: WardChromeRole): ProfileLookup {
  return {
    status: "unavailable",
    reason: "Your name and phone number are not held here. Type them.",
    role: CHROME_ROLE_LABELS[role],
  };
}

/** The profile for the role this route gives, or why there is none. */
export function profileForChromeRole(role: WardChromeRole): ProfileLookup {
  // Own keys only, so a role name can never reach an inherited property.
  const profile = Object.hasOwn(PROFILES, role) ? PROFILES[role] : undefined;
  return profile
    ? { status: "available", profile }
    : { status: "unavailable", reason: `No profile set for ${CHROME_ROLE_LABELS[role]}` };
}
