import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { alertKindOf } from "@/components/ward-management/alerts/alerts-model";
import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { CoordinatorScreen } from "@/components/ward-management/coordinator/coordinator-screen";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { buildActionInbox, isOpen } from "@/components/ward-management/ward-derivations";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** The two release doors that were missing: the ward's, from the alert's side panel, and Home's held bed row. */
const seed = seedWardFlowState();

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("R2-12-05: the ward releases its own pulled bed from the alert's side panel", () => {
  it("opens the same release sheet as the row's button", async () => {
    const hold = buildActionInbox(seed.movements.filter(isOpen), NOW_ANCHOR, seed.units).find(
      (item) => alertKindOf(item.id) === "hold",
    )!;
    const unitId = seed.movements.find((movement) => movement.id === hold.movementId)!.acceptedUnitId!;
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [unitId] } });
    });
    const { container } = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AlertsScreen />
      </WardFlowProvider>,
    );
    const row = container.querySelector<HTMLElement>(`[data-alert-id="${hold.id}"]`)!;
    fireEvent.click(within(row).getByTestId("ward-alerts-open"));
    fireEvent.click(await screen.findByTestId("alerts-release-pulled-bed"));
    expect(await screen.findByTestId("alerts-release-sheet")).toBeInTheDocument();
  });
});

describe("SA-28, R2-46-08: Home lists a bed held for someone in a bed elsewhere (D-210 item 8)", () => {
  /** RF-002's bed held through the reducer, and the same person in a bed on another ward. */
  function heldElsewhere(): Pick<WardFlowState, "referrals" | "admissions"> {
    const referral = seed.referrals.find((candidate) => candidate.id === "RF-002")!;
    const arm = referral.destinations.find((candidate) => candidate.state === "accepted")!;
    const unitId = arm.acceptedUnitId ?? (arm.destination as { unitId: string }).unitId;
    const unit = seed.units.find((candidate) => candidate.id === unitId)!;
    const stay = seed.admissions.find((candidate) => candidate.state === "occupied" && candidate.unitId !== unitId)!;
    for (let bedNumber = 1; bedNumber <= unit.beds; bedNumber += 1) {
      const held = wardFlowReducer(seed, {
        type: "HOLD_REFERRAL_BED",
        role: "coordinator",
        now: NOW_ANCHOR,
        referralId: referral.id,
        unitId,
        actingUnitId: unitId,
        bedNumber,
      });
      if (held.rejections.length !== seed.rejections.length) continue;
      const elsewhere = {
        ...stay,
        id: "AD-SYNTHETIC",
        patientId: referral.patientId!,
        referralId: null,
        movementId: null,
        arrivedAt: NOW_ANCHOR,
      };
      return { referrals: held.referrals, admissions: [...held.admissions, elsewhere] };
    }
    throw new Error("no bed could be held");
  }

  function World({ change, children }: { change: Partial<WardFlowState>; children: ReactNode }) {
    return <WardFlowOverride value={{ ...useWardFlow(), ...change }}>{children}</WardFlowOverride>;
  }

  const renderHome = (change: Partial<WardFlowState>) =>
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <World change={change}>
          <CoordinatorScreen />
        </World>
      </WardFlowProvider>,
    );

  it("shows the row with its Release held bed link, and no group when there is none", () => {
    renderHome(heldElsewhere());
    const group = screen.getByRole("region", { name: "Held beds to check" });
    expect(
      group.querySelector(`[data-alert-id="${INBOX_CATEGORIES.bed_held_elsewhere.idPrefix}RF-002"]`),
    ).not.toBeNull();
    expect(within(group).getByRole("link", { name: /^Release held bed for / })).toHaveAttribute(
      "href",
      expect.stringContaining("/bedchart/referrals?"),
    );
    cleanup();
    renderHome({});
    expect(screen.queryByRole("region", { name: "Held beds to check" })).toBeNull();
  });
});
