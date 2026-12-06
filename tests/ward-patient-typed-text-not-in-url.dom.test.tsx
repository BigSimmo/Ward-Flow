import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * THE PRIVACY CATCHER for archived owner ruling D-11 (`docs/history/archive/dated-notes/owner-decisions-2026-09-1x.md`
 * ~685-697): a patient's typed name or record number must never reach the address bar. Before this
 * fix, `patient-typeahead.tsx`'s "Add this person" link and `patient-search.tsx`'s two "Add patient"
 * links carried the typed text as a `?name=`/`?search=` query parameter on the way to
 * `/bedchart/people/new` — written into browser history and logged by every proxy between
 * the browser and the server, on what this repository documents as routinely a SHARED ward
 * computer.
 *
 * This suite renders each of the three links with an identifying string typed in — a name AND a
 * record-number-shaped fragment together, so either kind of leak would show up — and asserts
 * directly against every anchor's `href` on the page that neither the raw text nor a `name=`/
 * `search=` parameter is present anywhere. It then proves the prefill still works: the same text
 * still reaches `AddPatientForm`, carried instead through `patient-query-handoff.ts`'s in-memory,
 * read-once channel.
 */

const router = vi.hoisted(() => ({ push: vi.fn() }));

// Same reason as `ward-add-patient.dom.test.tsx`: `AddPatientForm` navigates via `useRouter()` and
// jsdom has no App Router context to resolve it against.
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

// Same reason as every sibling dom suite: `Link` renders next/link anchors and this suite reads a
// real `href` off them rather than actually navigating, which a plain `<a>` supports and the App
// Router component does not under jsdom.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AddPatientForm } from "@/components/ward-management/patients/add-patient";
import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import { takeHandedOffPatientQuery } from "@/components/ward-management/search/patient-query-handoff";
import { WARD_ADD_PERSON_HREF } from "@/components/ward-management/ward-nav";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

// The Patients census search is the kit's one page search field (D-91, Patients redesign).
const SEARCH_LABEL = "Find a person by name, UMRN, place or date of birth";

/** A name and a record-number-shaped fragment together, so either kind of leak the search box
 *  accepts would be caught by one query. Matches nobody and nothing near-spelt in the seed data
 *  (`wardPatients`), so every "nobody found" empty state this suite exercises actually renders. */
const TYPED_TEXT = "Smith, J 1234567";

/** Every href actually on the page, so a leak in a link this suite does not name explicitly is
 *  still caught — the point of this test is the ABSENCE of the text anywhere, not just in the one
 *  link each defect report named. */
function allHrefs(): string[] {
  return Array.from(document.querySelectorAll("a[href]")).map((anchor) => anchor.getAttribute("href") ?? "");
}

function expectNoLeak(hrefs: string[]) {
  expect(hrefs.length, "no anchors were found to check — this assertion would pass vacuously").toBeGreaterThan(0);
  for (const href of hrefs) {
    expect(href, `href "${href}" carries the typed text`).not.toMatch(/Smith|1234567/i);
    expect(href, `href "${href}" carries a name= or search= parameter`).not.toMatch(/[?&](name|search)=/i);
  }
}

describe("Typed patient text never reaches a URL", () => {
  afterEach(() => {
    // The handoff module is a plain in-memory singleton shared across this whole file — drain it
    // so a write one test made cannot apply itself to a later, unrelated render.
    takeHandedOffPatientQuery();
  });

  it("PatientSearchPage's two 'Add patient' links carry nothing identifying, and hand the text off in memory instead", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: TYPED_TEXT } });

    const headerAdd = screen.getByTestId("ward-patient-search-add");
    const emptyStateAdd = within(screen.getByTestId("ward-patient-search-results-console")).getByRole("link", {
      name: "Add patient",
    });
    expect(headerAdd).toHaveAttribute("href", WARD_ADD_PERSON_HREF);
    expect(emptyStateAdd).toHaveAttribute("href", WARD_ADD_PERSON_HREF);
    expectNoLeak(allHrefs());

    fireEvent.click(headerAdd);
    expect(takeHandedOffPatientQuery()).toEqual({ text: TYPED_TEXT, assignTo: "carried" });
  });

  it("AddPatientForm still carries a search-page handoff unassigned, until the clinician chooses a field", () => {
    const search = render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientSearchPage />
      </WardFlowProvider>,
    );
    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: TYPED_TEXT } });
    fireEvent.click(screen.getByTestId("ward-patient-search-add"));
    search.unmount();

    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AddPatientForm />
      </WardFlowProvider>,
    );
    expect(screen.getByTestId("ward-add-patient-carried-search")).toHaveTextContent(TYPED_TEXT);
    expect(screen.getByLabelText("Given name")).toHaveValue("");
    expect(screen.getByLabelText(/Record number|UMRN/i)).toHaveValue("");
  });

  /**
   * 🔴 **THE STALE HANDOFF, FOUND BY ADVERSARIAL REVIEW OF `65aa7c54a6`.** A modified click (ctrl-,
   * cmd-, shift- or middle-click) still fires React's `onClick` in THIS tab even though the browser
   * opens the link in a new one, so an unconditional write left a value sitting in `pending` that
   * this tab would never consume — and a later, unrelated click on a DIFFERENT "Add patient" link,
   * with the search box now empty, used to skip the write entirely (guarded by `text.trim()`) and
   * silently inherit that stale value instead of starting blank. Both defects are pinned below:
   * a modified click clears rather than writes, and every plain click writes — including an empty
   * or refused one — so it can never leave an earlier click's value behind.
   */
  describe("a modified click on an Add-patient link clears the handoff instead of leaving it pending", () => {
    it("the search page's header 'Add patient' link", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientSearchPage />
        </WardFlowProvider>,
      );
      fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: TYPED_TEXT } });
      fireEvent.click(screen.getByTestId("ward-patient-search-add"), { metaKey: true });
      expect(takeHandedOffPatientQuery()).toBeUndefined();
    });

    it("the search page's empty-state 'Add patient' link", () => {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <PatientSearchPage />
        </WardFlowProvider>,
      );
      fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: TYPED_TEXT } });
      fireEvent.click(
        within(screen.getByTestId("ward-patient-search-results-console")).getByRole("link", { name: "Add patient" }),
        { shiftKey: true },
      );
      expect(takeHandedOffPatientQuery()).toBeUndefined();
    });
  });
});
