import { openFollowUp } from "./helpers/delays-interactions";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { DelaysScreen } from "@/components/ward-management/delays/delays-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * Diagnosed issues, Waiting (Josh, 3 Nov 2026). W2: each whose-move tile names who has waited
 * longest. W3: Today's follow-up says what each tab holds and keeps the Q-12 panel in view. W4: the
 * daily check explains itself and lists its people under each reason, with what to do.
 */
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const inProvider = (node: ReactNode) => render(<WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>);

describe("W2: whose-move tiles", () => {
  it("gives the longest wait on every chip that has anyone", () => {
    inProvider(<DelaysScreen />);
    const tiles = within(screen.getByRole("region", { name: "Whose move" })).getAllByRole("button");
    // Item 76 (Josh, 19 Dec 2026): the tiles are chips; each says its longest wait (the hero banner
    // names the desk's own longest person), and a chip with nobody in it says nothing more.
    const withPeople = tiles.filter((tile) => !/\D0$/u.test(tile.textContent ?? ""));
    expect(withPeople.length).toBeGreaterThan(0);
    for (const tile of withPeople) expect(tile).toHaveTextContent(/Longest \d+ (d|h|min)/u);
  });
});

describe("W3: Today's follow-up", () => {
  it("titles the rail, explains the open tab and shows the no-named-person note without a tap", () => {
    inProvider(<DelaysScreen />);
    // Simplification mock-up (26 Nov 2026): the rail left the page; Follow-up opens it as a side sheet
    // that already carries the title, so the rail itself has no second heading.
    openFollowUp();
    const sheet = screen.getByRole("dialog", { name: "Today's follow-up" });
    const rail = within(sheet).getByRole("region", { name: "Escalations and resolved" });
    fireEvent.click(within(rail).getByRole("tab", { name: /Escalated$/u }));
    expect(rail).toHaveTextContent("Raised to another desk today.");
    expect(within(rail).getByRole("region", { name: "Delays with no named person" })).toBeInTheDocument();
  });
});
