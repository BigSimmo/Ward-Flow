import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RedirectToFind } from "@/components/ward-management/hub/find-redirect";

const desk = vi.hoisted(() => ({ allowed: new Set<string>(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: desk.replace }) }));
vi.mock("@/components/ward-management/shell/ward-access", () => ({
  useCanOpenHref: () => (href: string) => desk.allowed.has(href),
}));

afterEach(() => {
  cleanup();
  desk.allowed.clear();
  desk.replace.mockClear();
});

describe("the community teams handover", () => {
  it.each([false, true])("checks the requested Find tab before replacing the old page (permitted=%s)", (permitted) => {
    desk.allowed.add("/bedchart/hub");
    if (permitted) desk.allowed.add("/bedchart/hub/catchments");
    render(<RedirectToFind tab="teams">Community directory</RedirectToFind>);
    expect(screen.getByText("Community directory")).toBeTruthy();
    if (permitted) expect(desk.replace).toHaveBeenCalledWith("/bedchart/hub?tab=teams");
    else expect(desk.replace).not.toHaveBeenCalled();
  });
});
