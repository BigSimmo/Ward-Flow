import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShortlistPanel } from "@/components/ward-management/coordinator/shortlist-panel";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  ESCALATION_RECORDED_ONLY,
  ESCALATION_CONTACTS,
  ESCALATION_RECORDED_ONLY,
  CANCEL_TRANSPORT_REASONS,
  changeReasonLabels,
} from "@/components/ward-management/ward-change-reasons";
import { ReleaseCancelControls } from "@/components/ward-management/ward-release-cancel-controls";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { setDeskRole } from "@/components/ward-management/ward-role-gate";
import { ToastProvider } from "@/components/wf";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import type { Movement } from "@/components/ward-management/ward-model";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
const state = seedWardFlowState();
function activeBooking() {
  const job = state.movements.find(
    (row) =>
      row.transport &&
      row.transport.cancelledAt === undefined &&
      row.transport.collectedAt === undefined &&
      row.transport.arrivedAt === undefined,
  )?.transport;
  if (!job) throw new Error("The seed must contain a transport booking before collection.");
  return job;
}
function panel(movement: Movement, dispatch: () => Promise<WardCommandOutcome>) {
  return render(
    <ShortlistPanel
      movement={movement}
      now={NOW_ANCHOR}
      units={state.units}
      bedReleases={state.bedReleases}
      leaveBeds={state.leaveBeds}
      admissions={state.admissions}
      referrals={state.referrals}
      selectedUnitId={undefined}
      onSelectUnit={() => {}}
      dispatch={dispatch}
      parallelReferralCap={state.configuration.parallelReferralCap}
    />,
  );
}
function pending() {
  let finish!: (value: WardCommandOutcome) => void;
  const promise = new Promise<WardCommandOutcome>((resolve) => {
    finish = resolve;
  });
  return { promise, finish };
}
describe("shortlist confirmed outcomes", () => {
  it("keeps blocked Release focusable and explained, and offers Cancel transport, in the Home drawer panel", async () => {
    const user = userEvent.setup();
    const base = state.movements.find((row) => row.stage === "pulled")!;
    const dispatch = vi.fn<() => Promise<WardCommandOutcome>>();
    setDeskRole("coordinator");
    panel({ ...base, transport: { ...activeBooking() } }, dispatch);
    const release = screen.getByTestId("ward-release-bed-open");
    expect(release).toHaveAttribute("aria-disabled", "true");
    expect(release).toHaveAccessibleDescription("Cancel the active transport booking first");
    release.focus();
    expect(release).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId("ward-cancel-transport-open")).toHaveFocus();
    await user.click(release);
    expect(screen.queryByTestId("ward-release-cancel-reasons")).not.toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
  });
  it("mounts Release bed for a pulled movement with no transport in the panel", () => {
    const base = state.movements.find((row) => row.stage === "pulled" && row.transport === undefined)!;
    setDeskRole("coordinator");
    panel(base, vi.fn<() => Promise<WardCommandOutcome>>());
    expect(screen.getByTestId("ward-release-bed-open")).not.toHaveAttribute("aria-disabled", "true");
  });
  it.each(["accepted", "refused"] as const)("reports only the confirmed escalation %s", async (status) => {
    const result = pending();
    const dispatch = vi.fn(() => result.promise);
    panel(
      state.movements.find((row) => row.id === "WF-308")!,
      dispatch,
    );
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-toggle"));
    fireEvent.change(screen.getByTestId("ward-shortlist-escalation-contact"), {
      target: { value: ESCALATION_CONTACTS[0] },
    });
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-submit"));
    expect(screen.queryByText(ESCALATION_RECORDED_ONLY)).toBeNull();
    await act(async () => {
      result.finish({ commandId: "mine", status, message: "This escalation was refused." });
      await result.promise;
    });
    expect(screen.getByRole("status").textContent).toContain(
      status === "accepted" ? ESCALATION_RECORDED_ONLY.replace(/\.$/, "") : "This escalation was refused.",
    );
  });
  // REG-131: a fact beside the ward, never an order.
  it("marks only the wards in the person's home region Local", () => {
    const base = state.movements.find((row) => row.id === "WF-308")!;
    const names = (homeRegion?: "South West") => {
      const view = panel({ ...base, homeRegion }, vi.fn<() => Promise<WardCommandOutcome>>());
      for (const id of ["candidates", "review", "unavailable"]) {
        const toggle = screen.queryByTestId(`ward-shortlist-${id}-toggle`);
        if (toggle && toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
      }
      const rows = [
        ...view.container.querySelectorAll<HTMLElement>(
          '[data-testid^="ward-shortlist-candidate-"], [data-testid^="ward-shortlist-unavailable-"]:not([data-testid$="-toggle"])',
        ),
      ].filter((row) => row.tagName === "BUTTON");
      const ids = rows.map((row) => row.dataset.testid!.replace(/^ward-shortlist-(candidate|unavailable)-/, ""));
      const local = ids.filter((_, index) => within(rows[index]!).queryByText("Local") !== null);
      view.unmount();
      return { ids, local };
    };
    const plain = names();
    const home = names("South West");
    expect(plain.local).toEqual([]);
    expect(home.ids).toEqual(plain.ids);
    expect(home.local.length).toBeGreaterThan(0);
    for (const id of home.local) expect(state.units.find((unit) => unit.id === id)?.siteCode).toBe("BUN");
  });
  it("retains an escalation choice after refusal and while uncertain", async () => {
    const confirmation = pending();
    const dispatch = vi
      .fn()
      .mockReturnValueOnce({ commandId: "refusal", status: "refused", message: "Review escalation." })
      .mockReturnValueOnce({ commandId: "uncertain", status: "failed", confirmation: confirmation.promise });
    panel(
      state.movements.find((row) => row.id === "WF-308")!,
      dispatch,
    );
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-toggle"));
    const contact = screen.getByTestId("ward-shortlist-escalation-contact");
    fireEvent.change(contact, { target: { value: ESCALATION_CONTACTS[0] } });
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-submit"));
    expect(contact).toHaveValue(ESCALATION_CONTACTS[0]);
    fireEvent.click(screen.getByTestId("ward-shortlist-escalation-submit"));
    expect(contact).toHaveValue(ESCALATION_CONTACTS[0]);
    expect(contact).toBeDisabled();
    await act(async () => confirmation.finish({ commandId: "uncertain", status: "accepted" }));
    expect(screen.queryByTestId("ward-shortlist-escalation-contact")).not.toBeInTheDocument();
  });
  it("reports a refused cancellation on the toast, in the control's own place", async () => {
    const result = pending();
    const base = state.movements.find((row) => row.stage === "pulled")!;
    setDeskRole("coordinator");
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <ReleaseCancelControls
            movement={{ ...base, transport: { ...activeBooking() } }}
            dispatch={(() => result.promise) as never}
            rejections={[]}
            now={NOW_ANCHOR}
            patientName="Synthetic Patient"
          />
        </ToastProvider>
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-cancel-transport-open"));
    fireEvent.click(screen.getAllByRole("button", { name: changeReasonLabels[CANCEL_TRANSPORT_REASONS[0]!] })[0]!);
    await act(async () => {
      result.finish({ commandId: "mine", status: "refused", message: "Transport changed. Review the booking." });
      await result.promise;
    });
    expect(screen.getByRole("status").textContent).toContain("Transport changed. Review the booking.");
  });
});
