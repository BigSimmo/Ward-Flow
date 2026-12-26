import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render as plainRender, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { officerAlertAction } from "@/components/ward-management/alerts/alerts-model";
import { OfficerDeliveredRow } from "@/components/ward-management/officer/officer-history-row";
import { OfficerScreen } from "@/components/ward-management/officer/officer-screen";
import { buildOnCallDirectory, groupRows, isAnswering } from "@/components/ward-management/on-call/on-call-directory";
import { ownLineIds, ownLineService } from "@/components/ward-management/on-call/on-call-own-lines";
import { deskCapacityRows } from "@/components/ward-management/shell/ward-rail-parts";
import { deriveServiceBedAlerts } from "@/components/ward-management/shell/ward-service-bed-alerts";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { TransportBookingAmend } from "@/components/ward-management/transport-booking-amend";
import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { WardDischargesMatrix } from "@/components/ward-management/ward/ward-discharges-matrix";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { renderWithToasts } from "./helpers/with-toasts";

/** Synthetic seed only: the 26 December audit's transport, on-call and tools fixes. */
const OFFICER: WardAccess = { role: "officer", scope: { kind: "jobs" } };
const places = wardPlaceLookup([]);
const COUNTRY_TEAM = COMMUNITY_TEAM_PAGES.find((team) => places.teamService?.(team.id) === "WACHS")!;
const countryDesk: WardAccess = { role: "community", scope: { kind: "team", teamName: COUNTRY_TEAM.name } };

function deskAs(access: WardAccess) {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("the transport officer's links open pages the desk may use", () => {
  it("opens the late job on the officer's own page from the alert row (REG-284)", () => {
    const item = {
      id: `${INBOX_CATEGORIES.transport_booking_estimate_passed.idPrefix}MV-1`,
      movementId: "MV-1",
    } as InboxItem;
    const action = officerAlertAction(item);
    expect(action.label).toBe("Open my jobs");
    expect(action.href).toBe("/bedchart/transport/officer?job=MV-1");
  });

  it("links an arrived job to its movement only for a desk that can open it (FE-42)", () => {
    const row = (
      <OfficerDeliveredRow movementId="MV-1" time="10:00" name="Test" umrn={undefined} destination="W" provider="P" />
    );
    plainRender(row);
    expect(screen.getByTestId("ward-officer-history-MV-1")).toBeInTheDocument();
    cleanup();
    deskAs(OFFICER);
    plainRender(row);
    expect(screen.queryByTestId("ward-officer-history-MV-1")).toBeNull();
    expect(screen.getByText("Test")).toBeInTheDocument();
  });
});

describe("the officer's page says only what it knows", () => {
  const renderOfficer = () =>
    plainRender(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <OfficerScreen />
      </WardFlowProvider>,
    );

  it("says that no job matches and every row stays (REG-70)", () => {
    renderOfficer();
    fireEvent.change(screen.getByLabelText("Highlight transport jobs"), { target: { value: "zzzz-no-such-job" } });
    expect(screen.getAllByText("No job matches, all rows stay").length).toBeGreaterThan(0);
    expect(screen.queryByText("0 highlighted")).toBeNull();
  });

  it("never gives the all-clear on a signed-in desk that was not sent the count (REG-285)", () => {
    deskAs(OFFICER);
    vi.stubEnv("NEXT_PUBLIC_WARD_SHARED_ENABLED", "true");
    renderOfficer();
    expect(screen.queryByText("Every pulled bed has transport logged")).toBeNull();
  });
});

describe("Change booking says why a time was not taken (REG-69)", () => {
  it("puts the reason under the time box and brings the form into view", () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
    plainRender(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <TransportBookingAmend
          movementId="MV-1"
          job={{ id: "TJ-1", cadNumber: "55120", estimatedAt: NOW_ANCHOR + 60, provider: "St John WA" as never }}
          now={NOW_ANCHOR}
          role="coordinator"
          testId="amend"
        />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("amend-open"));
    expect(scrollIntoView).toHaveBeenCalled();
    fireEvent.change(screen.getByTestId("amend-eta"), { target: { value: "25:99" } });
    expect(within(screen.getByTestId("amend")).getByRole("alert")).toHaveTextContent(/^25:99 is not a clock time\./u);
    fireEvent.change(screen.getByTestId("amend-eta"), { target: { value: "14:40" } });
    expect(within(screen.getByTestId("amend")).queryByRole("alert")).toBeNull();
  });
});

describe("a community team's desk leads with its own service (REG-49, REG-269)", () => {
  const entries = buildOnCallDirectory();

  it("puts the lines answering now first, then the rest", () => {
    expect(ownLineService(countryDesk)).toBe("WACHS");
    expect(ownLineService(OFFICER)).toBeUndefined();
    const lateNight = 22 * 60 + 40;
    const night = ownLineIds(COUNTRY_TEAM.name, "wachs", entries, lateNight);
    const answering = night.map((id) =>
      isAnswering(
        entries.find((entry) => entry.id === id)!,
        lateNight,
      ),
    );
    expect(answering[0]).toBe(true);
    expect(answering).toEqual([...answering].sort((a, b) => Number(b) - Number(a)));
    expect(night).toContain("sw-rural");
    expect(night).not.toContain("nmhs-bfc");
  });

  it("lists its own service's rows before the others", () => {
    const rows = entries.filter((entry) => entry.section === "hospitals");
    expect(groupRows(entries, rows, "hospitals", "place", "WACHS")[0]!.service).toBe("WACHS");
    expect(groupRows(entries, rows, "hospitals", "place")[0]!.service).not.toBe("WACHS");
  });

  it("adds its own health service to Beds nearly full", () => {
    const state = seedWardFlowState();
    const alerts = deriveServiceBedAlerts(state.units, state.bedReleases);
    const rows = deskCapacityRows(countryDesk, state.units, state.admissions, state.bedReleases, alerts);
    expect(rows.map((row) => row.name)).toEqual(["Metro", "WACHS"]);
  });
});

describe("Confirm ready says it was recorded and offers Undo (FE-47)", () => {
  it("shows the message, and Undo sends the sign-off back", () => {
    const undo = vi.fn();
    const release = { id: "BR-1", state: "expected", expectedAt: NOW_ANCHOR + 30 } as BedRelease;
    renderWithToasts(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardDischargesMatrix
          unit={unitById("rph-adult-secure")!}
          releasesCountedToday={[release]}
          unitLeaveBeds={[]}
          blockedReleases={[]}
          now={NOW_ANCHOR}
          confirmBedRelease={(_id, report) => report?.(true, undo)}
          clearBedReleaseBlock={vi.fn()}
          endLeaveBed={vi.fn()}
        />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByTestId("ward-today-release-confirm-BR-1"));
    expect(screen.getByText(/^Discharge confirmed/u)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^Undo/u }));
    expect(undo).toHaveBeenCalledTimes(1);
  });
});
