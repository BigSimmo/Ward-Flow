import { expect, test, type Page } from "playwright/test";

import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { bedReleases, wardMovements } from "@/components/ward-management/ward-movements";

import {
  capacityBeingMadeReady,
  capacityReady,
  expectAccessible,
  expectNoReloadSince,
  goToDesk,
  goViaNav,
  isPhoneLayout,
  openBedBeingMadeReady,
  openWardFlow,
  openWardHome,
  openWardList,
  plantSentinel,
  waitForScreen,
  wardDesk,
  wardFigure,
} from "./helpers/ward-release-gate";
import { clearToasts } from "./helpers/clear-toasts";
import { escapeForRegExp } from "./helpers/ward-place-names";
import { chooseEdKitChoice, expectEdKitChoice } from "./helpers/ed-kit-choices";
import { openEdLists } from "./helpers/ward-ed-lists";
import { openPlacementFromWaiting } from "./helpers/ward-home-page";

/**
 * The release gate: four core bed-flow journeys that must pass before a change ships.
 *
 * 1. ED referral to bed offer: the ED raises a referral into a movement, the coordinator offers a
 *    ward, and the ward accepts and pulls the patient.
 * 2. Morning bed meeting: a ward confirms its numbers and the coordinator's capacity board moves.
 * 3. Transfer with transport: the ED books transport for a pulled patient, the officer delivers them,
 *    and the ward confirms arrival into the patient's own stay.
 * 4. Discharge with bed release: a ward confirms a release, the person leaves, and the bed is ready.
 *
 * Each runs on desktop Chrome (1440px) and phone WebKit (390x844) through the release-gate projects
 * in `playwright.config.ts`, with an axe WCAG 2.1 AA check at every key step. Each starts from one
 * typed URL and then moves only through the app's own links and drawers, so every later screen
 * reads the same live state. The longer per-screen journeys (`ui-ward-*.spec.ts`) keep the detail.
 * Synthetic data only.
 */

test.describe.configure({ timeout: 120_000 });

/**
 * Open a ward's bed board from the Wards index: the ward's profile on desktop, its sheet on a phone.
 * r10: All wards is Find's Wards tab, a ward opens its page, and the bed board is its Grid view.
 */
async function openBedBoardFromWards(page: Page, unitName: string, unitId: string): Promise<void> {
  // The Wards index belongs to the coordinator; a ward desk cannot navigate to it.
  await goToDesk(page, (drawer) => drawer.getByTestId("workstation-open-coordinator"), "ward-coordinator");
  await goViaNav(page, "/bedchart/hub", "ward-patient-search");
  await clearToasts(page);
  await page.locator('a[href="/bedchart/hub?tab=wards"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/bedchart/hub" && url.searchParams.get("tab") === "wards");
  await waitForScreen(page, "ward-index");
  if (isPhoneLayout(page)) {
    await page
      .getByRole("region", { name: "Wards", exact: true })
      .getByRole("button", { name: new RegExp(`^${escapeForRegExp(unitName)}`, "u") })
      .first()
      .click();
    await page
      .getByTestId("ward-index-phone-sheet")
      .getByRole("button", { name: `Open ${unitName}`, exact: true })
      .click();
  } else {
    // The ward card's name opens its side panel, whose foot opens the ward.
    await page
      .getByRole("button", { name: unitName.split(" — ")[0], exact: true })
      .first()
      .click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: `Open ${unitName}`, exact: true })
      .click();
  }
  await page.waitForURL((url) => url.pathname === `/bedchart/ward/${unitId}`);
  await waitForScreen(page, "ward-unit-screen");
  // The bed board is the ward page's Grid view.
  const grid = page.getByRole("radio", { name: "Grid", exact: true }).filter({ visible: true }).first();
  if ((await grid.getAttribute("aria-checked")) !== "true") await grid.click();
  await expect(grid).toHaveAttribute("aria-checked", "true");
  await page.waitForURL((url) => url.searchParams.get("view") === "grid");
  await expect(page.getByTestId("ward-board-beds").filter({ visible: true }).first()).toBeVisible();
}

