import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { LegalFormsScreen } from "@/components/ward-management/legal-forms/legal-forms-screen";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// Friction S9 (30 Nov 2026): no open movement carries a form. Synthetic seed; the form groups are emptied here.
vi.mock("@/components/ward-management/legal-forms/legal-forms-derivations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ward-management/legal-forms/legal-forms-derivations")>()),
  legalFormGroupRows: () => [],
}));

afterEach(cleanup);

describe("Legal forms with no form on any open movement", () => {
  it("shows the designed empty state, with what the page will list, instead of a bare line", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <LegalFormsScreen />
      </WardFlowProvider>,
    );
    const title = screen.getAllByText("No open movement carries a legal form")[0]!;
    expect(title).toBeInTheDocument();
    expect(
      screen.getAllByText("Forms recorded on an open movement are listed here with their end times.")[0],
    ).toBeInTheDocument();
    expect(screen.queryByText("No open movement carries a legal form.")).toBeNull();
  });
});
