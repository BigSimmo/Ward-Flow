// tests/ward-planned-admissions-panel.dom.test.tsx
//
// The planned admissions panel on the Capacity screen (stream D): the short list of bookings,
// the agenda, and booking, cancelling and recording an arrival through the real provider.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@testing-library/jest-dom/vitest";

import { AlertsScreen } from "@/components/ward-management/alerts/alerts-screen";
import { PlannedAdmissionsPanel } from "@/components/ward-management/capacity/planned-admissions-panel";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { givePlannedBookingWhen } from "./helpers/planned-booking-when";

/**
 * Books an initials-only admission, converts it, then names the stay it became through both screen
 * resolvers. F-148: the sample books nobody by initials, so the test makes its own booking.
 */
function ConvertedStayNames() {
  const { admissions, plannedAdmissions = [], resolvePatientIdentity, dispatch } = useWardFlow();
  const patientOf = usePatientOf();
  const booking = plannedAdmissions.findLast((planned) => planned.initials !== null);
  const stay = admissions.find((admission) => admission.id === booking?.admissionId);
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          dispatch({
            type: "BOOK_PLANNED_ADMISSION",
            role: "coordinator",
            now: NOW_ANCHOR,
            initials: "rk",
            sex: "Female",
            gender: "Female",
            reason: "respite",
            unitId: "fre-adult-open",
            expectedArrivalAt: NOW_ANCHOR + 24 * 60,
            expectedStayDays: 7,
            legalStatus: "Voluntary",
            ageBand: "Adult",
            calendarDate: "2026-10-09",
          });
        }}
      >
        Book
      </button>
      <button
        type="button"
        onClick={() => {
          if (!booking) return;
          dispatch({
            type: "CONVERT_PLANNED_ADMISSION",
            role: "coordinator",
            now: NOW_ANCHOR,
            plannedAdmissionId: booking.id,
            unitId: "fre-adult-open",
          });
        }}
      >
        Convert
      </button>
      {stay ? (
        <>
          <p data-testid="provider-name">{resolvePatientIdentity(stay).displayName}</p>
          <p data-testid="hook-name">{patientOf(stay).displayName}</p>
        </>
      ) : null}
    </div>
  );
}

function renderPanel() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PlannedAdmissionsPanel now={NOW_ANCHOR} />
    </WardFlowProvider>,
  );
}

/** WT-13: a booking opens with no reason, ward or legal status chosen, so each test picks them. */
function chooseRequired() {
  for (const id of ["ward-planned-reason", "ward-planned-unit", "ward-planned-legal"]) {
    const select = screen.getByTestId(id) as HTMLSelectElement;
    const first = Array.from(select.options).find((option) => option.value !== "" && !option.disabled);
    if (select.value === "" && first) fireEvent.change(select, { target: { value: first.value } });
  }
  givePlannedBookingWhen();
}

