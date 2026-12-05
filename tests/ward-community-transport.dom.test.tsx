import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { communityScopedReferrals } from "@/components/ward-management/ward-referral-visibility";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmHost, WF_PHONE_QUERY } from "@/components/wf";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { CommunityScreen } from "@/components/ward-management/community/community-screen";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { TRANSPORT_PROVIDERS, type Referral } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";
import { GENERAL_OBSERVATION } from "../src/components/ward-management/ward-observation";

/**
 * Community transport booking and cancel on the admitted table — the control the engine already
 * permitted (`BOOK_TRANSPORT` / `CANCEL_TRANSPORT` with role `community` and `actingPlaceId`) but
 * the screen never offered.
 *
 * Owner decision 1 (22 Sep 2026): drawings own look only. The Actions column keeps book/cancel
 * (and Open Dossier when `patientId` is present) rather than stripping to the drawing's
 * "Open Dossier" alone.
 *
 * Event proof is outcome-based: the reducer only writes `bookedBy.placeId` from a community
 * caller's `actingPlaceId`, and only clears that job for a community cancel when `actingPlaceId`
 * matches the booker. A wrong role or place would leave rejections and leave the job untouched.
 */

const TEAM = COMMUNITY_TEAM_PAGES[0]!;

function admission(overrides: Partial<Admission>): Admission {
  return {
    id: "AD-TRANSPORT-01",
    unitId: "unit-under-test",
    observation: GENERAL_OBSERVATION,
    highAcuity: false,
    referralId: null,
    movementId: null,
    patientId: null,
    sex: "Female",
    homeRegion: "Perth Metropolitan",
    tentativeDiagnosis: null,
    state: "pulled",
    pulledAt: NOW_ANCHOR,
    arrivedAt: null,
    awayAtEmergencyDepartmentSince: null,
    expectedDischargeAt: null,
    dischargeDateMoves: 0,
    dischargeDateSetAt: null,
    dischargeDateSetBy: null,
    dischargeConfirmedAt: null,
    dischargeConfirmedBy: null,
    blockReason: null,
    leavingDestination: null,
    leftAt: null,
    followUp: null,
    ...overrides,
  };
}

function referralNamingTeam(teamName: string): Referral {
  let state = seedWardFlowState();
  state = wardFlowReducer(state, {
    type: "RECEIVE_REFERRAL",
    role: "community",
    now: NOW_ANCHOR,
    ageBand: "Adult",
    destinations: [{ kind: "community_team", teamName }],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    urgency: 2,
    originSiteCode: "RPH",
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  });
  expect(state.rejections, "fixture referral must be accepted").toEqual([]);
  return state.referrals.at(-1)!;
}

/** A pulled seed movement that still has no transport job — the only shape the book control may open for. */
function pulledMovementWithoutTransport(): { movementId: string } {
  const movement = seedWardFlowState().movements.find(
    (candidate) => candidate.stage === "pulled" && candidate.transport === undefined,
  );
  expect(movement?.pullExpiresAt, "seed must hold a timed pull with no transport").toBeLessThan(NOW_ANCHOR);
  return { movementId: movement!.id };
}

function TransportProbe({ movementId }: { movementId: string }) {
  const { movements, rejections, dispatch, now } = useWardFlow();
  const movement = movements.find((candidate) => candidate.id === movementId);
  return (
    <div data-testid="transport-probe">
      <span data-testid="transport-probe-booked-by">
        {movement?.transport?.bookedBy
          ? `${movement.transport.bookedBy.role}:${movement.transport.bookedBy.placeId ?? ""}`
          : "none"}
      </span>
      <span data-testid="transport-probe-has-job">{movement?.transport ? "yes" : "no"}</span>
      <span data-testid="transport-probe-rejections">{rejections.length}</span>
      <span data-testid="transport-probe-exceptions">
        {(movement?.transport?.exceptions ?? []).map((entry) => `${entry.step}:${entry.reason}`).join(",")}
      </span>
      <button
        type="button"
        data-testid="renew-transport-fixture"
        onClick={() => dispatch({ type: "EXTEND_PULL", role: "coordinator", now, movementId, minutes: 60 })}
      >
        Renew fixture hold
      </button>
      <button
        type="button"
        data-testid="prebook-transport"
        onClick={() =>
          dispatch({
            type: "BOOK_TRANSPORT",
            role: "community",
            now,
            movementId,
            actingPlaceId: TEAM.id,
            provider: TRANSPORT_PROVIDERS[0]!,
            escortRequired: false,
            cadNumber: "CAD-PREBOOK-1",
            transportLegalStatus: "voluntary",
            estimatedAt: now + 30,
          })
        }
      >
        Prebook
      </button>
    </div>
  );
}

