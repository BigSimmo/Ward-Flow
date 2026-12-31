import { referralState } from "../src/components/ward-management/ward-referrals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { expectSays } from "./helpers/ward-caption";

// Same reason as every sibling dom suite (ward-handover.dom.test.tsx, ward-escalation.dom.test.tsx,
// ward-screen.dom.test.tsx): `ClinicalRail` renders next/link anchors and this suite checks the
// result row's href directly rather than actually navigating, so a plain <a> avoids an App Router
// context jsdom cannot provide.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { PatientSearchPage } from "@/components/ward-management/search/patient-search";
import {
  handOffPatientSearchText,
  takeHandedOffPatientQuery,
  takeHandedOffPatientSearchText,
} from "@/components/ward-management/search/patient-query-handoff";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardMovements } from "@/components/ward-management/ward-movements";

// The Patients census search is the kit's one page search field (D-91, Patients redesign).
const SEARCH_LABEL = "Find a person by name, UMRN, place or date of birth";

/** Raises the same `ADVANCE_CLOCK` demo event the real demo controls dispatch, so this suite can
 * move the shared clock without reaching into the reducer directly — mirrors `ClockAdvancer` in
 * ward-handover.dom.test.tsx and ward-escalation.dom.test.tsx. */
function ClockAdvancer({ minutes }: { minutes: number }) {
  const { now, dispatch } = useWardFlow();
  return (
    <button type="button" onClick={() => dispatch({ type: "ADVANCE_CLOCK", role: "demo", now, minutes })}>
      advance clock
    </button>
  );
}

function renderSearch() {
  return render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <PatientSearchPage />
      <ClockAdvancer minutes={100} />
    </WardFlowProvider>,
  );
}

const { movements } = seedWardFlowState();
const openCount = movements.filter(isOpen).length;
/** The waiting referrals the search now also covers — see the heading assertion below for why the
 *  heading counts these and the table does not. */
const queuedReferrals = seedWardFlowState().referrals.filter((referral) => referralState(referral) === "queued");

