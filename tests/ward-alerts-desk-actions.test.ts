// REG-308 and F46 (26 Dec 2026): each row button follows the desk's permission, and one notice sent
// to several desks reads as one line.
import { describe, expect, it } from "vitest";

import { alertKindOf, deskActionFor, groupNotices } from "@/components/ward-management/alerts/alerts-model";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import type { Notice } from "@/components/ward-management/ward-model-notices";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { canDispatch } from "@/components/ward-management/ward-role-permissions";

const subject = { displayName: "Synthetic, Person", umrn: "UM1", from: "ED", patientHref: "/bedchart/patients/P1" };
const movement = { id: "WF-004", acceptedUnitId: "ward-a" } as unknown as Movement;
const item = (prefix: string) => ({ id: `${prefix}WF-004`, movementId: "WF-004" }) as InboxItem;
const pull = item(INBOX_CATEGORIES.bed_agreed_pull.idPrefix);
const expired = item(
  Object.values(INBOX_CATEGORIES).find((category) => alertKindOf(`${category.idPrefix}WF-004`) === "hold")!.idPrefix,
);
const transport = item(INBOX_CATEGORIES.transport_awaiting_departure.idPrefix);
const label = (row: InboxItem, access: unknown) => deskActionFor(row, subject, access as WardAccess, movement).label;
const ward = (unitId: string) => ({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });

describe("deskActionFor", () => {
  it("gives the transport officer their jobs, whatever the alert", () => {
    for (const row of [pull, expired, transport]) expect(label(row, { role: "officer" })).toBe("Open my jobs");
  });

  it("gives ED the Patient page in place of a pull or a release, and keeps Chase transport", () => {
    const ed = { role: "ed", scope: { kind: "statewide" } };
    expect(deskActionFor(pull, subject, ed as unknown as WardAccess, movement)).toEqual({
      kind: "link",
      label: "Patient page",
      href: subject.patientHref,
    });
    expect(label(expired, ed)).toBe("Patient page");
    expect(label(transport, ed)).toBe("Chase transport");
  });

  it("lets a ward pull and release its own bed only", () => {
    expect(label(expired, ward("ward-a"))).toBe("Release pulled bed");
    expect(label(pull, ward("ward-a"))).toBe("Pull the bed");
    expect(label(expired, ward("ward-b"))).toBe("Patient page");
  });
});

describe("Find a bed on a declined request", () => {
  const declined = item(
    Object.values(INBOX_CATEGORIES).find((category) => alertKindOf(`${category.idPrefix}WF-004`) === "declines")!
      .idPrefix,
  );

  it("is offered only to a desk that may ask more wards; the rest get the Patient page", () => {
    const roles = ["coordinator", "bed_manager", "ed", "community", "executive"] as const;
    for (const role of roles) {
      const offered = label(declined, { role, scope: { kind: "statewide" } });
      expect(offered, role).toBe(canDispatch(role, "ASK_MORE_WARDS") ? "Find a bed" : "Patient page");
    }
    expect(label(declined, { role: "coordinator", scope: { kind: "statewide" } })).toBe("Find a bed");
    expect(label(declined, { role: "bed_manager", scope: { kind: "statewide" } })).toBe("Patient page");
    expect(label(declined, ward("ward-a"))).toBe("Patient page");
  });
});

describe("groupNotices", () => {
  it("joins one notice sent to two desks, and never two people's notices", () => {
    const notice = (movementId: string, role: string) =>
      ({
        id: `${movementId}-${role}`,
        kind: "late",
        raisedAt: 10,
        sentence: "Late.",
        to: { role },
        about: { movementId },
      }) as unknown as Notice;
    const groups = groupNotices([notice("A", "ed"), notice("A", "ward"), notice("B", "ed")]);
    expect(groups.map((group) => group.length)).toEqual([2, 1]);
  });

  it("never joins two referrals' notices that read the same", () => {
    const notice = (referralId: string) =>
      ({
        id: referralId,
        kind: "late",
        raisedAt: 10,
        sentence: "Withdrawn.",
        about: { referralId },
      }) as unknown as Notice;
    expect(groupNotices([notice("RF-1"), notice("RF-2"), notice("RF-1")]).map((group) => group.length)).toEqual([2, 1]);
  });
});