function renderTeamScreen(movementId: string | null, patientId: Admission["patientId"] = null) {
  const referral = referralNamingTeam(TEAM.name);
  const tree = (now: number) => (
    <WardFlowProvider initialNow={now}>
      <ConfirmHost />
      {typeof movementId === "string" ? <TransportProbe movementId={movementId} /> : null}
      <CommunityScreen
        teamId={TEAM.id}
        admissions={[
          admission({
            id: movementId === null ? "AD-NO-MOVEMENT" : "AD-TRANSPORT-01",
            referralId: referral.id,
            movementId: movementId as Admission["movementId"],
            patientId,
            state: "pulled",
          }),
        ]}
        referrals={communityScopedReferrals([referral])}
      />
    </WardFlowProvider>
  );
  const view = render(tree(NOW_ANCHOR));
  if (movementId !== null) fireEvent.click(screen.getByTestId("renew-transport-fixture"));
  return { ...view, setNow: (now: number) => view.rerender(tree(now)) };
}

function fillTransportBooking(movementId: string, fitReason: string | null) {
  const dialog = screen.getByTestId(`ward-community-book-transport-dialog-${movementId}`);
  fireEvent.change(within(dialog).getByTestId(`ward-community-transport-provider-${movementId}`), {
    target: { value: TRANSPORT_PROVIDERS[1]! },
  });
  fireEvent.click(within(dialog).getByTestId(`ward-community-transport-escort-nurse-${movementId}`));
  fireEvent.change(within(dialog).getByTestId(`ward-community-transport-cad-${movementId}`), {
    target: { value: "CAD-7788" },
  });
  fireEvent.click(within(dialog).getByTestId(`ward-community-transport-legal-involuntary-${movementId}`));
  fireEvent.change(within(dialog).getByTestId(`ward-community-transport-estimated-time-${movementId}`), {
    target: { value: "14:30" },
  });
  // Item 44 (30 Nov 2026 rulings): 14:30 is still to come today, so the day is worked out.
  // D-187 item 10: no medical clearance is recorded, so the booking asks for a reason. D-189 item
  // 9(e): it may save without one.
  const reason = within(dialog).getByTestId(`ward-community-transport-legal-reason-${movementId}`);
  if (fitReason !== null) fireEvent.change(reason, { target: { value: fitReason } });
  const confirm = within(dialog).getByTestId(`ward-community-book-transport-confirm-${movementId}`);
  expect(confirm).not.toHaveAttribute("aria-disabled");
  return confirm;
}

function fillAndConfirmBooking(movementId: string, fitReason: string | null = "paper_sighted") {
  fireEvent.click(screen.getByTestId(`ward-community-book-transport-${movementId}`));
  fireEvent.click(fillTransportBooking(movementId, fitReason));
}

afterEach(() => vi.unstubAllGlobals());

