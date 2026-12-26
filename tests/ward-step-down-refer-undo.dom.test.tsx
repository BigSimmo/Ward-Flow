import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/capacity",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { StepDownRowDetail, useStepDownRefer } from "@/components/ward-management/capacity/step-down-board";
import { StepDownRequestButton } from "@/components/ward-management/referrals/step-down-request";
import { homeCatchment } from "@/components/ward-management/referrals/referral-home-catchment";
import { NOT_RECORDED_LABEL } from "@/components/ward-management/ward-distance";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardIsLocal } from "@/components/ward-management/ward-local";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { deriveStepDownBoard, type StepDownBoardRow } from "@/components/ward-management/ward-step-down";
import { ToastProvider } from "@/components/wf";

/** REG-114 and REG-131 (Josh, 26 Dec 2026) on the Step down board and the step-down request. */
afterEach(cleanup);

const seed = seedWardFlowState();
const rows = deriveStepDownBoard({
  admissions: seed.admissions.map((stay) => (stay.state === "occupied" ? { ...stay, stepDownCandidate: true } : stay)),
  units: seed.units,
  movements: seed.movements,
  patients: seed.patients,
  referrals: seed.referrals,
  now: NOW_ANCHOR,
});
const homeOf = (row: StepDownBoardRow) =>
  homeCatchment(
    row.admission.homeRegion ?? undefined,
    seed.referrals.find((referral) => referral.id === row.admission.referralId),
    resolveSubjectPatient(row.admission, seed).patient,
  );
const isLocal = (row: StepDownBoardRow) => row.wards.map((ward) => wardIsLocal(ward.unit.siteCode, homeOf(row)));

function Board({ row }: { row: StepDownBoardRow }) {
  const kit = useStepDownRefer(NOW_ANCHOR);
  const { movements } = useWardFlow();
  const live = movements.find((movement) => movement.id === row.transferMovement?.id);
  return <StepDownRowDetail row={{ ...row, transferMovement: live }} kit={kit} />;
}

const show = (node: React.ReactNode) =>
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>{node}</WardFlowProvider>
    </ToastProvider>,
  );

describe("the Step down board", () => {
  it("offers Undo on Refer, and Undo takes the ward back off", async () => {
    const base = rows.find((row) => row.wards.length > 0)!;
    const ward = base.wards[0]!.unit;
    const transferMovement = seed.movements.find(
      (movement) =>
        movement.stage === "placement_requested" && !movement.closure && !movement.referredUnitIds.includes(ward.id),
    )!;
    show(
      <Board row={{ ...base, wards: [base.wards[0]!], transferMovement, swapCandidates: [], placementReview: [] }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refer" }));
    expect(await screen.findByRole("button", { name: "Referred" })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`Asked ${ward.name} for `))).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /^Undo/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Refer" })).toBeInTheDocument());
  });

  it("marks only the person's own wards Local, and the request does the same", () => {
    const row = rows.find((candidate) => isLocal(candidate).includes(true) && isLocal(candidate).includes(false))!;
    expect(row).toBeDefined();
    for (const [node, label] of [
      [<Board key="board" row={row} />, "Wards that fit with a Ready bed"],
      [<StepDownRequestButton key="request" row={row} />, "Step-down wards with a Ready bed"],
    ] as const) {
      const view = show(node);
      const items = within(view.container.querySelector<HTMLElement>(`[aria-label="${label}"]`)!).getAllByRole(
        "listitem",
        { hidden: true },
      );
      expect(items.map((item) => within(item).queryByText("Local") !== null)).toEqual(isLocal(row));
      // Nobody has checked a travel time yet, so it is said once.
      expect(view.getAllByText(NOT_RECORDED_LABEL)).toHaveLength(1);
      view.unmount();
    }
  });
});