describe("PatientSearchPage", () => {
  it("renders the root, the labelled search field, and the results section", () => {
    renderSearch();

    expect(screen.getByTestId("ward-patient-search")).toBeInTheDocument();
    expect(screen.getByLabelText(SEARCH_LABEL)).toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-search-results-console")).toBeInTheDocument();
  });

  // THE DEFECT this guards against: the page is titled "Patient search" but, before this fix, its
  // own subtitle and placeholder described only a movement lookup ("Find an open movement by id,
  // department, destination, stage or owner." / "Movement id, destination, owner…") even though the
  // same box also finds a PERSON by name or record number (see the "search finds PEOPLE" suite
  // below — that capability already worked). A working feature that describes itself as something
  // else is indistinguishable, to a reader, from a missing one. This test pins that the on-screen
  // copy names the person-finding half of what the box does, not just the movement half.
  it("tells the reader the search finds a person, not only a movement", () => {
    renderSearch();

    expect(
      screen.getByRole("searchbox", {
        name: /Find a person by name or (record number|UMRN)|Find a person by name, UMRN/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(SEARCH_LABEL)).toHaveAttribute("placeholder", expect.stringMatching(/name/i));
  });

  // This page owns its own single search field, a stage select and a department select — never a
  // second, shell-mounted composer. Asserted directly: exactly one text input and exactly one
  // <form> exist anywhere on the rendered page.
  it("owns exactly one search composer: one text input, one form", () => {
    renderSearch();
    expect(screen.getAllByRole("searchbox")).toHaveLength(1);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(document.querySelectorAll("form")).toHaveLength(1);
  });

  // ⚠️ THE TYPED TEXT NO LONGER TRAVELS IN THE LINK — it used to be a `?search=` query parameter,
  // which puts a name or record number into browser history and every proxy log between here and
  // the server. It now travels through `patient-query-handoff.ts`'s in-memory, read-once channel,
  // written by the link's own `onClick` rather than baked into its `href`. See that module's own
  // doc comment for the ruling this closes.
  it("places the existing single query control before results, keeps the Add patient href constant, and hands its typed text off in memory instead", () => {
    renderSearch();
    const search = screen.getByLabelText(SEARCH_LABEL);
    const results = screen.getByTestId("ward-patient-search-results-console");
    expect(search.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const add = screen.getByTestId("ward-patient-search-add");
    expect(add).toHaveAttribute("href", "/bedchart/people/new");
    fireEvent.change(search, { target: { value: "UM999999" } });
    // The href is unchanged by what was typed — no query string, and nothing in the attribute
    // that names the record.
    expect(add).toHaveAttribute("href", "/bedchart/people/new");
    const emptyStateAdd = within(screen.getByTestId("ward-patient-search-results-console")).getByRole("link", {
      name: "Add patient",
    });
    expect(emptyStateAdd).toHaveAttribute("href", "/bedchart/people/new");
    // Clicking either link hands the same typed text to the add-patient form through the channel,
    // unassigned to a field — `takeHandedOffPatientQuery` both proves the write happened and
    // clears it, the same read `AddPatientForm`'s own mount performs.
    fireEvent.click(add);
    expect(takeHandedOffPatientQuery()).toEqual({ text: "UM999999", assignTo: "carried" });
    fireEvent.click(emptyStateAdd);
    expect(takeHandedOffPatientQuery()).toEqual({ text: "UM999999", assignTo: "carried" });
    expect(screen.queryAllByTestId(/^ward-patient-search-access-record-row-/)).toHaveLength(0);
  });

  it("counts every open movement and waiting referral with no filters applied", () => {
    renderSearch();
    // The census counts BOTH records: the search covers waiting referrals as well as open movements,
    // because a person referred and not yet accepted has no movement at all. Stated as a sum with
    // both halves named, never copied out of what the page now prints.
    expect(queuedReferrals.length, "no queued referral seeded — this assertion would prove nothing").toBeGreaterThan(0);
    const rows = Number(screen.getByTestId("ward-patient-search-count").textContent?.replace(/\D/gu, ""));
    expect(rows).toBeGreaterThanOrEqual(openCount + queuedReferrals.length);
    // Card 9 (26 Dec 2026): no filter a sighted reader cannot see, and one hidden count line.
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    expect(screen.queryByRole("group", { name: "Quick queries" })).toBeNull();
  });

  it("narrows to the matching movement when searching by id, and links to its movement page", () => {
    renderSearch();

    // Searching the WF number must still find the row — only the visible label changed.
    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "wf-003" } });

    const results = screen.getByTestId(`ward-patient-search-case-WF-003`);
    expect(screen.getByTestId("ward-patient-search-count")).toHaveTextContent("1 person shown");

    // Owner, 26 Sept 2026: the row shows the patient's name, never the WF journey number.
    const seedForName = seedWardFlowState();
    const matchedMovement = seedForName.movements.find((m) => m.id === "WF-003");
    if (!matchedMovement) throw new Error("fixture WF-003 is required by this test and is missing");
    const { formalName, displayName } = resolveSubjectPatient(matchedMovement, seedForName);

    // P139: every name in the finder reads surname first ("Zircon, Marcus"), never given name first.
    expect(formalName).toMatch(/^[^,]+, /);
    // The census marks the matched letters inside the name, so the name can span text nodes.
    expect(results).toHaveTextContent(formalName);
    expect(within(results).queryByText(displayName)).not.toBeInTheDocument();
    expect(within(results).queryByText("WF-003")).not.toBeInTheDocument();
  });

  it('renders the explicit "No matches" note — never a bare empty table — for a query nothing fits', () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "zzz-no-such-movement" } });

    expect(screen.getByTestId("ward-patient-search-results-console")).toHaveTextContent("No patient matches");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-search-count")).toHaveTextContent("0 people shown");
    // S11: zero is not counted a third time in the foot line.
    expect(screen.queryByText(/found across/u)).not.toBeInTheDocument();
  });

  // THE ABSOLUTE RULE, proven on the rendered page rather than only against the pure function:
  // WF-007 is closed in the real fixture (see tests/ward-patient-search.test.ts's own comment for
  // its exact closure fields). Searching its own id, verbatim, must render the explicit "No
  // matches" note — a closed patient must never surface as though still in the system.
  it("never renders a closed movement, even when the query is the closed movement's own id", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "wf-007" } });

    expect(screen.getByTestId("ward-patient-search-results-console")).toHaveTextContent("No patient matches");
    expect(screen.queryByText("WF-007")).not.toBeInTheDocument();
  });

  // This board is deliberately live, like the escalation board and unlike the frozen shift
  // handover: advancing the shared clock must move the "Since arrival" column forward.
  it("stays live: the results table advances when the shared clock advances", () => {
    renderSearch();

    const before = screen.getByTestId("ward-patient-search-results-console").textContent ?? "";
    fireEvent.click(screen.getByRole("button", { name: "advance clock" }));
    const after = screen.getByTestId("ward-patient-search-results-console").textContent ?? "";

    expect(after).not.toBe(before);
  });
});