describe("community admitted table — transport booking and cancel", () => {
  it.each(["desktop", "phone"])(
    "keeps booking drafts at expiry and blocks booking after expiry on %s",
    async (layout) => {
      if (layout === "phone") {
        vi.stubGlobal(
          "matchMedia",
          vi.fn((query: string) => ({
            matches: query === WF_PHONE_QUERY,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
          })),
        );
      }
      const { movementId } = pulledMovementWithoutTransport();
      const { setNow } = renderTeamScreen(movementId, "PT-010");
      if (layout === "phone") fireEvent.click(screen.getByRole("radio", { name: /In bed/ }));
      const trigger = () => screen.getByRole("button", { name: "Record booking" });
      fireEvent.click(trigger());
      const dialog = () => screen.getByTestId(`ward-community-book-transport-dialog-${movementId}`);
      const field = (part: string) => within(dialog()).getByTestId(`ward-community-${part}-${movementId}`);
      expect(field("transport-legal-voluntary")).not.toBeChecked();
      expect(field("transport-legal-involuntary")).not.toBeChecked();
      expect(field("transport-escort-nurse")).not.toBeChecked();
      expect(field("transport-escort-no")).not.toBeChecked();
      const save = fillTransportBooking(movementId, "paper_sighted");
      fireEvent.change(field("transport-estimated-time"), { target: { value: "" } });
      const holdAdvice = /receiving ward or bed coordinator to review the reservation/;
      setNow(NOW_ANCHOR + 60);
      expect(save).not.toHaveAttribute("aria-disabled");
      setNow(NOW_ANCHOR + 61);
      expect(save).toHaveAttribute("aria-disabled", "true");
      expect(save).toHaveAccessibleDescription(holdAdvice);
      expect(
        within(dialog())
          .getAllByRole("status")
          .find((status) => holdAdvice.test(status.textContent ?? "")),
      ).toBeVisible();
      expect(field("transport-cad")).toHaveValue("CAD-7788");
      expect(field("transport-legal-reason")).toHaveValue("paper_sighted");
      fireEvent.click(save);
      expect(screen.getByTestId("transport-probe-has-job")).toHaveTextContent("no");
      expect(screen.getByTestId("transport-probe-rejections")).toHaveTextContent("0");
      fireEvent.keyDown(dialog(), { key: "Escape" });
      const question = await screen.findByTestId("wf-confirm-dialog");
      fireEvent.click(within(question).getByRole("button", { name: "Discard answers" }));
      await act(async () => {});
      expect(screen.queryByTestId(`ward-community-book-transport-dialog-${movementId}`)).toBeNull();
      expect(trigger()).toHaveAttribute("aria-disabled", "true");
      expect(trigger()).toHaveAccessibleDescription(holdAdvice);
      fireEvent.click(trigger());
      expect(screen.queryByTestId(`ward-community-book-transport-dialog-${movementId}`)).toBeNull();
      if (layout === "phone") {
        const row = screen.getByTestId("ward-community-phone-in-bed-AD-TRANSPORT-01");
        const reason = within(row).getByText(holdAdvice);
        const person = within(row).getByRole("button", { name: /Davenporton/ });
        expect(reason).toBeVisible();
        expect(trigger().parentElement).toContainElement(reason);
        expect(person.parentElement).not.toContainElement(trigger());
        fireEvent.click(person);
        expect(screen.getByRole("dialog", { name: /Patient record: Davenporton/ })).toBeVisible();
      }
    },
  );

  it("shows the booking control for a pulled admission with a movementId and no transport", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    expect(screen.getByTestId(`ward-community-book-transport-${movementId}`)).toBeTruthy();
    expect(screen.queryByTestId(`ward-community-cancel-transport-${movementId}`)).toBeNull();
  });

  it("submitting the required answers dispatches BOOK_TRANSPORT with role community and the team id", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    fillAndConfirmBooking(movementId);

    expect(screen.getByTestId("transport-probe-rejections").textContent).toBe("0");
    expect(screen.getByTestId("transport-probe-has-job").textContent).toBe("yes");
    expect(screen.getByTestId("transport-probe-booked-by").textContent).toBe(`community:${TEAM.id}`);
    expect(screen.queryByTestId(`ward-community-book-transport-${movementId}`)).toBeNull();
    expect(screen.getByTestId(`ward-community-cancel-transport-${movementId}`)).toBeTruthy();
  });

  it("books without a fit to travel reason when none is chosen, and records none (D-189 item 9(e))", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    fillAndConfirmBooking(movementId, null);

    expect(screen.getByTestId("transport-probe-rejections").textContent).toBe("0");
    expect(screen.getByTestId("transport-probe-has-job").textContent).toBe("yes");
    expect(screen.getByTestId("transport-probe-exceptions").textContent).toBe("");
  });

  it("records the chosen fit to travel reason with the booking", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    fillAndConfirmBooking(movementId);

    expect(screen.getByTestId("transport-probe-exceptions").textContent).toBe("booked:paper_sighted");
  });

  it("a booking made by this team shows cancel; submitting dispatches CANCEL_TRANSPORT with reason and actingPlaceId", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    fireEvent.click(screen.getByTestId("prebook-transport"));
    expect(screen.getByTestId("transport-probe-booked-by").textContent).toBe(`community:${TEAM.id}`);
    expect(screen.getByTestId(`ward-community-cancel-transport-${movementId}`)).toBeTruthy();

    fireEvent.click(screen.getByTestId(`ward-community-cancel-transport-${movementId}`));
    const dialog = screen.getByTestId(`ward-community-cancel-transport-dialog-${movementId}`);
    fireEvent.change(within(dialog).getByTestId(`ward-community-cancel-transport-reason-${movementId}`), {
      target: { value: "provider_unavailable" },
    });
    const confirm = within(dialog).getByTestId(`ward-community-cancel-transport-confirm-${movementId}`);
    expect(confirm).not.toHaveAttribute("aria-disabled");
    fireEvent.click(confirm);

    expect(screen.getByTestId("transport-probe-rejections").textContent).toBe("0");
    expect(screen.getByTestId("transport-probe-has-job").textContent).toBe("no");
    expect(screen.getByTestId(`ward-community-book-transport-${movementId}`)).toBeTruthy();
  });

  it("an admission with movementId null shows no booking control", () => {
    renderTeamScreen(null);

    // The redesign draws the Transport column only when a row needs transport, so this row may
    // have no transport cell at all; what matters is that no booking control appears anywhere.
    expect(screen.queryByRole("button", { name: /Log transport booking|Cancel this team's booking/i })).toBeNull();
    expect(screen.queryByTestId(/ward-community-book-transport-/)).toBeNull();
  });

  it("keeps book in the same row as the record button when the admission has a patientId (owner decision 1)", () => {
    const { movementId } = pulledMovementWithoutTransport();
    // A real sample patient: the dossier now reads the record, not a typed table (25 Sept 2026).
    renderTeamScreen(movementId, "PT-010");

    // The redesign (Josh, 31 Oct 2026) opens the record from the person's name button, and the
    // booking sits in the Transport cell of the same row.
    const cell = screen.getByTestId("ward-community-transport-cell-AD-TRANSPORT-01");
    const open = screen.getByTestId("ward-community-open-dossier-AD-TRANSPORT-01");
    expect(open.closest("tr")).toBe(cell.closest("tr"));
    expect(within(cell).getByTestId(`ward-community-book-transport-${movementId}`)).toBeTruthy();
    expect(within(cell).queryByTestId(`ward-community-cancel-transport-${movementId}`)).toBeNull();

    fireEvent.click(open);
    const dossier = screen.getByRole("dialog", { name: /Patient record: Davenporton, Farah · UM100010/i });
    // Moved here from the removed team-page search's test (30 Oct 2026): the dossier says what Ward
    // Flow does not record rather than inventing a clinician, care tier, review date or form.
    expect(within(dossier).getAllByText("Not recorded in BedChart")).toHaveLength(3);
    for (const invented of ["Dr S. Chen", "Tier 1 Intensive Outreach", "25 Sep 2026", "Form 1A MHA"]) {
      expect(dossier.textContent, invented).not.toContain(invented);
    }
  });

  it("Actions omits Open Dossier when patientId is null but still offers booking", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId, null);

    const cell = screen.getByTestId("ward-community-transport-cell-AD-TRANSPORT-01");
    expect(within(cell).queryByTestId("ward-community-open-dossier-AD-TRANSPORT-01")).toBeNull();
    expect(within(cell).getByTestId(`ward-community-book-transport-${movementId}`)).toBeTruthy();
  });

  it("dismisses book transport dialog on Escape and restores focus to opener", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    const trigger = screen.getByTestId(`ward-community-book-transport-${movementId}`);
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByTestId(`ward-community-book-transport-dialog-${movementId}`)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId(`ward-community-book-transport-dialog-${movementId}`)).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("dismisses cancel transport dialog on Escape and restores focus to opener", () => {
    const { movementId } = pulledMovementWithoutTransport();
    renderTeamScreen(movementId);

    fireEvent.click(screen.getByTestId("prebook-transport"));
    const trigger = screen.getByTestId(`ward-community-cancel-transport-${movementId}`);
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByTestId(`ward-community-cancel-transport-dialog-${movementId}`)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId(`ward-community-cancel-transport-dialog-${movementId}`)).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
