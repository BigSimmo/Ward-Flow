import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { referralLetterModel } from "@/components/ward-management/referrals/referral-letter";
import { ReferralLetterDocument } from "@/components/ward-management/referrals/referral-letter-document";
import {
  clearSessionDrafts,
  draftSessionVersion,
  listSessionDrafts,
  readSessionDraft,
  sessionDraftKey,
  writeSessionDraft,
} from "@/components/ward-management/ward-session-drafts";

// RF2 and L12 (Josh, 4 Nov 2026). Synthetic people only.
const bus = vi.hoisted(() => ({ open: vi.fn<(href: string) => void>() }));
vi.mock("@/components/ward-management/shell/ward-drawer-bus", () => ({ openReferralSheet: bus.open }));
vi.mock("@/components/ward-management/settings/settings-desk-profile", () => ({
  useSettingsDeskProfile: () => ({ role: "ED registrar" }),
}));
vi.mock("@/components/ward-management/settings/discreet-names", () => ({
  usePatientNameDisplay: () => (name: string) => name,
}));
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useWardFlowSelect: () => ({
    patients: [
      { id: "p-1", umrn: "UM100001", givenName: "Alex", familyName: "Testperson" },
      { id: "p-2", umrn: "UM100002", givenName: "Sam", familyName: "Sample" },
    ],
  }),
}));
vi.mock("@/components/ward-management/ward-patients", () => ({
  formatUmrn: (umrn: string) => `UMRN ${umrn}`,
  patientListName: (patient: { givenName: string; familyName: string }) =>
    `${patient.familyName}, ${patient.givenName}`,
}));

import { SettingsDraftsCard } from "@/components/ward-management/settings/settings-drafts-card";
import { raiseReferralHref } from "@/components/ward-management/shell/ward-facade";
import {
  discardReferralDraft,
  useReferralDraftAutosave,
} from "@/components/ward-management/referrals/referral-draft-store";

const input = {
  destinationPhrase: "a ward",
  patientName: "Alex Testperson",
  umrn: "UM100001",
  ageSex: "41, female",
  suburb: "Midland",
  from: "Royal Perth Hospital ED",
  recipients: [],
  urgency: "Tier 2, urgent",
  legalStatus: "Voluntary",
  reason: "Synthetic reason",
  history: "",
  risks: [],
  clearance: "Not answered",
  referrer: { name: "Dr Synthetic", role: "Registrar", phone: "" },
};

describe("referral letter model and paper", () => {
  it("lists every gap once, in order, and keeps answered fields as rows", () => {
    const model = referralLetterModel(input);
    expect(model.toConfirm).toEqual(["Medical clearance", "Refer to", "History", "Referrer contact"]);
    expect(model.key.find((row) => row.label === "Urgency")).toEqual({ label: "Urgency", value: "Tier 2, urgent" });
    expect(model.key.find((row) => row.label === "Risks")?.value).toBe("None ticked on the referral");
  });

  it("renders one printable letter with the patient, the gaps and the referrer", () => {
    render(<ReferralLetterDocument input={input} stamp="Draft 1:46 pm AWST" printStamp="Draft 13:46 AWST" />);
    const letter = screen.getByRole("article", { name: "Referral letter" });
    expect(letter).toHaveAttribute("data-wf-print-letter");
    // Print rules hide <header>, so the letter head must not be one.
    expect(letter.querySelector("header")).toBeNull();
    expect(within(letter).getByText("Alex Testperson")).toBeVisible();
    expect(letter.textContent).toMatch(/Still to confirm/);
    expect(letter.textContent).toMatch(/Referred by/);
    expect(letter.querySelector("style")?.textContent).toMatch(/@page\s*{\s*size: A4 portrait/);
  });
});

describe("Profile drafts list", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearSessionDrafts();
    bus.open.mockReset();
  });
  afterEach(() => {
    clearSessionDrafts();
    vi.useRealTimers();
  });

  function keep(subject: string, value: unknown, at: string) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(at));
    const key = sessionDraftKey("standard/0", "referral", subject);
    expect(writeSessionDraft(key, JSON.stringify(value), draftSessionVersion())).toBe(true);
    vi.useRealTimers();
    return key;
  }

  it("lists kept drafts newest first, by key and save time only", () => {
    // Relative times: fixed dates age past the session limit and the drafts expire.
    keep("p-1", { reason: "typed synthetic words" }, new Date(Date.now() - 2 * 60_000).toISOString());
    keep("p-2", { reason: "more typed words" }, new Date(Date.now() - 60_000).toISOString());
    const drafts = listSessionDrafts();
    expect(drafts.map((draft) => [draft.kind, draft.subject])).toEqual([
      ["referral", "p-2"],
      ["referral", "p-1"],
    ]);
    expect(JSON.stringify(drafts)).not.toMatch(/typed/);
  });

  it("shows name, desk and time, never the typed text, and reopens the draft", () => {
    keep("p-1", { reason: "typed synthetic words" }, new Date(Date.now() - 5 * 60_000).toISOString());
    keep("new", { activePatientKey: "patient:p-2", reason: "typed words" }, new Date().toISOString());
    render(<SettingsDraftsCard />);
    const card = screen.getByTestId("ward-settings-drafts-card");
    expect(within(card).getByText("Sample, Sam")).toBeVisible();
    expect(within(card).getByText("Testperson, Alex")).toBeVisible();
    expect(within(card).getAllByText("Referral · ED registrar")).toHaveLength(2);
    expect(within(card).getByText("5 min ago")).toBeVisible();
    expect(card.textContent).not.toMatch(/typed/);
    fireEvent.click(within(card).getByRole("button", { name: "Open the referral draft for Testperson, Alex" }));
    expect(bus.open).toHaveBeenCalledWith(raiseReferralHref({ patientId: "p-1" }));
  });

  it("says so when nothing is kept", () => {
    render(<SettingsDraftsCard />);
    expect(screen.getByText("No drafts kept")).toBeVisible();
  });
});

describe("per-person draft key", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearSessionDrafts();
  });
  afterEach(() => {
    discardReferralDraft();
    clearSessionDrafts();
  });

  it("settles a pending change under the key of the person chosen after the sheet opened", () => {
    const opened = sessionDraftKey("standard/0", "referral", "new");
    const chosen = sessionDraftKey("standard/0", "referral", "p-1");
    const { rerender, unmount } = renderHook(
      ({ storageKey, revision }) =>
        useReferralDraftAutosave({
          draft: { revision },
          storageKey,
          draftJson: JSON.stringify({ revision }),
          enabled: true,
          dirty: true,
          initialKeptAt: null,
          initialKeptJson: null,
        }),
      { initialProps: { storageKey: opened, revision: 1 } },
    );
    rerender({ storageKey: chosen, revision: 2 });
    unmount();
    expect(readSessionDraft(chosen)).toContain('"revision":2');
    expect(readSessionDraft(opened)).toBeNull();
  });
});
