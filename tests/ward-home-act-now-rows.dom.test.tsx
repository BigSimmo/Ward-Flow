import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { QueueEntry } from "@/components/ward-management/alerts/alerts-queue";
import { AlertPhoneRow, AlertRow } from "@/components/ward-management/alerts/alerts-queue";
import { MyListCard } from "@/components/ward-management/coordinator/my-list-card";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

/** Home's and Alerts' Act now rows, built by hand. Synthetic people only. */
const handlers = { selectedId: undefined, onSelect: vi.fn(), onRelease: vi.fn(), onReturn: vi.fn() };

function entry(
  category: keyof typeof INBOX_CATEGORIES,
  title: string,
  n: number,
  over: Partial<QueueEntry> = {},
): QueueEntry {
  return {
    item: {
      id: `${INBOX_CATEGORIES[category].idPrefix}WF-T${n}`,
      kind: "act",
      tone: "danger",
      title,
      detail: "",
      owner: "Bed coordinator",
      movementId: `WF-T${n}`,
    },
    movement: undefined,
    subject: { displayName: `Synthetic, Person ${n}`, umrn: `UM00000${n}`, from: "Synthetic ED" },
    group: "act",
    owner: "Bed coordinator",
    mine: true,
    raised: NOW_ANCHOR - 30 - n,
    seen: undefined,
    ownedSince: undefined,
    snooze: undefined,
    action: { kind: "link", label: "Find a bed", href: "/bedchart" },
    highlighted: false,
    dimmed: false,
    ...over,
  } as unknown as QueueEntry;
}

function home(act: QueueEntry[], alsoOnRecord: QueueEntry[][] = [], phone = false) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <MyListCard
        pull={{ pulling: undefined, setPulling: vi.fn(), kept: [], undo: vi.fn() }}
        act={act}
        alsoOnRecord={alsoOnRecord}
        referrals={[]}
        units={[]}
        now={NOW_ANCHOR}
        phone={phone}
        handlers={handlers}
        selectedReferralId={undefined}
        onSelectReferral={vi.fn()}
        decideHref={() => "/bedchart/referrals"}
      />
    </WardFlowProvider>,
  );
}

describe("an alert with no recorded time says where it sits (R2-10-09)", () => {
  const noTime = entry("no_eligible_bed", "No eligible bed", 1, { raised: undefined });

  it.each([false, true])("on Home (phone: %s)", (phone) => {
    home([noTime], [], phone);
    expect(screen.getByText("No time recorded, listed last")).toBeInTheDocument();
  });

  it("on Alerts, desk and phone", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ul>
          <AlertRow entry={noTime} now={NOW_ANCHOR} handlers={handlers} />
          <AlertPhoneRow entry={noTime} now={NOW_ANCHOR} handlers={handlers} />
        </ul>
      </WardFlowProvider>,
    );
    expect(screen.getAllByText("No time recorded, listed last")).toHaveLength(2);
  });
});