describe("planned admissions panel", () => {
  it("opens the patient, reason, ward and legal status blank, and Book says what is missing", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    for (const id of ["ward-planned-patient", "ward-planned-reason", "ward-planned-unit", "ward-planned-legal"]) {
      expect(screen.getByTestId(id)).toHaveValue("");
    }
    // D-701: the day, time and stay are asked for too, never filled in for the person booking.
    expect(screen.getByTestId("ward-planned-day")).toHaveValue("");
    expect(screen.getByTestId("ward-planned-time")).toHaveValue("");
    expect(screen.getByTestId("ward-planned-stay")).toHaveValue(null);
    expect(screen.getByTestId("ward-planned-submit")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Choose the patient first")).toBeVisible();
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.queryByTestId("ward-planned-PA-01")).toBeNull();
  });

  it("books with the day, time and stay not known yet, and lists each as a gap (D-701)", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    chooseRequired();
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "ef" } });
    fireEvent.change(screen.getByTestId("ward-planned-day"), { target: { value: "unknown" } });
    expect(screen.getByTestId("ward-planned-time-unknown")).toBeChecked();
    expect(screen.getByTestId("ward-planned-time")).toBeDisabled();
    fireEvent.click(screen.getByTestId("ward-planned-stay-unknown"));
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    const row = screen.getByTestId("ward-planned-PA-01");
    expect(row).toHaveTextContent("Day and time not known yet");
    expect(row).toHaveTextContent("stay not known yet");
    // Changing it opens on the same gaps, never on a filled-in guess.
    fireEvent.click(within(row).getByRole("button", { name: "Change" }));
    expect(screen.getByTestId("ward-planned-day")).toHaveValue("unknown");
    expect(screen.getByTestId("ward-planned-stay-unknown")).toBeChecked();
  });

  it("lists the seeded bookings as a short list, flagging the overdue one", () => {
    renderPanel();
    // Device audit option A (11 Oct 2026): a short list with its count, and no 14-day strip.
    expect(screen.queryByTestId("ward-planned-strip")).toBeNull();
    expect(screen.getByTestId("ward-capacity-planned-admissions")).toHaveTextContent("3 booked");
    const list = screen.getByRole("list", { name: "Booked planned admissions" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByTestId("ward-planned-PA-SEED-03")).toHaveTextContent(/arrival not recorded/);
    // F-148: every sample booking names a synthetic person; none reads by initials.
    expect(screen.getByTestId("ward-planned-PA-SEED-01")).toHaveTextContent(/Mallowbrook/);
    expect(screen.getByTestId("ward-capacity-planned-admissions")).not.toHaveTextContent(/Initials/);
    // A linked patient is shown by name through the resolver, never by record id.
    expect(screen.getByTestId("ward-planned-PA-SEED-02")).not.toHaveTextContent("PT-007");
    // No booking id is ever shown.
    expect(document.body.textContent).not.toMatch(/PA-/);
  });

  it("shows a refusal from the eligibility gates without the booking id", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    chooseRequired();
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    // RR-25 (clinical sitting 26 Dec 2026): the age group starts blank and must be chosen.
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "cd" } });
    fireEvent.change(screen.getByTestId("ward-planned-unit"), { target: { value: "fsh-adult-secure" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    fireEvent.click(within(screen.getByTestId("ward-planned-PA-01")).getByRole("button", { name: "Arrived" }));
    fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
    expect(screen.getByTestId("ward-planned-refusal")).toHaveTextContent(
      /cannot take this patient\. Choose another ward/,
    );
    expect(screen.getByTestId("ward-planned-PA-01")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/PA-/);
  });

  it("records a picked gender on an initials-only booking, so a matching single-sex ward takes it", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    chooseRequired();
    // A linked patient's gender is shown from the record, never picked.
    expect(screen.queryByTestId("ward-planned-gender")).toBeNull();
    // The patient list opens blank; once one is chosen, their recorded gender is shown.
    expect(screen.queryByTestId("ward-planned-record-gender")).toBeNull();
    const patient = screen.getByTestId("ward-planned-patient") as HTMLSelectElement;
    expect(patient.value).toBe("");
    fireEvent.change(patient, { target: { value: patient.options[1]!.value } });
    expect(screen.getByTestId("ward-planned-record-gender")).toHaveTextContent(/patient record/);
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    expect(screen.queryByTestId("ward-planned-record-gender")).toBeNull();
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "cd" } });
    fireEvent.change(screen.getByTestId("ward-planned-sex"), { target: { value: "Male" } });
    fireEvent.change(screen.getByTestId("ward-planned-gender"), { target: { value: "Male" } });
    fireEvent.change(screen.getByTestId("ward-planned-unit"), { target: { value: "fsh-adult-secure" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    fireEvent.click(within(screen.getByTestId("ward-planned-PA-01")).getByRole("button", { name: "Arrived" }));
    fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
    expect(screen.queryByTestId("ward-planned-refusal")).toBeNull();
    expect(screen.queryByTestId("ward-planned-PA-01")).toBeNull();
  });

  it("names the person on the overdue row in Alerts, never the booking id", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AlertsScreen />
      </WardFlowProvider>,
    );
    // F-148: the sample's overdue booking names a synthetic person on file.
    expect(document.body.textContent).toMatch(/Kindlewater/);
    expect(document.body.textContent).not.toMatch(/Initials RK/);
    expect(document.body.textContent).not.toMatch(/PA-SEED/);
    for (const link of Array.from(document.querySelectorAll("a[href]")))
      expect(link.getAttribute("href")).not.toMatch(/PA-/);
  });

  it("books initials only, and refuses initials that are not one to three letters", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    chooseRequired();
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "Alice" } });
    // WF-07: Book stays disabled for over-long initials and names the real cause (no submit 422).
    expect(screen.getByTestId("ward-planned-submit")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(/at most three letters/i)).toBeVisible();

    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "x.y" } });
    fireEvent.change(screen.getByTestId("ward-planned-sex"), { target: { value: "Female" } });
    fireEvent.change(screen.getByTestId("ward-planned-reason"), { target: { value: "planned_ect" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.queryByTestId("ward-planned-form-refusal")).toBeNull();
    const booked = screen.getByTestId("ward-planned-PA-01");
    expect(booked).toHaveTextContent("Initials XY");
    expect(booked).toHaveTextContent("Planned ECT");
  });

  it("cancels a booking with a listed reason, and records an arrival", () => {
    renderPanel();
    fireEvent.click(within(screen.getByTestId("ward-planned-PA-SEED-01")).getByRole("button", { name: "Cancel" }));
    // Audit 1 (WP-12): no reason is chosen for the coordinator, and Cancel booking waits for one.
    expect(screen.getByTestId("ward-planned-cancel-reason")).toHaveValue("");
    fireEvent.click(screen.getByTestId("ward-planned-cancel-confirm"));
    expect(screen.getByTestId("ward-planned-PA-SEED-01")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("ward-planned-cancel-reason"), { target: { value: "rebooked" } });
    fireEvent.click(screen.getByTestId("ward-planned-cancel-confirm"));
    expect(screen.queryByTestId("ward-planned-PA-SEED-01")).toBeNull();

    fireEvent.click(within(screen.getByTestId("ward-planned-PA-SEED-03")).getByRole("button", { name: "Arrived" }));
    // Finding 185: the arrival identity check comes first, as on a movement. Not yet changes nothing
    // (audit four #45: the dialog's words are "Record check-in" and "Not yet").
    expect(screen.getByTestId("ward-planned-arrival-identity-check")).toHaveTextContent(/^Name.+UMRN.+Date of birth/u);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not yet" }));
    expect(screen.getByTestId("ward-planned-PA-SEED-03")).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("ward-planned-PA-SEED-03")).getByRole("button", { name: "Arrived" }));
    fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
    expect(screen.queryByTestId("ward-planned-PA-SEED-03")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("keeps an overdue booking's own day when it is changed, and saves other edits", () => {
    renderPanel();
    fireEvent.click(within(screen.getByTestId("ward-planned-PA-SEED-03")).getByRole("button", { name: "Change" }));
    // Seed: due 09:30 today and already past. The form shows that day and time, not "now".
    expect(screen.getByTestId("ward-planned-day")).toHaveValue("0");
    expect(screen.getByTestId("ward-planned-time")).toHaveValue("9:30 am");
    fireEvent.change(screen.getByTestId("ward-planned-stay"), { target: { value: "9" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.queryByTestId("ward-planned-form-refusal")).toBeNull();
    expect(screen.getByTestId("ward-planned-PA-SEED-03")).toHaveTextContent(/arrival not recorded/);
  });

  it("refuses an expected stay that is not a whole number of days, with a message", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    chooseRequired();
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "gh" } });
    fireEvent.change(screen.getByTestId("ward-planned-stay"), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.getByTestId("ward-planned-form-refusal")).toHaveTextContent(
      /Enter the expected stay as a whole number of days/,
    );
    expect(screen.queryByTestId("ward-planned-PA-01")).toBeNull();
  });

  it("opens the overdue booking in the Alerts panel with its own facts, not a movement's", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AlertsScreen />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: / for .*Kindlewater.*$/ })[0]!);
    const drawer = screen.getByRole("complementary", { name: "Selected alert" });
    expect(drawer).toHaveTextContent(/Kindlewater/);
    const booking = within(drawer).getByTestId("alerts-drawer-booking");
    expect(booking).toHaveTextContent("Legal status");
    expect(booking).toHaveTextContent("Voluntary");
    expect(booking).toHaveTextContent("Planned ward");
    expect(drawer).not.toHaveTextContent("Emergency Dept");
    expect(drawer).not.toHaveTextContent("Declines logged");
    expect(drawer.textContent).not.toMatch(/PA-SEED/);
  });

  it("names a converted initials-only stay through the provider's resolver and usePatientOf", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ConvertedStayNames />
      </WardFlowProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Book" }));
    fireEvent.click(screen.getByRole("button", { name: "Convert" }));
    expect(screen.getByTestId("provider-name")).toHaveTextContent("Initials RK");
    expect(screen.getByTestId("hook-name")).toHaveTextContent("Initials RK");
    expect(document.body.textContent).not.toMatch(/Name not recorded/);
  });
});

