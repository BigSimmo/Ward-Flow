import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  packCount,
  packForm,
  packOutstanding,
  packRequired,
} from "@/components/ward-management/officer/officer-forms-pack";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

afterEach(cleanup);

const form = (formName: string, sizeBytes: number, uploadedAt: number) => ({
  id: `${formName}-${uploadedAt}`,
  formName,
  fileType: "PDF",
  sizeBytes,
  uploadedAt,
  uploadedBy: "officer",
});

describe("transport forms pack", () => {
  it("fills each slot from recorded uploads and keeps the latest replacement", () => {
    const movement = {
      uploadedForms: [
        form("Form 1B referral", 1024, 10),
        form("Form 1A referral", 2048, 20),
        form("Risk assessment", 3072, 15),
      ],
    } as unknown as Movement;
    expect(packCount(movement)).toBe(2);
    expect(packForm(movement, "legal")?.sizeBytes).toBe(2048);
    expect(packForm(movement, "order")).toBeUndefined();
    expect(packForm(movement, "risk")?.sizeBytes).toBe(3072);
  });

  it("needs no forms for a voluntary transfer", () => {
    const job = (transportLegalStatus?: string) => ({ transport: { transportLegalStatus } }) as unknown as Movement;
    expect(packRequired(job("voluntary"))).toBe(false);
    expect(packOutstanding(job("voluntary"))).toBe(false);
    expect(packRequired(job("involuntary"))).toBe(true);
    expect(packOutstanding(job("involuntary"))).toBe(true);
    expect(packOutstanding(job(undefined))).toBe(true);
  });

  it("records a Form 4A upload on the selected job and counts it", async () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-officer-select-WF-005"));
    // Transport redesign (Josh, 1 Nov 2026): the forms pack sits in the job panel's Forms tab.
    fireEvent.click(within(screen.getByTestId("ward-officer-detail")).getByRole("tab", { name: /^Forms/ }));
    const pack = screen.getByTestId("ward-officer-forms-pack-WF-005");
    // Transport redesign (31 Oct 2026): the count is said once, beside the heading ("N to upload").
    const before = Number(/(\d+) to upload/.exec(within(pack).getByText(/to upload/).textContent ?? "")?.[1]);
    expect(within(pack).queryByText(/of 3 uploaded/)).toBeNull();

    fireEvent.click(within(pack).getByRole("button", { name: /^Upload transport order/ }));
    const dialog = screen.getByRole("dialog", { name: /Upload Form 4A/ });
    const file = new File(["%PDF-1.7 x"], "form-4a.pdf", { type: "application/pdf" });
    fireEvent.change(within(dialog).getByLabelText("Form file"), { target: { files: [file] } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to pack" }));

    expect(screen.queryByRole("dialog", { name: /Upload Form 4A/ })).toBeNull();
    const after = screen.getByTestId("ward-officer-forms-pack-WF-005");
    // H-0049: the pack shows the file type and size, never the chosen file's name.
    expect(within(after).getByText(/PDF · 1 KB/)).toBeTruthy();
    expect(within(after).queryByText(/form-4a/)).toBeNull();
    expect(Number(/(\d+) to upload/.exec(within(after).getByText(/to upload/).textContent ?? "")?.[1])).toBe(
      before - 1,
    );
  });

  it("needs a legal form choice before a referral upload is recorded", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-officer-select-WF-005"));
    // Transport redesign (Josh, 1 Nov 2026): the forms pack sits in the job panel's Forms tab.
    fireEvent.click(within(screen.getByTestId("ward-officer-detail")).getByRole("tab", { name: /^Forms/ }));
    const pack = screen.getByTestId("ward-officer-forms-pack-WF-005");
    const legal = within(pack).getByRole("button", { name: /^Upload referral or order/ });
    fireEvent.click(legal);
    const dialog = screen.getByRole("dialog", { name: /Upload referral or order/ });
    const radios = within(dialog).getAllByRole("radio");
    expect(radios.map((radio) => radio.textContent)).toEqual(["Form 1A", "Form 1B", "Form 3B", "Form 3D", "Form 6A"]);
    fireEvent.keyDown(within(dialog).getByRole("radiogroup"), { key: "ArrowRight" });
    expect(radios.filter((radio) => radio.getAttribute("aria-checked") === "true")).toHaveLength(1);
  });

  it("says why Add to pack waits, and keeps the dialog open with the refusal when the upload is refused", async () => {
    function Refusing() {
      const flow = useWardFlow();
      return (
        <WardFlowOverride
          value={{
            ...flow,
            dispatch: () => ({ commandId: "c-refused", status: "refused", message: "Synthetic upload refused" }),
          }}
        >
          <OfficerScreen />
        </WardFlowOverride>
      );
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Refusing />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-officer-select-WF-005"));
    // Transport redesign (Josh, 1 Nov 2026): the forms pack sits in the job panel's Forms tab.
    fireEvent.click(within(screen.getByTestId("ward-officer-detail")).getByRole("tab", { name: /^Forms/ }));
    const pack = screen.getByTestId("ward-officer-forms-pack-WF-005");
    fireEvent.click(within(pack).getByRole("button", { name: /^Upload transport order/ }));
    const dialog = screen.getByRole("dialog", { name: /Upload Form 4A/ });
    // Form-friction 230: the reason prints under the button, not only in a tooltip.
    expect(within(dialog).getByText("Choose a file first.")).toBeVisible();
    const file = new File(["%PDF-1.7 x"], "form-4a.pdf", { type: "application/pdf" });
    fireEvent.change(within(dialog).getByLabelText("Form file"), { target: { files: [file] } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to pack" }));
    // Form-friction 231: a refused upload does not close the dialog silently.
    expect(await within(dialog).findByTestId("ward-officer-pack-upload-error")).toHaveTextContent(
      "Synthetic upload refused",
    );
    expect(screen.getByRole("dialog", { name: /Upload Form 4A/ })).toBeInTheDocument();
  });
});
