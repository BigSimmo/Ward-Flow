import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WardRecentAnswersFold } from "@/components/ward-management/ward/ward-recent-answers";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { activeWardNetwork, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { dueSoonThresholdsOf } from "@/components/ward-management/ward-clock";
// The answer view's back link goes through contextual history (ContextualBackLink), which reads
// the app router; jsdom has none mounted.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/components/ward-management/ward-flow-provider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ward-management/ward-flow-provider")>()),
  useWardFlow: () => context,
  useWardFlowSelect: () => context,
  useOptionalWardFlowSelect: () => context,
  useDueSoonThresholds: () => dueSoonThresholdsOf(context?.configuration),
  useWardNetwork: () => activeWardNetwork(),
  useWardFlowClock: () => NOW_ANCHOR,
}));

const context = {
  ...seedWardFlowState(),
  dispatch: vi.fn(),
  resolvePatientIdentity: (subject: Parameters<typeof resolveSubjectPatient>[0]) =>
    resolveSubjectPatient(subject, context),
};
beforeEach(() => {
  Object.assign(context, seedWardFlowState());
  context.dispatch.mockClear();
});

describe("answer history identity", () => {
  it("names a referral-linked journey by its UMRN", () => {
    const unit = context.units[0];
    const linked = context.movements.find(
      (movement) =>
        resolveSubjectPatient(movement, { patients: context.patients, movements: context.movements }).umrn ===
          "UMRN not recorded" && resolveSubjectPatient(movement, context).umrn !== "UMRN not recorded",
    );
    expect(linked, "the seed holds a referral-linked journey").toBeDefined();
    context.movements = context.movements.map((movement) =>
      movement.id === linked!.id ? { ...movement, acceptedUnitId: unit.id, acceptedAt: NOW_ANCHOR } : movement,
    );
    render(<WardRecentAnswersFold unitId={unit.id} />);
    const name = resolveSubjectPatient(linked!, context).formalName;
    const row = screen.getByText(name).closest("li")!;
    expect(row).toHaveTextContent(resolveSubjectPatient(linked!, context).umrn);
    expect(row).not.toHaveTextContent(linked!.id);
  });
});