/*
 * §8.6 — what this search refuses. Task 5's own catcher, distinct from "no matches": a refused
 * query is never an empty list, it is a stated refusal, shown in both the filter bar and the
 * results area, and it returns no rows at all.
 */
describe("what this search refuses", () => {
  it("renders the refusal sentence, announces it, and returns no result rows for a refused query", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "risk score" } });

    const sentence =
      "Search does not return a risk or acuity score or a best match. Search by name, identifier, department, ward or owner.";

    // Shown twice — filter bar and results area (§8.6) — and spoken to the live region once. The
    // typeahead beside it owns its own separate status live region (its match count), so the
    // refusal's announcement is found by its own testid rather than by role alone.
    expect(screen.getAllByText(sentence)).toHaveLength(2);
    const announced = screen.getByTestId("ward-patient-search-refusal");
    expect(announced).toHaveAttribute("role", "status");
    expect(announced).toHaveAttribute("aria-live", "polite");
    expect(announced).toHaveTextContent(sentence);

    // "It is never an empty list" — but it is also never a list at all: no rows, no people list,
    // no "No matches" note either, because a refusal is a different state from nothing matching.
    expect(screen.queryAllByRole("row")).toHaveLength(0);
    expect(screen.queryByText(/No patient matches/)).not.toBeInTheDocument();
  });

  it("refuses closed and arrived movements with the other fixed sentence", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "discharged" } });

    const sentence =
      "Closed and arrived movements are not searchable here. They are in the Movement screen's register.";
    expect(screen.getAllByText(sentence)).toHaveLength(2);
    expect(screen.queryAllByRole("row")).toHaveLength(0);
  });

  it("refuses nothing for an ordinary query — the existing results still render", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "wf-003" } });

    expect(screen.queryByTestId("ward-patient-search-refusal")).not.toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-search-results-console")).toBeInTheDocument();
  });
});

