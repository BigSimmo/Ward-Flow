// Audit 62 (D-219, D-254): the triage queue's Received time reads am/pm on screen.
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { useTriagePeople } from "@/components/ward-management/triage/use-triage-people";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("triage queue: received time", () => {
  it("uses the am/pm clock", () => {
    const { result } = renderHook(() => useTriagePeople(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <WardFlowProvider initialNow={NOW_ANCHOR}>{children}</WardFlowProvider>
      ),
    });
    expect(result.current.awaiting.length).toBeGreaterThan(0);
    for (const person of result.current.awaiting) expect(person.referral.received).toMatch(/\d{1,2}:\d{2}.(am|pm)$/);
  });
});
