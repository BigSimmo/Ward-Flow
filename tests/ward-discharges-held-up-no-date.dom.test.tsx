import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { DISCHARGE_BARRIERS } from "@/components/ward-management/ward-admissions";
import {
  heldStayExportRow,
  heldUpStaysWithoutRelease,
} from "@/components/ward-management/discharges/discharge-board-model";
import { DischargeBoard } from "@/components/ward-management/discharges/discharge-board";
import { dischargeReleaseExportLines } from "@/components/ward-management/discharges/discharge-export";
import { blockedDischargesByReason } from "@/components/ward-management/statistics/statistics-derivations";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  admissionBelongsToTeam,
  COMMUNITY_TEAM_PAGES,
} from "@/components/ward-management/community/community-derivations";
import { selectDischargeRecords } from "@/components/ward-management/ward-discharge-records";
import { dischargePageHeldUpStays } from "./helpers/ward-discharge-page-grouping";
import { giveOnBehalfReason } from "./helpers/ward-on-behalf-reason";

/**
 * N-07: Discharges lists and counts everyone held up, dated or not, for any recorded reason (PJ-11,
 * D-764). Statistics counts recorded blockers alone (D-191). Synthetic data only.
 */
const LONG_STAY = DISCHARGE_BARRIERS[0]!;
const seed = seedWardFlowState();
const heldUpStays = dischargePageHeldUpStays(seed.admissions);
const heldUp = heldUpStays.length;
const undated = heldUpStays.filter((stay) => stay.expectedDischargeAt === null);

function renderBoard() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <DischargeBoard />
    </WardFlowProvider>,
  );
  const more = screen.queryByTestId("ward-discharge-more-blocked")?.querySelector("button");
  if (more?.getAttribute("aria-expanded") === "false") fireEvent.click(more);
}

describe("held-up people with no expected discharge date (N-07)", () => {
  it("lists them with No date and counts each once, never fewer than Statistics", () => {
    expect(undated.length, "the seed has no undated held-up stay, so nothing is checked").toBeGreaterThan(0);
    expect(heldUp).toBeGreaterThanOrEqual(blockedDischargesByReason(seed.admissions).totalCount);
    renderBoard();
    const group = screen.getByTestId("ward-discharge-group-blocked");
    const rows = within(group).getAllByTestId("ward-discharge-held-stay-row");
    expect(rows).toHaveLength(undated.length);
    for (const row of rows) expect(row).toHaveTextContent("No date");
    expect(group.querySelectorAll("tr[data-release-id]").length + rows.length).toBe(heldUp);
    expect(within(group).getByRole("heading", { level: 3 })).toHaveTextContent(`Held up · any date ${heldUp}`);
    expect(screen.getByTestId("ward-discharge-kpi-blocked")).toHaveTextContent(`Held up ${heldUp}`);
    expect(screen.getByTestId("ward-discharge-network")).toHaveTextContent(`${heldUp} people`);
  });

  it("opens that person's own record from the row, with no release action", () => {
    renderBoard();
    const row = screen.getAllByTestId("ward-discharge-held-stay-row")[0]!;
    const name = within(row).getAllByRole("button")[0]!.textContent!;
    expect(
      within(row)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([name, "Chase blocker"]);
    fireEvent.click(within(row).getByRole("button", { name: "Chase blocker" }));
    expect(row).toHaveAttribute("data-selected", "true");
    giveOnBehalfReason();
    expect(screen.getByTestId("ward-discharge-detail")).toHaveAccessibleName(name);
    // FE-06: the press records the chase, and the record says when.
    expect(screen.getByTestId("ward-discharge-detail")).toHaveTextContent(/[Cc]hased \d/);
    expect(
      within(screen.getByTestId("ward-discharge-detail")).queryByRole("button", {
        name: /Record discharge|Confirm date|Clear hold-up/,
      }),
    ).toBeNull();
  });

  it("adds nothing to a community team's records", () => {
    const placed = seed.admissions.flatMap((stay) => {
      const team = COMMUNITY_TEAM_PAGES.find((each) => admissionBelongsToTeam(stay, each, seed.referrals));
      return team && stay.state !== "departed" ? [{ stay, team }] : [];
    })[0];
    if (!placed) throw new Error("the seed has no current stay referred to a community team");
    const stay = {
      ...placed.stay,
      blockReason: "Awaiting pharmacy" as const,
      expectedDischargeAt: null,
      dischargeConfirmedAt: null,
      leftAt: null,
    };
    const state = { ...seed, admissions: [stay] };
    const community = selectDischargeRecords(state, { role: "community", actingTeamId: placed.team.id });
    const coordinator = selectDischargeRecords(state, { role: "coordinator" });
    expect(community).toEqual({ status: "allowed", value: [] });
    expect(coordinator.status === "allowed" ? coordinator.value : []).toHaveLength(1);
  });

  it("leaves out a stay already listed by its held-up release, and one that has left", () => {
    const record = (admissionId: string, admissionState: string, blockReason: string | null) =>
      ({ admissionId, admissionState, blockReason }) as unknown as DischargeRecord;
    const releases = [
      { admissionId: "a", state: "expected", blocker: "Awaiting transport" },
      { admissionId: "g", state: "expected", blocker: null },
    ] as unknown as BedRelease[];
    const found = heldUpStaysWithoutRelease(
      [
        record("a", "occupied", "Awaiting transport"),
        record("b", "occupied", "Awaiting pharmacy"),
        record("c", "departed", "Awaiting pharmacy"),
        record("d", "occupied", null),
        // PJ-11 (D-764): a long-stay or ready-delay reason alone lists a stay, once.
        { ...record("e", "occupied", null), dischargeBarrier: LONG_STAY },
        { ...record("f", "occupied", null), delayedDischargeReason: "Typed words nobody listed" as never },
        { ...record("g", "occupied", null), dischargeBarrier: LONG_STAY },
      ],
      releases,
    );
    expect(found.map((stay) => stay.admissionId)).toEqual(["b", "e", "f"]);
    expect(found.map((stay) => heldStayExportRow(stay).holdUps)).toEqual([
      ["Awaiting pharmacy"],
      [LONG_STAY],
      ["Other hold-up"],
    ]);
  });

  it("exports the row with No date", () => {
    const [, line] = dischargeReleaseExportLines(
      [{ id: "x", admissionId: "x", unitId: "u", expectedAt: null, blocker: "Awaiting pharmacy", waitingOn: null }],
      { umrnOf: () => "T-1", wardName: () => "Test Ward", statusOf: () => "Held up", at: () => "never" },
    );
    expect(line).toEqual(["x", "T-1", "Test Ward", "Held up", "No date", "Awaiting pharmacy", ""]);
  });
});