describe("search finds PEOPLE, including ones the movement search structurally cannot", () => {
  /*
   * WHY THIS IS A DIFFERENT CLAIM FROM THE TESTS ABOVE. `searchMovements` applies `isOpen` first and
   * unconditionally, so it can only ever return somebody mid-journey. A patient who has been
   * referred but not moved, one who has arrived on a ward, and one who has just been added and has
   * nothing attached at all are all invisible to it.
   *
   * The last is the case the owner's flow turns on: "search a patient, and if nobody comes up, ADD
   * them." You cannot know that nobody came up if the search can only see people already in transit
   * — it would report "no match" for somebody sitting in the system, and the clinician would add a
   * duplicate.
   */
  it("finds a person by record number even though they have no movement at all", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "UM100001" } });

    const people = screen.getByTestId("ward-patient-search-results-console");
    expect(
      within(people).getAllByText(/Halloway/).length,
      "a seeded patient with no open movement must still be findable. If this fails, search is still " +
        "looking at journeys rather than people, and 'if nobody comes up, add them' cannot be trusted.",
    ).toBeGreaterThan(0);
  });

  // FIX 2: before this fix, `findPatients` matched `umrn` with `===`, so a bare, partial record
  // number found nobody even though the identical partial NAME already worked two tests up. A
  // clinician remembers the digits, not the "UM" prefix — searching just the digits must find the
  // same person the full record number does.
  it("finds the same person by a bare, partial record number — no 'UM' prefix, no full match", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "100001" } });

    const people = screen.getByTestId("ward-patient-search-results-console");
    expect(within(people).getAllByText(/Halloway/).length).toBeGreaterThan(0);
  });

  it("finds related spellings, not just exact ones", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "hallow" } });

    const people = screen.getByTestId("ward-patient-search-results-console");
    expect(within(people).getAllByText(/Halloway/).length).toBeGreaterThan(0);
    expect(
      within(people).getAllByText(/Hallowin/).length,
      "the near-miss pair is seeded for exactly this. A search that returned only the exact spelling " +
        "would look correct on this fixture and hide the person a clinician was actually looking for.",
    ).toBeGreaterThan(0);
  });

  it("finds a live caseload row when the typed surname ignores punctuation in the displayed name", () => {
    renderSearch();

    const seed = seedWardFlowState();
    const movement = seed.movements.find((m) => isOpen(m) && m.patientId === "PT-006");
    if (!movement) throw new Error("fixture WF-308 / PT-006 is required by this test and is missing");
    const { formalName: displayName } = resolveSubjectPatient(movement, seed);
    expect(displayName).toMatch(/Oquinn/i);

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "oquinn" } });

    // The census marks the matched letters inside the name, so the name spans two text nodes.
    const row = screen.getByTestId(`ward-patient-search-case-${movement.id}`);
    expect(row).toHaveTextContent(displayName);
  });

  it("says plainly that nobody is known, rather than showing an empty list", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "zzzznobody" } });

    expectSays(screen.getByTestId("ward-patient-search-results-console"), "the not-in-system note", [
      "No patient matches",
      "Add patient",
    ]);
  });
});

/*
 * 🔴 WHAT THIS SCREEN ASSERTS ABOUT A BED, AND WHAT THE RECORD ACTUALLY HOLDS.
 *
 * Both defects below shipped green through fifty-nine passing DOM assertions, because every one of
 * those asserted that a cell RENDERED rather than that it was TRUE. These two assert the property
 * over the fixture and name the row that would break them.
 */