test("ED referral to bed offer: the ED raises a referral, the coordinator offers a ward, the ward accepts and pulls", async ({
  page,
}, testInfo) => {
  // Royal Perth's inbox holds RF-009, queued and not yet raised into a movement.
  await page.goto("/bedchart/ed/rph-ed", { waitUntil: "load" });
  await waitForScreen(page, "ward-ed-screen");
  await plantSentinel(page);
  await expectAccessible(page, testInfo, "ED board");

  const patientRowsBefore = new Set(
    await page
      .locator('[data-testid^="ward-ed-patient-"]')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-testid") ?? "")),
  );
  // The referral inbox sits under the board's Lists: a pane on the phone, and folded shut under the
  // board on a desktop (ED board redesign, 31 Oct 2026).
  await openEdLists(page);
  await page
    .getByTestId("ward-ed-inbox-row-RF-009")
    // r10: the inbox row's details toggle reads "Open referral" on the phone (ed-screen-inbox.tsx) and
    // "Show referral" in the desktop table (ed-lists-desktop.tsx).
    .getByRole("button", { name: /^(?:Open|Show) referral/u })
    .click();
  await page.getByTestId("ward-ed-inbox-raise-RF-009").click();
  await expect(page.getByRole("region", { name: "Ask for a bed" })).toBeVisible();
  // Each answer is checked as it is chosen. On the phone project (WebKit) Security once came back
  // blank straight after Cohort (#830 run 40357923982, H-1019): the form read the select inside a
  // queued state update, after React had put the select back. Stream R fixed the form; a lost
  // answer now fails here, on the field that lost it, not as a greyed button two minutes later.
  const raiseAnswers = [
    ["ward-ed-referral-cohort", "Adult"],
    ["ward-ed-referral-security", "Open"],
    ["ward-ed-referral-sex", "Male"],
    ["ward-ed-referral-gender", "Male"],
    ["ward-ed-referral-legal-status", "Voluntary"],
    ["ward-ed-referral-urgency", "3"],
    ["ward-ed-referral-observation", "general"],
  ] as const;
  // L31: the answers are kit choices now, so each is picked and read through the kit helpers.
  for (const [testId, value] of raiseAnswers) {
    await chooseEdKitChoice(page, testId, value);
    await expectEdKitChoice(page, testId, value);
  }
  await page.getByTestId("ward-ed-referral-high-acuity-not-required").click();
  // Item 2 (D-322): ED arrival time is required. It fills from an arrival already recorded; when
  // there is none, type midnight today, which is never later than the request.
  const edArrival = page.getByTestId("ward-ed-referral-ed-arrival-time");
  if (!(await edArrival.inputValue())) await edArrival.fill("00:00");
  for (const [testId, value] of raiseAnswers) await expectEdKitChoice(page, testId, value);
  await expect(page.getByTestId("ward-ed-referral-submit")).toBeEnabled();
  await expectAccessible(page, testInfo, "ED raise form, filled");
  await page.getByTestId("ward-ed-referral-submit").click();

  // The new row renders after the submit; read the board until it appears. r10: Board and My list
  // are two tabs on a desktop too, so step back to the Board, as the Referral raised notice says.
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
    .poll(raisedRows, { message: "exactly one new movement must appear on the ED's patient board" })
    .toHaveLength(1);
  const raised = await raisedRows();
  const movementId = raised[0]!.replace("ward-ed-patient-", "");
  await expectNoReloadSince(page, "raising the ED referral");

  // The referral's Open row toast stays until acknowledged. Close its visible notice after the
  // raised movement is verified; this does not undo or otherwise change the referral.
  const raisedNotice = page.getByTestId("toast").filter({
    has: page.getByRole("button", { name: "Dismiss: Referral raised", exact: true }),
  });
  await expect(raisedNotice).toBeVisible();
  await raisedNotice.getByRole("button", { name: "Dismiss: Referral raised", exact: true }).click();
  await expect(raisedNotice).toHaveCount(0);

  // The coordinator offers a ward. Override offers the chosen ward directly, with a reason and a
  // second sign-off (D-30), which is the one path that offers a ward without a second referral.
  await goToDesk(page, (drawer) => drawer.getByTestId("workstation-open-coordinator"), "ward-coordinator");
  await expectAccessible(page, testInfo, "coordinator Home");
  // Tours are already seen in this journey, and page tips start off on the demo site (eight
  // suggestions Q3, 4 Nov 2026), so no Home hint sits over the queue below.
  await expect(page.getByRole("complementary", { name: "Home help", exact: true })).toHaveCount(0);
  // r10: Flow folded into Waiting. The movement's Waiting row opens its drawer, whose Open on Home
  // opens Placement over Home (Waiting's folded groups open when the row sits further down).
  await openPlacementFromWaiting(page, movementId);
  const shortlist = page.getByRole("complementary", { name: "Placement", exact: true });
  await expect(shortlist).toHaveAttribute("data-subject-movement", movementId);
  const candidatesToggle = shortlist.getByTestId("ward-shortlist-candidates-toggle");
  if ((await candidatesToggle.getAttribute("aria-expanded")) !== "true") await candidatesToggle.click();
  const candidate = shortlist.locator('[data-testid^="ward-shortlist-candidate-"][data-eligible="true"]').first();
  await expect(candidate, "the raised movement must have at least one eligible ward").toBeVisible();
  const unitId = ((await candidate.getAttribute("data-testid")) ?? "").replace("ward-shortlist-candidate-", "");
  expect(unitId).not.toBe("");
  await candidate.click();
  await expectAccessible(page, testInfo, "coordinator Placement with a ward chosen");
  await shortlist.getByTestId("ward-shortlist-override-toggle").click();
  await shortlist.getByLabel(/Reason for overriding/).selectOption("Clinical urgency outweighs the mismatch");
  await shortlist.getByRole("button", { name: "Record override" }).click();
  await expect(shortlist).toContainText("Parallel referral:");
  await expectNoReloadSince(page, "offering the ward");
  // Placement is the patient drawer over the page on every screen size (H7, Josh 3 Nov 2026);
  // close it, as a coordinator would, before going to the ward.
  // Item 182 (D-483): under 40rem the placement drawer opens as a page, and its labelled way out is Back.
  if (isPhoneLayout(page)) await page.getByTestId("wf-sheet-page-back").last().click();
  else await page.getByRole("button", { name: "Close placement and clear selection" }).click();
  await expect(shortlist).toHaveCount(0);

  // The ward accepts and pulls the patient into a bed.
  const unitName = unitById(unitId)?.name;
  expect(unitName, `unit ${unitId} must resolve to a ward name`).toBeTruthy();
  await goToDesk(page, wardDesk(unitId, unitName!), "ward-unit-screen");
  await openWardFlow(page, "Referrals");
  await expectAccessible(page, testInfo, "ward Home with the offer waiting");
  // On a phone the Ward flow card is a sheet portalled outside the ward screen, so look up by page.
  const accept = page.getByTestId(`ward-accept-${movementId}`);
  await expect(accept).not.toHaveAttribute("aria-disabled", "true");
  await accept.click();
  // Q93: Accept opens the named accept dialog; choose the standard pull time limit and confirm.
  const acceptDialog = page.getByTestId("ward-accept-dialog");
  await acceptDialog.getByRole("radio", { name: /standard/u }).click();
  await acceptDialog.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(acceptDialog).toHaveCount(0);
  await openWardList(page, "Admissions");
  const pull = page.getByTestId(`ward-pull-${movementId}`);
  await expect(pull).not.toHaveAttribute("aria-disabled", "true");
  await expectAccessible(page, testInfo, "ward arrivals with the accepted patient");
  await pull.click();
  await expect(pull).toHaveCount(0);
  await expectAccessible(page, testInfo, "ward arrivals after the pull");
  await expectNoReloadSince(page, "the ward accepting and pulling");
});

