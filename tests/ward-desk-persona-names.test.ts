import { describe, expect, it } from "vitest";
import { tourGreeting } from "@/components/ward-management/help/ward-tour-steps";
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

  it("leaves the public demo unchanged", () => {
    expect(deskPersonaFor(ACCESS_ADMIN_PERSONA, false).role).toBe(DEMO_DESK_ROLE);
    expect(deskPersonaFor(DESK_PERSONAS.ward, false)).toBe(DESK_PERSONAS.ward);
  });

  // REG-208: a live desk was named as the demo's invented nurse, with that person's initials.
  it("names no signed-in desk as a demo person", () => {
    for (const persona of Object.values(DESK_PERSONAS)) {
      const live = deskPersonaFor(persona, true, "night-desk@example.test");
      expect(live).toMatchObject({ name: "night-desk", initials: "ND" });
      const roleOnly = deskPersonaFor(persona, true);
      expect(roleOnly.name).toBe(roleOnly.role);
      if (persona.role !== DEMO_DESK_ROLE)
        expect(JSON.stringify([live, roleOnly])).not.toContain(persona.name.split(" ").at(-1) + '"');
    }
    expect(deskPersonaFor(DESK_PERSONAS.coordinator, true)).toMatchObject({ name: "Bed coordinator", initials: "BC" });
    expect(tourGreeting("ward", true)).toBe("Nurse in charge");
  });
});