describe("the results table never claims more than the record holds", () => {
  /*
   * ⚠️ THE POPULATION IS FLOORED, NOT THE FINDING. This walks every open movement with live
   * referrals and no acceptance — the only rows that can exhibit the defect. If the fixture stops
   * containing any, this test would pass by walking nothing, so the floor below fails FIRST and
   * says so. Flooring the population walked is the check; flooring the number of violations would
   * be an assertion that the defect exists, which is the opposite of what is wanted.
   */
  it("shows no destination for a patient no ward has accepted, however many wards were asked", () => {
    const referredNotAccepted = wardMovements
      .filter(isOpen)
      .filter((movement) => movement.referredUnitIds.length > 0 && movement.acceptedUnitId === undefined);

    expect(
      referredNotAccepted.length,
      "no open movement has live referrals and no acceptance, so this test walks nothing and proves " +
        "nothing. Do not delete it — find out what changed in the fixture and re-point it.",
    ).toBeGreaterThan(0);

    renderSearch();
    const results = screen.getByTestId("ward-patient-search-results-console");

    // The census table draws each person's row under their own test id; groups past the first
    // screenful can be collapsed, so the property is asserted over the rows that are drawn, and the
    // number drawn is floored so a table that drew none cannot pass by walking nothing.
    let walked = 0;
    for (const movement of referredNotAccepted) {
      const row = results.querySelector(`[data-testid="ward-patient-search-case-${movement.id}"]`);
      if (!row) continue;
      walked += 1;
      // THE PROPERTY: a patient no ward has accepted is never shown as heading to a ward. The row's
      // "heading to" slot may only say that wards were asked (or none yet) — never name a ward as the
      // destination, which would make a coordinator believe a bed exists.
      const text = row.textContent ?? "";
      const after = text.split(/heading to/i)[1];
      if (after !== undefined) {
        expect(
          after,
          `${movement.id} has NOT been accepted anywhere, yet its row names a destination: ${JSON.stringify(text)}`,
        ).toMatch(/^\s*(Asked \d+ wards?|No ward)/i);
      }
    }
    expect(walked, "no not-yet-accepted movement is drawn, so this test walked nothing").toBeGreaterThan(0);
  });

  /*
   * `elapsedLabel` measures from `openedAt`, and `Movement` carries no arrival instant — `arrivedAt`
   * was deliberately deleted. `Referral.triagedAt`'s doc comment forbids the wording in terms.
   *
   * ⚠️ This asserts over the HEADER ROW ONLY, deliberately. "Since arrival" is CORRECT on the
   * out-of-area ledger, where it is fed by a real admission, so a repo-wide text ban would be wrong
   * and would go red on truthful copy.
   */
  it("does not word an opened-at clock as an arrival", () => {
    renderSearch();
    const headers = [...screen.getByTestId("ward-patient-search-results-console").querySelectorAll("thead th")].map(
      (cell) => cell.textContent ?? "",
    );

    expect(headers.length, "the results table has no header row to check").toBeGreaterThan(0);
    expect(
      headers.some((text) => /arriv/i.test(text)),
      "a column here is worded as arrival, but every time on this table is measured from `openedAt` " +
        "and this model records no arrival instant. Triage is not arrival and no screen may word it " +
        "as one (see `Referral.triagedAt`).",
    ).toBe(false);
  });
});

/**
 * 🔴 A REFUSED SEARCH MUST NOT ALSO ANNOUNCE AN EMPTY RESULT.
 *
 * Found by opening the screen and reading its live regions, NOT by a test. The refusal task's own
 * tests asserted that the refusal appears and that zero rows render — both passed, while the
 * typeahead's status line announced "Nobody matches." beside the refusal.
 *
 * ⚠️ A screen-reader user heard the one sentence the refusal exists to prevent. "Nobody matches" is
 * a claim that the system LOOKED and found nobody. It did not look. Standard §8.6: a refusal "is
 * spoken to the live region, and nothing is returned. It is never an empty list."
 *
 * ⚠️ AND IT WAS INVISIBLE TWICE OVER — it lived in an `sr-only` live region, so nobody reading the
 * screen would ever see it, and it lived in a component the refusal task had no reason to open.
 * This file's own header calls that class of defect "an absence rendered as a measurement".
 */
describe("a refused search never also claims nobody matched", () => {
  it("announces the refusal, and no count or nobody-matches claim beside it", () => {
    renderSearch();
    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: "risk score" } });

    const spoken = screen
      .getAllByRole("status")
      .map((node) => node.textContent ?? "")
      .join(" ");

    expect(spoken).toContain("Search does not return a risk or acuity score or a best match");
    // The deciding assertions: both are answers to a question the system refused to ask.
    expect(spoken).not.toMatch(/nobody matches/i);
    expect(spoken).not.toMatch(/\d+ (person|people) found/i);
  });
});

