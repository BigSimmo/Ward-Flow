// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { deskPlaceLabel } from "@/components/ward-management/shell/ward-bar-desk-place";
import { SEED_UNITS } from "@/components/ward-management/shell/ward-access-labels";
import type { WardAccess } from "@/components/ward-management/ward-role-access";

const MISSING_ID = "synthetic-missing-ward-99";
const access: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [MISSING_ID] } };

vi.mock("@/components/ward-management/shell/ward-access-store", () => ({
  useEffectiveWardAccess: () => access,
}));

describe("a nurse-in-charge whose ward is not in the workspace (D-444)", () => {
  it("shows the not-set-up page with the approved body and no raw id", async () => {
    const { WardUnresolvedBody } = await import("@/components/ward-management/shell/ward-unresolved-body");
    const { container } = render(<WardUnresolvedBody unitId={MISSING_ID} />);
    expect(screen.getByRole("heading", { name: "Your ward isn't set up" })).toBeTruthy();
    expect(screen.getByText("This account isn't linked to a ward yet. Ask your access admin to add you.")).toBeTruthy();
    expect(container.textContent).not.toContain(MISSING_ID);
  });

  it("reads No ward set in the header chip, and your ward in the Find title, never the id", () => {
    expect(deskPlaceLabel(access, SEED_UNITS)).toBe("No ward set");
    const place = accessPlaceLabel(access, SEED_UNITS);
    expect(place).toBe("your ward");
    expect(`Find a patient at ${place}`).not.toContain(MISSING_ID);
    expect(deskPlaceLabel(access, SEED_UNITS)).not.toContain(MISSING_ID);
  });

  it("keeps Ward not found for a link no desk names", async () => {
    const { WardUnresolvedBody } = await import("@/components/ward-management/shell/ward-unresolved-body");
    render(<WardUnresolvedBody unitId="some-mistyped-link" />);
    expect(screen.getByText("Ward not found")).toBeTruthy();
  });
});
