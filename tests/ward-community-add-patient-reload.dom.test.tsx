import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import {
  discardReferralDraft,
  forgetReferrerContact,
} from "@/components/ward-management/referrals/referral-draft-store";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { WardDemoNotSavedNote } from "@/components/ward-management/shell/ward-demo-saving";
import {
  useWardFlow,
  WARD_FLOW_DEMO_STORAGE_KEY,
  WardFlowProvider,
} from "@/components/ward-management/ward-flow-provider";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// NEW-29: Add patient in the community referral slide-out, send, reload. Saving must carry on and
// the referral must still be there. Synthetic details only.
const store: { current?: ReturnType<typeof useWardFlow> } = {};
function Capture({ onStore }: { onStore: (value: ReturnType<typeof useWardFlow>) => void }) {
  const flow = useWardFlow();
  onStore(flow);
  return <output data-testid="referral-errors">{flow.rejections.map((r) => r.reason).join(";")}</output>;
}

const stored = () => window.sessionStorage.getItem(WARD_FLOW_DEMO_STORAGE_KEY) ?? "";
const steps = () => within(screen.getByRole("group", { name: "Referral sections" }));
const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  cleanup();
  discardReferralDraft();
  forgetReferrerContact();
  window.sessionStorage.clear();
});

describe("NEW-29: a person added in the community referral slide-out survives a reload", () => {
  it("keeps saving through Add patient and Send, and the referral is there after a reload", async () => {
    const first = render(
      <WardFlowProvider>
        <WardReferralDrawer onClose={vi.fn()} initialDestination="community" initialSendingTeam="Midland" />
        <Capture onStore={(value) => (store.current = value)} />
        <WardDemoNotSavedNote />
      </WardFlowProvider>,
    );
    await waitFor(() => expect(stored()).not.toBe(""));
    const patientsBefore = store.current!.patients.length;
    const referralsBefore = store.current!.referrals.length;

    fireEvent.click(screen.getByTestId("ward-referral-new-patient-toggle"));
    const form = within(screen.getByTestId("ward-referral-new-patient"));
    fireEvent.change(form.getByLabelText(/^Family name/), { target: { value: "Zzsynthfamily" } });
    fireEvent.change(form.getByLabelText(/^Given name/), { target: { value: "Zzsynthgiven" } });
    const dob = form.getByLabelText(/^Date of birth/);
    fireEvent.change(dob, { target: { value: "01/02/1990" } });
    fireEvent.blur(dob);
    fireEvent.change(form.getByLabelText(/^UMRN/), { target: { value: "UM999029" } });
    fireEvent.submit(screen.getByTestId("ward-referral-new-patient"));
    await waitFor(() => expect(store.current!.patients).toHaveLength(patientsBefore + 1));

    fireEvent.click(steps().getByRole("button", { name: "Referral" }));
    fireEvent.click(within(screen.getByTestId("ward-referral-community-purpose")).getAllByRole("radio")[0]!);
    const needs = within(screen.getByTestId("ward-referral-needs"));
    fireEvent.click(within(needs.getByRole("group", { name: "First contact within" })).getByLabelText("24 hours"));
    fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Has the patient been medically cleared?" })).getByLabelText("Yes"),
    );
    // REG-175: the team is the sender, so no hospital location is asked.
    expect(screen.queryByLabelText(/Referring service location/)).toBeNull();
    expect(screen.getByTestId("ward-referral-drawer-sending-team")).toHaveTextContent("Midland");
    const legal = screen.getByLabelText(/^Legal status/) as HTMLSelectElement;
    fireEvent.change(legal, { target: { value: [...legal.options].find((o) => o.text === "Voluntary")!.value } });
    fireEvent.click(steps().getByRole("button", { name: "Team" }));
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Community team to refer to" })).getAllByRole("radio")[0]!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Review and send" }));
    fill("Your name", "Demo Sender");
    fill("Email address", "sender@example.com");
    fill("Phone number", "0412345678");
    fill("Your role", "Nurse");
    fill("Location or service", "Synthetic clinic");
    fireEvent.submit(document.getElementById("referralConfirmForm")!);
    await waitFor(() => expect(store.current!.referrals).toHaveLength(referralsBefore + 1));
    expect(screen.getByTestId("referral-errors")).toBeEmptyDOMElement();
    const sentId = store.current!.referrals.at(-1)!.id;
    expect(store.current!.referrals.at(-1)).toMatchObject({ source: "community", sendingTeamName: "Midland" });

    await waitFor(() => expect(stored()).toContain(sentId));
    expect(store.current!.savingOnDevice).toBe(true);
    expect(screen.queryByTestId("ward-demo-not-saved")).toBeNull();
    for (const typed of ["Zzsynthfamily", "Zzsynthgiven", "UM999029", "sender@example.com"])
      expect(stored()).not.toContain(typed);

    first.unmount();
    discardReferralDraft();
    store.current = undefined;
    render(
      <WardFlowProvider>
        <Capture onStore={(value) => (store.current = value)} />
      </WardFlowProvider>,
    );
    await waitFor(() => expect(store.current!.referrals.some((referral) => referral.id === sentId)).toBe(true));
    expect(store.current!.patients).toHaveLength(patientsBefore + 1);
  }, 90_000);
});
