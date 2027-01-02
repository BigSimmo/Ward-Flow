import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The desk the form is opened on. Undefined is the coordinator's statewide desk.
const desk = vi.hoisted(() => ({ edId: undefined as string | undefined }));
vi.mock("@/components/ward-management/shell/ward-access-store", async (original) => ({
  ...(await original<typeof import("@/components/ward-management/shell/ward-access-store")>()),
  useEffectiveWardAccess: () =>
    desk.edId
      ? { role: "ed", scope: { kind: "ed", edId: desk.edId } }
      : { role: "coordinator", scope: { kind: "statewide" } },
}));

import { discardReferralDraft, draftFingerprint } from "@/components/ward-management/referrals/referral-draft-store";
import {
  catchmentFromRecord,
  documentationFromBoard,
  initialReferrerContact,
  openEdJourneyFor,
  recordedHomeRegion,
  recordedReferringSite,
} from "@/components/ward-management/referrals/referral-record-prefill";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { profileForChromeRole, signedInProfile } from "@/components/ward-management/settings/settings-profile";
import { useWardFlow, WardFlowOverride, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { CHROME_ROLE_LABELS } from "@/components/ward-management/ward-chrome-role";
import type { Movement } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { allEmergencyDepartments, edById, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Workflow speed audit, 26 Oct 2026: the referral form fills what the record already holds.
 * WS-06 clearance (H-0971), WS-07 contact (H-0972), WS-08 open journey (H-0973), WS-11 region and
 * catchment (H-0976), and H-0364's smaller draft compare.
 */
afterEach(() => {
  cleanup();
  discardReferralDraft();
  desk.edId = undefined;
});

/** A seeded person with exactly one open ED movement. */
function personOnOneJourney() {
  const state = seedWardFlowState();
  for (const movement of state.movements) {
    if (movement.closure || movement.stage === "arrived" || !edById(movement.originEdId)) continue;
    const patient = resolveSubjectPatient(movement, state).patient;
    if (!patient) continue;
    const open = state.movements.filter(
      (other) =>
        !other.closure && other.stage !== "arrived" && resolveSubjectPatient(other, state).patient?.id === patient.id,
    );
    if (open.length === 1) return { state, movement, patient };
  }
  throw new Error("the seed has no person on exactly one open ED movement");
}

/** The same state with no home region on any record, so a test sets the only one there is. */
function withoutRegions(state: ReturnType<typeof seedWardFlowState>) {
  const strip = <T extends object>(records: readonly T[]) =>
    records.map((record) => ({ ...record, homeRegion: undefined }));
  return {
    ...state,
    movements: strip(state.movements),
    referrals: strip(state.referrals),
    admissions: strip(state.admissions),
  };
}

function renderWith(change: (movement: Movement) => Movement, patientId: string) {
  function World({ children }: { children: ReactNode }) {
    const value = useWardFlow();
    return <WardFlowOverride value={{ ...value, movements: value.movements.map(change) }}>{children}</WardFlowOverride>;
  }
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <World>
        <WardReferralDrawer
          onClose={vi.fn()}
          initialCategory="ed"
          initialDestination="ward"
          initialPatientId={patientId}
        />
      </World>
    </WardFlowProvider>,
  );
}

describe("the record's facts, read without guessing", () => {
  it("carries clearance from the board: cleared is yes, not cleared is no, nothing is blank (H-0971)", () => {
    expect(documentationFromBoard({ medicalClearance: { cleared: true, at: 0 } }).medical).toBe("yes");
    expect(documentationFromBoard({ medicalClearance: { cleared: false, at: 0 } }).medical).toBe("no");
    expect(documentationFromBoard({}).medical).toBe("");
    expect(documentationFromBoard(undefined).medical).toBe("");
  });

  it("fills the referrer from the draft, then the last sent, then the desk profile (H-0972)", () => {
    const ed = profileForChromeRole("ed");
    expect(ed.status).toBe("available");
    const sent = { name: "Sent", email: "s@example.org", phone: "1", role: "r", location: "l" };
    const kept = { ...sent, name: "Kept" };
    expect(initialReferrerContact(kept, sent, ed).name).toBe("Kept");
    expect(initialReferrerContact(undefined, sent, ed).name).toBe("Sent");
    expect(initialReferrerContact(undefined, null, ed).name).toBe(ed.status === "available" ? ed.profile.name : "");
    expect(initialReferrerContact(undefined, null, profileForChromeRole("officer")).name).toBe("");
  });

  // REG-208: a live letter read "Referred by" an invented person with an invented phone number.
  it("gives a signed-in desk its role only, never a demo person's name or phone", () => {
    for (const role of ["coordinator", "ed", "ward", "community"] as const) {
      const contact = initialReferrerContact(undefined, null, signedInProfile(role));
      expect(contact).toEqual({ name: "", email: "", phone: "", location: "", role: CHROME_ROLE_LABELS[role] });
    }
  });

  it("finds the person's open ED movement and their recorded home region (H-0973, H-0976)", () => {
    const { state, movement, patient } = personOnOneJourney();
    const found = openEdJourneyFor(patient.id, state);
    expect(found?.movementId).toBe(movement.id);
    expect(found?.siteCode).toBe(edById(movement.originEdId)?.siteCode);
    expect(openEdJourneyFor(undefined, state)).toBeUndefined();
    const withRegion = state.movements.map((m) =>
      m.id === movement.id ? { ...m, homeRegion: "Perth Metropolitan" as const } : m,
    );
    const record = { ...withoutRegions(state), dayZero: new Date(0) };
    expect(recordedHomeRegion(patient.id, undefined, { ...record, movements: withRegion })).toEqual({
      region: "Perth Metropolitan",
      note: "From an earlier journey",
    });
    expect(recordedHomeRegion(patient.id, { homeRegion: "Wheatbelt" }, record)).toEqual({ region: "Wheatbelt" });
  });

  it("reads the region from any retained record, and leaves it blank when they disagree (PJ-24)", () => {
    const { state, movement, patient } = personOnOneJourney();
    const record = { ...withoutRegions(state), dayZero: new Date(0) };
    expect(recordedHomeRegion(patient.id, undefined, record)).toEqual({});
    const referral = { ...state.referrals[0]!, patientId: patient.id, homeRegion: "Kimberley" as const };
    const fromReferral = recordedHomeRegion(patient.id, undefined, { ...record, referrals: [referral] });
    expect(fromReferral.region).toBe("Kimberley");
    expect(fromReferral.note).toMatch(/^From last referral /);
    const closed = { ...movement, homeRegion: "Peel" as const };
    expect(
      recordedHomeRegion(patient.id, undefined, { ...record, referrals: [referral], movements: [closed] }),
    ).toEqual({ disagree: true });
    expect(recordedHomeRegion(patient.id, { homeRegion: "Peel" }, { ...record, referrals: [referral] })).toEqual({
      disagree: true,
    });
    expect(recordedHomeRegion("someone-else", undefined, { ...record, referrals: [referral] })).toEqual({});
  });

  it("fills a community team's own location only when its earlier referrals agree (PJ-24)", () => {
    const { state, patient } = personOnOneJourney();
    const earlier = {
      ...state.referrals[0]!,
      patientId: patient.id,
      source: "community" as const,
      sendingTeamName: "Synthetic team",
      originSiteCode: "SCGH",
    };
    const read = (team: string, referrals: (typeof earlier)[]) =>
      recordedReferringSite(patient.id, team, { ...state, referrals, dayZero: new Date(0) });
    expect(read("Synthetic team", [earlier])?.site).toBe("SCGH");
    expect(read("Synthetic team", [earlier])?.note).toMatch(/^From last referral /);
    expect(read("Another team", [earlier])).toBeUndefined();
    expect(read("", [earlier])).toBeUndefined();
    expect(read("Synthetic team", [earlier, { ...earlier, id: "r-2", originSiteCode: "RPH" }])).toBeUndefined();
  });

  it("treats the catchment as confirmed only when the record names the same team and a region is known", () => {
    expect(catchmentFromRecord({ catchmentCommunityTeam: "Team A" }, "Team A", "Perth Metropolitan")).toBe(true);
    expect(catchmentFromRecord({ catchmentCommunityTeam: "Team A" }, "Team B", "Perth Metropolitan")).toBe(false);
    expect(catchmentFromRecord({ catchmentCommunityTeam: "Team A" }, "Team A", "")).toBe(false);
    expect(catchmentFromRecord({}, "Team A", "Perth Metropolitan")).toBe(false);
  });

  it("compares drafts without the chart contents, but still sees a different file (H-0364)", () => {
    const chart = { kind: "medication", name: "a.pdf", mimeType: "application/pdf", sizeBytes: 3 };
    const big = "A".repeat(100_000);
    const text = draftFingerprint({ documentation: { charts: [{ ...chart, base64: big }] } });
    expect(text.length).toBeLessThan(400);
    expect(text).not.toBe(draftFingerprint({ documentation: { charts: [{ ...chart, base64: `${big}B` }] } }));
    // Codex review on #864: a replacement with the same name, size and ending is still a change.
    const sameEnding = `B${big.slice(1)}`;
    expect(text).not.toBe(draftFingerprint({ documentation: { charts: [{ ...chart, base64: sameEnding }] } }));
    expect(text).toBe(draftFingerprint({ documentation: { charts: [{ ...chart, base64: big }] } }));
    expect(draftFingerprint({ a: 1 })).toBe(JSON.stringify({ a: 1 }));
  });
});

describe("the referral slide-out", () => {
  it("shows clearance recorded on the ED board as answered (H-0971)", () => {
    const { movement, patient } = personOnOneJourney();
    renderWith(
      (m) => (m.id === movement.id ? { ...m, medicalClearance: { cleared: true, at: m.openedAt } } : m),
      patient.id,
    );
    // The fit-for-admission line is gone; the Clearance step reads Cleared with Yes chosen.
    fireEvent.click(
      within(screen.getByRole("group", { name: "Referral sections" })).getByRole("button", { name: /^Clearance/ }),
    );
    expect(screen.getByText("Cleared")).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Has the patient been medically cleared?" })).getByLabelText("Yes"),
    ).toBeChecked();
  });

  it("on another ED's desk, keeps that desk's origin and shows the open journey (H-0973)", () => {
    const { movement, patient } = personOnOneJourney();
    const journeyEd = edById(movement.originEdId)!;
    const otherEd = allEmergencyDepartments().find((ed) => ed.siteCode !== journeyEd.siteCode)!;
    desk.edId = otherEd.id;
    renderWith((m) => m, patient.id);
    const notice = screen.getByTestId("ward-referral-open-journey");
    expect(notice).toHaveTextContent(`Already on an open ED movement at ${journeyEd.name}`);
    expect(notice).toHaveTextContent("starts a second movement");
    expect(screen.getByTestId("ward-referral-summary-rail")).toHaveTextContent(
      `Already openOpen ED movement at ${journeyEd.name}`,
    );
    // An ED desk refers from its own department only, so there is no switch to the other one (D-811).
    expect(screen.queryByRole("button", { name: `Refer from ${journeyEd.name}` })).not.toBeInTheDocument();
  });

  it("carries no earlier location onto a community team's own referral (REG-175, D-804)", () => {
    const { patient } = personOnOneJourney();
    function World({ children }: { children: ReactNode }) {
      const value = useWardFlow();
      const earlier = {
        ...value.referrals[0]!,
        patientId: patient.id,
        source: "community" as const,
        sendingTeamName: "Synthetic team",
        originSiteCode: "SCGH",
      };
      return <WardFlowOverride value={{ ...value, referrals: [earlier] }}>{children}</WardFlowOverride>;
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <World>
          <WardReferralDrawer
            onClose={vi.fn()}
            initialCategory="community"
            initialSendingTeam="Synthetic team"
            initialPatientId={patient.id}
          />
        </World>
      </WardFlowProvider>,
    );
    // The header's "From" line: the team, with no hospital after it.
    expect(document.body).toHaveTextContent("From Synthetic team");
    expect(document.body).not.toHaveTextContent("Synthetic team, Sir Charles Gairdner");
  });

  it("on the journey's own ED, raises no notice", () => {
    const { movement, patient } = personOnOneJourney();
    desk.edId = edById(movement.originEdId)!.id;
    renderWith((m) => m, patient.id);
    expect(screen.queryByTestId("ward-referral-open-journey")).not.toBeInTheDocument();
  });
});
