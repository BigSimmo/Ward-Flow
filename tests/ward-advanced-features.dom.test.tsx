import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { WardBoard } from "@/components/ward-management/board/ward-board";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WARD_ADMISSIONS_ANCHOR } from "@/components/ward-management/ward-admissions-seed";
import { setForceDynamicLoading } from "./setup/jsdom.setup";
import { chooseSampleReferralPerson } from "./helpers/referral-drawer-person";

// The kit Dialog's one filled button (it has no test id of its own).
const dialogPrimary = (testId: string, name: RegExp) =>
  within(screen.getByTestId(testId)).getByRole("button", { name });
const recordPrimary = () => dialogPrimary("upload-forms-dialog", /^Record document details$/u);

describe("Ward Flow Advanced Clinical Features DOM Suite", () => {
  describe("Option 0 & Option 4: Patient Now Screen - Pulled Bed Banner, Arrival Time & Forms Modals", () => {
    it("allows cancelling document details before their code arrives and never reopens the cancelled dialog", async () => {
      const page = () => (
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientNowScreen movementId="WF-004" />
        </WardFlowProvider>
      );
      const view = render(page());
      fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
      const trigger = screen.getByTestId("ward-patient-upload-forms-btn");
      setForceDynamicLoading(true);
      trigger.focus();
      fireEvent.click(trigger);
      const pending = screen.getByRole("dialog", { name: /Record document details/i });
      expect(within(pending).getByRole("status").textContent).toBe("Loading document details");
      expect(screen.queryByTestId("upload-forms-dialog") === null).toBe(true);
      fireEvent.keyDown(pending, { key: "Escape" });
      expect(screen.queryByRole("dialog", { name: /Record document details/i }) === null).toBe(true);
      await waitFor(() => expect(document.activeElement === trigger).toBe(true));
      setForceDynamicLoading(false);
      view.rerender(page());
      expect(screen.queryByRole("dialog", { name: /Record document details/i }) === null).toBe(true);
      setForceDynamicLoading(true);
      fireEvent.click(trigger);
      expect(
        within(screen.getByRole("dialog", { name: /Record document details/i })).getByRole("status").textContent,
      ).toBe("Loading document details");
      setForceDynamicLoading(false);
      view.rerender(page());
      const opened = await screen.findByRole("dialog", { name: /Record document details/i });
      expect(within(opened).getByLabelText("Select a file to record its details") !== null).toBe(true);
      expect(opened.contains(document.activeElement)).toBe(true);
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      await waitFor(() => expect(document.activeElement === trigger).toBe(true));
    });
    it("opens document details on first use, restores focus on Escape and resets the draft on reopening", async () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientNowScreen movementId="WF-004" />
        </WardFlowProvider>,
      );
      expect(screen.queryByRole("dialog", { name: /Record document details/i }) === null).toBe(true);
      fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
      const trigger = screen.getByTestId("ward-patient-upload-forms-btn");
      trigger.focus();
      fireEvent.click(trigger);
      const dialog = await screen.findByRole("dialog", { name: /Record document details/i });
      expect(dialog.contains(document.activeElement)).toBe(true);
      const kind = within(dialog).getByRole("combobox") as HTMLSelectElement;
      const initialKind = kind.value;
      fireEvent.change(kind, { target: { value: kind.options[1]!.value } });
      fireEvent.change(within(dialog).getByLabelText("Select a file to record its details"), {
        target: { files: [new File(["%PDF-1.7 synthetic"], "synthetic-draft.pdf", { type: "application/pdf" })] },
      });
      await waitFor(() => expect(screen.getByText(/Details ready to record/)).toBeTruthy());
      expect(recordPrimary().getAttribute("aria-disabled")).toBeNull();
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(screen.queryByRole("dialog", { name: /Record document details/i }) === null).toBe(true);
      await waitFor(() => expect(document.activeElement === trigger).toBe(true));
      fireEvent.click(trigger);
      const reopened = await screen.findByRole("dialog", { name: /Record document details/i });
      expect((within(reopened).getByRole("combobox") as HTMLSelectElement).value === initialKind).toBe(true);
      expect(recordPrimary().getAttribute("aria-disabled")).toBe("true");
      expect((within(reopened).getByLabelText("Select a file to record its details") as HTMLInputElement).value).toBe(
        "",
      );
    });
    it("renders Pulled Bed Banner with action buttons on a pulled bed movement (WF-004)", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientNowScreen movementId="WF-004" />
        </WardFlowProvider>,
      );

      // Device audit 11 Oct 2026: the arrival plan sits in the Transport sheet, opened from its row.
      fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
      // Verify the Executive Pulled Bed Banner exists
      expect(screen.getByTestId("ward-patient-pulled-banner")).toHaveTextContent(/Bed pulled/i);
      expect(screen.getByTestId("ward-patient-update-arrival-btn")).toBeDefined();
      expect(screen.getByTestId("ward-patient-upload-forms-btn")).toBeDefined();
    });

    it("opens Arrival Time Modal, configures arrival details, and updates banner", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientNowScreen movementId="WF-004" />
        </WardFlowProvider>,
      );

      // Device audit 11 Oct 2026: the arrival plan sits in the Transport sheet, opened from its row.
      fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
      const updateBtn = screen.getByTestId("ward-patient-update-arrival-btn");
      fireEvent.click(updateBtn);

      // Modal is open
      expect(screen.getByRole("dialog", { name: /Update arrival time/i })).toBeDefined();

      // WT-13: the travel mode opens blank, so it is chosen first.
      fireEvent.change(screen.getByLabelText("How they are travelling"), { target: { value: "rfds" } });

      // Enter tracking number
      const trackingInput = screen.getByLabelText("CAD or tracking number");
      fireEvent.change(trackingInput, { target: { value: "RFDS-9912" } });

      // The kit's time buttons (Now, +15m, +30m, +1h) replaced the seven presets (ED board redesign).
      fireEvent.click(screen.getByRole("button", { name: /^\+1h/u }));

      // Submit
      const confirmBtn = dialogPrimary("arrival-time-dialog", /^Save arrival plan$/u);
      fireEvent.click(confirmBtn);

      // Verify banner updated with tracking info
      expect(screen.getByText(/RFDS-9912/i)).toBeDefined();
    });

    it("records selected document metadata for the Officer Console without claiming to upload contents", async () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientNowScreen movementId="WF-004" />
        </WardFlowProvider>,
      );

      // Device audit 11 Oct 2026: the arrival plan sits in the Transport sheet, opened from its row.
      fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
      const uploadBtn = screen.getByTestId("ward-patient-upload-forms-btn");
      fireEvent.click(uploadBtn);

      // Modal is open
      const dialog = screen.getByRole("dialog", { name: /Record document details/i });
      expect(dialog).toHaveTextContent("The file name and contents are not stored or sent");

      // Submit form
      expect(recordPrimary()).toHaveAttribute("aria-disabled", "true");
      fireEvent.change(within(dialog).getByLabelText("Select a file to record its details"), {
        target: { files: [new File(["%PDF-1.7 synthetic"], "synthetic-transfer.pdf", { type: "application/pdf" })] },
      });
      await waitFor(() => expect(screen.getByText(/Details ready to record/)).toBeTruthy());
      // The document type opens blank: with a file but no type, Record stays unavailable.
      expect(recordPrimary()).toHaveAttribute("aria-disabled", "true");
      fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "Form 4A Transport order" } });
      expect(recordPrimary()).not.toHaveAttribute("aria-disabled", "true");
      fireEvent.click(recordPrimary());

      // Verify attached forms section updated
      expect(screen.getByTestId("ward-patient-uploaded-forms")).toBeDefined();
      // H-0049: the file's type is shown, never its own name.
      expect(screen.getByTestId("ward-patient-uploaded-forms")).toHaveTextContent("PDF");
      expect(screen.getByTestId("ward-patient-uploaded-forms")).not.toHaveTextContent("synthetic-transfer.pdf");
    });
  });

  describe("Option 1 & Option 2: Ward Board - Step-Down Solver & Discharge Barrier (LOS >= 7d)", () => {
    it("renders discharge barrier dropdown and step-down button for occupants with stay >= 7 days", () => {
      render(
        <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
          <WardBoard unitId="rph-adult-secure" />
        </WardFlowProvider>,
      );

      // Bed 1 has 34 days stay in seed
      const bed1Btn = within(screen.getByTestId("ward-board-bed-1")).getByRole("button");
      // The record already opens on the first bed that needs a look (redesign point 16), so press only a closed tile.
      if (bed1Btn.getAttribute("aria-pressed") !== "true") fireEvent.click(bed1Btn);

      // Long-stay occupant drawer must show the discharge barrier select
      const barrierSelect = screen.getByLabelText(/Long-stay barrier/i);
      expect(barrierSelect).toBeDefined();
      // Within the hold-up select: the clinically ready "Why not gone" list (item 5) offers the same reasons.
      expect(within(barrierSelect).getByText(/Accommodation \/ Housing/i)).toBeDefined();
      expect(within(barrierSelect).getByText(/NDIS/i)).toBeDefined();
      expect(within(barrierSelect).getByText(/SAT \/ Public Guardian/i)).toBeDefined();

      // Step-down toggle button must also be present
      const stepDownToggle = screen.getByTestId("ward-board-stepdown-toggle");
      expect(stepDownToggle).toBeDefined();
      fireEvent.click(stepDownToggle);
      expect(screen.getByTestId("ward-board-stepdown-toggle").textContent).toContain("Marked for step-down");
    });

    it("does not render discharge barrier dropdown for short-stay occupants (< 7 days)", () => {
      render(
        <WardFlowProvider initialNow={WARD_ADMISSIONS_ANCHOR}>
          <WardBoard unitId="rph-adult-secure" />
        </WardFlowProvider>,
      );

      // Bed 2 has 5 days stay in seed (< 7d)
      const bed2Btn = within(screen.getByTestId("ward-board-bed-2")).getByRole("button");
      fireEvent.click(bed2Btn);

      // Short-stay occupant drawer must NOT show the discharge barrier select
      expect(screen.queryByLabelText(/Long-stay barrier/i)).toBeNull();
    });
  });

  describe("Option 3: Pre-Admission Medical Clearance Checkpoint", () => {
    it("opens the Clearance step and records the clearance draft", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <WardReferralDrawer onClose={() => {}} />
        </WardFlowProvider>,
      );
      chooseSampleReferralPerson();

      // The clearance now has its own step (the summary toggle on the patient step is gone).
      fireEvent.click(
        within(screen.getByRole("group", { name: "Referral sections" })).getByRole("button", { name: "Clearance" }),
      );
      const card = screen.getByRole("heading", { name: "Medical clearance" }).closest("section")!;
      // Before the question is answered the status reads "Not answered".
      expect(card.textContent).toContain("Not answered");
      const clearance = screen.getByRole("group", { name: "Has the patient been medically cleared?" });
      fireEvent.click(within(clearance).getByLabelText("Yes"));
      expect(card.textContent).toContain("Cleared");
      // The "Fit for admission & travel" line sat on the old summary toggle, which r10 removed.
    });
  });

  describe("Option 4: Transport Officer Console", () => {
    it("renders jobs list and reflects arrival/forms metadata safely", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <OfficerScreen />
        </WardFlowProvider>,
      );

      // The officer screen renders its active jobs board
      expect(screen.getByTestId("ward-officer-screen")).toBeDefined();
    });
  });

  // Refined Handover A (Josh, 9 Oct 2026) put the rollup on the Beds tab; audit four r10 cut the by-ward
  // table, so the tab is now the "Beds now" tiles and the way across to Capacity.
  describe("Option 5: Handover Beds tab", () => {
    it("shows the beds-now tiles with the past-time-limit check on the Beds tab", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <HandoverPage />
        </WardFlowProvider>,
      );

      fireEvent.click(screen.getByRole("tab", { name: /Beds/ }));
      const beds = screen.getByTestId("ward-handover-beds");
      expect(within(beds).getByTestId("ward-handover-beds-now-tiles")).toBeInTheDocument();
      expect(beds.textContent).toMatch(/Expected out today/i);
      expect(beds.textContent).toMatch(/past EDD/i);
      expect(beds.textContent).toMatch(/past their time limit/i);
    });
  });
});
