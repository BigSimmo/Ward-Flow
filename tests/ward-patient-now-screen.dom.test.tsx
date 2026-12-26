import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  // D-39: an old raw-id link is redirected; the stand-in throws so a test can read where it went.
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  usePathname: () => "/bedchart/people/WF-009",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

import { PatientNowScreen } from "@/components/ward-management/patients/patient-now-screen";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { movementById, referrals } from "@/components/ward-management/ward-movements";
import { wardPatients } from "@/components/ward-management/ward-patients-seed";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR, edById, unitById } from "@/components/ward-management/ward-sites";
import { clock } from "@/components/ward-management/patients/patient-now-records";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { patientHref, raiseReferralHref } from "@/components/ward-management/shell/ward-facade";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";

function expectedPatient(id: string) {
  const state = seedWardFlowState();
  return resolveSubjectPatient(
    state.movements.find((movement) => movement.id === id)!,
    state,
  );
}

/**
 * Antigravity built this screen (`docs/ward-flow-task-ledger.md` §7.7 does not name it directly,
 * but it is the route's default renderer at `/bedchart/people/[patientId]`) and left it
 * uncommitted; this file proves what it renders now that the ward/site names it states are read
 * from `ward-sites.ts` rather than typed a second time (`tests/ward-flow-data-boundary.test.ts`)
 * and the "every figure is invented" disclosure carries its own marker sentence
 * (`tests/ward-provenance-sentences-carry-their-own-marker.test.ts`).
 *
 * P1-1/P1-2 (owner, 2026-09-17): a `movementId`/`patientId` this screen holds no record for must
 * never fall back to showing WF-009's story, and the legal form and its deadline must come from
 * the live movement — never a hand-written code or a `now + <offset>` clock. Both are proved
 * below, alongside the routing-level fix in `page.tsx` that keeps an unknown id off this screen
 * entirely.
 */
function renderScreen(props: Parameters<typeof PatientNowScreen>[0] = {}) {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PatientNowScreen {...props} />
    </WardFlowProvider>,
  );
}

async function renderPersonRoute(
  id: string,
  searchParams: Record<string, string | undefined> = {},
): Promise<ReactElement> {
  const { default: WardPersonPage } = await import("@/app/bedchart/people/[patientId]/page");
  const element = await WardPersonPage({
    // D-39: links carry the address code, so the route is opened the way a link opens it.
    params: Promise.resolve({ patientId: encodeRecordAddress(id) }),
    searchParams: Promise.resolve(searchParams),
  });
  render(<WardFlowProvider initialNow={NOW_ANCHOR}>{element as ReactElement}</WardFlowProvider>);
  return element as ReactElement;
}

function explicitIdentity(id: string) {
  const movement = movementById(id)!;
  const patientId = movement.patientId ?? referrals.find((referral) => referral.id === movement.referralId)?.patientId;
  const patient = wardPatients.find((item) => item.id === patientId);
  return patient ? `${patient.familyName}, ${patient.givenName}` : "Patient not recorded";
}

