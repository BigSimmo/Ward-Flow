import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/bedchart/bed-meeting" }));

import BedMeetingTvLoading from "@/app/bedchart/bed-meeting/loading";
import { TvFooterText } from "@/components/ward-management/bed-meeting/tv-leave-link";

describe("R-FIGS-21 and R-FIGS-22", () => {
  it("shows the TV heading from the loading state", () => {
    render(<BedMeetingTvLoading />);
    expect(screen.getByRole("heading", { level: 1, name: "Bed meeting" })).toBeInTheDocument();
  });
  it("uses the shared notice, with no invented day count", () => {
    const text = TvFooterText({ scope: "Statewide", shift: "Day shift", scenario: "Quiet day" });
    expect(text).toContain("Synthetic prototype. Read only.");
    expect(text).not.toMatch(/day \d+ of/u);
  });
});
