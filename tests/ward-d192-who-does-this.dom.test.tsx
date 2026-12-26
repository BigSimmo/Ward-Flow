import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ role: "bed_manager" as string }));
vi.mock("@/components/ward-management/ward-role-gate", async (original) => ({
  ...(await original<object>()),
  useRouteRole: () => route.role,
}));

import { PatientNextStepCard } from "@/components/ward-management/patients/patient-now-ward-cards";
import type { NextStep } from "@/components/ward-management/patients/patient-now-ward";

/*
 * RR-12 (D-218 second rule, D-223 item 3; card 15, 26 Dec 2026): a desk that can never take the next
 * step sees neither its button nor a line about whose job it is. Only the fact stays. Synthetic only.
 */
afterEach(() => cleanup());

describe("Next step on a desk that can never take it", () => {
  const step: NextStep = {
    key: "set-discharge",
    title: "Update the discharge date",
    detail: "Expected Wed 11 Nov has passed and was not confirmed.",
    tone: "warning",
    action: { label: "Update the discharge date", event: "UPDATE_EXPECTED_DISCHARGE", onClick: () => {} },
  };

  it("keeps the fact, with no button and no line about whose job it is", () => {
    route.role = "bed_manager";
    render(<PatientNextStepCard step={step} roleLimit={() => null} />);
    const card = screen.getByTestId("ward-patient-next-step");
    expect(screen.getByRole("heading", { name: step.detail })).toBeInTheDocument();
    expect(card).toHaveTextContent(new RegExp(`^Next step${step.detail}$`, "u"));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps the step and its button for a desk that may take it", () => {
    route.role = "coordinator";
    render(<PatientNextStepCard step={step} roleLimit={() => undefined} />);
    expect(screen.getByRole("heading", { name: "Update the discharge date" })).toBeInTheDocument();
  });
});
