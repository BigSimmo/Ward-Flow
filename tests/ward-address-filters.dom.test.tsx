import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { filterPartOf } from "@/components/ward-management/shell/ward-saved-views";
import {
  useAddressChips,
  useAddressFilter,
  useAddressPick,
  useAddressTab,
} from "@/components/ward-management/ward-url-state";

/** Card 30 (R2-25-02, R2-25-03): tabs stay on Back and reload; filters by one rule, as fixed ids. */
const CHIPS = ["a", "b", "c"] as const;
function Screen() {
  const [tab, setTab] = useAddressTab("pane", ["queue", "history"], "queue");
  const [show, setShow] = useAddressFilter("show", ["all", "late"], "all");
  const [mark, setMark] = useAddressPick("mark", ["over"]);
  const [chips, setChips] = useAddressChips("chips", CHIPS);
  return (
    <>
      <p data-testid="state">{[tab, show, mark ?? "-", [...chips].join("+") || "-"].join(" ")}</p>
      <button onClick={() => setTab("history")}>tab</button>
      <button onClick={() => setShow((now) => (now === "late" ? "all" : "late"))}>show</button>
      <button onClick={() => setMark((now) => (now === "over" ? null : "over"))}>mark</button>
      <button onClick={() => setChips((now) => new Set([...now, "c", "a"]))}>chips</button>
    </>
  );
}
const state = () => screen.getByTestId("state").textContent;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => window.history.replaceState(null, "", "/bedchart/referrals"));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("tabs and filters in the address", () => {
  it("are still on after the page is opened again (reload)", () => {
    const first = render(<Screen />);
    ["tab", "show", "mark", "chips"].forEach(press);
    expect(state()).toBe("history late over a+c");
    first.unmount();
    render(<Screen />);
    expect(state()).toBe("history late over a+c");
  });

  it("come back with Back", async () => {
    render(<Screen />);
    ["tab", "show"].forEach(press);
    await act(async () => window.history.pushState(null, "", "/bedchart/referrals"));
    expect(state()).toBe("queue all - -");
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(state()).toBe("history late - -");
  });

  it("leave the address plain when cleared, and read only their own fixed ids", () => {
    render(<Screen />);
    ["show", "mark", "show", "mark"].forEach(press);
    expect(window.location.search).toBe("");
    act(() => window.history.replaceState(null, "", "?show=Jane&mark=Smith&chips=zz&pane=x"));
    expect(state()).toBe("queue all - -");
  });

  it("the shift's last view keeps filters, never a tab kept for Back only", () => {
    expect(filterPartOf("pane=history&mark=over&show=late&sub=forms")).toBe("mark=over&show=late");
  });
});
