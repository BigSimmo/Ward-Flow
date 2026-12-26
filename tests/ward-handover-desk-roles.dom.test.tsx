import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/handover",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  resetWardAccessStoreForTests();
  setWardFeatureFlagOnDevice("role-access", null);
});

function renderAtDesk(access: WardAccess) {
  setWardFeatureFlagOnDevice("role-access", true);
  setWardAccess(access);
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <HandoverPage />
      </WardAccessScope>
    </WardFlowProvider>,
  );
}

// Role branches of the one Handover page (approved redesign, Josh, 31 Oct 2026).
describe("Handover role branches", () => {
  it("the nurse in charge's one-ward desk counts moves and drops the coordinator's bed search", () => {
    renderAtDesk({ role: "ward", scope: { kind: "ward", unitIds: ["brm-adult-secure"] } });
    expect(
      screen.getByRole("heading", { level: 1, name: /^Handover, .*: \d+ moves? to hand over$/ }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("ward-handover-ward-figures")).toHaveTextContent(
      /^On the ward: \d+ past date · \d+ on leave$/,
    );
    // Page tops (9 Nov 2026): the top's figures are act now, urgent and due by; no bed search count.
    const counts = within(screen.getByTestId("ward-handover-hero"));
    expect(counts.queryByText("Finding a ward")).toBeNull();
    // Audit three #59: the highlight chips sit under Arrange, as pressed chips.
    fireEvent.click(within(screen.getByTestId("ward-handover-sheet")).getByTestId("ward-handover-arrange"));
    const menu = within(screen.getByText("Highlight rows").parentElement as HTMLElement);
    // FD-23: Declined and Escalated belong to the coordinator's bed search.
    expect(menu.queryByRole("button", { name: /^Declined/ })).toBeNull();
    expect(menu.queryByRole("button", { name: /^Escalated/ })).toBeNull();
    expect(menu.getByRole("button", { name: /^Constant obs/ })).toBeInTheDocument();
  });

  it("the ED clinician's desk names its own department, has no Beds tab and never signs off", () => {
    renderAtDesk({ role: "ed", scope: { kind: "ed", edId: "peel-ed" } });
    expect(screen.getByTestId("ward-handover-page")).toHaveTextContent("Peel ED");
    expect(screen.queryByRole("tab", { name: /Beds/ })).toBeNull();
    expect(screen.getByTestId("ward-handover-sign-off-note")).toHaveTextContent("Coordinator or ward signs off");
    expect(screen.queryByTestId("ward-handover-sign-off")).toBeNull();
    expect(screen.queryByTestId("ward-handover-hero-sign-off")).toBeNull();
    expect(screen.queryByText(/finding a ward$/)).toBeNull();
  });

  it("the coordinator keeps the scope picker, the bed meter and the sign-off", () => {
    renderAtDesk({ role: "coordinator", scope: { kind: "statewide" } });
    expect(screen.getByRole("button", { name: /^Show:/ })).toBeInTheDocument();
    expect(screen.queryByTestId("ward-handover-ward-figures")).toBeNull();
    // "To review before handover" is folded to its head until Show is pressed.
    const review = within(screen.getByTestId("handover-review-before"));
    expect(review.queryByRole("link", { name: "Review history" })).toBeNull();
    fireEvent.click(review.getByRole("button", { name: /^Show \d+$/ }));
    expect(review.getByRole("link", { name: "Review history" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Beds/ })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("ward-handover-hero-sign-off"));
    expect(screen.getByTestId("ward-handover-sign-off")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-handover-sign-off-note")).toBeNull();
  });
});
