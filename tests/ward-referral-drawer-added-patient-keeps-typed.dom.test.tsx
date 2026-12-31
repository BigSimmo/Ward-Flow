import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { discardReferralDraft } from "@/components/ward-management/referrals/referral-draft-store";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const route = vi.hoisted(() => ({ pathname: "/ed/rph-ed" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  route.pathname = "/ed/rph-ed";
  discardReferralDraft();
  window.sessionStorage.clear();
});

/** Item 68 (18 Dec 2026): a person added inside the form keeps the suburb typed into the referral first. */
describe("Referral form: a patient added inside it keeps what was typed first", () => {
  it("keeps a typed suburb the new person's details do not give, and says so", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDrawer onClose={vi.fn()} />
      </WardFlowProvider>,
    );
    fireEvent.change(screen.getByLabelText("Patient suburb"), { target: { value: "Midland" } });
    fireEvent.click(screen.getByTestId("ward-referral-new-patient-toggle"));
    const form = within(screen.getByTestId("ward-referral-new-patient"));
    fireEvent.change(form.getByLabelText(/Family name/), { target: { value: "Rostova" } });
    fireEvent.change(form.getByLabelText(/Given name/), { target: { value: "Elena" } });
    fireEvent.change(form.getByLabelText(/Date of birth/), { target: { value: "15/05/1991" } });
    fireEvent.change(form.getByLabelText(/UMRN/), { target: { value: "UM999002" } });
    fireEvent.click(
      within(form.getByRole("radiogroup", { name: "Recorded sex" })).getByRole("radio", { name: "Female" }),
    );
    fireEvent.click(form.getByRole("button", { name: "Add and use for this referral" }));
    expect(screen.getByText("Rostova, Elena (35F)")).toBeInTheDocument();
    expect(screen.getByTestId("ward-referral-suburb-note")).toHaveTextContent("Midland");
    expect(screen.getByTestId("ward-referral-carried-kept-typed")).toHaveTextContent(
      "Kept from what you typed: suburb. Check it.",
    );
  });
});

/** D-653 (question 18, Josh, 26 Dec 2026): a referral can start before a record number exists. */
describe("Referral form: a new person with no UMRN yet", () => {
  function addWithoutNumber(given: string) {
    fireEvent.click(screen.getByTestId("ward-referral-new-patient-toggle"));
    const form = within(screen.getByTestId("ward-referral-new-patient"));
    fireEvent.change(form.getByLabelText(/Family name/), { target: { value: "Rostova" } });
    fireEvent.change(form.getByLabelText(/Given name/), { target: { value: given } });
    fireEvent.change(form.getByLabelText(/Date of birth/), { target: { value: "15/05/1991" } });
    return form;
  }
  const add = (form: ReturnType<typeof addWithoutNumber>) =>
    fireEvent.click(form.getByRole("button", { name: "Add and use for this referral" }));

  it("asks for the number until the tick says it comes later, then uses the person", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDrawer onClose={vi.fn()} />
      </WardFlowProvider>,
    );
    const form = addWithoutNumber("Elena");
    add(form);
    expect(form.getByRole("alert")).toHaveTextContent("Enter the UMRN.");
    fireEvent.click(form.getByRole("checkbox", { name: "Not allocated yet, add it later" }));
    expect(form.getByLabelText(/^UMRN/)).toBeDisabled();
    add(form);
    expect(screen.getByText(/Rostova, Elena \(35/)).toBeInTheDocument();
    expect(screen.getAllByText("UMRN to allocate").length).toBeGreaterThan(0);

    // A second person with no number is their own record, and the same name and birth date is warned of.
    const second = addWithoutNumber("Elena");
    expect(second.getByTestId("ward-referral-duplicate-check")).toHaveTextContent("UMRN to allocate");
    fireEvent.change(second.getByLabelText(/Given name/), { target: { value: "Marina" } });
    fireEvent.click(second.getByRole("checkbox", { name: "Not allocated yet, add it later" }));
    add(second);
    expect(screen.getByText(/Rostova, Marina \(35/)).toBeInTheDocument();
  });
});
