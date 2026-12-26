import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Popover, RadioGroup } from "@/components/wf";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NextRailBody as WardRail } from "@/components/ward-management/shell-next/next-rail-body";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * Spec item 14 (C07, 13 Nov 2026): a pop-up of choices opens on its current choice; arrows move,
 * Enter picks, Escape closes and returns focus to the button. The theme choices are a radio group.
 */

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
});

describe("kit Popover", () => {
  function Sort() {
    const [order, setOrder] = useState("Oldest");
    return (
      <Popover label="Sort" trigger={(props) => <button {...props}>Sort</button>}>
        {() => (
          <RadioGroup aria-label="Order" selectOnMove={false}>
            {["Newest", "Oldest", "Name"].map((choice) => (
              <button
                key={choice}
                type="button"
                role="radio"
                aria-checked={order === choice}
                onClick={() => setOrder(choice)}
              >
                {choice}
              </button>
            ))}
          </RadioGroup>
        )}
      </Popover>
    );
  }

  it("opens on the current choice, arrows move without picking, Enter picks, Escape returns", async () => {
    const user = userEvent.setup();
    render(<Sort />);
    const button = screen.getByRole("button", { name: "Sort" });
    await user.click(button);
    expect(screen.getByRole("radio", { name: "Oldest" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Name" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Oldest" })).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("radio", { name: "Name" })).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(button).toHaveFocus();
  });
});

describe("Appearance choices in the rail's account menu", () => {
  // Josh, 26 Dec 2026: the rail's own Appearance button is gone; the account menu holds the choices.
  it("is a set of radio items: arrows move, Enter picks, and Escape hands focus back", async () => {
    const user = userEvent.setup();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardRail />
      </WardFlowProvider>,
    );
    expect(screen.queryByTestId("ward-rail-appearance-toggle")).toBeNull();
    const toggle = screen.getByTestId("ward-rail-persona-trigger");
    act(() => toggle.focus());
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    // Arrows move focus only; Enter picks.
    const dark = screen.getByRole("menuitemradio", { name: "Dark" });
    for (let step = 0; step < 12 && document.activeElement !== dark; step += 1) await user.keyboard("{ArrowDown}");
    expect(dark).toHaveFocus();
    expect(dark).toHaveAttribute("aria-checked", "false");
    await user.keyboard("{Enter}");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");

    if (toggle.getAttribute("aria-expanded") === "false") await user.keyboard("{Enter}");
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });
});