/** The panel as a signed-in desk sees it: inside the browser's access projection. */
function renderScopedPanel() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardAccessScope>
        <PlannedAdmissionsPanel now={NOW_ANCHOR} />
      </WardAccessScope>
    </WardFlowProvider>,
  );
}

// Josh, 27 Oct 2026: every desk that reads Capacity sees the bookings, offered only the steps its role takes.
describe("planned admissions panel for a desk that does not book", () => {
  afterEach(() => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", null);
      resetWardAccessStoreForTests();
    });
  });

  it("shows the executive the bookings with nobody named and no Book, Change, Cancel or Arrived", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "executive", scope: { kind: "statewide" } });
    });
    renderScopedPanel();
    expect(screen.queryByTestId("ward-planned-book")).toBeNull();
    const list = screen.getByRole("list", { name: "Booked planned admissions" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row).toHaveTextContent("Name not shown to this desk");
      expect(within(row).queryByRole("button")).toBeNull();
    }
  });

  it("keeps Book for a bed manager, who may book", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "bed_manager", scope: { kind: "site", siteCode: "RPH" } });
    });
    renderScopedPanel();
    expect(screen.getByTestId("ward-planned-book")).toBeInTheDocument();
    // Through the browser's own access projection: the site's bookings, and only the site's.
    expect(screen.getByTestId("ward-planned-PA-SEED-01")).toBeInTheDocument();
    expect(screen.queryByTestId("ward-planned-PA-SEED-02")).toBeNull();
  });
});

