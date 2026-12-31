// Ward screen fixes of 26 Dec 2026, each asserted on the screen that was wrong (REG-22, FE-16,
// R2-10-16, R2-11-7, REG-220, REG-262, R2-12-04). Synthetic seed data only.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { ACCEPT_SECOND_TAP_GUARD_MS } from "@/components/ward-management/referrals/referral-tap-guard";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { awaitingWardAnswer } from "@/components/ward-management/ward-waitlist";
import { useAddressTab } from "@/components/ward-management/ward-url-state";
import { WARD_TAB_ADDRESS, WARD_TABS } from "@/components/ward-management/ward/ward-screen-tabs";
import { WardReferralsTabBody } from "@/components/ward-management/ward/ward-referrals-tab-body";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { ToastProvider } from "@/components/wf";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const WARD = unitById("gry-older-adult")!;
const TARGET = "WF-013";
const LEFT = "This request was answered or withdrawn.";

/** A colleague on the same ward, at another computer. */
function Colleague() {
  const { dispatch } = useWardFlow();
  return (
    <button
      type="button"
      onClick={() =>
        void dispatch({
          type: "ACCEPT_IN_PRINCIPLE",
          role: "ward",
          now: NOW_ANCHOR,
          movementId: TARGET,
          unitId: WARD.id,
          actingUnitId: WARD.id,
        })
      }
    >
      Colleague accepts
    </button>
  );
}

const mount = (children: ReactNode) =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <ToastProvider>{children}</ToastProvider>
    </WardFlowProvider>,
  );

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  window.history.replaceState(null, "", "/");
});

describe("an open Accept box when a colleague accepts first (R2-11-7)", () => {
  it("says the request was answered, on Home", async () => {
    mount(
      <>
        <Colleague />
        <WardScreen unitId={WARD.id} />
      </>,
    );
    fireEvent.click(await screen.findByTestId(`ward-accept-${TARGET}`));
    await screen.findByTestId("ward-accept-dialog");
    fireEvent.click(screen.getByText("Colleague accepts"));
    expect(await screen.findByText(LEFT)).toBeInTheDocument();
    expect(screen.queryByTestId("ward-accept-dialog")).toBeNull();
  });

  it("says nothing of the kind after this ward's own accept", async () => {
    mount(<WardScreen unitId={WARD.id} />);
    fireEvent.click(await screen.findByTestId(`ward-accept-${TARGET}`));
    const dialog = await screen.findByTestId("ward-accept-dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Accept" }));
      await Promise.resolve();
    });
    expect(screen.queryByTestId("ward-accept-dialog")).toBeNull();
    expect(screen.queryByText(LEFT)).toBeNull();
  });
});

describe("the Referrals tab's Accept box when a colleague answers the last request (R2-11-7)", () => {
  const unit = unitById("rph-adult-secure")!;
  const isWaiting = (movement: Movement) =>
    movement.stage === "destination_review" && awaitingWardAnswer(movement, unit.id);
  function TabWithColleague() {
    const { movements, dispatch } = useWardFlow();
    const waiting = movements.filter(isWaiting);
    return (
      <>
        <button
          type="button"
          onClick={() =>
            waiting.forEach((movement) =>
              dispatch({
                type: "ACCEPT_IN_PRINCIPLE",
                role: "ward",
                now: NOW_ANCHOR,
                movementId: movement.id,
                unitId: unit.id,
                actingUnitId: unit.id,
              }),
            )
          }
        >
          Colleague accepts all
        </button>
        <WardReferralsTabBody
          unit={unit}
          waiting={0}
          bedRequests={waiting.length}
          onAccept={() => {}}
          onPull={() => {}}
        />
      </>
    );
  }

  // Lets the second-tap guard each press starts run out before the next test's press.
  afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, ACCEPT_SECOND_TAP_GUARD_MS)));

  it("says the request was answered when the panel goes with it", async () => {
    mount(<TabWithColleague />);
    fireEvent.click((await screen.findAllByRole("button", { name: /^Accept/u }))[0]!);
    await screen.findByTestId("ward-accept-dialog");
    fireEvent.click(screen.getByText("Colleague accepts all"));
    await waitFor(() => expect(screen.queryByTestId("ward-referrals-bed-requests")).toBeNull());
    expect(await screen.findByText(LEFT)).toBeInTheDocument();
    expect(screen.queryByTestId("ward-accept-dialog")).toBeNull();
  });

  it("says nothing when the box was cancelled first", async () => {
    mount(<TabWithColleague />);
    fireEvent.click((await screen.findAllByRole("button", { name: /^Accept/u }))[0]!);
    fireEvent.click(within(await screen.findByTestId("ward-accept-dialog")).getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByText("Colleague accepts all"));
    await waitFor(() => expect(screen.queryByTestId("ward-referrals-bed-requests")).toBeNull());
    expect(screen.queryByText(LEFT)).toBeNull();
  });
});