describe("the patient-now screen", () => {
  it("opens and dismisses the on-demand arrival and document dialogs", async () => {
    renderScreen({ movementId: "WF-004" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("ward-patient-transport-row"));
    fireEvent.click(screen.getByText("Arrival plan & transport documents"));
    const arrivalAction = screen.getByTestId("ward-patient-update-arrival-btn");
    arrivalAction.focus();
    fireEvent.click(arrivalAction);
    const arrivalDialog = await screen.findByRole("dialog", { name: "Update arrival time & transport" });
    // The shared modal contract enters the first control after the lazy chunk mounts.
    await waitFor(() => expect(within(arrivalDialog).getByRole("button", { name: "Close" })).toHaveFocus());
    expect(within(arrivalDialog).getByRole("button", { name: "Save" })).toBeInTheDocument();
    fireEvent.click(within(arrivalDialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Update arrival time & transport" })).not.toBeInTheDocument();
    await waitFor(() => expect(arrivalAction).toHaveFocus());

    const documentAction = screen.getByTestId("ward-patient-upload-forms-btn");
    documentAction.focus();
    fireEvent.click(documentAction);
    const documentDialog = await screen.findByRole("dialog", { name: "Record document details" });
    await waitFor(() => expect(within(documentDialog).getByRole("button", { name: "Close" })).toHaveFocus());
    expect(within(documentDialog).getByRole("button", { name: "Record document details" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    fireEvent.click(within(documentDialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Record document details" })).not.toBeInTheDocument();
    await waitFor(() => expect(documentAction).toHaveFocus());
  });

  it("keeps the status verdict and the gate that blocks together when switching records", () => {
    const { unmount } = renderScreen({ movementId: "WF-009" });
    expect(screen.getByTestId("ward-person-screen")).toHaveAttribute("data-patient-mode", "find");
    expect(screen.getByTestId("ward-patient-status-verdict")).toHaveTextContent("Cannot move");
    expect(within(screen.getByTestId("ward-patient-gate-bed")).getByRole("button")).toBeInTheDocument();
    unmount();

    renderScreen({ movementId: "WF-004" });
    expect(screen.getByTestId("ward-person-screen")).toHaveAttribute("data-patient-mode", "held");
    // Audit A4-1 (13 Oct 2026): WF-004's pull has lapsed, so the card says so and the bed gate
    // offers Move or release, rather than a green tick and "Ready to move".
    expect(screen.getByTestId("ward-patient-status-verdict")).toHaveTextContent("Pull expired, bed still pulled");
    expect(screen.getByTestId("ward-patient-gate-bed")).toHaveTextContent(/Pull expired/);
    expect(screen.getByTestId("ward-patient-gate-transport")).toBeInTheDocument();
  });

  // Owner ruling & user request: remove obsolete movement record / perspective switchers and purge WF ids
  it("removes the obsolete movement record switcher and purges synthetic WF ids from user labels", () => {
    renderScreen();
    expect(screen.queryByRole("group", { name: "Movement record" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Perspective view" })).not.toBeInTheDocument();
    for (const id of ["WF-009", "WF-004"]) {
      expect(screen.queryByRole("button", { name: id })).not.toBeInTheDocument();
      expect(screen.queryByText(new RegExp(`\\(${id}\\)`, "u"))).not.toBeInTheDocument();
    }
  });

  it("does not offer an invalid movement link for a person without a linked movement", () => {
    // PT-005 has no record of any kind since the seed-link work (T1-T3, 25 Sept 2026) gave PT-001 one.
    renderScreen({ patientId: "PT-005" });
    const summary = within(screen.getByRole("region", { name: "Patient summary" }));
    expect(screen.getByTestId("ward-patient-status-verdict")).toHaveTextContent("Not currently active");
    expect(summary.queryByRole("link", { name: "Open the movement" })).not.toBeInTheDocument();
  });

  it("distinguishes a patient record without asserting active community care", () => {
    renderScreen({ patientId: "PT-005" });
    const root = screen.getByTestId("ward-person-screen");
    expect(within(root).getByRole("link", { name: "New referral" })).toHaveAttribute(
      "href",
      raiseReferralHref({ patientId: "PT-005" }),
    );
    // Nothing is open, so no stepper and no Live chip. Redesign (1 Nov 2026): the tab stays Now, and
    // the record row under the status card opens each tab. PT1 (3 Nov 2026): Not active uses the same
    // dark band as every state, with the at a glance row, and Record CTO sits beside New referral.
    expect(screen.getByTestId("ward-person-identity")).not.toHaveAttribute("data-quiet", "true");
    expect(within(root).getByTestId("ward-patient-glance")).toBeInTheDocument();
    expect(within(root).getByTestId("ward-person-record-cto")).toHaveTextContent("Record CTO");
    expect(screen.getByTestId("ward-patient-mode-pill")).toHaveTextContent(/^Not active$/);
    expect(root).toHaveAttribute("data-bedflow", "inactive");
    expect(within(root).queryByRole("list", { name: /The seven stages/ })).not.toBeInTheDocument();
    expect(within(root).getByRole("tab", { name: "Now" })).toBeInTheDocument();
    expect(within(root).queryByText("Sarah Jenkins, RN (CNS)")).not.toBeInTheDocument();
    const record = within(within(root).getByRole("region", { name: "Patient record" }));
    expect(record.getByRole("heading", { name: "The record" })).toBeInTheDocument();
    fireEvent.click(record.getByRole("button", { name: /^Details/ }));
    expect(within(root).getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");
  });

  it("has the page shell for the default movement record (WF-009)", () => {
    renderScreen();
    const root = screen.getByTestId("ward-person-screen");
    expect(root).toBeInTheDocument();
    expect(root).toHaveAttribute("data-ward-design", "v6");
    // Scoped to the identity block — the "Details" tab pane also states the name, present in the
    // DOM but visually hidden, so an unscoped query throws on multiple matches.
    expect(
      within(screen.getByTestId("ward-person-identity")).getByText(explicitIdentity("WF-009")),
    ).toBeInTheDocument();
    expect(within(root).queryByText("Cannot be moved. Two things are missing.")).not.toBeInTheDocument();
    expect(within(root).queryByText("All gates cleared")).not.toBeInTheDocument();
    expect(within(root).queryByText("Ready for transfer")).not.toBeInTheDocument();
    // The verdict counts only gates the record proves clear.
    expect(screen.getByTestId("ward-patient-status-verdict")).toHaveTextContent("Cannot move");
    expect(within(root).getByRole("img", { name: /of 3 clear/ })).toBeInTheDocument();
  });

  it("states ward and emergency department names read from the data layer, not typed a second time", () => {
    renderScreen();
    const root = screen.getByTestId("ward-person-screen");
    // Proves the fix live, not just statically: the exact strings ward-sites.ts owns for these
    // ids are what actually renders, so a rename there would be caught by this test moving with it.
    const movement = movementById("WF-009")!;
    expect(within(root).getAllByText(edById(movement.originEdId)!.name).length).toBeGreaterThan(0);
    if (movement.acceptedUnitId) {
      expect(within(root).getAllByText(unitById(movement.acceptedUnitId)!.name).length).toBeGreaterThan(0);
    }
  });

  // A-46 (Josh's approved picture, 26 Dec 2026): one inset notice, always last on the page. The page's
  // own second sentence went; the shared footer carries the synthetic-data statement.
  it("declares its data synthetic once, in the shared footer that ends the page", () => {
    renderScreen();
    const root = screen.getByTestId("ward-person-screen");
    const footer = within(root).getByTestId("ward-patient-now-governance");
    expect(footer).toHaveTextContent(/Synthetic data only · Not approved for clinical use/);
    expect(root.lastElementChild).toBe(footer);
    expect(within(root).queryByText(/on this screen is invented/i)).toBeNull();
  });

  // NEW-8: the tile left out the charts attached to the referral, so it said 0 beside a tab saying 2.
  it("shows the same document count on the Documents tile as on its tab", () => {
    renderScreen({ patientId: "PT-089" });
    const tab = screen.getByRole("tab", { name: /Documents/ });
    const count = tab.textContent!.replace(/\D/g, "");
    expect(Number(count)).toBeGreaterThan(0);
    expect(
      within(screen.getByRole("region", { name: "Patient record" })).getByRole("button", { name: /Documents/ }),
    ).toHaveTextContent(count);
  });

  // NEW-6: the pill left out wards that had already declined, so it read "0 fit" above six "Fits" rows.
  it("counts the same wards in the Ask wards pill as under Fits, bed ready", () => {
    renderScreen({ movementId: "WF-009" });
    fireEvent.click(screen.getAllByRole("button", { name: /^Destination/ })[0]!);
    const region = screen.getByRole("region", { name: "Ask wards" });
    const listed = () =>
      within(within(region).getByRole("group", { name: "Fits, bed ready" })).getAllByRole("checkbox").length;
    expect(listed()).toBeGreaterThan(1);
    expect(region).toHaveTextContent(`${listed()} fit, bed ready`);
    // Searching narrows both together.
    fireEvent.change(within(region).getByRole("searchbox"), { target: { value: "Graylands" } });
    expect(listed()).toBe(1);
    expect(region).toHaveTextContent("1 fits, bed ready");
  });

  it("switches to WF-004 and displays its explicitly linked identity", () => {
    renderScreen({ movementId: "WF-004" });
    const root = screen.getByTestId("ward-person-screen");
    expect(within(root).queryByText("Nothing is holding this movement up.")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-status-verdict")).not.toHaveTextContent("Cannot move");
    expect(within(root).queryByText("Cannot be moved. Two things are missing.")).not.toBeInTheDocument();
    // P1-1: WF-004 is its own person, not WF-009's story replayed under a different button.
    expect(
      within(screen.getByTestId("ward-person-identity")).getByText(explicitIdentity("WF-004")),
    ).toBeInTheDocument();
  });

  it("does not retain a person route's identity when switching to another person's movement", () => {
    // Since the seed-link work (T1-T3, 25 Sept 2026) every movement names a patient, so the switch
    // is to WF-004, which belongs to someone else (PT-046), from PT-005, who has no record at all.
    const original = wardPatients.find((patient) => patient.id === "PT-005")!;
    const movement = movementById("WF-004")!;
    expect(movement.patientId).toBeDefined();
    expect(movement.patientId).not.toBe(original.id);
    const { rerender } = renderScreen({ patientId: original.id });
    const root = screen.getByTestId("ward-person-screen");
    expect(within(root).getAllByText(original.umrn).length).toBeGreaterThan(0);
    rerender(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <PatientNowScreen movementId="WF-004" />
      </WardFlowProvider>,
    );
    expect(within(root).queryByText(original.umrn)).not.toBeInTheDocument();
    expect(within(root).queryByText(original.dateOfBirth)).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("ward-person-identity")).getByText(explicitIdentity("WF-004")),
    ).toBeInTheDocument();
  });

  it("shows the person's recorded catchment without inventing a movement age band or owner", () => {
    // PT-005 has no record of any kind since the seed-link work (T1-T3, 25 Sept 2026) gave PT-001 one.
    const patient = wardPatients.find((item) => item.id === "PT-005")!;
    renderScreen({ patientId: patient.id });
    fireEvent.click(screen.getByRole("tab", { name: /Details/u }));
    const pane = document.getElementById("pnpane-details")!;
    const fact = (label: string) => within(pane).getByText(label, { selector: "dt" }).nextElementSibling;
    expect(fact("Catchment community team")).toHaveTextContent(patient.catchmentCommunityTeam!);
    // Redesign (1 Nov 2026): absent facts are left out, never filled with a guess.
    expect(within(pane).queryByText("Age band", { selector: "dt" })).not.toBeInTheDocument();
    expect(within(pane).queryByText("Health service", { selector: "dt" })).not.toBeInTheDocument();
    expect(within(pane).queryByText("Owner", { selector: "dt" })).not.toBeInTheDocument();
  });

  it("does not mark earlier stages complete when a later-stage fixture has no transition history", () => {
    const movement = movementById("WF-004")!;
    expect(movement.stageChanges).toEqual([]);
    expect(movement.stage).not.toBe("referred");
    renderScreen({ movementId: movement.id });
    // PT1 round 3: the seven stages sit one tap away behind the journey line.
    fireEvent.click(screen.getByTestId("ward-patient-stages-toggle"));
    const journey = screen.getByRole("list", { name: /The seven stages/ });
    expect(journey.querySelector('[data-s="done"]')).toBeNull();
    expect(journey.querySelector('[data-s="recorded"]')).toBeNull();
    expect(journey.querySelector('[data-s="now"]')).toHaveTextContent("since referral"); // N-09, 26 Dec 2026
    expect(journey).not.toHaveTextContent(/ here/);
    expect(within(journey).queryByText("Recorded", { exact: true })).not.toBeInTheDocument();
  });

  it("switches tabs and renders the History panel's presentations", () => {
    renderScreen();
    const root = screen.getByTestId("ward-person-screen");
    fireEvent.click(within(root).getByRole("tab", { name: /History/u }));
    const historyPane = document.getElementById("pnpane-history");
    expect(historyPane).not.toBeNull();
    expect(historyPane).not.toHaveAttribute("hidden");
    expect(within(historyPane as HTMLElement).getByRole("heading", { name: "Episodes of care" })).toBeInTheDocument();
    expect(
      within(historyPane as HTMLElement).getByRole("heading", { name: "Current presentation" }),
    ).toBeInTheDocument();
  });

  it("every control is a real link or a wired button — none says 'Not wired in this prototype'", () => {
    renderScreen();
    const root = screen.getByTestId("ward-person-screen");
    expect(within(root).queryByText(/not wired in this prototype/iu)).not.toBeInTheDocument();
  });

  it("uses resolved WF-004 details without the old unrelated fallback identity", () => {
    renderScreen({ movementId: "WF-004" });
    const root = screen.getByTestId("ward-person-screen");
    fireEvent.click(within(root).getByRole("tab", { name: /Details/u }));
    const detailsPane = document.getElementById("pnpane-details") as HTMLElement;
    // Every one of these was a hand-invented fallback shown as if it were this person's own
    // record, sourced from an unrelated `patients[0]` this movement has no link to at all.
    expect(within(detailsPane).queryByText(/No\. 14, Mandurah/i)).not.toBeInTheDocument();
    expect(within(detailsPane).queryByText(/Dr K\. Sunder/i)).not.toBeInTheDocument();
    expect(
      within(detailsPane).queryByText(/Involuntary patient under the Mental Health Act 2014/i),
    ).not.toBeInTheDocument();
    expect(within(detailsPane).queryByText("UM100009")).not.toBeInTheDocument();
    expect(within(detailsPane).queryByText("1988-03-14")).not.toBeInTheDocument();
    expect(within(root).queryByText(/Gender identity is not held separately/i)).not.toBeInTheDocument();
    // The same resolved prototype identity is used in the detail pane and operational lists.
    expect(within(detailsPane).getByText("UMRN", { selector: "dt" }).nextElementSibling).toHaveTextContent(
      expectedPatient("WF-004").patient?.umrn ?? "Not recorded",
    );
  });

  it("WF-004 shows the live movement's own legal form and its typed deadline, never a computed one", () => {
    renderScreen({ movementId: "WF-004" });
    const root = screen.getByTestId("ward-person-screen");

    const movement = movementById("WF-004")!;
    expect(movement.legalForm).toBeDefined();
    expect(movement.legalForm!.dueAt).toBeDefined();
    // The live fixture carries Form 4C, not the screen's old hand-written "Form 4A" — proving
    // this against the fixture itself means a future change to WF-004's authored form is caught
    // here rather than leaving a stale expectation green.
    const expectedFormName = legalFormName(movement.legalForm!);
    const expectedDue = clock(movement.legalForm!.dueAt!);
    // The record tabs mount when first opened and stay mounted: open History and Documents.
    fireEvent.click(within(root).getByRole("tab", { name: /^History/u }));
    fireEvent.click(within(root).getByRole("tab", { name: /^Documents/u }));

    expect(
      within(root).getAllByText(new RegExp(expectedFormName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).length,
    ).toBeGreaterThan(0);
    expect(within(root).getAllByText(new RegExp(expectedDue)).length).toBeGreaterThan(0);
    expect(within(root).queryByText(/Form 4A/)).not.toBeInTheDocument();
    // D5: no legal time on this screen is computed from `now`.
    expect(within(root).queryByText("12:42")).not.toBeInTheDocument();
  });

  it("leaves Back to the header: the record has no back control of its own", () => {
    renderScreen();
    const root = screen.getByTestId("ward-person-screen");
    expect(within(root).queryByTestId("ward-patient-back-button")).not.toBeInTheDocument();
    expect(within(root).queryByTestId("ward-patient-phone-movements-back")).not.toBeInTheDocument();
  });
});

describe("the ward person route", () => {
  it("sends an old raw-id person link on to its coded address, keeping the query (D-39)", async () => {
    const { default: WardPersonPage } = await import("@/app/bedchart/people/[patientId]/page");
    await expect(
      WardPersonPage({
        params: Promise.resolve({ patientId: "PT-005" }),
        searchParams: Promise.resolve({ view: "governed" }),
      }),
    ).rejects.toThrow(`NEXT_REDIRECT ${patientHref("PT-005")}?view=governed`);
  });
  it("says Patient not found for an id PATIENT_NOW_RECORDS holds no story for", async () => {
    await renderPersonRoute("PT-9999-does-not-exist");
    expect(screen.getByRole("heading", { name: "Patient not found" })).toBeInTheDocument();
    // The identity block is what proves the rich screen did not render another patient's story
    // under this unrelated id, and the not-found page echoes no internal id.
    expect(screen.queryByTestId("ward-person-identity")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("PT-9999");
  });

  it("renders the dynamic PatientNowScreen for a live WF- movement not in PATIENT_NOW_RECORDS", async () => {
    await renderPersonRoute("WF-005");
    expect(screen.queryByRole("heading", { name: "Patient not found" })).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-person-identity")).toBeInTheDocument();
    // WF-005 names its patient since the seed-link work, so the identity is that person, not the id.
    expect(
      within(screen.getByTestId("ward-person-identity")).getByText(explicitIdentity("WF-005")),
    ).toBeInTheDocument();
  });

  it("says Patient not found for an unknown WF- id that does not exist in movements", async () => {
    await renderPersonRoute("WF-9999-does-not-exist");
    expect(screen.getByRole("heading", { name: "Patient not found" })).toBeInTheDocument();
    expect(screen.queryByTestId("ward-person-identity")).not.toBeInTheDocument();
  });

  it("renders the live linked identity at a movement id", async () => {
    await renderPersonRoute("WF-009");
    expect(
      within(screen.getByTestId("ward-person-identity")).getByText(explicitIdentity("WF-009")),
    ).toBeInTheDocument();
  });

  it("ignores the retired ?view=governed and shows the one patient record (Josh, 21 Oct 2026)", async () => {
    await renderPersonRoute("WF-004", { view: "governed" });
    expect(screen.getByTestId("ward-person-identity")).toBeInTheDocument();
  });
});

describe("the written history on a sample scenario is labelled as an example", () => {
  it("shows an Example history label beside the presentations it lists (Josh, 25 Sept 2026)", () => {
    renderScreen();
    fireEvent.click(screen.getByRole("tab", { name: /^History/u }));
    expect(screen.getByTestId("pn-history-example-label").textContent).toBe("Example history");
  });

  it("opens the patient's chronology from History in one tap (remaining-pages audit ops-17)", () => {
    renderScreen({ movementId: "WF-009" });
    fireEvent.click(screen.getByRole("tab", { name: /^History/u }));
    const link = screen.getByTestId("pn-history-chronology");
    expect(link).toHaveTextContent("Chronology");
    expect(link.getAttribute("href")).toMatch(/^\/bedchart\/reports\/chronology\?patient=[A-Za-z0-9-]+$/u);
  });
});
