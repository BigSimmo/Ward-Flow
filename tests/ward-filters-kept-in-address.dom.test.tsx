import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

/* R2-25-03 (card 30): a narrowing kept in the address is still there after Back or a reload. */

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

const provide = (node: React.ReactNode) => <WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>;

describe("filters kept in the address", () => {
  it("Find's state tabs", async () => {
    window.history.replaceState(null, "", "/bedchart/search");
    const inpatient = () =>
      within(screen.getByRole("radiogroup", { name: "Where people are now" })).getByRole("radio", {
        name: /Inpatient/u,
      });
    const first = render(provide(<PatientSearchPage />));
    fireEvent.click(inpatient());
    expect(window.location.search).toContain("status=inpatient");
    first.unmount();
    render(provide(<PatientSearchPage />));
    expect(inpatient()).toBeChecked();
  });

  it("the ward bed filter", async () => {
    window.history.replaceState(null, "", "/bedchart/ward/rph-adult-secure");
    const toCheck = () => within(document.getElementById("bed-capacity")!).getByRole("radio", { name: /^To check/u });
    const first = render(provide(<WardScreen unitId="rph-adult-secure" />));
    fireEvent.click(toCheck());
    await waitFor(() => expect(window.location.search).toContain("show=look"));
    first.unmount();
    render(provide(<WardScreen unitId="rph-adult-secure" />));
    expect(toCheck()).toBeChecked();
  });
});
