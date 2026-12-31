// A12-08 (Josh, 4 Dec 2026): Escape closes the Tools sheet when it opens straight onto a tool (no
// native select holds focus), and a tool page's own Escape goes back, then closes. Synthetic only.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmHost, Sheet } from "@/components/wf";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardToolsSheet } from "@/components/ward-management/tools/ward-tools-sheet";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(cleanup);

function Host({ tool }: { tool: "demo" | "log-delay" | "remind" }) {
  const [open, setOpen] = useState(true);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} title="Tools" testId="tools-host">
      <WardToolsSheet
        isPhone={false}
        twoPane
        roleLabel="Bed coordinator"
        onNavigate={() => setOpen(false)}
        onNewReferral={() => {}}
        openRequest={{ tool, seq: 1 }}
      />
    </Sheet>
  );
}

describe("Escape closes the Tools sheet", () => {
  it.each(["demo", "log-delay", "remind"] as const)(
    "opened on %s: focus is not on a select and Escape closes",
    async (tool) => {
      const user = userEvent.setup();
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Host tool={tool} />
        </WardFlowProvider>,
      );
      await screen.findByTestId("ward-tools-sheet-v3");
      await waitFor(() => expect(screen.getByTestId("tools-host").contains(document.activeElement)).toBe(true));
      expect(document.activeElement?.tagName).not.toBe("SELECT");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByTestId("tools-host")).toBeNull());
    },
  );

  it("after a second tool is opened, closing never asks about saving", async () => {
    const user = userEvent.setup();
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ConfirmHost />
        <Host tool="remind" />
      </WardFlowProvider>,
    );
    await user.click(await screen.findByTestId("ward-tools-toggle-figures"));
    const chip = await screen.findByRole("button", { name: "Statistics", pressed: true });
    await user.click(screen.getByTestId("ward-tools-toggle-remind"));
    await waitFor(() => expect(chip).toHaveAttribute("aria-pressed", "false"));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("tools-host")).toBeNull());
    expect(screen.queryByTestId("wf-confirm-dialog")).toBeNull();
  });
});
