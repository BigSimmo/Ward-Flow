import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { allEmergencyDepartments, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Simplification A6: every ED board that shows the T1 to T3 codes spells them out once. Phone rows
 * show the codes too, so the key must not live only beside the wider-screen table.
 */

const original = typeof window !== "undefined" ? window.matchMedia : undefined;

function emulate(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone && query === "(max-width: 46.4375rem)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  if (original) window.matchMedia = original;
});

describe("ED board tier key", () => {
  it("spells out the tier codes on the phone list", () => {
    emulate(true);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <EdScreen edId="rph-ed" />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-tier-key")).toHaveTextContent("T1 most urgent");
    expect(screen.queryByRole("table", { name: /Emergency department/u })).toBeNull();
  });

  // DA-064 and A-11: the phone board lists everyone the hero counts, accepted people included.
  it("counts and lists accepted people on the phone board, as the hero does", () => {
    emulate(true);
    let checked = 0;
    for (const department of allEmergencyDepartments()) {
      const view = render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <EdScreen edId={department.id} />
        </WardFlowProvider>,
      );
      const group = screen.queryByTestId("ed-accepted-not-pulled");
      if (group) {
        checked += 1;
        const accepted = within(group).getAllByRole("listitem").length;
        const rows = screen.queryAllByTestId(/^ward-ed-patient-WF-/).length;
        const hero = screen.getByTestId("ward-ed-figure-on-board").textContent!.match(/\d+/)![0];
        // People asked for a bed, and people here with no request yet, have short lists of their own.
        const listed = ["ed-sent-for-bed", "ed-in-department"].reduce((sum, id) => {
          const list = screen.queryByTestId(id);
          return sum + (list ? within(list).getAllByRole("listitem").length : 0);
        }, 0);
        expect(rows + accepted + listed).toBe(Number(hero));
        if (rows > 0) expect(screen.getByText(`On the board ${hero}`)).toBeInTheDocument();
      }
      view.unmount();
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("spells out the tier codes behind one ⓘ on the wider-screen table (D-498)", () => {
    emulate(false);
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <EdScreen edId="rph-ed" />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "About urgency tiers" }));
    const key = screen.getByTestId("ward-tier-key");
    expect(key).toHaveTextContent("T1 most urgent");
    expect(key).toHaveTextContent("T2 urgent");
    expect(key).toHaveTextContent("T3 least urgent");
    expect(screen.getByRole("table", { name: /Emergency department handover/u })).toBeInTheDocument();
  });
});