it("distinguishes existing patients by record number and carries the selected identity into booking review", () => {
  renderPanel();
  fireEvent.click(screen.getByTestId("ward-planned-book"));
  const select = screen.getByTestId("ward-planned-patient") as HTMLSelectElement;
  const option = Array.from(select.options).find((candidate) => candidate.value !== "" && !candidate.disabled)!;
  expect(option.textContent).toMatch(/UM\d{6}/);
  fireEvent.change(select, { target: { value: option.value } });
  expect(screen.getByTestId("ward-planned-selected-identity")).toHaveTextContent(option.textContent!);
  expect(screen.getByTestId("ward-planned-submit")).toHaveAccessibleDescription(/UM\d{6}/);
});

describe("WF-07 planned initials refusal", () => {
  it("clears a sticky over-long initials message when the draft is fixed to TH", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "ABCD" } });
    expect(screen.getByTestId("ward-planned-submit")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(/at most three/i)).toBeVisible();
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "TH" } });
    expect(screen.queryByText(/at most three/i)).toBeNull();
  });
});

describe("planned admissions: the newest refusal shows (CodeRabbit on PR #1471)", () => {
  it("replaces an earlier save refusal with a later local one", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("ward-planned-book"));
    chooseRequired();
    fireEvent.change(screen.getByTestId("ward-planned-who"), { target: { value: "initials" } });
    fireEvent.change(screen.getByTestId("ward-planned-age"), { target: { value: "Adult" } });
    fireEvent.change(screen.getByTestId("ward-planned-initials"), { target: { value: "gh" } });
    fireEvent.change(screen.getByTestId("ward-planned-day"), { target: { value: "0" } });
    fireEvent.change(screen.getByTestId("ward-planned-time"), { target: { value: "00:01" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    const first = screen.getByTestId("ward-planned-form-refusal").textContent ?? "";
    expect(first).not.toBe("");
    expect(first).not.toMatch(/whole number of days/u);

    fireEvent.change(screen.getByTestId("ward-planned-stay"), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("ward-planned-submit"));
    expect(screen.getByTestId("ward-planned-form-refusal")).toHaveTextContent(
      /Enter the expected stay as a whole number of days/u,
    );
  });
});
