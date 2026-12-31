// Clinical sitting 26 Dec 2026: DA-092 (check first), DA-155 (next job on a computer), DA-159 (one late
// colour, a search hint without the UMRN) and FE-54 (the person's legal status now). Synthetic seed only.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { OfficerScreen, isOfficerJob } from "@/components/ward-management/officer/officer-screen";
import { formRequiredLabel } from "@/components/ward-management/officer/officer-screen-helpers";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { TransportJob } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const job = seedWardFlowState().movements.find(isOfficerJob)!;

function Desk({
  transport,
  eta,
  movement,
}: {
  transport: Partial<TransportJob>;
  eta?: number;
  movement?: Partial<typeof job>;
}) {
  const world = useWardFlow();
  return (
    <WardFlowOverride
      value={{
        ...world,
        movements: [
          {
            ...job,
            closure: undefined,
            ...movement,
            arrivalDetails:
              eta === undefined
                ? undefined
                : ({ ...job.arrivalDetails, estimatedArrivalAt: eta } as typeof job.arrivalDetails),
            transport: {
              ...job.transport!,
              acceptedAt: NOW_ANCHOR - 20,
              enRouteAt: NOW_ANCHOR - 10,
              collectedAt: undefined,
              arrivedAt: undefined,
              cancelledAt: undefined,
              ...transport,
            },
          },
        ],
      }}
    >
      <OfficerScreen />
    </WardFlowOverride>
  );
}
const show = (transport: Partial<TransportJob> = {}, eta?: number, movement?: Partial<typeof job>) =>
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Desk transport={transport} eta={eta} movement={movement} />
    </WardFlowProvider>,
  );
afterEach(cleanup);

describe("the transport officer's next step", () => {
  it("asks for the identity check first, then turns the same button into Record collected", () => {
    show();
    fireEvent.click(screen.getByTestId(`ward-officer-select-${job.id}`));
    const panel = within(screen.getByTestId("ward-officer-detail"));
    expect(panel.getByText("Check name and date of birth first, then collect.")).toBeInTheDocument();
    expect(panel.queryByRole("button", { name: /Record collected/u })).toBeNull();
    fireEvent.click(panel.getByTestId(`ward-officer-identity-check-${job.id}`));
    expect(panel.getByTestId(`ward-officer-collect-${job.id}`)).toHaveTextContent("Record collected");
    expect(panel.queryByText("Check name and date of birth first, then collect.")).toBeNull();
    fireEvent.click(panel.getByTestId(`ward-officer-identity-undo-${job.id}`));
    expect(panel.getByTestId(`ward-officer-identity-check-${job.id}`)).toBeInTheDocument();
  });

  it("lets the check be ticked before Ready to move, and before setting off (D-562 item 13)", () => {
    show({}, undefined, { stage: "pulled" });
    fireEvent.click(screen.getByTestId(`ward-officer-select-${job.id}`));
    const panel = within(screen.getByTestId("ward-officer-detail"));
    const check = panel.getByTestId(`ward-officer-identity-check-${job.id}`);
    expect(check).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(check);
    expect(panel.getByTestId(`ward-officer-identity-done-${job.id}`)).toBeInTheDocument();
  });

  it("shows who is being collected from the first stage of the job (D-562 item 13)", () => {
    show({ enRouteAt: undefined, acceptedAt: undefined }, undefined, { stage: "pulled" });
    fireEvent.click(screen.getByTestId(`ward-officer-select-${job.id}`));
    const panel = within(screen.getByTestId("ward-officer-detail"));
    expect(panel.getByTestId(`ward-officer-identity-${job.id}`)).toHaveTextContent(/DOB/u);
    fireEvent.click(panel.getByTestId(`ward-officer-identity-check-${job.id}`));
    expect(panel.getByTestId(`ward-officer-identity-done-${job.id}`)).toBeInTheDocument();
  });

  it("leads with the next job on a computer, in red once it is past its ward ETA", () => {
    show({}, NOW_ANCHOR - 95);
    const act = screen.getByTestId("ward-officer-act");
    expect(act).toHaveTextContent(/Next job: .+ · .+ past ward ETA/u);
    fireEvent.click(screen.getByTestId("ward-officer-hero-open-next"));
    expect(screen.getByTestId("ward-officer-detail")).toBeInTheDocument();
  });

  it("calls a passed booking estimate that, never a ward ETA (P068)", () => {
    show({ estimatedAt: NOW_ANCHOR - 95 });
    expect(screen.getByTestId("ward-officer-act")).toHaveTextContent(/ · .+ past booking estimate/u);
  });
});

describe("the form named at collection (FE-70)", () => {
  it("shows the form on the record when none was named at booking", () => {
    const transport = { ...job.transport!, formRequired: undefined };
    const form = { ...job, transport, legalForm: { code: "1A" } as typeof job.legalForm, closure: undefined };
    expect(formRequiredLabel(form)).toMatch(/1A.*\(recorded\)$/u);
    expect(formRequiredLabel({ ...form, legalForm: undefined })).toBe("No form recorded");
  });
});
