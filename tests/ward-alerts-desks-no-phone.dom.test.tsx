// @vitest-environment jsdom
/**
 * D-339 item 1 (RP7): the coordinator's Alerts line naming desks with no phone listening.
 * Synthetic data only.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AlertsDesksNoPhone,
  desksWithoutPhone,
  desksWithoutPhoneWords,
} from "../src/components/ward-management/alerts/alerts-desks-no-phone";
import { pushDesks } from "../src/components/ward-management/ward-shared-push-api";
import { PhonePushAccessContext, type PhonePushApi } from "../src/components/ward-management/shell/ward-phone-push";

const UNITS = [
  { id: "u-ward-5", name: "Ward 5" },
  { id: "u-ward-7", name: "Ward 7" },
];
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useWardFlowSelect: () => ({ units: UNITS }),
}));
afterEach(cleanup);

const ward5 = { role: "ward", scope: { kind: "ward", unitIds: ["u-ward-5"] } };
const ed = { role: "ed", scope: { kind: "ed", edId: "rph-ed" } };

function connected(pushDesks: PhonePushApi["pushDesks"]): ({ children }: { children: ReactNode }) => ReactNode {
  const api = { pushDesks } as unknown as PhonePushApi;
  return function Wrapper({ children }) {
    return (
      <PhonePushAccessContext.Provider value={{ kind: "connected", api }}>{children}</PhonePushAccessContext.Provider>
    );
  };
}

describe("desksWithoutPhone", () => {
  it("names only desks with no phone, as the app names them, in a stable order", () => {
    const names = desksWithoutPhone(
      [
        { ...ed, listening: false },
        { ...ward5, listening: false },
        { role: "ward", scope: { kind: "ward", unitIds: ["u-ward-7"] }, listening: true },
      ],
      UNITS,
    );
    expect(names).toEqual(["RPH ED desk", "Ward 5 desk"]);
    expect(desksWithoutPhoneWords(names)).toBe("No phone alerts: RPH ED desk, Ward 5 desk.");
  });

  it("says nothing when every desk is listening, or a desk cannot be named", () => {
    expect(desksWithoutPhone([{ ...ward5, listening: true }], UNITS)).toEqual([]);
    expect(
      desksWithoutPhone([{ role: "ward", scope: { kind: "ward", unitIds: ["unknown"] }, listening: false }], UNITS),
    ).toEqual([]);
    expect(desksWithoutPhoneWords([])).toBeNull();
  });
});

describe("AlertsDesksNoPhone", () => {
  it("shows one line naming the desks with no phone", async () => {
    const Wrapper = connected(async () => [
      { ...ward5, listening: false },
      { ...ed, listening: true },
    ]);
    render(<AlertsDesksNoPhone enabled />, { wrapper: Wrapper });
    expect(await screen.findByTestId("alerts-desks-no-phone")).toHaveTextContent("No phone alerts: Ward 5 desk.");
  });

  it("shows nothing when every desk has a phone, when the read fails, or off the coordinator's desk", async () => {
    const read = vi.fn(async () => [{ ...ward5, listening: true }]);
    const all = render(<AlertsDesksNoPhone enabled />, { wrapper: connected(read) });
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(all.queryByTestId("alerts-desks-no-phone")).toBeNull();
    all.unmount();

    const failing = vi.fn(async () => {
      throw new Error("unavailable");
    });
    const failed = render(<AlertsDesksNoPhone enabled />, { wrapper: connected(failing) });
    await waitFor(() => expect(failing).toHaveBeenCalled());
    expect(failed.queryByTestId("alerts-desks-no-phone")).toBeNull();
    failed.unmount();

    const other = vi.fn(async () => [{ ...ward5, listening: false }]);
    const notCoordinator = render(<AlertsDesksNoPhone enabled={false} />, { wrapper: connected(other) });
    expect(notCoordinator.queryByTestId("alerts-desks-no-phone")).toBeNull();
    expect(other).not.toHaveBeenCalled();
  });

  it("shows nothing on the local demo, which has no server to ask", () => {
    render(<AlertsDesksNoPhone enabled />);
    expect(screen.queryByTestId("alerts-desks-no-phone")).toBeNull();
  });
});

describe("pushDesks (the client's read of the server answer)", () => {
  const ask = (response: Response, value: unknown) => async () => ({ response, value });
  it("keeps only a role, a place and a yes or no for each desk", async () => {
    const desks = await pushDesks(
      ask(new Response(null, { status: 200 }), {
        desks: [
          {
            role: "ward",
            scope: { kind: "ward", unitIds: ["u-ward-5"] },
            listening: false,
            endpoint: "https://x.test",
          },
          { role: 5, listening: true },
          { role: "ed", scope: {}, listening: "yes" },
        ],
      }),
    );
    expect(desks).toEqual([{ role: "ward", scope: { kind: "ward", unitIds: ["u-ward-5"] }, listening: false }]);
  });
  it("refuses a failed or malformed answer", async () => {
    await expect(pushDesks(ask(new Response(null, { status: 403 }), {}))).rejects.toThrow();
    await expect(pushDesks(ask(new Response(null, { status: 200 }), { desks: "no" }))).rejects.toThrow();
  });
});
