import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({
  movements: [] as unknown[],
  role: "coordinator",
  adopted: true,
  pushed: [] as Array<{ title: string; action?: { label: string; onAction: () => void } }>,
}));
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useOptionalWardFlowSelect: () => ({
    movements: world.movements,
    patients: [],
    referrals: [],
    units: [{ id: "u-1", name: "Synthetic Ward A" }],
    sessionAdopted: world.adopted,
  }),
}));
vi.mock("@/components/ward-management/ward-role-gate", () => ({ useRouteRole: () => world.role }));
vi.mock("@/components/ward-management/ward-patient-resolver", () => ({
  resolveSubjectPatient: () => ({ formalName: "Synthetic Person" }),
}));
vi.mock("@/components/wf", () => ({
  useOptionalToast: () => ({ push: (toast: (typeof world.pushed)[number]) => world.pushed.push(toast) }),
}));
import { DeclineAskWardsPrompt } from "@/components/ward-management/patients/decline-ask-wards-prompt";
import { onPatientPeek } from "@/components/ward-management/shell/patient-peek-bus";

const movement = (declines: number, referredUnitIds: string[] = []) => ({
  id: "m-1",
  referredUnitIds,
  declines: Array.from({ length: declines }, (_, index) => ({ unitId: "u-1", at: index, reason: "no_suitable_bed" })),
});

describe("Ask wards after a decline (item 15)", () => {
  afterEach(() => {
    cleanup();
    world.pushed.length = 0;
    world.role = "coordinator";
  });

  it("says nothing for declines already on record, then offers to open the person after a new one", () => {
    world.movements = [movement(1)];
    const view = render(<DeclineAskWardsPrompt />);
    expect(world.pushed).toHaveLength(0);
    world.movements = [movement(2)];
    view.rerender(<DeclineAskWardsPrompt />);
    expect(world.pushed).toHaveLength(1);
    expect(world.pushed[0]!.title).toBe("Synthetic Ward A declined Synthetic Person");
    expect(world.pushed[0]!.action!.label).toBe("Open Synthetic Person");
    const opened: string[] = [];
    const stop = onPatientPeek(({ movementId }) => opened.push(movementId));
    act(() => world.pushed[0]!.action!.onAction());
    stop();
    expect(opened).toEqual(["m-1"]);
  });

  it("stays quiet while another ward is still asked, and off the coordinator desk", () => {
    world.movements = [movement(0, ["u-2"])];
    const view = render(<DeclineAskWardsPrompt />);
    world.movements = [movement(1, ["u-2"])];
    view.rerender(<DeclineAskWardsPrompt />);
    expect(world.pushed).toHaveLength(0);
    world.role = "ward";
    world.movements = [movement(2)];
    view.rerender(<DeclineAskWardsPrompt />);
    expect(world.pushed).toHaveLength(0);
  });
});