describe("the search box and its hidden count line", () => {
  it("finds a row by the patient name the table shows, not only by the record's own fields", () => {
    const seed = seedWardFlowState();
    const movement = seed.movements.filter(isOpen)[0];
    const { displayName } = resolveSubjectPatient(movement, seed);
    const familyName = displayName.split(" ").at(-1) ?? displayName;
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: familyName.slice(0, 5).toLowerCase() } });

    expect(screen.getByTestId(`ward-patient-search-case-${movement.id}`)).toBeInTheDocument();
    expect(screen.getByTestId("ward-patient-search-count")).not.toHaveTextContent("0 people shown");
  });

  it("finds a row by its record number", () => {
    const seed = seedWardFlowState();
    const movement = seed.movements.filter(isOpen)[0];
    const { umrn } = resolveSubjectPatient(movement, seed);
    renderSearch();

    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: umrn } });

    expect(screen.getByTestId(`ward-patient-search-case-${movement.id}`)).toBeInTheDocument();
  });

  it("focuses search input when pressing '/' key outside inputs", () => {
    renderSearch();
    const searchInput = screen.getByLabelText(SEARCH_LABEL);
    expect(document.activeElement).not.toBe(searchInput);

    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(searchInput);
  });
});

describe("census counts agree (device audit 11 Oct 2026)", () => {
  it("lists as many Accepted people as the hero counts, ten at a time", () => {
    renderSearch();
    const group = document.getElementById("ward-patient-search-group-found");
    expect(group).not.toBeNull();
    const listed = Number(group!.querySelector("[class*=groupCount]")?.textContent);
    // PS1 (3 Nov 2026): the band's state switch replaced the group pills. Accepted people sit in
    // In placement, so that state counts at least as many as the Accepted group lists.
    const placement = within(screen.getByRole("radiogroup", { name: "Where people are now" }))
      .getAllByRole("radio")
      .find((radio) => /In placement/u.test(radio.textContent ?? ""));
    expect(Number((placement?.textContent ?? "").replace(/\D/gu, ""))).toBeGreaterThanOrEqual(listed);
    expect(listed).toBeGreaterThan(10);
    expect(within(group!).getByRole("button", { name: `Show all ${listed}` })).toBeTruthy();
  });
});

describe("the highlight chips follow the search (shell-16)", () => {
  it("counts only what a UMRN search leaves, and drops the History count while searching", () => {
    renderSearch();
    // F39 (26 Dec 2026): sort and highlight open from one Filter and sort button.
    const openChips = () => fireEvent.click(screen.getByRole("button", { name: /^Filter and sort/u }));
    openChips();
    const chipCount = (label: string): number => {
      const chip = within(screen.getByRole("group", { name: "Highlight" })).getByRole("button", {
        name: new RegExp(`^${label}`),
      });
      return Number((chip.textContent ?? "").replace(label, "").replace(/\D/gu, "") || "0");
    };
    const tierOneBefore = chipCount("Tier 1");
    expect(tierOneBefore, "fixture drifted: no Tier 1 row to narrow from").toBeGreaterThan(1);

    const seed = seedWardFlowState();
    const movement = seed.movements.find((m) => isOpen(m) && m.patientId === "PT-006");
    if (!movement) throw new Error("fixture WF-308 / PT-006 is required by this test and is missing");
    const { umrn } = resolveSubjectPatient(movement, seed);
    fireEvent.change(screen.getByLabelText(SEARCH_LABEL), { target: { value: umrn } });

    expect(chipCount("Tier 1")).toBeLessThanOrEqual(1);
    expect(chipCount("Over 24 h")).toBeLessThanOrEqual(1);
    // PS1: there is no History tab to carry a count; History opens from the hero's Today chip.
    expect(screen.queryByRole("tab", { name: /^History/u })).toBeNull();
  });
});

describe("a UMRN handed over from Person not found (shell-6)", () => {
  it("opens the search with that UMRN typed in, read once from memory", () => {
    handOffPatientSearchText("UM999999");
    renderSearch();
    expect(screen.getByLabelText(SEARCH_LABEL)).toHaveValue("UM999999");
    expect(takeHandedOffPatientSearchText(), "the handoff is read once").toBeUndefined();
  });
});
