// Triage on the phone (Josh, 15 Nov 2026, D-247): the bed coordinator's phone reaches Start a triage
// from the Menu, straight after Referrals, and from the + sheet as a full row with how many referrals
// await triage, not a quiet link at the sheet's foot. All data here is synthetic.
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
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

import { NextPhoneMenu } from "@/components/ward-management/shell-next/next-phone-menu";
import { openWardMenu } from "@/components/ward-management/shell/ward-drawer-bus";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { ToastProvider } from "@/components/wf/toast-provider";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { installMatchMediaStub } from "./setup/jsdom.setup";

afterEach(() => {
  cleanup();
  act(() => setWardFeatureFlagOnDevice("role-access", null));
  resetWardAccessStoreForTests();
  installMatchMediaStub(false);
});

function renderPhoneMenu() {
  installMatchMediaStub(true);
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <NextPhoneMenu
          returnFocusRef={createRef<HTMLButtonElement>()}
          tasksCount={0}
          activityUnread={0}
          onOpenDrawer={() => {}}
          onNewReferral={() => {}}
        />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

describe("triage on the coordinator's phone (D-247)", () => {
  it("lists Start a triage in the Menu straight after Referrals", async () => {
    renderPhoneMenu();
    act(() => openWardMenu(null));
    const triage = await screen.findByRole("link", { name: /^Start a triage/u }, { timeout: 15_000 });
    expect(triage).toHaveAttribute("href", "/bedchart/triage/new");
    const referrals = screen.getByRole("link", { name: /^Referrals/u });
    expect(referrals.closest("li")?.nextElementSibling).toContainElement(triage);
  });

  // Review on PR #1691: these desks carry Referrals in the dock, so the Menu has no Referrals row.
  it.each([
    ["ward", { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } }],
    ["ED", { role: "ed", scope: { kind: "ed", edId: "fsh-ed" } }],
    ["community", { role: "community", scope: { kind: "team", teamName: "Albany" } }],
  ] as const)("lists Start a triage in the %s desk's Menu too", async (_desk, access) => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(access as never);
    });
    renderPhoneMenu();
    act(() => openWardMenu(null));
    const triage = await screen.findByRole("link", { name: /^Start a triage/u }, { timeout: 15_000 });
    expect(triage).toHaveAttribute("href", "/bedchart/triage/new");
  });

  it("names triage on the + and leads its sheet with a New triage row", async () => {
    renderPhoneMenu();
    const plus = await screen.findByTestId("ward-phone-create", {}, { timeout: 15_000 });
    expect(plus).toHaveAccessibleName("New: triage, referral, patient, delay or bed");
    fireEvent.click(plus);
    const sheet = await screen.findByTestId("ward-phone-create-sheet", {}, { timeout: 15_000 });
    const rows = within(within(sheet).getByTestId("ward-phone-create-coordinator")).getAllByRole("listitem");
    const triage = within(sheet).getByTestId("ward-phone-create-triage");
    // Josh, 26 Dec 2026: triage is the filled lead above the list, and referral heads the rows.
    expect(rows[0]).toContainElement(within(sheet).getByTestId("ward-phone-create-referral"));
    expect(triage.compareDocumentPosition(rows[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(triage).toHaveAttribute("href", "/bedchart/triage/new");
    expect(triage).toHaveTextContent(/Triage \d+ awaiting triage/u);
    expect(within(sheet).getAllByRole("link", { name: /Triage/u })).toHaveLength(1);
  });

  it("ignores a + sheet layout saved by an earlier build, and clears its key (R3 review)", async () => {
    window.localStorage.setItem(
      "ward-flow-create-sheet",
      JSON.stringify({ pinned: [], links: [], hidden: ["triage", "delays", "wards", "add-patient"] }),
    );
    renderPhoneMenu();
    fireEvent.click(await screen.findByTestId("ward-phone-create", {}, { timeout: 15_000 }));
    const sheet = await screen.findByTestId("ward-phone-create-sheet", {}, { timeout: 15_000 });
    expect(within(sheet).getByTestId("ward-phone-create-referral")).toBeInTheDocument();
    const rows = within(within(sheet).getByTestId("ward-phone-create-coordinator")).getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("[data-testid]")?.getAttribute("data-testid"))).toEqual([
      "ward-phone-create-referral",
      "ward-phone-create-add-patient",
      "ward-phone-create-delays",
      "ward-phone-create-wards",
    ]);
    // DA-006: one line, before the first row that goes to a page.
    expect(rows.map((row) => row.hasAttribute("data-pages-start"))).toEqual([false, false, true, false]);
    expect(window.localStorage.getItem("ward-flow-create-sheet")).toBeNull();
  });
});
