import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useLayoutEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * FE-20 (Josh, 31 Dec 2026): with no outage recorded, the job panel offers an optional "Actual set-off
 * time". Blank records now; a typed time is recorded as typed. WF-005 is the seed's "Accepted" job.
 */
afterEach(cleanup);

const probeRef: { current: ReturnType<typeof useWardFlow> | null } = { current: null };
function Probe() {
  const flow = useWardFlow();
  useLayoutEffect(() => {
    probeRef.current = flow;
  });
  return null;
}

function openJob() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <OfficerScreen />
      <Probe />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByTestId("ward-officer-select-WF-005"));
  return screen.getByTestId("ward-officer-detail");
}

const transport = () => probeRef.current!.movements.find((movement) => movement.id === "WF-005")!.transport!;
const box = () => screen.getByTestId("ward-officer-set-off-at");
const press = (panel: HTMLElement) => fireEvent.click(within(panel).getByTestId("ward-officer-enroute-WF-005"));

describe("FE-20: the actual set-off time", () => {
  it("records now when the box is left blank", () => {
    const panel = openJob();
    expect(within(panel).getByText("Actual set-off time")).toBeInTheDocument();
    press(panel);
    expect(transport().enRouteAt).toBe(NOW_ANCHOR);
  });

  it("records a typed time as typed", () => {
    const panel = openJob();
    const typed = transport().acceptedAt!;
    expect(typed).toBeLessThan(NOW_ANCHOR);
    fireEvent.change(box(), { target: { value: formatInstant(typed) } });
    press(panel);
    expect(transport().enRouteAt).toBe(typed);
  });

  it("does not record a time before the crew accepted, or one not reached yet today", () => {
    const panel = openJob();
    for (const typed of [transport().acceptedAt! - 1, NOW_ANCHOR + 1]) {
      fireEvent.change(box(), { target: { value: formatInstant(typed) } });
      press(panel);
      expect(transport().enRouteAt).toBeUndefined();
    }
    expect(within(panel).getAllByText(/cannot be before the crew accepted/).length).toBeGreaterThan(0);
  });

  it("leaves the list row's quick action recording now", () => {
    openJob();
    fireEvent.change(box(), { target: { value: formatInstant(transport().acceptedAt!) } });
    const row = screen.getByTestId("ward-officer-job-WF-005");
    fireEvent.click(within(row).getByRole("button", { name: /^On the way to collect, / }));
    expect(transport().enRouteAt).toBe(NOW_ANCHOR);
  });
});
