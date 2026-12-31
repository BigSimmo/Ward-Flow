// Clinical sitting 26 Dec 2026 (MR-12, R2-13-01, Q3, Q13): the patient page never says an examination
// is "In force", and never says "No open referral" while a referral every ward declined is still
// listed. Synthetic data only.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PatientLegalNowCard } from "@/components/ward-management/patients/patient-now-cards";
import {
  everyWardDeclinedReferralFor,
  openReferralFor,
  openReferralStatus,
} from "@/components/ward-management/patients/patient-open-work";
import { pageReferralSafety } from "@/components/ward-management/patients/patient-referral-safety";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { referralAllWardsDeclined } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();

describe("Legal now, after an examination that made no order", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says when it was recorded, and does not call it in force", () => {
    const base = seed.movements.find((movement) => movement.legalForm && !movement.closure)!;
    const movement = { ...base, examination: { outcome: "revoked" as const, at: NOW_ANCHOR - 5 } };
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientLegalNowCard movement={movement} onAllForms={() => undefined} now={NOW_ANCHOR} />
      </WardFlowProvider>,
    );
    const row = screen.getByText(/^Examination · Psychiatric examination, no treatment order made$/u).closest("li")!;
    expect(row).toHaveTextContent(/Recorded /u);
    expect(row).not.toHaveTextContent(/In force/u);
  });
});

describe("a referral every ward declined", () => {
  const referral = seed.referrals.find(
    (candidate) => candidate.patientId !== undefined && candidate.intake && referralAllWardsDeclined(candidate),
  )!;

  it("is still the person's open referral, held by the bed coordinator", () => {
    expect(openReferralFor(referral.patientId, [referral])).toBeUndefined();
    const open = everyWardDeclinedReferralFor(referral.patientId, [referral]);
    expect(open?.referralId).toBe(referral.id);
    expect(openReferralStatus(open)).toMatchObject({ owner: "Bed coordinator", everyWardDeclined: true });
    expect(pageReferralSafety(undefined, [referral], open, undefined)).toMatchObject({
      kind: "shown",
      raisedAt: referral.raisedAt,
    });
  });

  it("goes once a person closes it, and is never read for someone else", () => {
    const closed = { ...referral, closedAfterDeclines: { at: NOW_ANCHOR + 1, by: "coordinator" } } as typeof referral;
    expect(everyWardDeclinedReferralFor(referral.patientId, [closed])).toBeUndefined();
    expect(everyWardDeclinedReferralFor("PT-OTHER", [referral])).toBeUndefined();
  });
});
