import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/ed/peel-ed",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// The access card loads lazily for the phone budget; a stand-in shows only whether the page asks for it.
vi.mock("@/components/ward-management/forecast/forecast-lazy", () => ({
  EdAccessRiskCard: () => <div data-testid="ed-access-risk-card-stand-in" />,
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { EdScreen } from "@/components/ward-management/ed/ed-screen";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * ED board redesign (Josh, 30 and 31 Oct 2026). Synthetic seed only.
 * - The ED desk gets no access forecast card, no hero Raise referral and no department strip.
 * - On the larger screen the Lists are one open card with three lists (handover build, 1 Nov 2026).
 * - The links to other pages are one footer line, each link's description its tooltip.
 */
const ED_DESK: WardAccess = { role: "ed", scope: { kind: "ed", edId: "peel-ed" } };

function renderEd(edId = "peel-ed") {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <EdScreen edId={edId} />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

afterEach(() => {
  cleanup();
  act(() => setWardFeatureFlagOnDevice("role-access", null));
  resetWardAccessStoreForTests();
});

describe("ED board redesign", () => {
  it("lists people asked for a ward bed with no movement on the wide board too (MR-04)", () => {
    renderEd("rph-ed");
    expect(screen.getByRole("table", { name: /^Emergency department handover/u })).toBeInTheDocument();
    // Accepted people have rows of their own (DA-064); anyone still unanswered is listed above them.
    const unanswered = screen.queryByTestId("ed-sent-for-bed");
    const listed = unanswered ? within(unanswered).getAllByRole("listitem") : [];
    expect([...listed, ...screen.queryAllByTestId(/^ward-ed-accepted-/u)].length).toBeGreaterThan(0);
  });

  it("keeps the access card and the department strip for the coordinator", () => {
    renderEd();
    expect(screen.getByTestId("ed-access-risk-card-stand-in")).toBeInTheDocument();
    // Deep audit (4 Nov 2026): off the phone the app bar's New referral is the one button, so the
    // hero no longer repeats it. The phone keeps it (tests/ward-ed-add-patient-p142.dom.test.tsx).
    expect(screen.queryByTestId("ward-ed-raise-referral-toggle")).toBeNull();
    // Page tops (Josh, 9 Nov 2026): the department strip is the hero's "Switch ED" band.
    expect(screen.getByRole("list", { name: "Switch ED" })).toBeInTheDocument();
  });

  it("leaves the access card, the hero's Raise referral and the strip off the ED desk", () => {
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    act(() => setWardAccess(ED_DESK));
    renderEd();
    expect(screen.getByTestId("ward-ed-screen")).toBeInTheDocument();
    expect(screen.queryByTestId("ed-access-risk-card-stand-in")).toBeNull();
    expect(screen.queryByTestId("ward-ed-raise-referral-toggle")).toBeNull();
    expect(screen.queryByTestId("ward-ed-switch")).toBeNull();
    // Add patient keeps its place (P142).
    expect(screen.getAllByTestId("ward-ed-add-patient")[0]).toHaveAttribute("href", "/bedchart/people/new");
  });

  it("shows My list as one open card of sections, not a tabbed Lists card (batch 1 item 14, 26 Nov 2026)", () => {
    renderEd();
    expect(screen.queryByTestId("ward-ed-lists-fold")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /^My list/u }));
    const list = screen.getByRole("region", { name: "My list" });
    expect(within(list).queryAllByRole("radio")).toHaveLength(0);
    const titles = within(list)
      .getAllByRole("heading")
      .map((heading) => heading.textContent ?? "");
    expect(titles.length).toBeGreaterThan(0);
  });

  it("puts the links to other pages on one footer line, each description its tooltip", () => {
    renderEd();
    const foot = screen.getByTestId("ward-ed-elsewhere");
    const capacity = within(foot).getByRole("link", { name: "Statewide capacity" });
    expect(capacity).toHaveAttribute("href", "/bedchart/capacity");
    expect(capacity).toHaveAttribute("title", "Every unit's beds, on the Capacity page");
    expect(within(foot).getByRole("link", { name: "Events in the last 24 hours" })).toHaveAttribute(
      "href",
      "/bedchart/governance",
    );
  });

  it("uses the kit's search field and sorts from the column heads, with no 'Current order' (D-270)", () => {
    renderEd();
    expect(screen.getByRole("searchbox", { name: "Find a patient or UMRN" })).toHaveAttribute(
      "placeholder",
      "Name or UMRN",
    );
    // UX review (D-270): sorting moves to the Patient and In ED column heads; "Current order" goes.
    expect(screen.queryByRole("radiogroup", { name: "Sort patients" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: /Sort/u })).toBeNull();
    const table = screen.getByRole("table", { name: /^Emergency department handover/u });
    expect(within(table).queryByText(/Current order/u)).toBeNull();
    const patientHead = within(table).getByRole("columnheader", { name: /^Patient/u });
    const inEdHead = within(table).getByRole("columnheader", { name: /^In ED/u });
    expect(inEdHead).toHaveAttribute("aria-sort", "descending");
    expect(patientHead).toHaveAttribute("aria-sort", "none");
    fireEvent.click(within(patientHead).getByRole("button"));
    expect(patientHead).toHaveAttribute("aria-sort", "ascending");
    expect(inEdHead).toHaveAttribute("aria-sort", "none");
    // Pressing the active head again keeps its order: there is no way back to "Current order".
    fireEvent.click(within(patientHead).getByRole("button"));
    expect(patientHead).toHaveAttribute("aria-sort", "ascending");
    expect(table).toHaveAccessibleName(/A to Z by surname/u);
  });

  it("closes the tier key with Escape or a press outside it (D-276; the kit's InfoTip since audit two #77)", () => {
    renderEd();
    const button = screen.getByRole("button", { name: "About urgency tiers" });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("ward-tier-key")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("lists a person a ward has accepted with no bed pulled in their own group (DA-064, 26 Dec 2026)", () => {
    renderEd("rph-ed");
    const table = screen.getByRole("table", { name: /^Emergency department handover/u });
    const group = within(table).getByRole("button", { name: /^Accepted, bed not pulled yet ?1$/u });
    const row = within(table).getByTestId(/^ward-ed-accepted-/u);
    expect(row).toHaveTextContent(/UM\d+/u);
    expect(row).toHaveTextContent("Accepted, bed not pulled yet");
    expect(row).toHaveTextContent("Pull the bed from Home");
    fireEvent.click(group);
    expect(within(table).queryByTestId(/^ward-ed-accepted-/u)).toBeNull();
  });
});
