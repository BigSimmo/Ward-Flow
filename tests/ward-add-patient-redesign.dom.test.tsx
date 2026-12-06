import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/people/new",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { AddPatientForm } from "@/components/ward-management/patients/add-patient";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** Synthetic records only (seeded demo patients); nothing here is a real person. */
function renderForm() {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AddPatientForm />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

// Redesign approved 31 Oct 2026 (mock-up 30 Oct): the duplicate check sits under the identity
// fields, the finish line says what is still needed, and nothing starts chosen.
describe("Add a patient redesign", () => {
  it("runs the duplicate check inside the identity form, under the fields, with one quiet line before typing", () => {
    renderForm();
    const form = screen.getByTestId("ward-add-patient-form");
    const check = within(form).getByTestId("ward-add-patient-duplicate-check");
    expect(check).toHaveTextContent("Runs as you type: a UMRN, or a name of 4 letters or more.");
    // The side list (Just added records) only draws once someone has been added this session.
    expect(screen.queryByRole("complementary", { name: "Just added records" })?.contains(check) ?? false).toBe(false);
  });

  it("names what is still needed beside the greyed Add patient button, in field order", () => {
    renderForm();
    const needed = screen.getByTestId("ward-add-patient-unavailable");
    // RF7 (Josh, 3 Nov 2026): surname first, so the line reads in the new field order.
    expect(needed).toHaveTextContent("Needed: family and given name, date of birth, UMRN");
    fireEvent.change(screen.getByLabelText(/Record number|UMRN/i), { target: { value: "UM999999" } });
    fireEvent.change(screen.getByLabelText("Given name"), { target: { value: "Testable" } });
    expect(needed).toHaveTextContent("Needed: family name, date of birth");
  });

  it("takes the birth date as DD/MM/YYYY and clears a half-typed date on reset", () => {
    renderForm();
    const born = screen.getByLabelText("Date of birth") as HTMLInputElement;
    fireEvent.change(born, { target: { value: "01/01/19" } });
    expect(born.value).toBe("01/01/19");
    fireEvent.change(screen.getByLabelText("Given name"), { target: { value: "Testable" } });
    fireEvent.click(screen.getByTestId("ward-add-patient-reset"));
    expect((screen.getByLabelText("Date of birth") as HTMLInputElement).value).toBe("");
  });

  it("starts with no sex or Aboriginal status chosen, and Gender on Not recorded", () => {
    renderForm();
    for (const group of ["Sex", "Aboriginal or Torres Strait Islander"]) {
      for (const radio of within(screen.getByRole("radiogroup", { name: group })).getAllByRole("radio")) {
        expect(radio).toHaveAttribute("aria-checked", "false");
      }
    }
    const checked = within(screen.getByRole("radiogroup", { name: "Gender" }))
      .getAllByRole("radio")
      .filter((radio) => radio.getAttribute("aria-checked") === "true");
    expect(checked.map((radio) => radio.textContent)).toEqual(["Not recorded"]);
  });

  // D-341 (3 Dec 2026): Sex and Gender stay two questions, Gender right after Sex (beside it on a desktop),
  // always visible and not in a fold. Fable SF2: it says it drives bed matching.
  it("shows Gender right after Sex, open, saying it drives bed matching", () => {
    renderForm();
    const sex = screen.getByTestId("ward-add-patient-sex");
    const gender = screen.getByTestId("ward-add-patient-gender");
    expect(screen.queryByTestId("ward-add-patient-fold-gender")).toBeNull();
    expect(gender.parentElement).toHaveTextContent("Used for ward matching");
    expect(sex.compareDocumentPosition(gender) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(screen.getByTestId("ward-add-patient-more-details")).queryByRole("radiogroup", { name: "Gender" }),
    ).toBeNull();
  });

  // RF7 (Josh, 3 Nov 2026): core details on top, then folded sections, closed, for the rest.
  it("puts the core details on top and folds the rest underneath, closed, with no browser controls", () => {
    const { container } = renderForm();
    const form = screen.getByTestId("ward-add-patient-form");
    const labels = ["Family name", "Given name", "Date of birth", /UMRN/];
    const order = labels.map((label) => screen.getByLabelText(label));
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    const folds = within(form).getByTestId("ward-add-patient-more-details");
    for (const id of ["contact", "care", "culture"]) {
      const fold = within(folds).getByTestId(`ward-add-patient-fold-${id}`);
      expect(fold.tagName).toBe("DETAILS");
      expect(fold).not.toHaveAttribute("open");
    }
    // Note 3 (Josh, 8 Nov 2026): each closed fold names what it holds; the card says it is optional.
    expect(within(folds).getByTestId("ward-add-patient-fold-contact-summary")).toHaveTextContent(
      "Phones, email, address",
    );
    expect(container.querySelector("select, input[type='date']")).toBeNull();
  });
});
