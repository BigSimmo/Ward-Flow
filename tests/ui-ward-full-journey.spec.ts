import { expect, test, type Locator, type Page } from "playwright/test";

import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { unitById, wardSites } from "@/components/ward-management/ward-sites";
import { clearToasts } from "./helpers/clear-toasts";
import { chooseEdKitChoice } from "./helpers/ed-kit-choices";
import { openEdLists } from "./helpers/ward-ed-lists";
import { openWardList } from "./helpers/ward-release-gate";
import { homeFlowCard, openPlacementFromWaiting } from "./helpers/ward-home-page";

/**
 * Home placement redesign (Josh, 19 Oct 2026), then r10 (28 Nov 2026): Flow folded into Waiting. Pick
 * a movement the way a coordinator now does: its Waiting row (opening folded groups when it sits
 * further down), the person's drawer, then the drawer's Open on Home, which opens Placement over Home.
 * Returns the Placement drawer.
 */
async function pickQueueRow(queue: Locator, movementId: string): Promise<Locator> {
  return openPlacementFromWaiting(queue.page(), movementId);
}

/**
 * PR 130's Placement panel starts Candidates open; earlier versions started it closed.
 * Ensure Candidates and any Eligibility checks disclosure are open before reading or clicking
 * inside them. The helper remains idempotent after every queue selection.
 */