describe("the Referrals tab's last accept (FE-16, REG-27)", () => {
  it("keeps its message and Undo once the answer panel has gone", async () => {
    const unit = unitById("rph-adult-secure")!;
    // The panel is drawn only while a request waits, as the ward screen draws it.
    function Tab() {
      const { movements } = useWardFlow();
      const waiting = movements.filter(
        (movement) => movement.stage === "destination_review" && awaitingWardAnswer(movement, unit.id),
      );
      return (
        <WardReferralsTabBody
          unit={unit}
          waiting={0}
          bedRequests={waiting.length}
          onAccept={() => {}}
          onPull={() => {}}
        />
      );
    }
    mount(<Tab />);
    fireEvent.click((await screen.findAllByRole("button", { name: /^Accept/u }))[0]!);
    // Accept opens the person's details; the Accept there records it.
    fireEvent.click(within(await screen.findByTestId("ward-accept-dialog")).getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(screen.queryByTestId("ward-referrals-bed-requests")).toBeNull());
    expect(await screen.findByRole("button", { name: /^Undo/u })).toBeInTheDocument();
    expect(screen.queryByText(LEFT)).toBeNull();
  });
});

describe("the Confirm numbers box (REG-262)", () => {
  it("takes Enter, says a bad number under the box, and clears it once corrected", async () => {
    mount(<WardScreen unitId={WARD.id} />);
    fireEvent.click((await screen.findAllByTestId("ward-confirm-numbers"))[0]!);
    const input = await screen.findByTestId("ward-capacity-input");
    fireEvent.change(input, { target: { value: "999" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(new RegExp(`Enter a whole number from 0 to ${WARD.beds} beds`, "u"));
    fireEvent.change(input, { target: { value: "1" } });
    expect(input).not.toHaveAttribute("aria-invalid");
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.queryByTestId("ward-capacity-input")).toBeNull());
    expect(screen.queryByText(/Enter a whole number/u)).toBeNull();
  });
});

describe("the Decisions tab's address (REG-220)", () => {
  function Tabs() {
    const [tab, choose] = useAddressTab("tab", WARD_TABS, "attn", WARD_TAB_ADDRESS);
    return (
      <button type="button" onClick={() => choose("return")}>
        {tab}
      </button>
    );
  }
  it("writes decisions, and still opens an old return link", async () => {
    window.history.replaceState(null, "", "/bedchart/ward/x?tab=return");
    render(<Tabs />);
    const button = await screen.findByRole("button", { name: "return" });
    fireEvent.click(button);
    expect(window.location.search).toBe("?tab=decisions");
    expect(screen.getByRole("button")).toHaveTextContent("return");
  });
});

describe("people on a ward desk's own planned admissions (R2-12-04, D-191 item 13)", () => {
  function Booked() {
    const { patients, plannedAdmissions } = useWardFlow();
    return (
      <span data-testid="booked">
        {(plannedAdmissions ?? []).length},{" "}
        {
          (plannedAdmissions ?? []).filter((booking) => patients.some((patient) => patient.id === booking.patientId))
            .length
        }
        , {patients.length}
      </span>
    );
  }
  it("reach the desk that may book them, and nobody else's do", () => {
    const seed = seedWardFlowState();
    const booking = seed.plannedAdmissions.find((row) => row.state === "booked" && row.patientId)!;
    const own = seed.plannedAdmissions.filter((row) => row.unitId === booking.unitId);
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [booking.unitId] } });
    });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardAccessScope>
          <Booked />
        </WardAccessScope>
      </WardFlowProvider>,
    );
    const [bookings, named, people] = screen.getByTestId("booked").textContent!.split(", ").map(Number);
    expect(bookings).toBe(own.length);
    expect(named).toBe(own.length);
    expect(people).toBeLessThan(seed.patients.length);
  });
});
