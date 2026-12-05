import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BedSingle } from "lucide-react";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/ward-management/help/ward-tour-facts", () => ({
  useTourFacts: () => ({ facts: {}, home: "/bedchart", deskHome: "/bedchart" }),
}));

import { firstJobHref } from "@/components/ward-management/help/ward-tour-first-job";
import { WardTourWelcome } from "@/components/ward-management/help/ward-tour-welcome";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { WARD_ALERTS_HREF } from "@/components/ward-management/ward-nav";

/** P36 (Josh, 5 Dec 2026, "The top Act now item"). Synthetic rows only. */
const row = (id: string, tone: "danger" | "warning", since: number, href?: string): InboxItem =>
  ({
    id,
    kind: "fact",
    tone,
    icon: BedSingle,
    title: id,
    detail: "",
    owner: "Bed coordinator",
    movementId: "",
    since,
    ...(href ? { href } : {}),
  }) as InboxItem;

describe("P36: the welcome's first job", () => {
  it("opens the longest-waiting red row, ignoring amber rows", () => {
    const items = [
      row("a", "danger", 50, "/bedchart/a"),
      row("b", "danger", 10, "/bedchart/b"),
      row("c", "warning", 1, "/c"),
    ];
    expect(firstJobHref(items, () => true)).toBe("/bedchart/b");
  });

  it("opens Act now itself when there is no red row, or the desk cannot open it", () => {
    expect(firstJobHref([row("c", "warning", 1, "/c")], () => true)).toBe(WARD_ALERTS_HREF);
    expect(firstJobHref([], () => true)).toBe(WARD_ALERTS_HREF);
    expect(firstJobHref([row("a", "danger", 1, "/bedchart/a")], () => false)).toBe(WARD_ALERTS_HREF);
  });

  it("the last welcome card offers Show me my first job and goes to Act now when empty", () => {
    push.mockClear();
    const onClose = vi.fn();
    render(<WardTourWelcome onStart={vi.fn()} onClose={onClose} />);
    expect(screen.queryByTestId("ward-tour-welcome-first-job")).toBeNull();
    fireEvent.click(screen.getByTestId("ward-tour-welcome-next"));
    fireEvent.click(screen.getByTestId("ward-tour-welcome-next"));
    fireEvent.click(screen.getByTestId("ward-tour-welcome-first-job"));
    expect(onClose).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith(WARD_ALERTS_HREF);
  });
});