test("Morning bed meeting: a ward confirms its numbers and the coordinator's capacity board moves", async ({
  page,
}, testInfo) => {
  const unitId = "rph-adult-secure";
  const unitName = unitById(unitId)!.name;

  await page.goto("/bedchart/capacity", { waitUntil: "load" });
  await waitForScreen(page, "ward-capacity-screen");
  await plantSentinel(page);
  const readyBefore = await capacityReady(page, unitId, unitName);
  expect(readyBefore, "fixture assumption: this ward starts with at least one ready bed").toBeGreaterThan(0);
  await expectAccessible(page, testInfo, "capacity board");

  await goToDesk(page, wardDesk(unitId, unitName), "ward-unit-screen");
  const wardScreen = page.getByTestId("ward-unit-screen");
  await expectAccessible(page, testInfo, "ward Home");
  await wardScreen.getByRole("button", { name: /Confirm (today.s )?numbers/ }).click();
  // Redesign (31 Oct 2026): the shared dialog opens over the page from <body>, outside the ward
  // screen, so it is found on the page.
  const confirmDialog = page.getByRole("dialog", { name: /Confirm capacity figures/ });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByTestId("ward-capacity-input").fill("0");
  await expectAccessible(page, testInfo, "confirm capacity figures dialog");
  // The beds alone are confirmed by "Confirm beds only" while the morning numbers are due, or by
  // "Confirm beds" once they are in. Item 158: the dialog closes once the beds are confirmed.
  await confirmDialog.getByRole("button", { name: /^Confirm beds( only)?$/u }).click();
  await expect(confirmDialog).toHaveCount(0);
  await expect.poll(() => wardFigure(page, "ready")).toBe(0);
  await expectNoReloadSince(page, "confirming the ward's numbers");

  await goToDesk(page, (drawer) => drawer.getByTestId("workstation-open-coordinator"), "ward-coordinator");
  await goViaNav(page, "/bedchart/capacity", "ward-capacity-screen");
  await expect.poll(() => capacityReady(page, unitId, unitName)).toBe(0);
  await expectAccessible(page, testInfo, "capacity board after the ward's figures");
  await expectNoReloadSince(page, "returning to the capacity board");
});

