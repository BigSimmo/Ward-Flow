import type { WardAccessRole } from "./ward-role-access";

/**
 * Item 21 (18 Dec 2026): parts of the page that do not apply to a desk, so that desk does not see
 * them. One list per desk, read by the rail and by Governance, with a test per desk
 * (tests/ward-desk-inapplicable-parts.test.ts). Only parts the desk cannot use are named here: this
 * is never a permission, only what is left out of the picture.
 */
export type DeskPart =
  /** The rail's "Beds nearly full" card: for a desk that acts on beds. */
  | "bedsNearlyFull"
  /** Governance's "Captured this session" events card (it needs the coordinator role to read). */
  | "capturedEvents";

const HIDDEN: Readonly<Record<WardAccessRole, readonly DeskPart[]>> = {
  coordinator: [],
  ward: [],
  ed: [],
  community: [],
  bed_manager: [],
  executive: [],
  // The transport officer cannot act on beds.
  officer: ["bedsNearlyFull"],
  // The access admin sees no patients or beds, and reads the Access log, not the captured events.
  admin: ["bedsNearlyFull", "capturedEvents"],
};

/** Whether `part` is left out for this desk. */
export function deskHidesPart(role: WardAccessRole, part: DeskPart): boolean {
  return HIDDEN[role].includes(part);
}
