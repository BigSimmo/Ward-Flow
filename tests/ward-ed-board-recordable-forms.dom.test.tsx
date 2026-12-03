import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormCell as LiveForm } from "@/components/ward-management/ed/ed-handover-cells";
import { RECORDABLE_LEGAL_FORMS } from "@/components/ward-management/ward-legal-forms";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  FormCell as PreviewForm,
  HandoverPreviewProvider,
} from "@/components/ward-redesign/ed-board/ed-handover-preview";

const movement = seedWardFlowState().movements[0]!;
const row = {
  movementId: movement.id,
  patientName: "Synthetic Person",
  umrn: "SYN-FORM",
  bay: "Bay not recorded",
  recordCode: "4A",
  emptyWords: "Not recorded",
};

describe("ED Board written-form picker", () => {
  it.each(["live", "preview"] as const)(
    "offers every recordable form in %s and keeps historic forms readable",
    (mode) => {
      render(
        mode === "live" ? (
          <LiveForm
            {...row}
            movement={movement}
            writtenTimeEntered={true}
            now={NOW_ANCHOR}
            onSaveWritten={() => true}
          />
        ) : (
          <HandoverPreviewProvider>
            <PreviewForm {...row} />
          </HandoverPreviewProvider>
        ),
      );
      const control = screen.getByRole("button", { name: /Form for Synthetic Person/ });
      expect(control).toHaveTextContent("Form 4A");
      fireEvent.click(control);
      const options = within(screen.getByRole("menu")).getAllByRole("menuitemradio");
      expect(options.map((option) => option.querySelector("b")?.textContent)).toEqual(
        RECORDABLE_LEGAL_FORMS.map(({ code }) => `Form ${code}`),
      );
      expect(options.length).toBeGreaterThan(0);
    },
  );
});
