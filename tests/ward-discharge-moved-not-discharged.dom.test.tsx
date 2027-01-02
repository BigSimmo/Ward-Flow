import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { endedInWardTransfer } from "@/components/ward-management/ward-admissions";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("discharges: a move to another psychiatric ward is not a discharge (D-550)", () => {
  it("lists no moved stay under Discharged", () => {
    const seed = seedWardFlowStateAt(NOW_ANCHOR);
    const moved = new Set(seed.admissions.filter(endedInWardTransfer).map((admission) => admission.id));
    const movedReleases = seed.bedReleases.filter(
      (release) => release.state === "discharged" && moved.has(release.admissionId ?? ""),
    );
    expect(movedReleases.length, "the seed has no moved stay with a finished release").toBeGreaterThan(0);

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <DischargeBoard />
      </WardFlowProvider>,
    );
    const more = screen.queryByTestId("ward-discharge-more-discharged-today")?.querySelector("button");
    if (more?.getAttribute("aria-expanded") === "false") fireEvent.click(more);
    const group = screen.getByTestId("ward-discharge-group-discharged-today");
    const listed = [...group.querySelectorAll("tr[data-release-id]")].map((row) => row.getAttribute("data-release-id"));
    for (const release of movedReleases) expect(listed).not.toContain(release.id);
  });
});