async function openShortlistSections(shortlist: Locator) {
  const toggle = shortlist.getByTestId("ward-shortlist-candidates-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const checks = shortlist.locator('details[aria-label="Eligibility checks"]');
  if ((await checks.count()) > 0 && !(await checks.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await checks.locator("summary").click();
  }
}

/**
 * The core Ward Flow journey, walked once, role by role, in one browser window.
 *
 * This is deliberately a BREADTH proof, not a duplicate of the per-screen journeys elsewhere in
 * this suite (`ui-ward-referrals.spec.ts`, `ui-ward-discharges.spec.ts`, `ui-ward-roles.spec.ts`'s
 * "Role switcher" case): those already prove each step's own detail. This proves the steps
 * CONNECT — that a coordinator can go from "a team raises a referral" to "a discharge is planned"
 * without a dead end, using only the app's own navigation (the shell rail's real `<Link>`s and the
 * role switcher's real `<Link>`s), and never a typed URL after the first one.
 *
 * Desktop width throughout (1440px), deliberately: at that width every rail destination is inline
 * (the owner-requested grouped rail, `shell/ward-rail.tsx`'s `RAIL_GROUPS`, collapses most of them
 * behind a "More pages" sheet only below 1000px), so this journey needs no "is it behind a menu"
 * branching and can concentrate on whether each step's destination actually opens the next one.
 *
 * Every rail jump below matches by `href`, never by visible label text: `RAIL_GROUPS` carries its
 * own presentation labels independent of `WARD_VIEWS` (e.g. "Movement" singular where the data
 * model says "Movements" — see `ui-ward-management.spec.ts`'s own note on the same drift), so an
 * href is the one fact both layers still agree on.
 *
 * The two "entry" steps (community, then ED) are two independent referrals for two different
 * synthetic people — there is no seeded referral a community team is currently waiting to decide
 * on, and the community screen itself has no "raise" control of its own, only "accept"/"decline"
 * on a referral naming that team. So step 1 proves the community-sourced entry path exists and
 * reaches the coordinator's board (a referral CAN be raised naming a community team as its
 * source); step 2's ED-raised referral is the one that continues, unbroken, through every
 * remaining step to discharge planning. Both are real, wired mechanisms — neither is invented for
 * this spec.
 */

const SENTINEL = "ward-flow-full-journey-sentinel";

async function plantSentinel(page: Page) {
  await page.evaluate((value) => {
    (window as unknown as Record<string, string>).__wardFlowJourneySentinel = value;
  }, SENTINEL);
}

/**
 * The referral slide-out's radios, switches and ward checkboxes sit inside the `<label>` a person
 * taps, several visually hidden behind a segmented or tile face. So tap that label — the control a
 * person actually touches — and prove the control took the answer. Not a softening: `force: true`
 * would skip the tappability check; this keeps it and adds the checked-state assertion.
 */
async function tapChoice(control: Locator) {
  await control.locator("xpath=ancestor::label[1]").click();
  await expect(control).toBeChecked();
}

/** A tiny synthetic PDF: the slide-out reads the bytes and checks only the type and size. */
function syntheticChart(name: string) {
  return { name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7\nSynthetic demo chart: ${name}\n`) };
}

/** Proves every step below is client-side navigation, never a full reload that would reseed the
 *  reducer back to the fixture and silently make every "the next step still shows the same
 *  record" assertion vacuous. Same discipline as `ui-ward-referrals.spec.ts`'s own sentinel. */
async function expectNoReloadSince(page: Page, step: string) {
  const survived = await page.evaluate(
    () => (window as unknown as Record<string, string | undefined>).__wardFlowJourneySentinel,
  );
  expect(survived, `the page reloaded during "${step}" — the reducer's live state was reset`).toBe(SENTINEL);
}

async function waitForScreen(page: Page, testId: string) {
  // The React-streaming staging-copy guard every other ward spec in this suite uses: the server
  // sends a hidden duplicate of the whole screen first, so a testid can resolve to two elements
  // for a moment even on a genuine, correct render.
  await expect(
    page.locator('div[hidden][id^="S:"]'),
    "React's streamed content is still staged, so the whole screen is duplicated in the document",
  ).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId(testId)).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState("networkidle");
}

/** Jump via the shell rail's own `<Link>`, matched by `href` — see this file's header comment on
 *  why href, not label text. */
async function goViaRail(page: Page, href: string, screenTestId: string) {
  const rail = page.getByTestId("ward-rail");
  await expect(rail, "the shell rail must be mounted on this route").toBeVisible();
  const link = rail.locator(`[data-testid="ward-rail-link"][href="${href}"]`);
  if (await link.isVisible()) {
    await link.click();
  } else {
    // B1 (19 Oct 2026): the rail shows the desk's own menu; every other page is under More.
    await rail.getByTestId("ward-rail-more").click();
    await page.locator(`[data-testid="ward-rail-link"][href="${href}"]:visible`).first().click();
  }
  await waitForScreen(page, screenTestId);
}

/**
 * Ward Hub (9 Oct 2026): the Arrivals tab was folded into the Home tab's Ward flow card. The full
 * arrivals view still exists and opens from that card's Admissions pane via "All arrivals".
 */
async function openAllArrivals(page: Page) {
  // Wave 4 (D-191): All arrivals opens from the Coming and going card, with no Admissions switch.
  await openWardList(page, "Admissions");
}

async function ensureToolsClosed(page: Page) {
  const trigger = page.getByTestId("ward-bar-tools-trigger");
  if ((await trigger.getAttribute("aria-expanded")) === "true") {
    await page.getByRole("dialog", { name: "Tools" }).getByRole("button", { name: "Close", exact: true }).click();
  }
}

/** Switches role via the real `<Link>`s in the Switch workstation drawer that Change view opens
 *  (10 October 2026; it used to open its own menu), never a typed URL. `pick` narrows to the
 *  statewide tile, the Patient in focus chip or the searched desk the caller wants. */
async function switchView(page: Page, pick: (drawer: Locator) => Locator | Promise<Locator>, screenTestId: string) {
  // One door to Go to a desk (A27, 26 Nov 2026, r10): the rail's person button opens the account menu,
  // whose "Try another desk (demo)" opens the drawer; Tools no longer repeats Change view.
  await ensureToolsClosed(page);
  await page.getByTestId("ward-rail-persona-trigger").click();
  await page.getByRole("menuitem", { name: "Try another desk (demo)" }).click();
  const drawer = page.getByRole("dialog", { name: "Go to a desk" });
  await expect(drawer).toBeVisible();
  const item = await pick(drawer);
  const href = await item.getAttribute("href");
  await item.click();
  // Let the navigation commit before closing the drawer. Closing it calls history.back() while the
  // drawer's own history entry is still current, so under load (a slow route fetch) an early Close
  // undid the pending navigation and the journey stayed on the previous screen (full-journey:126,
  // trace 26 September 2026).
  if (href) {
    const target = new URL(href, page.url()).pathname;
    await page.waitForURL((url) => url.pathname === target, { timeout: 15_000 });
  }
  await ensureToolsClosed(page);
  await waitForScreen(page, screenTestId);
}

test.describe("@mockup BedChart full journey — referral to discharge planning, one browser window", () => {
  test.describe.configure({ timeout: 120_000 });

  /*
   * Step 1 re-driven 8 October 2026: the community team raises its referral in the referral
   * slide-out (`ward-bar-referral-sheet`), the one place a referral is written, opened in place
   * by the rail's own "New referral" button. The full-page intake form it used before is retired;
   * every later step stands as written.
   */
  test("walks community intake, the ED bed request, coordinator placement, ward acceptance, transport and discharge planning without a dead end", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });

    // --- Step 1: a community team raises a referral. ---
    //
    // "Midland" is a real S2015-catchment clinic name (`ward-movements.ts` raises referrals
    // against it by that exact string, e.g. `destination: { kind: "community_team", teamName:
    // "Midland" }`), so its slug is a genuine, routable team page — not an invented id.
    await page.goto("/bedchart/community/midland", { waitUntil: "load" });
    await waitForScreen(page, "ward-community-screen");
    await plantSentinel(page);
    await expect(page.getByText("Midland", { exact: false }).first()).toBeVisible();
    const communityUrl = page.url();

    // The sidebar's New referral was removed in v10 (Josh, 10 Oct 2026). Shift+R opens the same
    // slide-out over the team page, exactly as that button did; nothing navigates.
    await page.keyboard.press("Shift+R");
    const sheet = page.getByTestId("ward-bar-referral-sheet");
    await expect(sheet).toBeVisible({ timeout: 15_000 });
    expect(page.url(), "opening the referral slide-out must not leave the team page").toBe(communityUrl);
    await expectNoReloadSince(page, "community team -> referral slide-out");
    const steps = sheet.getByRole("group", { name: "Referral sections" });

    // Refer to a ward, for a new synthetic person: Adult, recorded sex and gender Female.
    // The phone sheet head draws its own chooser (ward-referral-sheet-refer-to-*); use the sheet's when both show.
    await sheet
      .getByTestId("ward-referral-sheet-refer-to-ward")
      .or(sheet.getByTestId("ward-referral-refer-to-ward"))
      .filter({ visible: true })
      .last()
      .click();
    await sheet.getByTestId("ward-referral-new-patient-toggle").click();
    const newPatient = sheet.getByTestId("ward-referral-new-patient");
    await newPatient.getByLabel("Family name", { exact: true }).fill("Communityfield");
    await newPatient.getByLabel("Given name", { exact: true }).fill("Synthetic");
    await newPatient.getByLabel("Date of birth", { exact: true }).fill("02/01/1990");
    await newPatient.getByLabel("UMRN", { exact: true }).fill("UM990703");
    // r10: recorded sex, gender and suburb sit in the "More about this person" fold.
    const moreAboutPerson = newPatient.getByTestId("ward-referral-fold-new-patient");
    if (!(await moreAboutPerson.evaluate((fold) => (fold as HTMLDetailsElement).open)))
      await moreAboutPerson.locator("summary").click();
    await newPatient.getByLabel("Suburb", { exact: true }).fill("Albany");
    await newPatient.getByRole("button", { name: "Add and use for this referral" }).click();
    await expect(sheet).toContainText("Communityfield, Synthetic");
    // Item 148: a band worked out from the date of birth shows as text with Change; wait for either.
    const ageBandChange = sheet.getByRole("button", { name: "Change age band" });
    await expect(sheet.getByLabel("Age band", { exact: true }).or(ageBandChange)).toBeVisible();
    if (await ageBandChange.isVisible()) await ageBandChange.click();
    await sheet.getByLabel("Age band", { exact: true }).selectOption("Adult");
    // RF1 (3 Nov 2026): Albany points to one country team, so no region is suggested and the region
    // field shows. Once a region is chosen the card offers the whole catchment as one suggestion.
    await sheet.getByLabel("Home region", { exact: true }).selectOption("Perth Metropolitan");
    await sheet.getByTestId("ward-referral-use-catchment").click();

    // The source this step is actually proving: a community team raising the referral, per this
    // file's own header comment on why "raises" (not "receives") is the real, wired mechanism.
    await steps.getByRole("button", { name: "Referral", exact: true }).click();
    await sheet.getByRole("group", { name: "Source" }).getByRole("button", { name: "Community", exact: true }).click();
    await sheet.getByLabel("Referring service location", { exact: true }).selectOption(wardSites[0].code);
    await sheet.getByLabel("Referring community service", { exact: true }).fill("Midland");
    await sheet.getByLabel("Legal status", { exact: true }).selectOption("Voluntary");
    await tapChoice(
      sheet.getByRole("group", { name: "Bed security" }).getByRole("radio", { name: "Open", exact: true }),
    );
    await tapChoice(sheet.getByRole("radio", { name: urgencyTierLabel(3), exact: true }));
    // Gender ("decides which bed", T11/T10, owner answer 17 September 2026) is a separate question
    // from the recorded sex, answered in its own select.
    await sheet.getByLabel("Recorded sex", { exact: true }).selectOption("Female");
    await sheet.getByLabel("Gender identity", { exact: true }).selectOption("Female");
    // D-332 item 4: a referral needs a risk answer; this synthetic one has none, so "No known risks".
    await sheet.getByTestId("ward-referral-no-known-risks").locator("xpath=ancestor::label[1]").click();
    await expect(sheet.getByTestId("ward-referral-no-known-risks")).toBeChecked();
    await expect(sheet.getByRole("switch", { name: "High-acuity nursing" })).toHaveAttribute("aria-checked", "false");
    // r10: the patient story sits in the "More clinical detail" fold, closed until something is in it.
    const moreClinical = sheet.getByTestId("ward-referral-fold-clinical");
    if (!(await moreClinical.evaluate((fold) => (fold as HTMLDetailsElement).open)))
      await moreClinical.locator("summary").click();
    await sheet
      .getByLabel("Patient story", { exact: true })
      .fill("Known to the community team; family reports declining self-care over one week.");

    await steps.getByRole("button", { name: "Clearance", exact: true }).click();
    await tapChoice(
      sheet.getByRole("group", { name: "Has the patient been medically cleared?" }).getByRole("radio", { name: "Yes" }),
    );
    await tapChoice(
      sheet.getByRole("group", { name: "Triage and RAMP completed" }).getByRole("radio", { name: "Yes" }),
    );
    await sheet.getByLabel("Medication chart", { exact: true }).setInputFiles(syntheticChart("medication-chart.pdf"));
    await sheet.getByLabel("Observation chart", { exact: true }).setInputFiles(syntheticChart("observation-chart.pdf"));
    await expect(sheet.getByRole("button", { name: "Replace" })).toHaveCount(2);
    await tapChoice(sheet.getByRole("group", { name: "Anything else to attach?" }).getByRole("radio", { name: "No" }));

    // Any ward the slide-out offers this person serves: this step proves the community-sourced
    // entry path reaches the coordinator's board, not which ward answers it.
    await steps.getByRole("button", { name: "Wards", exact: true }).click();
    await tapChoice(sheet.getByRole("list", { name: "Destinations" }).getByRole("checkbox").first());
    // No transport needed: patient or carer accompanied.
    // Mock-up R5 (30 Nov 2026): the arrival plan opens on its own button.
    await sheet.getByRole("button", { name: "Add arrival plan", exact: true }).click();
    await sheet.getByLabel("Transport", { exact: true }).selectOption("Family or carer");

    await sheet.getByRole("button", { name: "Review and send", exact: true }).click();
    await expect(sheet.getByRole("heading", { name: "Confirm and send" })).toBeVisible();
    // Mock-up R6 (30 Nov 2026): profile details show as one line; Change opens the boxes.
    const changeContact = sheet
      .getByTestId("ward-referral-contact-line")
      .getByRole("button", { name: "Change", exact: true });
    if (await changeContact.count()) await changeContact.click();
    await sheet.getByLabel("Your name", { exact: true }).fill("Synthetic Referrer");
    await sheet.getByLabel("Email address", { exact: true }).fill("referrer@example.org");
    await sheet.getByLabel("Phone number", { exact: true }).fill("0412345678");
    await sheet.getByLabel("Your role", { exact: true }).fill("Community mental health nurse");
    await sheet.getByLabel("Location or service", { exact: true }).fill("Midland");
    await sheet.getByRole("button", { name: "Confirm and send", exact: true }).click();
    await expect(sheet.getByRole("heading", { name: "Referral sent" })).toBeVisible();
    // A refusal renders as the footer's `role="alert"` instead of the sent heading.
    await expect(sheet.getByRole("alert")).toHaveCount(0);
    await expectNoReloadSince(page, "submitting the community-sourced referral");
    // A person reads the sent receipt and closes the slide-out with Done before using the rail.
    await sheet.getByRole("button", { name: "Done", exact: true }).click();
    await expect(sheet).toHaveCount(0);

    await goViaRail(page, "/bedchart/referrals", "ward-referral-board-screen");
    await expectNoReloadSince(page, "referral slide-out -> referral board");
    // The board is what "reaches the coordinator" means here. Option A (9 Oct 2026) shows the queue
    // as a table on desktop and as cards only on a phone, so at this desktop width the table is live.
    await expect(page.getByTestId("ward-referral-board-queued-table")).toBeVisible();

    // --- Step 2: the ED raises the bed request — the referral that continues through every
    // remaining step. The rail's Emergency entry opens the All EDs page (9 Oct 2026), and Royal
    // Perth's ED is opened from its card there, so both are real `<Link>` jumps, not a typed id.
    //
    // Audit round 2 (option B, Josh 13 Oct 2026): the ED's "Raise referral" now opens the one
    // referral slide-out (a referral for the coordinator's queue, not a movement), and the inline
    // ED form that raises the movement is reached only from an inbox referral's "Raise into a
    // movement". Royal Perth is used because its inbox holds RF-009, queued and not yet raised
    // (Peel's RF-013 is already the origin of WF-009, so it offers no raise). ---
    // Navigation tidy (D-359): All EDs left More; Find holds the EDs as its EDs tab.
    await page.getByTestId("ward-rail").locator('[data-testid="ward-rail-link"][href="/bedchart/hub"]').click();
    await page.locator('a[href="/bedchart/hub?tab=eds"]:visible').first().click();
    await waitForScreen(page, "ward-ed-index");
    await page.getByTestId("ed-index-link-rph-ed").click();
    await waitForScreen(page, "ward-ed-screen");
    await expectNoReloadSince(page, "referral board -> Royal Perth ED");

    // `ward-ed-outbox-row-*` is the WRONG list to watch here: `outbox` is `patients.filter((m) =>
    // m.acceptedUnitId !== undefined)` (`ed-screen.tsx`), so a movement only appears there once a
    // ward has already accepted it — several steps after this one. The movement `RAISE_REFERRAL`
    // creates immediately shows up as a `ward-ed-patient-*` row instead: that row is keyed on
    // `filteredPatients`, which with the board's default "all" filter is just `patients` —
    // everything with this ED as `originEdId` that has not yet arrived or closed, no acceptance
    // required. Discovered by running this spec and reading the actual failure rather than assumed
    // from the source alone.
    const patientRowsBefore = new Set(
      await page
        .locator('[data-testid^="ward-ed-patient-"]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-testid") ?? "")),
    );

    // The inbox sits under the board's Lists, folded shut on a desktop (ED board redesign, 31 Oct 2026).
    await openEdLists(page);
    await page
      .getByTestId("ward-ed-inbox-row-RF-009")
      // r10: the inbox row's details toggle reads "Open referral" on the phone (ed-screen-inbox.tsx) and
      // "Show referral" in the desktop table (ed-lists-desktop.tsx).
      .getByRole("button", { name: /^(?:Open|Show) referral/u })
      .click();
    await page.getByTestId("ward-ed-inbox-raise-RF-009").click();
    await expect(page.getByRole("region", { name: "Ask for a bed" })).toBeVisible();
    await chooseEdKitChoice(page, "ward-ed-referral-cohort", "Adult");
    await chooseEdKitChoice(page, "ward-ed-referral-security", "Open");
    await chooseEdKitChoice(page, "ward-ed-referral-sex", "Male");
    // Gender ("decides which bed", T11/T10, owner answer 17 September 2026) is a separate required
    // question from Sex above it, added to this form after this spec was first written.
    await chooseEdKitChoice(page, "ward-ed-referral-gender", "Male");
    await chooseEdKitChoice(page, "ward-ed-referral-legal-status", "Voluntary");
    await chooseEdKitChoice(page, "ward-ed-referral-urgency", "3");
    await chooseEdKitChoice(page, "ward-ed-referral-observation", "general");
    await page.getByTestId("ward-ed-referral-high-acuity-not-required").click();
    // Item 2 (D-322): ED arrival time is required. It fills from an arrival already recorded; when
    // there is none, type midnight today, which is never later than the request.
    const edArrival = page.getByTestId("ward-ed-referral-ed-arrival-time");
    if (!(await edArrival.inputValue())) await edArrival.fill("00:00");
    await page.getByTestId("ward-ed-referral-submit").click();

    // r10: Board and My list are two tabs on a desktop too, so step back to the Board, as the
    // Referral raised notice says, and read it until the new row renders.
    const boardTab = page.getByTestId("ward-ed-screen").getByRole("radio", { name: /^Board/u });
    if ((await boardTab.isVisible()) && (await boardTab.getAttribute("aria-checked")) !== "true") {
      await boardTab.click();
      await expect(boardTab).toHaveAttribute("aria-checked", "true");
    }
    const raisedRows = async () =>
      (
        await page
          .locator('[data-testid^="ward-ed-patient-"]')
          .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-testid") ?? ""))
      ).filter((id) => !patientRowsBefore.has(id));
    await expect
      .poll(raisedRows, { message: "exactly one new movement must appear on the ED's own patient board" })
      .toHaveLength(1);
    const raisedPatientIds = await raisedRows();
    // `ward-ed-patient-${id}` — the movement id is everything after the last hyphen-joined prefix;
    // recovered by stripping the known prefix rather than assumed from position.
    const movementId = raisedPatientIds[0]!.replace("ward-ed-patient-", "");
    expect(movementId, "the raised movement id must not be empty").not.toBe("");
    await expectNoReloadSince(page, "raising the ED referral");

    // --- Step 3: the coordinator refers it to a ward. ---
    await switchView(page, (drawer) => drawer.getByTestId("workstation-open-coordinator"), "ward-coordinator");
    await expectNoReloadSince(page, "ED -> coordinator");

    await pickQueueRow(homeFlowCard(page), movementId);
    const shortlist = page.getByRole("complementary", { name: "Placement", exact: true });
    await openShortlistSections(shortlist);
    await expect(shortlist).toHaveAttribute("data-subject-movement", movementId);

    const eligibleCandidate = shortlist
      .locator('[data-testid^="ward-shortlist-candidate-"][data-eligible="true"]')
      .first();
    await expect(
      eligibleCandidate,
      "no eligible ward candidate for the raised movement — the demographics chosen in step 2 must match at least one unit",
    ).toBeVisible();
    const candidateTestId = await eligibleCandidate.getAttribute("data-testid");
    const unitId = (candidateTestId ?? "").replace("ward-shortlist-candidate-", "");
    expect(unitId, "could not recover the candidate unit id from its testid").not.toBe("");

    await eligibleCandidate.click();
    // Option B (Josh, 13 Oct 2026; D-30): Home's Refer now opens the referral slide-out (a referral
    // for the coordinator queue) rather than offering the ward at once. Override still offers the
    // chosen ward directly, with a reason and a second sign-off, so the journey offers through it.
    const overrideToggle = shortlist.getByTestId("ward-shortlist-override-toggle");
    await expect(overrideToggle).not.toHaveAttribute("aria-disabled", "true");
    await overrideToggle.click();
    await shortlist.getByLabel(/Reason for overriding/).selectOption("Clinical urgency outweighs the mismatch");
    await shortlist.getByRole("button", { name: "Record override" }).click();
    await expect(shortlist).toContainText(`Parallel referral:`);
    await expectNoReloadSince(page, "referring to a ward");
    // Placement is the patient drawer over the page on every screen size (H7, Josh 3 Nov 2026);
    // close it, as a coordinator would, before opening the tools.
    await page.getByRole("button", { name: "Close placement and clear selection" }).click();
    await expect(shortlist).toHaveCount(0);

    // --- Step 4: the ward accepts. Reached via the role switcher's own real <Link>, which now
    // offers this exact unit because REFER_TO_UNITS just set it as one of this movement's
    // `referredUnitIds`. ---
    await switchView(
      page,
      (drawer) => drawer.getByRole("group", { name: "Patient in focus" }).locator(`a[href="/bedchart/ward/${unitId}"]`),
      "ward-unit-screen",
    );
    await expectNoReloadSince(page, "coordinator -> ward");

    // Read via the chip's own `data-state="occupied"` attribute and its `<strong>` figure, not by
    // parsing the whole `ward-unit-beds` grid's `innerText`: the label ("Occupied") and the figure
    // sit in separate elements (`<span>Occupied</span> <strong>{capacity.occupied}</strong>`), and
    // `innerText` inserts a line break rather than a space between flex-item chips — discovered by
    // running this spec and finding a real "Occupied (\d+)" match impossible against the actual
    // rendered text, not assumed from the source alone.
    const wardScreen = page.getByTestId("ward-unit-screen");
    // Integration QA (3 Nov 2026): Occupied sits once, in the hero, not in the bed grid. Page tops
    // (Josh, 9 Nov 2026): the hero figure's button is its word, named by figure and word together
    // ("16 of 20 occupied"); the figure itself is the <b> beside it.
    const occupiedFigure = (scope: Locator) =>
      scope
        // Wave 4 (D-191): the button is the word alone, "Occupied · now".
        .locator("[data-wf-hero-figure]", { has: scope.page().getByRole("button", { name: /\boccupied\b/iu }) })
        .locator("b")
        .first();
    const occupiedBeforeText = await occupiedFigure(wardScreen).innerText();
    const occupiedBeforeCount = Number(/\d+/u.exec(occupiedBeforeText)?.[0] ?? "NaN");
    expect(
      Number.isNaN(occupiedBeforeCount),
      `could not read the ward's own Occupied figure before admission (got "${occupiedBeforeText}")`,
    ).toBe(false);

    // v6 ward home: Awaiting your answer is its own card beside Every bed, always shown (no switch).
    const acceptButton = wardScreen.getByTestId(`ward-accept-${movementId}`);
    await expect(acceptButton).toBeVisible();
    await expect(acceptButton).not.toHaveAttribute("aria-disabled", "true");
    await acceptButton.click();
    // Q93: Accept opens the named accept dialog; choose the standard pull time limit and confirm.
    const acceptDialog = page.getByTestId("ward-accept-dialog");
    await acceptDialog.getByRole("radio", { name: /standard/u }).click();
    await acceptDialog.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(acceptDialog).toHaveCount(0);

    // --- Step 5: the ward pulls the patient (the app's own bed-pull action — see this file's
    // header comment on "receives or raises": here too, the real mechanism is what this spec
    // follows even where the brief's plain-English step name suggests a different role). The pull
    // control sits outside the "Update ward figures and bed records" disclosure (unlike the
    // capacity-confirmation and bed-release forms `ui-ward-discharges.spec.ts`/
    // `ui-ward-roles.spec.ts` open first), so no extra click is needed to reach it. ---
    await openAllArrivals(page);
    const pullButton = wardScreen.getByTestId(`ward-pull-${movementId}`);
    await expect(pullButton).toBeVisible();
    await expect(pullButton).not.toHaveAttribute("aria-disabled", "true");
    await pullButton.click();
    await expect(pullButton).toHaveCount(0);
    await expectNoReloadSince(page, "the ward accepting and pulling");

    // --- Step 6: transport is booked (by the ED — `BOOK_TRANSPORT`'s only real dispatch site),
    // then the officer accepts, departs (en route) and arrives. ---
    await switchView(
      page,
      (drawer) => drawer.getByRole("group", { name: "Patient in focus" }).locator('a[href^="/bedchart/ed/"]'),
      "ward-ed-screen",
    );
    await expectNoReloadSince(page, "ward -> ED for transport booking");

    const edScreen = page.getByTestId("ward-ed-screen");
    // The board's compact clearance picker is an unsaved layout draft. Record the
    // clinician's synthetic clearance through the originating ED's real controls.
    // ED page A2 (device audit, 11 Oct 2026): the row no longer unfolds in place; the patient's
    // name opens their person sheet, which carries the same clearance card.
    await edScreen.getByTestId(`ward-ed-row-name-${movementId}`).click();
    const personSheet = page.getByTestId(`ward-ed-phone-sheet-${movementId}`);
    await expect(personSheet).toBeVisible();
    const medicalPlacement = personSheet.getByTestId(`ward-ed-medical-placement-${movementId}`);
    await expect(medicalPlacement).toBeVisible();
    await medicalPlacement.getByRole("button", { name: "Record medically cleared", exact: true }).click();
    await medicalPlacement.getByRole("button", { name: "Confirm medically cleared", exact: true }).click();
    await expect(medicalPlacement.getByRole("status")).toContainText("Recorded medically cleared.");
    await expectNoReloadSince(page, "recording clinician clearance before transport");
    // The sheet makes the board behind it inert; close it to reach the row's actions again.
    await page.keyboard.press("Escape");
    await expect(personSheet).toHaveCount(0);
    const unfoldEd = edScreen.getByTestId(`ward-ed-unfold-${movementId}`);
    if (await unfoldEd.isVisible()) await unfoldEd.click();
    const bookTransport = edScreen.getByTestId(`ward-ed-book-transport-toggle-${movementId}`);
    await expect(bookTransport).not.toHaveAttribute("aria-disabled", "true");
    await bookTransport.click();
    await expect(page.getByTestId(`ward-ed-book-transport-${movementId}`)).toBeVisible();
    await page.getByTestId(`ward-ed-transport-provider-${movementId}`).selectOption("Patient transport service");
    await page.getByTestId(`ward-ed-transport-escort-no-${movementId}`).click();
    // Owner's third ruling, 2026-09-17: the three facts logged from the phone call, required and
    // never defaulted — the popup's whole reason to exist.
    await page.getByTestId(`ward-ed-transport-cad-number-${movementId}`).fill("CAD-JOURNEY-0001");
    // D-436 item 4: a legal answer taken from Legal now is folded behind Change.
    if ((await page.locator("[data-legal-change]").count()) > 0) await page.locator("[data-legal-change]").click();
    await page.getByTestId(`ward-ed-transport-legal-status-voluntary-${movementId}`).click();
    // A34: a status that differs from Legal now asks why before it books.
    const legalReason = page.getByTestId(`ward-ed-transport-legal-reason-${movementId}`);
    if (await legalReason.isVisible()) await legalReason.selectOption("treating_team_confirmed");
    await page.getByTestId(`ward-ed-transport-estimated-time-${movementId}`).fill("14:30");
    // Item 44 (30 Nov 2026 rulings): the day is asked only once the typed time has passed today.
    {
      const day = page.getByTestId(`ward-ed-transport-estimated-day-today-${movementId}`);
      if (await day.isVisible()) await day.check();
    }
    await page.getByTestId(`ward-ed-book-transport-confirm-${movementId}`).click();

    const handoverButton = edScreen.getByTestId(`ward-ed-handover-${movementId}`);
    await expect(handoverButton).not.toHaveAttribute("aria-disabled", "true");
    if ((await unfoldEd.getAttribute("aria-expanded")) !== "true") await unfoldEd.click();
    await handoverButton.click();
    await expectNoReloadSince(page, "booking transport and marking ready to move");

    await switchView(page, (drawer) => drawer.getByTestId("workstation-open-officer"), "ward-officer-screen");
    await expectNoReloadSince(page, "ED -> officer");

    const officerScreen = page.getByTestId("ward-officer-screen");
    const jobCard = officerScreen.getByTestId(`ward-officer-job-${movementId}`);
    // The officer's desk opens on its first 8 jobs, then "Show all" (Josh, 31 Oct 2026); the new
    // booking can sit past the cut on a busy synthetic board, so the officer opens the full list.
    // r10: the kit ShowMoreRow reads "Show all 14", without the word "jobs".
    const showAllJobs = officerScreen.getByRole("button", { name: /^Show all \d+(?: jobs)?$/u });
    await expect(officerScreen.locator('[data-testid^="ward-officer-job-"]').first()).toBeVisible();
    if ((await jobCard.count()) === 0 && (await showAllJobs.count()) > 0) await showAllJobs.click();
    await expect(jobCard, "the booked job must appear in the officer's own list").toBeVisible();
    await officerScreen.getByTestId(`ward-officer-select-${movementId}`).click();

    // v6 (7 Oct 2026): the four stage actions sit in the selected job's panel, not its row.
    // Drawer review (6 Nov 2026): the job opens in the kit right drawer, portalled outside the screen.
    const jobPanel = page.getByTestId("ward-officer-detail");
    const acceptTransport = jobPanel.getByTestId(`ward-officer-accept-${movementId}`);
    await expect(acceptTransport).not.toHaveAttribute("aria-disabled", "true");
    await clearToasts(page);
    await acceptTransport.click();

    const enRoute = jobPanel.getByTestId(`ward-officer-enroute-${movementId}`);
    await expect(enRoute).not.toHaveAttribute("aria-disabled", "true");
    await clearToasts(page);
    await enRoute.click();

    const collected = jobPanel.getByTestId(`ward-officer-collect-${movementId}`);
    // Item 5 (30 Nov 2026 rulings): collection needs the identity check first.
    await page.getByTestId(`ward-officer-identity-check-${movementId}`).click();
    await expect(collected).not.toHaveAttribute("aria-disabled", "true");
    await clearToasts(page);
    await collected.click();
    // Audit A4-11 / S-2 (13 Oct 2026): with Form 4A or fit to travel not recorded, Collected warns
    // and asks for a recorded reason instead of blocking. Answer it when it is asked.
    const collectCheck = page.getByTestId("ward-officer-collect-check");
    if (
      await collectCheck
        .waitFor({ state: "visible", timeout: 2000 })
        .then(() => true)
        .catch(() => false)
    ) {
      await page.getByTestId("ward-officer-collect-check-reason").selectOption("paper_sighted");
      await collectCheck.getByRole("button", { name: "Collected, record reason" }).click();
    }

    const arrived = jobPanel.getByTestId(`ward-officer-arrive-${movementId}`);
    await expect(arrived).not.toHaveAttribute("aria-disabled", "true");
    await clearToasts(page);
    await arrived.click();
    // FLOW-5 (Josh, 13 Dec 2026): arrival records straight away; Undo covers it, so no confirm dialog.
    await expect(page.getByRole("alertdialog", { name: "Check in at the ward?" })).toHaveCount(0);
    // The arrival itself is the proof: its notice (with the Undo that replaces the confirm) appears.
    await expect(page.getByText(/Arrival at ward recorded for/)).toBeVisible();
    await expect(page.getByTestId("toast").getByRole("button", { name: "Undo" })).toBeVisible();
    await expectNoReloadSince(page, "the officer's transport steps");

    // --- Step 7: the patient is admitted on the ward. `PATIENT_ARRIVED` closes the movement's
    // record — "the bed shows as occupied in the grid above, not as a card" (`ward-screen.tsx`'s
    // own comment on `accepted`) — so the proof is the ward's own Occupied figure moving, not a
    // card that (correctly) stops existing.
    //
    // One direct hop from the officer screen: the Switch workstation drawer lists every ward on
    // every route, so the ward is found by name. The Patient in focus chip used in step 4 is gone by
    // now, because it shows open movements only and arrival closed this one. ---
    const unitName = unitById(unitId)?.name;
    expect(unitName, `could not resolve the name of unit ${unitId}`).toBeTruthy();
    await switchView(
      page,
      async (drawer) => {
        await drawer.getByRole("textbox", { name: "Find a desk" }).fill(unitName!);
        await drawer.getByTestId(`workstation-desk-${unitId}`).click();
        return drawer.getByTestId(`workstation-open-${unitId}`);
      },
      "ward-unit-screen",
    );
    await expectNoReloadSince(page, "officer -> ward for admission");

    const wardScreenAfterArrival = page.getByTestId("ward-unit-screen");
    // Audit round 2, A4-16 (Josh, 13 Oct 2026): the officer's Arrived at ward ends the transport leg only;
    // the receiving ward closes the movement by confirming arrival, then the Home tab is reopened.
    await openAllArrivals(page);
    await wardScreenAfterArrival.getByTestId(`ward-confirm-arrival-${movementId}`).click();
    // Walk-through WT-11: the ward checks the name and UMRN before the arrival is recorded.
    await page.getByTestId("ward-arrival-identity").getByRole("button", { name: "Record check-in" }).click();
    await expect(wardScreenAfterArrival.getByTestId(`ward-accepted-${movementId}`)).toHaveCount(0);
    await page.locator("#tabBtn-attn").click();
    await expect(wardScreenAfterArrival.getByTestId(`ward-pull-${movementId}`)).toHaveCount(0);
    await expect(occupiedFigure(wardScreenAfterArrival)).toHaveText(new RegExp(`^${occupiedBeforeCount + 1}\\b`, "u"));

    // --- Step 8: a discharge is planned — the ward flags a bed coming free, the real, wired
    // "plan a discharge" mechanism (the discharges board's own "+ Plan departure" button is
    // explicitly unwired: `title="Not wired in this prototype."`, D4). The bed-release form sits
    // on the ward screen's Decisions tab (3ac951fcd1 split the screen into tabs; 53105ca6ea removed
    // the old "Update ward figures" disclosure), opened the way `ui-ward-discharges.spec.ts`'s
    // `openBedRecordsTab` does. ---
    // 🔴 CHANGED 25 September 2026 (Josh chose "Refuse"): a bed release must name the patient whose
    // stay it belongs to, and this form has no patient picker yet, so planning a discharge here is
    // refused with a plain message and records nothing. When the picker lands, restore: choose the
    // patient, submit, and exactly one new bed-release row appears.
    const releaseRows = wardScreenAfterArrival.locator('[data-testid^="ward-today-release-"]');
    const releaseCountBefore = await releaseRows.count();

    const decisionsTab = page.getByRole("tab", { name: "Decisions (Ward record)" });
    await decisionsTab.click();
    await expect(decisionsTab).toHaveAttribute("aria-selected", "true");
    await expect(wardScreenAfterArrival.getByRole("heading", { name: "Staffing", exact: true })).toBeVisible();
    await expect(wardScreenAfterArrival.locator("#ward-bed-release-waiting-on")).toHaveCount(0);
    await expect(wardScreenAfterArrival.getByTestId("ward-flag-bed-release-submit")).toHaveCount(0);
    await expect(page.getByText("Choose the patient whose bed is coming free. Nothing was recorded.")).toHaveCount(0);
    await expect(releaseRows, "opening Decisions records no bed release").toHaveCount(releaseCountBefore);
    await expectNoReloadSince(page, "planning the discharge");
  });
});
