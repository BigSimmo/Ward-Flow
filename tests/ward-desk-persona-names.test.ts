import { describe, expect, it } from "vitest";
import {
  ACCESS_ADMIN_PERSONA,
  DEMO_DESK_ROLE,
  DESK_PERSONAS,
  deskPersonaFor,
  personaRoleLine,
} from "@/components/ward-management/shell/ward-desk-personas";

// Role audit 14 Dec 2026 (D-446): a role is never shown in place of a name, and never twice.
describe("desk persona names and roles", () => {
  it("shows the role once when it is the name", () => {
    expect(personaRoleLine({ name: "Bed coordinator", role: "Bed coordinator" })).toBeNull();
    expect(personaRoleLine({ name: "Dr S. Orlenby", role: "Bed coordinator" })).toBe("Bed coordinator");
    expect(personaRoleLine(DESK_PERSONAS.bed_manager)).toBeNull();
  });

  it("never calls a signed-in desk 'Signed in'", () => {
    const withEmail = deskPersonaFor(ACCESS_ADMIN_PERSONA, true, "synthetic.admin@example.test");
    expect(withEmail.name).toBe("synthetic.admin");
    expect(withEmail.role).toBe("Access admin");
    const noEmail = deskPersonaFor(ACCESS_ADMIN_PERSONA, true);
    expect(noEmail.name).toBe("Access admin");
    expect(personaRoleLine(noEmail)).toBeNull();
    expect(JSON.stringify([withEmail, noEmail])).not.toContain("Signed in");
  });

  it("leaves the public demo and drawn personas unchanged", () => {
    expect(deskPersonaFor(ACCESS_ADMIN_PERSONA, false).role).toBe(DEMO_DESK_ROLE);
    expect(deskPersonaFor(DESK_PERSONAS.ward, true, "x@example.test")).toBe(DESK_PERSONAS.ward);
  });
});
