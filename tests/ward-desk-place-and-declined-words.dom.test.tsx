import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import type { WardAccess } from "@/components/ward-management/ward-role-access";

const at = vi.hoisted(() => ({ path: "/bedchart/alerts", access: undefined as unknown }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => at.access,
  useAccessShellRole: () => (at.access as WardAccess).role,
}));
vi.mock("@/components/ward-management/use-desk-nav-counts", () => ({ useDeskNavCounts: () => ({}) }));

import { noticeIsForWardChrome } from "@/components/ward-management/ward-chrome-role";
import type { Notice } from "@/components/ward-management/ward-model-notices";
import { useWardNavCounts } from "@/components/ward-management/use-ward-nav-counts";
import { everyAskedWardDeclined } from "@/components/ward-management/ward-referrals";
import type { Referral } from "@/components/ward-management/ward-model";
import { Segmented } from "@/components/wf";

describe("PJ-17: a desk's notices match its own place on every page", () => {
  const placeAt = (path: string, access: WardAccess) => {
    at.path = path;
    at.access = access;
    return renderHook(() => useWardNavCounts()).result.current.placeId;
  };
  it("keeps the ward or ED desk's own place on a page that names none", () => {
    const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: ["ward-a", "ward-b"] } };
    expect(placeAt("/bedchart/alerts", ward)).toBe("ward-a");
    expect(placeAt("/bedchart/ward/ward-b", ward)).toBe("ward-b");
    expect(placeAt("/bedchart/ward/ward-c", ward)).toBe("ward-a");
    expect(placeAt("/bedchart/handover", { role: "ed", scope: { kind: "ed", edId: "rph-ed" } })).toBe("rph-ed");
  });
  const seenAt = (path: string, access: WardAccess, placeId: string) => {
    placeAt(path, access);
    const { role, noticePlaces } = renderHook(() => useWardNavCounts()).result.current;
    return noticeIsForWardChrome({ raisedAt: 0, to: { role, placeId } } as Notice, role, noticePlaces, 1);
  };
  it("shows a desk covering several wards every one of its wards' notices", () => {
    const ward: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: ["ward-a", "ward-b"] } };
    expect(seenAt("/bedchart/alerts", ward, "ward-a")).toBe(true);
    expect(seenAt("/bedchart/alerts", ward, "ward-b")).toBe(true);
    expect(seenAt("/bedchart/alerts", ward, "ward-c")).toBe(false);
    expect(seenAt("/bedchart/ward/ward-b", ward, "ward-b")).toBe(true);
    expect(seenAt("/bedchart/ward/ward-b", ward, "ward-a")).toBe(false);
  });
  it("shows a community team desk its team's notices on every page, and the page's team to others", () => {
    const team: WardAccess = { role: "community", scope: { kind: "team", teamName: "Synthetic Hills Team" } };
    expect(seenAt("/bedchart/alerts", team, "synthetic-hills-team")).toBe(true);
    expect(seenAt("/bedchart/alerts", team, "other-team")).toBe(false);
    const coordinator: WardAccess = { role: "coordinator", scope: { kind: "statewide" } };
    expect(placeAt("/bedchart/community/other-team", coordinator)).toBe("other-team");
  });
});

describe("REG-17, R2-3-20: every asked ward has declined", () => {
  const arm = (state: string, over = {}) => ({
    destination: { kind: "psychiatric_ward", unitId: "w" },
    state,
    ...over,
  });
  const referral = (...destinations: unknown[]) => ({ destinations }) as unknown as Referral;
  it("needs at least one ward asked and every standing ask declined", () => {
    expect(everyAskedWardDeclined(referral(arm("declined"), arm("declined")))).toBe(true);
    expect(everyAskedWardDeclined(referral(arm("declined"), arm("queued", { withdrawnAt: 1 })))).toBe(true);
    expect(everyAskedWardDeclined(referral(arm("declined"), arm("queued")))).toBe(false);
    expect(everyAskedWardDeclined(referral())).toBe(false);
  });
});

describe("REG-132: a Highlight choice with nothing to show behaves like the chips", () => {
  it("cannot be picked by press or arrow key", () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Highlight beds"
        quietEmpty
        items={[
          { id: "all", label: "All", count: 4 },
          { id: "look", label: "To check", count: 0 },
          { id: "free", label: "Ready", count: 1 },
        ]}
        value="all"
        onChange={onChange}
      />,
    );
    const empty = screen.getByRole("radio", { name: /To check/ });
    expect(empty).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(empty);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("radio", { name: /All/ }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("free");
  });
});
