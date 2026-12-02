import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { discardReferralDraft } from "@/components/ward-management/referrals/referral-draft-store";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/ed/rph-ed",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  discardReferralDraft();
  window.sessionStorage.clear();
});

/**
 * Q2 follow-on (D-330): sex or gender already on the patient record is not asked again. A record
 * holding only sex states it, with Change, and asks gender only. Synthetic patient only.
 */
function openFor(umrn: string, fields: { sex?: string; gender?: "Female" | "Male" }) {
  let flow: ReturnType<typeof useWardFlow> | undefined;
  function Capture() {
    flow = useWardFlow();
    return null;
  }
  function Opener() {
    const [patientId, setPatientId] = useState<string>();
    const { patients } = useWardFlow();
    return patientId ? (
      <WardReferralDrawer onClose={vi.fn()} initialPatientId={patientId} initialCategory="ed" />
    ) : (
      <button type="button" onClick={() => setPatientId(patients.find((patient) => patient.umrn === umrn)!.id)}>
        open referral
      </button>
    );
  }
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Capture />
      <Opener />
    </WardFlowProvider>,
  );
  act(() => {
    flow!.dispatch({
      type: "ADD_PATIENT",
      role: "ed",
      now: NOW_ANCHOR,
      givenName: "Synthetic",
      familyName: "Askonce",
      dateOfBirth: "1990-01-01",
      umrn,
      ...fields,
    });
  });
  fireEvent.click(screen.getByRole("button", { name: "open referral" }));
  fireEvent.click(
    within(screen.getByRole("group", { name: "Referral sections" })).getByRole("button", { name: "Referral" }),
  );
}

describe("sex and gender asked once (D-330)", () => {
  it("states sex from the record and asks gender only", () => {
    openFor("UM999201", { sex: "Female" });
    expect(screen.getByTestId("ward-referral-identity-on-record")).toHaveTextContent("Female, from the patient record");
    expect(screen.queryByLabelText("Recorded sex")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-referral-gender")).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByTestId("ward-referral-identity-on-record")).getByRole("button", { name: "Change" }),
    );
    expect(screen.getByLabelText("Recorded sex")).toHaveValue("Female");
  });

  it("states gender from the record and asks sex only", () => {
    openFor("UM999202", { gender: "Male" });
    expect(screen.getByTestId("ward-referral-identity-on-record")).toHaveTextContent("Male, from the patient record");
    expect(screen.getByLabelText("Recorded sex")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-referral-gender")).not.toBeInTheDocument();
  });
});
