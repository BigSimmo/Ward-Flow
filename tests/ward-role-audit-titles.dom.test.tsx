import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// Role audit 14 Dec 2026 (D-445): a screen's title names the signed-in desk's own scope.
function renderAs(access: WardAccess, screenNode: ReactNode) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>{screenNode}</WardAccessScope>
    </WardFlowProvider>,
  );
}

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("screen titles use the desk's own scope", () => {
  it("a nurse in charge of several wards at one site reads that site, not statewide", () => {
    renderAs(
      { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure", "rph-adult-open"] } },
      <DischargeBoard />,
    );
    expect(screen.queryByText("Discharges · statewide")).toBeNull();
    expect(screen.getByText("Discharges · Royal Perth Hospital")).toBeInTheDocument();
  });
});
