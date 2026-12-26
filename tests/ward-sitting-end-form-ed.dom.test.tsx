import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { endableFormCode, type EndLegalForm } from "@/components/ward-management/ed/ed-end-form";
import { EdEndFormDialog } from "@/components/ward-management/ed/ed-end-form-dialog";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";

/** REG-139 (clinical sitting 26 Dec 2026): the ED board can end a form. Synthetic records only. */
const base = seedWardFlowState().movements.find((movement) => !movement.closure)!;
const movement: Movement = { ...base, legalForm: { code: "1A", kind: "examination" } };

describe("End this form on the ED board", () => {
  it("saves only after someone chooses how the form ended", () => {
    const onSave = vi.fn<EndLegalForm>(() => undefined);
    render(
      <WardFlowProvider>
        <EdEndFormDialog
          movement={movement}
          who="Synthetic Person"
          umrn="UM000000"
          open
          onClose={() => {}}
          onSave={onSave}
        />
      </WardFlowProvider>,
    );
    const save = () => screen.getByRole("button", { name: /^End this form/u });
    fireEvent.click(save());
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("combobox", { name: /How it ended/u }));
    fireEvent.click(screen.getByRole("option", { name: /Revoked/u }));
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({ movementId: movement.id, formCode: "1A", endedBy: "revoked" });
  });

  it("offers nothing for a form already recorded as ended", () => {
    expect(endableFormCode(movement)).toBe("1A");
    expect(endableFormCode({ ...movement, legalForm: { code: "1A", endedBy: "revoked" } })).toBeUndefined();
  });
});
