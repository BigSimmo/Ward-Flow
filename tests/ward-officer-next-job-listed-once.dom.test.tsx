import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// 179: on a phone the Next job card is job 1, so the list below starts at job 2. Synthetic data only.
const device = vi.hoisted(() => ({ phone: true }));
vi.mock("@/components/wf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/wf")>()),
  useIsPhone: () => device.phone,
}));

afterEach(() => {
  cleanup();
  device.phone = true;
});

const rowCount = () => within(screen.getByTestId("ward-officer-joblist")).getAllByRole("row").length;

describe("officer: the next job is listed once", () => {
  it("on a phone the list leaves out the Next job person", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );
    const card = screen.getByLabelText("Next action");
    const name = within(card).getByText(/./u, { selector: "strong" }).textContent ?? "";
    const list = screen.getByTestId("ward-officer-joblist");
    expect(within(list).queryAllByText(name)).toHaveLength(0);
    expect(rowCount()).toBe(12);
  });

  it("on a larger screen the list still starts at job 1", () => {
    device.phone = false;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );
    expect(screen.queryByLabelText("Next action")).toBeNull();
    expect(rowCount()).toBe(13);
  });
});
