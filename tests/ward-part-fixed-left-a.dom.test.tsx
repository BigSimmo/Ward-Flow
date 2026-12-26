import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => "/bedchart/movements",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }),
}));

import { PriorityQueue } from "@/components/ward-management/coordinator/priority-queue";
import { MovementsScreen } from "@/components/ward-management/movements/movements-screen";
import { PatientTransitOperations } from "@/components/ward-management/patients/patient-transit-operations";
import { contactFieldErrors } from "@/components/ward-management/referrals/ward-referral-drawer-model";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { ToastProvider } from "@/components/wf";

/* Part-fixed issues from the 26 December audit, finished. Synthetic seed data only. */
const seed = seedWardFlowState();

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/bedchart/movements");
});

function row(movement: Movement) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PriorityQueue
        movements={[movement]}
        now={NOW_ANCHOR}
        selectedId={undefined}
        onSelect={() => {}}
        filterEdId={undefined}
        onClearFilter={() => {}}
      />
    </WardFlowProvider>,
  );
  return screen.getByTestId(`ward-queue-no-referral-time-${movement.id}`);
}

describe("the Home queue's words with no referral time on the journey", () => {
  const inEd = { ...seed.movements.find((m) => isOpen(m) && m.originEdId)!, referredAt: undefined };

  it("reads the linked referral's time before saying it is missing (REG-136)", () => {
    const referral = seed.referrals.find((r) => r.destinations.some((d) => d.destination.kind === "psychiatric_ward"))!;
    const words = row({ ...inEd, referralId: referral.id });
    expect(words).toHaveTextContent(/^in ED · referred /u);
    expect(words).not.toHaveTextContent("not recorded");
    cleanup();
    expect(row({ ...inEd, referralId: undefined })).toHaveTextContent("in ED · Referral time not recorded");
  });

  it("never says a person on a ward is in ED (PJ-02)", () => {
    const words = row({ ...inEd, referralId: undefined, originEdId: undefined, originUnitId: seed.units[0]!.id });
    expect(words).toHaveTextContent(/^waiting$/u);
  });
});

it("a contact warning never says you can send while Send is locked (REG-175)", () => {
  const blank = { name: "", role: "", phone: "", email: "", location: "" };
  expect(Object.values(contactFieldErrors(blank, true)).join(" ")).not.toContain("You can still send");
  expect(contactFieldErrors(blank).phone).toBe("Phone number not recorded. You can still send.");
});

it("keeps the Shape of the day tab in the address (R2-25-01)", () => {
  const show = () =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <MovementsScreen />
      </WardFlowProvider>,
    );
  const outcomes = () =>
    within(screen.getAllByRole("tablist", { name: "Shape of the day" })[0]!).getByRole("tab", { name: /^Outcomes/u });
  show();
  fireEvent.click(outcomes());
  expect(window.location.search).toBe("?shape=resolved");
  cleanup();
  show();
  expect(outcomes()).toHaveAttribute("aria-selected", "true");
});

describe("the Movement page's accept boxes (R2-11-7)", () => {
  const LEFT = "This request was answered or withdrawn.";
  const asked = seed.movements.find((m) => isOpen(m) && m.stage === "destination_review" && m.referredUnitIds.length)!;
  let send: (event: WardFlowEvent) => unknown;
  function Page() {
    const { movements, dispatch } = useWardFlow();
    send = dispatch;
    return <PatientTransitOperations movement={movements.find((m) => m.id === asked.id)!} showMetrics={false} bare />;
  }
  const open = () =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <Page />
        </ToastProvider>
      </WardFlowProvider>,
    );

  it("say so when a colleague answers first", () => {
    open();
    expect(screen.queryByText(LEFT)).toBeNull();
    act(() => {
      void send({ type: "WITHDRAW_REFERRAL", role: "coordinator", now: NOW_ANCHOR, movementId: asked.id });
    });
    expect(screen.getByText(LEFT)).toBeInTheDocument();
  });

  it("stay quiet for this page's own answer", () => {
    open();
    const yes = screen
      .getAllByRole("button", { name: /^Record that .+ said yes/u })
      .find((button) => button.getAttribute("aria-disabled") !== "true")!;
    fireEvent.click(yes);
    expect(screen.queryByRole("button", { name: /^Record that .+ said yes/u })).toBeNull();
    expect(screen.queryByText(LEFT)).toBeNull();
  });
});