test("Transfer with transport: the ED books transport, the officer delivers, and the ward confirms arrival", async ({
  page,
}, testInfo) => {
  // Three desks, ten accessibility checks and three desk switches: the longest journey here. Phone
  // WebKit on a hosted runner took 1.3 min on 11 Nov at 10:31Z and 2.1 min by 18:00Z with no step
  // hanging (each click 1.5 to 3 s, each check about 2 s), so it alone gets three minutes.
  test.setTimeout(180_000);
  // Use a seeded voluntary transfer with an active pull, a linked ward stay and no transport yet.
  // The linked stay lets the journey prove the patient's own bed is occupied after arrival.
  const movementId = "WF-029";
  const cadNumber = "CAD-GATE-0001";
  const movement = wardMovements.find((candidate) => candidate.id === movementId);
  expect(movement?.stage, `fixture assumption: ${movementId} is pulled`).toBe("pulled");
  expect(movement?.pullExpiresAt, `fixture assumption: ${movementId} has an active pull`).toBeGreaterThan(NOW_ANCHOR);
  expect(movement?.legalStatus, `fixture assumption: ${movementId} is voluntary`).toBe("Voluntary");
  expect(movement?.transport, `fixture assumption: ${movementId} has no transport booked`).toBeUndefined();
  const admissionId = movement!.admissionId;
  expect(admissionId, `fixture assumption: ${movementId} has a linked stay`).toBeTruthy();
  const unitId = movement!.acceptedUnitId!;
  const unitName = unitById(unitId)!.name;

  // The sending ED records clearance, books the job and marks the patient ready for handover.
  await page.goto(`/bedchart/ed/${movement!.originEdId}`, { waitUntil: "load" });
  await waitForScreen(page, "ward-ed-screen");
  await plantSentinel(page);
  // The patient's sheet carries clearance and the next step. Desktop opens it from the name, the
  // phone from the board row.
  if (isPhoneLayout(page)) await page.getByTestId(`ward-ed-patient-${movementId}`).click();
  else await page.getByTestId(`ward-ed-row-name-${movementId}`).click();
  const personSheet = page.getByTestId(`ward-ed-phone-sheet-${movementId}`);
  await expect(personSheet).toBeVisible();
  const medicalPlacement = personSheet.getByTestId(`ward-ed-medical-placement-${movementId}`);
  await medicalPlacement.getByRole("button", { name: "Record medically cleared", exact: true }).click();
  await medicalPlacement.getByRole("button", { name: "Confirm medically cleared", exact: true }).click();
  await expect(medicalPlacement.getByRole("status")).toContainText("Recorded medically cleared.");
  await expectAccessible(page, testInfo, "ED person sheet after clearance");
  // Controls 4 (26 Nov 2026, r10): the sheet pins the row's next step as its own footer button,
  // "Record booking", and its Actions list leaves that same step out.
  await personSheet.getByRole("button", { name: "Record booking", exact: true }).click();
  const booking = page.getByTestId(`ward-ed-book-transport-${movementId}`);
  await expect(booking).toBeVisible();
  await page.getByTestId(`ward-ed-transport-provider-${movementId}`).selectOption("Patient transport service");
  await page.getByTestId(`ward-ed-transport-escort-no-${movementId}`).click();
  await page.getByTestId(`ward-ed-transport-cad-number-${movementId}`).fill(cadNumber);
  // D-436 item 4: a legal answer taken from Legal now is folded behind Change.
  if ((await page.locator("[data-legal-change]").count()) > 0) await page.locator("[data-legal-change]").click();
  await page.getByTestId(`ward-ed-transport-legal-status-voluntary-${movementId}`).click();
  await page.getByTestId(`ward-ed-transport-estimated-time-${movementId}`).fill("14:30");
  // Item 44 (30 Nov 2026 rulings): the day is asked only once the typed time has passed today.
  {
    const day = page.getByTestId(`ward-ed-transport-estimated-day-today-${movementId}`);
    if (await day.isVisible()) await day.check();
  }
  await expectAccessible(page, testInfo, "ED transport booking, filled");
  const recordBooking = page.getByTestId(`ward-ed-book-transport-confirm-${movementId}`);
  await expect(recordBooking).toBeEnabled();
  await recordBooking.click();
  await expect(booking).toHaveCount(0);
  // The same person sheet can now record that the handover is ready.
  await personSheet.getByRole("button", { name: /^(Mark ready to move|Ready to move)$/u }).click();
  await expectAccessible(page, testInfo, "ED person sheet after ready to move");
  await page.keyboard.press("Escape");
  await expect(personSheet).toHaveCount(0);
  await expectNoReloadSince(page, "booking transport and marking ready to move");

  // The officer accepts the job and runs it through en route, collected and delivered.
  await goToDesk(page, (drawer) => drawer.getByTestId("workstation-open-officer"), "ward-officer-screen");
  await expectAccessible(page, testInfo, "officer job list");
  const select = page.getByTestId(`ward-officer-select-${movementId}`);
  const detail = page.getByTestId("ward-officer-detail");
  await expect(async () => {
    if (!(await select.isVisible())) {
      // The officer desk initially folds long job lists, including this job on desktop. Item 179: on a
      // phone the Next job card is job 1 and the list starts at job 2, so this job may be the card's.
      const showAll = page.getByRole("button", { name: /^Show all \d+$/u });
      if (await showAll.isVisible()) await showAll.click({ timeout: 1_000 });
      else await page.getByLabel("Next action").getByRole("button", { name: "Open" }).click({ timeout: 1_000 });
    }
    if ((await select.isVisible()) && (await select.getAttribute("aria-expanded", { timeout: 1_000 })) !== "true") {
      await select.click({ timeout: 1_000 });
    }
    await expect(detail.getByTestId(`ward-officer-cad-number-${movementId}`)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(detail.getByTestId(`ward-officer-cad-number-${movementId}`)).toContainText(cadNumber);
  await expectAccessible(page, testInfo, "officer job detail");
  // Audit three #9 (r10): the transport-logged status shows on Details only when it clashes with the
  // legal status now ("…, Legal now …"); with no clash it sits on the Forms tab. So none here means no clash.
  await expect(detail.getByTestId(`ward-officer-transport-legal-status-${movementId}`)).toHaveCount(0);

  for (const stage of ["accept", "enroute", "collect", "arrive"] as const) {
    const button = detail.getByTestId(`ward-officer-${stage}-${movementId}`);
    // Item 5 (30 Nov 2026 rulings): collection needs the identity check first.
    if (stage === "collect") await page.getByTestId(`ward-officer-identity-check-${movementId}`).click();
    await expect(button).not.toHaveAttribute("aria-disabled", "true");
    await clearToasts(page);
    await button.click();
    // FLOW-5 (Josh, 13 Dec 2026): arrival records straight away; Undo covers it, so no confirm dialog.
    if (stage === "arrive")
      await expect(page.getByRole("alertdialog", { name: "Check in at the ward?" })).toHaveCount(0);
    // Collected warns and asks for a recorded reason when Form 4A or fit to travel is missing.
    if (stage === "collect") {
      const check = page.getByTestId("ward-officer-collect-check");
      if (
        await check
          .waitFor({ state: "visible", timeout: 2_000 })
          .then(() => true)
          .catch(() => false)
      ) {
        await expectAccessible(page, testInfo, "officer collection check");
        await page.getByTestId("ward-officer-collect-check-reason").selectOption("paper_sighted");
        await check.getByRole("button", { name: "Collected, record reason" }).click();
      }
    }
    await expectAccessible(page, testInfo, `officer job detail after ${stage}`);
  }
  await expectNoReloadSince(page, "the officer's transport steps");

  // The receiving ward closes the movement by confirming arrival.
  await goToDesk(page, wardDesk(unitId, unitName), "ward-unit-screen");
  const wardScreen = page.getByTestId("ward-unit-screen");
  const occupiedBefore = await wardFigure(page, "occupied");
  expect(Number.isNaN(occupiedBefore)).toBe(false);
  await openWardList(page, "Admissions");
  await expectAccessible(page, testInfo, "ward arrivals with the delivered patient");
  await wardScreen.getByTestId(`ward-confirm-arrival-${movementId}`).click();
  // Walk-through WT-11: the ward checks the name and UMRN before the arrival is recorded.
  await expect(page.getByTestId("ward-arrival-identity-check")).toBeVisible();
  await page.getByTestId("ward-arrival-identity").getByRole("button", { name: "Record check-in" }).click();
  await expect(wardScreen.getByTestId(`ward-accepted-${movementId}`)).toHaveCount(0);
  await openWardHome(page);
  // One patient, one bed: Occupied rises by exactly one.
  await expect.poll(() => wardFigure(page, "occupied")).toBe(occupiedBefore + 1);
  await expectAccessible(page, testInfo, "ward Home after the arrival");
  await expectNoReloadSince(page, "confirming arrival");

  // The bed board shows this patient's own stay as an occupied bed.
  await openBedBoardFromWards(page, unitName, unitId);
  await expectAccessible(page, testInfo, "ward bed board after the arrival");
  // The phone board leads with its work list and keeps the bed grid in the page, so read the tile's
  // state rather than its visibility.
  await expect(page.locator(`li:has(> #ward-board-tile-${admissionId})`)).toHaveAttribute("data-bed-kind", "occupied");
  await expectNoReloadSince(page, "opening the bed board");
});

test("Discharge with bed release: a ward confirms a release, the person leaves, and the bed is ready on the board", async ({
  page,
}, testInfo) => {
  const unitId = "rph-adult-secure";
  const unitName = unitById(unitId)!.name;
  // The earliest-due unblocked expected release at this ward, chosen from the seed, never by position.
  const release = bedReleases
    .filter((candidate) => candidate.unitId === unitId && candidate.state === "expected" && candidate.blocker === null)
    .sort((a, b) => a.expectedAt - b.expectedAt || a.id.localeCompare(b.id))[0];
  expect(release, `fixture assumption: ${unitId} seeds an unblocked expected release`).toBeDefined();

  await page.goto("/bedchart/capacity", { waitUntil: "load" });
  await waitForScreen(page, "ward-capacity-screen");
  await plantSentinel(page);
  const readyBefore = await capacityReady(page, unitId, unitName);
  const makingReadyBefore = await capacityBeingMadeReady(page, unitId, unitName);
  // So the one bed the ward finds being made ready below is the bed this person leaves.
  expect(makingReadyBefore, `fixture assumption: no bed at ${unitId} is being made ready yet`).toBe(0);

  // The ward confirms the release from its Discharges list.
  await goToDesk(page, wardDesk(unitId, unitName), "ward-unit-screen");
  await openWardList(page, "Discharges");
  const releaseState = page.getByTestId(`ward-today-release-state-${release.id}`);
  await expect(releaseState).toHaveText("Expected");
  await expectAccessible(page, testInfo, "ward discharges list");
  await page.getByTestId(`ward-today-release-confirm-${release.id}`).click();
  await expect(releaseState).toHaveText("Confirmed");
  await expectNoReloadSince(page, "confirming the release");

  // The person leaves, recorded on the ward's bed board, opened from the Wards index: the ward's
  // profile on desktop, the ward's sheet on a phone.
  await openBedBoardFromWards(page, unitName, unitId);
  await expectAccessible(page, testInfo, "ward bed board");
  // r10 (bed board folded into Ward, 26 Nov 2026): the board's Before handover list is the last group
  // of the ward page's Decisions tab (ward-screen-tab-sections.tsx), on desktop and on the phone.
  // It carries every discharge due or overdue; They have left records the departure.
  await page
    .getByRole("tab", { name: /^Decisions/u })
    .filter({ visible: true })
    .first()
    .click();
  const workBand = page.getByTestId("ward-decisions-before-handover").getByTestId("ward-board-work-band-list");
  const shiftItem = workBand.getByTestId(`ward-board-shift-discharge-${release.admissionId}`);
  // r10: the band's expander reads "Show all N" (ward-board-work-band.tsx).
  const showMore = page.getByTestId("ward-board-work-band").getByRole("button", { name: /^Show all \d+$/u });
  if (!(await shiftItem.isVisible()) && (await showMore.isVisible())) await showMore.click();
  // The ward's confirmation reaches the board: one discharge, one answer.
  await expect(shiftItem).toBeVisible();
  await expect(shiftItem).toContainText("Confirmed discharge");
  await shiftItem.getByRole("button", { name: /^They have left, / }).click();
  // r10: the confirm is the kit Dialog as an alertdialog, titled "Record discharge"
  // (ward-board.tsx, leavingConfirmWords in ward-board-transport-wait.tsx); its identity check stays.
  const departure = page.getByRole("alertdialog", { name: "Record discharge" });
  await expect(departure).toBeVisible();
  await expectAccessible(page, testInfo, "confirm patient departure dialog");
  // Audit CS3-07: where they went starts blank and must be chosen.
  await departure.getByLabel("Where are they going?").selectOption("discharged-to-the-community");
  await departure.getByRole("button", { name: "Record discharge", exact: true }).click();
  await expect(departure).toHaveCount(0);
  // The person has left, so the board no longer lists their discharge.
  await expect(shiftItem).toHaveCount(0);
  await expectAccessible(page, testInfo, "ward bed board after the departure");
  await expectNoReloadSince(page, "recording the departure");

  // D-179 item 8: the vacated bed is being made ready (A4-24), which is not Ready on any screen, so
  // the coordinator's board keeps the same Ready figure and notes one more bed being made ready.
  await goToDesk(page, (drawer) => drawer.getByTestId("workstation-open-coordinator"), "ward-coordinator");
  await goViaNav(page, "/bedchart/capacity", "ward-capacity-screen");
  await expect.poll(() => capacityBeingMadeReady(page, unitId, unitName)).toBe(makingReadyBefore + 1);
  expect(await capacityReady(page, unitId, unitName)).toBe(readyBefore);
  await expectAccessible(page, testInfo, "capacity board after the departure");
  await expectNoReloadSince(page, "returning to the capacity board");

  // The ward marks the bed Ready from the bed's own panel, which offers it again.
  await goToDesk(page, wardDesk(unitId, unitName), "ward-unit-screen");
  const bedPanel = await openBedBeingMadeReady(page, unitName);
  const markReady = bedPanel.getByRole("button", { name: "Ready", exact: true });
  await expectAccessible(page, testInfo, "bed being made ready");
  await markReady.click();
  await expect(page.getByText("Bed marked Ready. It is offered again.").first()).toBeVisible();
  await expect(markReady).toHaveCount(0);
  // Item 182 (D-483): under 40rem the bed drawer opens as a page, and its labelled way out is Back.
  if (isPhoneLayout(page)) await page.getByTestId("wf-sheet-page-back").last().click();
  else await bedPanel.getByRole("button", { name: "Close bed drawer" }).click();
  await expect(bedPanel).toHaveCount(0);
  await expectNoReloadSince(page, "marking the bed ready");

  // Now the coordinator's board shows one more ready bed, and none left being made ready.
  await goToDesk(page, (drawer) => drawer.getByTestId("workstation-open-coordinator"), "ward-coordinator");
  await goViaNav(page, "/bedchart/capacity", "ward-capacity-screen");
  await expect.poll(() => capacityReady(page, unitId, unitName)).toBe(readyBefore + 1);
  expect(await capacityBeingMadeReady(page, unitId, unitName)).toBe(makingReadyBefore);
  await expectAccessible(page, testInfo, "capacity board after the bed is ready");
  await expectNoReloadSince(page, "returning to the capacity board");
});
