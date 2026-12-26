// B3 P170 (27 Oct 2026): an activity row that names a patient links to that patient's record.
// Q99 (Josh, 1 Nov 2026): the bar's Activity button opens Home's Activity panel, which keeps the
// gate: a row is a link only where the desk may go.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/ward/rph-adult-secure",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("@/components/ward-management/ward-flow-provider", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ward-management/ward-flow-provider")>();
  return {
    ...actual,
    useWardFlow: () => mockContext,
    useWardFlowSelect: () => mockContext,
    useOptionalWardFlowSelect: () => mockContext,
    useUnscopedWardFlow: () => mockContext,
    useDueSoonThresholds: () => dueSoonThresholdsOf(mockContext?.configuration),
    useWardNetwork: () => activeWardNetwork(),
    useWardFlowClock: () => mockContext.now,
  };
});

// The panel's feed, pinned for the test that needs known rows; otherwise the real derivation.
let pinnedChanges: WardActivityContent["changes"] | undefined;
vi.mock("@/components/ward-management/shell/ward-command-activity", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ward-management/shell/ward-command-activity")>();
  return {
    ...actual,
    deriveCommandActivity: (...args: Parameters<typeof actual.deriveCommandActivity>) => {
      const derived = actual.deriveCommandActivity(...args);
      return pinnedChanges ? { ...derived, content: { ...derived.content, changes: pinnedChanges } } : derived;
    },
  };
});

import { NextBar as WardBar } from "@/components/ward-management/shell-next/next-bar";
import { deriveCommandActivity } from "@/components/ward-management/shell/ward-command-activity";
import type { WardActivityContent } from "@/components/ward-management/shell/ward-shell-types";
import { patientChronologyHref } from "@/components/ward-management/reports/report-routes";
import { dueSoonThresholdsOf, DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { activeWardNetwork, NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

const seeded = seedWardFlowState();
const mockContext = {
  ...seeded,
  notices: [],
  now: NOW_ANCHOR,
  dayZero: new Date(0),
  dispatch: vi.fn(),
  focusMovementId: undefined,
  setFocusMovementId: vi.fn(),
};

describe("activity rows link to the record (P170)", () => {
  it("gives a referral row the patient's record link", () => {
    const result = deriveCommandActivity({
      ...seeded,
      now: NOW_ANCHOR,
      sites: wardSites,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    });
    const row = result.content.changes.find((change) => change.id.startsWith("referral-raised:"));
    expect(row).toBeDefined();
    const referral = seeded.referrals.find((item) => row!.id === `referral-raised:${item.id}`)!;
    const patientId = resolveSubjectPatient(referral, seeded).patient?.id;
    expect(patientId).toBeDefined();
    expect(row!.href).toBe(patientChronologyHref(patientId!));
  });

  it("renders a linked row as a link and an unlinked row as plain text", async () => {
    pinnedChanges = [
      {
        id: "a",
        time: "09:00",
        text: "A referral was triaged.",
        category: "referral",
        href: patientChronologyHref("PT-1"),
      },
      { id: "b", time: "09:01", text: "Capacity refresh requested.", category: "other" },
    ];
    try {
      if (typeof window.requestAnimationFrame !== "function") {
        window.requestAnimationFrame = ((cb: FrameRequestCallback) =>
          setTimeout(() => cb(Date.now()), 0) as unknown as number) as typeof window.requestAnimationFrame;
      }
      const user = userEvent.setup();
      render(<WardBar />);
      await user.click(screen.getByTestId("ward-bar-activity-trigger"));
      const sheet = await screen.findByTestId("ward-bar-activity-sheet");
      await user.click(within(sheet).getByRole("tab", { name: /^Recent/u }));
      expect(within(sheet).getByRole("link", { name: "A referral was triaged." })).toHaveAttribute(
        "href",
        patientChronologyHref("PT-1"),
      );
      expect(within(sheet).queryByRole("link", { name: "Capacity refresh requested." })).toBeNull();
      expect(within(sheet).getByText("Capacity refresh requested.")).toBeInTheDocument();
    } finally {
      pinnedChanges = undefined;
    }
  });
});
