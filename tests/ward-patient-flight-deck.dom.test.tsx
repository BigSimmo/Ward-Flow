import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { GENDER_PLACEMENT_REASONS, RELEASE_PULL_REASONS } from "@/components/ward-management/ward-change-reasons";
import { STEP_BACK_REASONS } from "@/components/ward-management/ward-model";
import { ToastProvider } from "@/components/wf";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import { openTransportLegalChoice } from "./helpers/transport-legal-choice";

vi.mock("next/navigation", () => ({
  // D-39: an old raw-id link is redirected; the stand-in throws so a test can read where it went.
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  usePathname: () => "/bedchart/people/WF-012",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
function StateProbe() {
  const { movements, units } = useWardFlow();
  const m = movements.find((m) => m.id === "WF-012")!;
  return (
    <>
      <output data-testid="live-stage">{m.stage}</output>
      <output data-testid="live-bed-count">{units.find((u) => u.id === m.acceptedUnitId)?.allocatable.value}</output>
      <output data-testid="live-cad">{m.transport?.cadNumber}</output>
    </>
  );
}
function setup() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PatientNowScreen movementId="WF-012" />
      <StateProbe />
    </WardFlowProvider>,
  );
  // Gate board: the bed gate's one action opens the placement work on Now.
  fireEvent.click(within(screen.getByTestId("ward-patient-gate-bed")).getByRole("button"));
}
// D-91 (31 Oct 2026): Ask wards is the one Find a ward list, A to Z, so the first ward that fits is
// no longer the network's first. The bed counts below are read from the ward accepted, not fixed.
function referAndAccept(): number {
  const shortlist = screen.getByRole("region", { name: "Ask wards" });
  fireEvent.click(
    within(shortlist)
      .getAllByRole("checkbox")
      .find((box) => !box.hasAttribute("disabled"))!,
  );
  const refer = screen.getByRole("button", { name: "Ask 1 ward" });
  expect(refer).toHaveAttribute("aria-disabled", "true");
  fireEvent.change(screen.getByLabelText("Ward placement reason"), { target: { value: GENDER_PLACEMENT_REASONS[0] } });
  fireEvent.click(screen.getByLabelText("Placement checked with the ward"));
  fireEvent.click(refer);
  expect(screen.getByTestId("live-stage")).toHaveTextContent("destination_review");
  fireEvent.click(screen.getByRole("button", { name: /^Record that .+ said yes/ }));
  expect(screen.getByTestId("live-stage")).toHaveTextContent("accepted_awaiting_bed");
  expect(screen.getByRole("heading", { name: "Receiving ward and transport" })).toHaveFocus();
  return Number(screen.getByTestId("live-bed-count").textContent);
}
describe("unified Patient Now clinical flight deck", () => {
  it("keeps the local toolbar, focus, and the dossier tabs", () => {
    setup();
    expect(screen.queryByRole("link", { name: "Open the movement" })).not.toBeInTheDocument();
    // Redesign (1 Nov 2026): Community appears only when community engagement is noted.
    expect(screen.getAllByRole("tab").map((tab) => tab.id)).toEqual([
      "pntab-now",
      "pntab-history",
      "pntab-details",
      "pntab-documents",
    ]);
    expect(screen.getByTestId("ward-patient-live-status")).toHaveAttribute("data-live", "true");
    // PT1 (3 Nov 2026): the state tag says where the person is; still at the ED until the bed is pulled.
    expect(screen.getByTestId("ward-patient-mode-pill")).toHaveTextContent(/^In ED$/);
    // Device audit 11 Oct 2026 (owner pick A): the placement work left Now; its row opens it as a sheet.
    fireEvent.click(screen.getByTestId("ward-patient-destination-row"));
    expect(screen.getByRole("dialog", { name: "Destination and placement" })).toBeInTheDocument();
    // The clinical context sits beside the placement work on Now, not behind a second switch.
    expect(screen.getByRole("heading", { name: "Reason" })).toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-status-verdict")).toHaveTextContent("Cannot move");
  });
  it("refers, accepts, pulls, books, dispatches and arrives through shared reducer state", () => {
    setup();
    const ready = referAndAccept();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pull the bed" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("pulled");
    expect(screen.getByTestId("live-bed-count")).toHaveTextContent(String(ready - 1));
    fireEvent.click(screen.getByRole("button", { name: "Record transport booking" }));
    // A34: the one transport booking form. Escort opens unanswered.
    expect(screen.getByRole("radio", { name: "Nurse" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "None" })).not.toBeChecked();
    // Redesign (Josh, 31 Oct 2026): the label no longer repeats the person's name.
    fireEvent.change(screen.getByLabelText("Who is collecting"), { target: { value: "Ambulance (St John)" } });
    fireEvent.change(screen.getByLabelText("CAD transport number"), { target: { value: "CAD-SYNTHETIC-42" } });
    fireEvent.click(within(screen.getByRole("group", { name: "Quick times" })).getByRole("button", { name: "+30m" }));
    openTransportLegalChoice();
    fireEvent.click(screen.getByRole("radio", { name: "Involuntary" }));
    fireEvent.click(screen.getByRole("radio", { name: "Nurse" }));
    // D-189 item 9(e): fit to travel is not recorded, so booking and handover ask for a reason.
    fireEvent.change(screen.getByRole("combobox", { name: "Reason" }), { target: { value: "urgent_to_follow" } });
    fireEvent.click(screen.getByTestId("ward-transit-book-transport-confirm-WF-012"));
    expect(screen.getByTestId("live-cad")).toHaveTextContent("CAD-SYNTHETIC-42");
    fireEvent.click(screen.getByRole("button", { name: "Mark ready to move · sending team" }));
    fireEvent.change(screen.getByTestId("ward-patient-handover-check-reason"), {
      target: { value: "urgent_to_follow" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Mark ready to move, record reason" }));
    expect(screen.getByRole("button", { name: "Mark moving · patient collected" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Provider accepted job" }));
    fireEvent.click(screen.getByRole("button", { name: "Vehicle en route" }));
    fireEvent.click(screen.getByRole("button", { name: "Mark moving · patient collected" }));
    // Item 5 (30 Nov 2026 rulings): the arrival identity check comes first at collection.
    fireEvent.click(
      within(screen.getByTestId("ward-patient-collect-identity")).getByRole("button", {
        name: "Identity checked · collected",
      }),
    );
    // Audit S-2 / A4-11 (13 Oct 2026): fit to travel and Form 4A are not recorded on this journey,
    // so the step warns and asks for a reason; it never blocks the coordinator.
    const check = screen.getByTestId("ward-patient-collect-check");
    expect(check).toHaveTextContent("Fit to travel not recorded");
    expect(check).toHaveTextContent("Transport or transfer order not uploaded");
    // Audit 1 (CS-09, Josh 20 Oct): the dialog names the person and UMRN, never "this patient".
    expect(check).toHaveTextContent(/Mark moving for .+ · UM\d+\?/);
    expect(screen.getByTestId("live-stage")).toHaveTextContent("handover_ready");
    fireEvent.change(screen.getByTestId("ward-patient-collect-check-reason"), {
      target: { value: "urgent_to_follow" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Mark moving, record reason" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("moving");
    fireEvent.click(screen.getByRole("button", { name: "Confirm arrival · receiving ward" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("moving");
    fireEvent.click(
      within(screen.getByTestId("ward-patient-arrival-identity")).getByRole("button", { name: "Record check-in" }),
    );
    expect(screen.getByTestId("live-stage")).toHaveTextContent("arrived");
    expect(screen.getByTestId("ward-patient-live-status")).toHaveAttribute("data-live", "false");
    // PT1 (3 Nov 2026): the state tag reads Inpatient on the ward, with no finer words added.
    expect(screen.getByTestId("ward-patient-mode-pill")).toHaveTextContent(/^Inpatient$/);
    expect(screen.queryByRole("button", { name: "Confirm arrival · receiving ward" })).not.toBeInTheDocument();
  });
  it("requires a step-back reason and preserves the reserved bed when correcting only the stage", () => {
    setup();
    const ready = referAndAccept();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pull the bed" }));
    fireEvent.click(screen.getByText("Step back with recorded reason"));
    expect(screen.getByRole("button", { name: "Record step-back" })).toHaveAttribute("aria-disabled", "true");
    fireEvent.change(screen.getByLabelText("Earlier movement stage"), { target: { value: "accepted_awaiting_bed" } });
    expect(screen.getByRole("button", { name: "Record step-back" })).toHaveAttribute("aria-disabled", "true");
    fireEvent.change(screen.getByLabelText("Clinical / operational reason"), {
      target: { value: STEP_BACK_REASONS[0] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Record step-back" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("accepted_awaiting_bed");
    expect(screen.getByTestId("live-bed-count")).toHaveTextContent(String(ready - 1));
  });
  it("pulls the bed with one named button, toasts Bed pulled, and Undo releases the pull (B5)", () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientNowScreen movementId="WF-012" />
          <StateProbe />
        </WardFlowProvider>
      </ToastProvider>,
    );
    fireEvent.click(within(screen.getByTestId("ward-patient-gate-bed")).getByRole("button"));
    const ready = referAndAccept();
    // Once a ward has accepted, the sheet names it and no longer lists wards to refer to.
    expect(screen.queryByRole("region", { name: "Ask wards" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Ask \d+ wards?|Pick up to)/ })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pull the bed" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("pulled");
    expect(screen.getAllByText("Bed pulled").length).toBeGreaterThan(0);
    // INV-ACTION-195 (14 Nov 2026): asking wards offers its own Undo toast too, so this presses the
    // Undo on the Bed pulled toast.
    const pulledToast = [...document.querySelectorAll<HTMLElement>("[data-wf-toast]")].find((toast) =>
      toast.textContent?.includes("Bed pulled"),
    );
    expect(pulledToast).toBeDefined();
    fireEvent.click(within(pulledToast!).getByRole("button", { name: "Undo" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("accepted_awaiting_bed");
    expect(screen.getByTestId("live-bed-count")).toHaveTextContent(String(ready));
  });
  it("releases the pull only after an explicit reason and restores capacity", () => {
    setup();
    const ready = referAndAccept();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pull the bed" }));
    fireEvent.click(screen.getByText("Release bed pull"));
    expect(screen.getByRole("button", { name: "Release pull" })).toHaveAttribute("aria-disabled", "true");
    fireEvent.change(screen.getByLabelText("Release reason"), { target: { value: RELEASE_PULL_REASONS[0] } });
    fireEvent.click(screen.getByRole("button", { name: "Release pull" }));
    expect(screen.getByTestId("live-stage")).toHaveTextContent("accepted_awaiting_bed");
    expect(screen.getByTestId("live-bed-count")).toHaveTextContent(String(ready));
  });
  it("changes the live indicator to inactive when the bed search is withdrawn", () => {
    setup();
    const shortlist = screen.getByRole("region", { name: "Ask wards" });
    fireEvent.click(
      within(shortlist)
        .getAllByRole("checkbox")
        .find((box) => !box.hasAttribute("disabled"))!,
    );
    fireEvent.change(screen.getByLabelText("Ward placement reason"), {
      target: { value: GENDER_PLACEMENT_REASONS[0] },
    });
    fireEvent.click(screen.getByLabelText("Placement checked with the ward"));
    fireEvent.click(screen.getByRole("button", { name: "Ask 1 ward" }));
    fireEvent.click(screen.getByText("Withdraw referral", { selector: "summary" }));
    fireEvent.click(screen.getByLabelText(/^Confirm this bed search is no longer required for /));
    fireEvent.click(screen.getByRole("button", { name: /^Withdraw referral$/ }));
    expect(screen.getByTestId("ward-patient-live-status")).toHaveAttribute("data-live", "false");
    expect(screen.getByTestId("ward-patient-mode-pill")).toHaveTextContent("Not active");
    expect(screen.getByText("Referral closed · no active transfer")).toBeInTheDocument();
  });
  it("sends an old raw-id movement link on to its coded address, keeping the query", async () => {
    const { default: Page } = await import("@/app/bedchart/movements/[movementId]/page");
    await expect(
      Page({
        params: Promise.resolve({ movementId: "WF-012" }),
        searchParams: Promise.resolve({ taskAction: "refer" }),
      }),
    ).rejects.toThrow(`NEXT_REDIRECT ${movementHref("WF-012")}?taskAction=refer`);
  });
  it("legacy movement route renders the same dossier", async () => {
    const { default: Page } = await import("@/app/bedchart/movements/[movementId]/page");
    const page = await Page({ params: Promise.resolve({ movementId: encodeRecordAddress("WF-012") }) });
    render(<WardFlowProvider initialNow={NOW_ANCHOR}>{page}</WardFlowProvider>);
    fireEvent.click(within(screen.getByTestId("ward-patient-gate-bed")).getByRole("button"));
    // The bed gate's action opens the placement work as the Destination sheet (device audit 11 Oct 2026).
    expect(screen.getByRole("dialog", { name: "Destination and placement" })).toBeInTheDocument();
  });
  it("keeps Legal now and Fit to travel visible before opening placement from a task link", async () => {
    const { default: Page } = await import("@/app/bedchart/movements/[movementId]/page");
    const page = await Page({
      params: Promise.resolve({ movementId: encodeRecordAddress("WF-012") }),
      searchParams: Promise.resolve({ taskAction: "refer" }),
    });
    render(<WardFlowProvider initialNow={NOW_ANCHOR}>{page}</WardFlowProvider>);
    expect(screen.queryByRole("dialog", { name: "Destination and placement" })).toBeNull();
    expect(screen.getByText("Legal now", { exact: true })).toBeVisible();
    expect(screen.getByText("Fit to travel", { exact: true })).toBeVisible();
    fireEvent.click(screen.getByTestId("ward-patient-destination-row"));
    expect(screen.getByRole("region", { name: "Ask wards" })).toBeVisible();
  });
  it("opens coordination contacts directly from a task contact action", async () => {
    const { default: Page } = await import("@/app/bedchart/movements/[movementId]/page");
    const page = await Page({
      params: Promise.resolve({ movementId: encodeRecordAddress("WF-012") }),
      searchParams: Promise.resolve({ taskAction: "contact" }),
    });
    render(<WardFlowProvider initialNow={NOW_ANCHOR}>{page}</WardFlowProvider>);
    // Redesign (1 Nov 2026): with no community engagement noted there is no Community tab, so the
    // contact action lands on Now, where Who to call holds the coordination contacts.
    expect(screen.queryByRole("tab", { name: /Community/ })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^Now/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("ward-patient-who-to-call")).toBeVisible();
  });
});
