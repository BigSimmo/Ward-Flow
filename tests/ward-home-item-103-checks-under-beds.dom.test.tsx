// Item 103 (Josh, 19 Dec 2026, built from mock-up 103): on a laptop the Ward page's checks card sits
// under the bed tiles, so the beds column and Coming and going end together. Synthetic seed only.
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

describe("item 103: the Ward page's checks card sits under the beds beside Coming and going", () => {
  it("draws the checks card after the bed tiles, open, in the two-column layout", () => {
    const unitId = seedWardFlowState().units[0]!.id;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardScreen unitId={unitId} />
      </WardFlowProvider>,
    );
    const beds = document.getElementById("bed-capacity")!;
    const checks = screen.getByTestId("ward-desk-checks");
    expect(beds).not.toBeNull();
    expect(checks).toHaveAttribute("open");
    expect(beds.compareDocumentPosition(checks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(checks.parentElement).toHaveAttribute("data-layout", "checks-under-beds");
  });
});
