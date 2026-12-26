// Desk views (Josh, 31 Oct 2026): the one Referrals board, as the nurse in charge sees it (role
// "ward"). It names the ward, drops the network lenses (pills, Next overdue, meeting list, runway,
// statewide beds) and keeps the ward's own Accept and Decline. Synthetic seed data only.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const desk = vi.hoisted(() => ({ role: "coordinator" as "coordinator" | "ward", unitId: "" }));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () => ({
    role: desk.role,
    scope: desk.role === "ward" ? { kind: "ward", unitIds: [desk.unitId] } : { kind: "statewide" },
  }),
}));

// The ward's lines here are whole local records, not a shared sender summary.
vi.mock("@/components/ward-management/ward-sender-presentation", () => ({
  useSenderPresentation: () => ({ required: false, referralFor: () => undefined }),
}));

import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { Referral } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";

const SEED = seedWardFlowState();
const WARD = SEED.units[0]!;
// A queued referral with its ward arm addressed to this ward, as the scoped ward desk receives it:
// only its own ward lines (scoping drops the rest). A16-14 (D-175 item 1) took the worked example
// RF-RD06 out of the default seed, and the first queued ward referral left (RF-011) also asks an ED.
const queuedSource = referralQueueOrder(SEED.referrals).find((referral) =>
  referral.destinations.every((arm) => arm.destination.kind === "psychiatric_ward"),
)!;
const TO_WARD: Referral = {
  ...queuedSource,
  destinations: queuedSource.destinations.map((arm) =>
    arm.destination.kind === "psychiatric_ward"
      ? { ...arm, destination: { ...arm.destination, unitId: WARD.id } }
      : arm,
  ),
};

beforeEach(() => {
  const split = (query: string) => ({
    matches: query === "(min-width: 64rem)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: split });
});
afterEach(() => {
  cleanup();
  desk.role = "coordinator";
  desk.unitId = "";
});

function Board({ referrals }: { referrals?: Referral[] }) {
  const value = useWardFlow();
  if (!referrals) return <ReferralBoard />;
  return (
    <WardFlowOverride value={{ ...value, referrals, movements: [] }}>
      <ReferralBoard />
    </WardFlowOverride>
  );
}

function renderBoardAs(role: "coordinator" | "ward", referrals?: Referral[]) {
  desk.role = role;
  desk.unitId = WARD.id;
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Board referrals={referrals} />
    </WardFlowProvider>,
  );
}

const hero = () => screen.getByTestId("ward-referral-kpis");

describe("Referrals as the nurse in charge", () => {
  it("leaves the coordinator's board as it is", () => {
    renderBoardAs("coordinator");
    expect(within(hero()).getByText(/\d+ to decide/)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Highlight referrals" })).toBeInTheDocument();
    // Item 82: no Bed meeting chip on Referrals; item 79: a short list shows no highlight chips.
    expect(within(hero()).queryByTestId("ward-referral-meeting")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-board-own-ward-empty")).not.toBeInTheDocument();
  });

  it("names the ward's own requests and drops the network lenses", async () => {
    renderBoardAs("ward", [TO_WARD]);
    expect(within(hero()).getByText(`1 for ${WARD.name} to answer`)).toBeInTheDocument();
    expect(screen.queryByTestId(/^ward-referral-highlight-/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Open next/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Bed meeting/ })).not.toBeInTheDocument();
    // The ward keeps its decision pane, which is not a read-only desk.
    const rows = screen.getAllByTestId(/^ward-referral-board-select-(?!decided)/);
    fireEvent.click(rows[0]!);
    const detail = screen.getByTestId("ward-referral-detail");
    expect(within(detail).queryByTestId("ward-referral-read-only-foot")).not.toBeInTheDocument();
    // Its own Accept and Decline: the decision's Decline, or the bottom bar's way back to it.
    expect(
      await within(detail).findByTestId(/^ward-referral-match-decline-(open|reason-)|^ward-referral-foot-decide$/),
    ).toBeInTheDocument();
  });

  it("says an empty ward queue in one line and gives the queue the width", () => {
    renderBoardAs("ward", []);
    expect(within(hero()).getByText(`Nothing for ${WARD.name} to answer`)).toBeInTheDocument();
    expect(within(hero()).queryByText(/^(Oldest|Longest referral wait)/)).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-referral-board-own-ward-empty")).toHaveTextContent(
      `No referral or bed offer for ${WARD.name}.`,
    );
    expect(screen.queryByTestId("ward-referral-detail")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-board-order-note")).not.toBeInTheDocument();
  });

  it("counts one set: the title, the Queue tab and the rows, with the ward's offers in it", () => {
    // D-285 (Josh, 29 Nov 2026): a bed offered straight to the ward is a row in its Queue tab, so the
    // tab counts it as the title and the rail do. No key hint row sits under the desk's list.
    renderBoardAs("ward", [TO_WARD]);
    // Item 79: the count is in the title and the rail badge; the tab no longer repeats it.
    expect(screen.getByRole("tab", { name: /^Queue$/ })).toBeInTheDocument();
    expect(within(hero()).getByText(`1 for ${WARD.name} to answer`)).toBeInTheDocument();
    expect(within(hero()).queryByText(/^Referrals · /)).not.toBeInTheDocument();
    expect(document.querySelector("[data-kbd-hint]")).toBeNull();
  });

  it("PJ-21: lists a request the ward sent under You asked, and never counts it as its own to answer", () => {
    const other = SEED.units.find((unit) => unit.id !== WARD.id)!;
    const sent: Referral = {
      ...TO_WARD,
      id: "RF-PJ21",
      source: "psychiatric_ward",
      originUnitId: WARD.id,
      destinations: TO_WARD.destinations.map((arm) =>
        arm.destination.kind === "psychiatric_ward"
          ? { ...arm, destination: { ...arm.destination, unitId: other.id } }
          : arm,
      ),
    };
    renderBoardAs("ward", [sent, TO_WARD]);
    expect(within(hero()).getByText(`1 for ${WARD.name} to answer`)).toBeInTheDocument();
    const asked = screen.getByTestId("ward-referral-board-asked");
    expect(within(asked).getByRole("heading", { name: /You asked 1/ })).toBeInTheDocument();
    expect(within(asked).getByTestId(`ward-referral-board-row-${sent.id}`)).toBeInTheDocument();
    expect(within(asked).queryByText("Decide")).not.toBeInTheDocument();
    const toAnswer = screen.getByTestId("ward-referral-board-queued");
    expect(within(toAnswer).getByRole("heading", { name: /To answer 1/ })).toBeInTheDocument();
    expect(within(toAnswer).queryByTestId(`ward-referral-board-row-${sent.id}`)).not.toBeInTheDocument();
    cleanup();

    renderBoardAs("ward", [sent]);
    expect(within(hero()).getByText(`Nothing for ${WARD.name} to answer`)).toBeInTheDocument();
    expect(within(hero()).queryByText("Decision overdue")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-referral-board-asked")).toBeInTheDocument();
  });
});
