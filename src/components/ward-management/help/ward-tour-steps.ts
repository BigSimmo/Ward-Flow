/**
 * THE ROLE-TAILORED TOUR (Josh approved the mock-up on 22 Oct 2026, desktop and phone).
 *
 * Each desk's steps point at a real control on its own home screen, and the words use the signed-in
 * person, their place and the figures the screen shows. Three chapters (your desk, your daily work,
 * finding your way), then a last step that lists what the desk can do and who to ask for the rest.
 *
 * Targets are CSS selectors over attributes the screens already carry (test ids, ids and accessible
 * names), never class names, which the production build renames. A target the screen does not show
 * (another page, a narrower scope, an empty list) is not an error: the player shows that step's card
 * in the middle of the screen with no spotlight. Every figure is optional for the same reason, and a
 * sentence whose figure is missing is written without it rather than with a guess.
 */
import { DESK_PERSONAS } from "@/components/ward-management/shell/ward-desk-personas";
import { deskActions, type DeskRole } from "@/components/ward-management/settings/workstation-desks";
import { CHROME_ROLE_LABELS, type WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import { ROLE_SCREENS, type WardScreenId } from "@/components/ward-management/ward-role-access";
import { CLINICAL_VALUES, formatClinicalFigure } from "@/components/ward-management/ward-clinical-values";

/** The Give button's own words, from the value it grants (D-122: help never types a threshold). */
const GIVE_FOR = `Give for ${formatClinicalFigure(CLINICAL_VALUES.accessGrantDefault.value, CLINICAL_VALUES.accessGrantDefault.unit)}`;

/** The tour's own idea of a desk: the chrome roles, plus the access admin, who has no clinical chrome. */
export type TourRole = WardChromeRole | "admin";
/**
 * The kind of screen the tour plays on. "tablet" is 746px to 1000px wide, where the side menu folds
 * away and the bar's Menu button opens it as a sheet: the desktop's words, with the rail's parts
 * swapped for that button (`tabletSteps`).
 */
export type TourDevice = "desk" | "tablet" | "phone";
/** "Go further" holds the optional steps offered after the first-run tour (`goFurtherSteps`). */
type TourChapter = "Your desk" | "Your daily work" | "Finding your way" | "What you can do" | "Go further";

/** The first element matching `sel` that is shown, holds `text` when given, then `up` parents up. */
export type TourTarget = { readonly sel: string; readonly text?: string; readonly up?: number };

export type TourStep = {
  readonly id: string;
  readonly chapter: TourChapter;
  readonly target?: TourTarget;
  readonly title: string;
  readonly body: string;
  readonly tryIt?: string;
  /** The last step, which lists what the desk can do. */
  readonly canDo?: true;
};

/** What the tour knows about the signed-in person and their screen. Every figure is optional. */
export type TourFacts = {
  /** A signed-in desk is greeted by its role, never as the demo's drawn person (REG-208). */
  readonly signedIn?: boolean;
  /** Where the desk stands, as a phrase: "Dabakarn at Royal Perth Hospital", "the Midland team". */
  readonly place?: string;
  /** The ward, ED or team name on its own, for titles. */
  readonly placeName?: string;
  readonly readyBeds?: number;
  readonly openMovements?: number;
  readonly referralsWaiting?: number;
  readonly waitingInEd?: number;
  /** Open ED movements across the network: the figure Statistics releases, not people physically waiting. */
  readonly openEdJourneys?: number;
  /** The ED with the longest wait, as the coordinator's ED tiles order them. */
  readonly topEd?: { readonly name: string; readonly waiting: number; readonly longest: string };
  readonly ward?: {
    readonly beds: number;
    readonly occupied: number;
    readonly ready: number;
    readonly confirmedAt?: string;
  };
  readonly ed?: { readonly waiting: number; readonly longest?: string; readonly targetHours: number };
  readonly activeJobs?: number;
};

export const TOUR_ROLE_LABELS: Record<TourRole, string> = { ...CHROME_ROLE_LABELS, admin: "Access admin" };

/** How the card greets them: the rail's person, or the role when signed in or with no drawn person. */
export function tourGreeting(role: TourRole, signedIn = false): string {
  return signedIn || role === "admin" ? TOUR_ROLE_LABELS[role] : DESK_PERSONAS[role].greeting;
}

const PERSONA: TourTarget = { sel: '[data-testid="ward-rail-persona-trigger"]' };
const ROLE_MENU: TourTarget = { sel: '[data-testid="ward-rail-role-menu"]' };
const RAIL_HELP: TourTarget = { sel: '[data-testid="ward-bar-help-trigger"]' };
const PRIMARY: TourTarget = { sel: '[data-testid="ward-bar-primary-action"]' };
/** The screen's hero card, the first labelled section in the page's main region. */
const HERO_SEL = "#main-content section[aria-labelledby]";
const HERO: TourTarget = { sel: HERO_SEL };
const DOCK: TourTarget = { sel: '[data-testid="ward-phone-dock"]' };
/** The team's contact card, or the empty team's card, which says when no contact detail is recorded. */
const TEAM_CONTACT: TourTarget = {
  sel: '[data-testid="ward-community-contact"], #main-content:not(:has([data-testid="ward-community-contact"])) [data-testid="ward-community-empty"]',
};
const PLUS: TourTarget = { sel: '[data-testid="ward-phone-create"]' };
const PHONE_MENU: TourTarget = { sel: '[data-testid="ward-bar-phone-menu"], [data-testid="ward-phone-dock-menu"]' };
const ED_PRESSURE: TourTarget = { sel: '[data-testid="ward-home-ed-pressure"]' };
// Josh's notes 4 (9 Nov 2026): Placement opens only once someone is chosen, so its step points at
// the Needs you list it opens from.
const PLACEMENT: TourTarget = { sel: '[data-testid="home-my-list"]' };
/** Home's next step: one line on what needs the coordinator first, with a button that shows just those. */
const HERO_NEXT: TourTarget = { sel: "#main-content [data-wf-hero-next]" };
/** Home's list row: Needs you, Flow and, on a phone, Later today. */
const HOME_LISTS: TourTarget = { sel: '[data-testid="home-lists"]' };
const UNIT_CARD: TourTarget = { sel: '[data-testid^="ward-unit-card-"]' };
const CONFIRM: TourTarget = { sel: '[data-testid^="ward-unit-card-"] button', text: "Confirm numbers" };
const ED_CARD: TourTarget = { sel: '[data-testid^="ward-ed-card-"]' };
const ED_ROW: TourTarget = { sel: '[data-testid^="ward-ed-patient-"]' };
const STATS_NAV: TourTarget = { sel: '[data-testid="ward-statistics-nav"], [data-testid="ward-statistics-index"]' };
const TRENDS: TourTarget = { sel: '[data-testid="ward-statistics-session-trends"]' };
const MISMATCH: TourTarget = { sel: '[data-testid="capacity-mismatch"]' };

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

/** "about 3 minutes", from the number of steps: about 15 seconds a step on a desktop or tablet, 12 on a phone. */
export function tourMinutes(steps: number, device: TourDevice): string {
  const minutes = Math.max(1, Math.round((steps * (device === "phone" ? 12 : 15)) / 60));
  return minutes === 1 ? "about a minute" : `about ${minutes} minutes`;
}

function signedInAs(role: TourRole, facts: TourFacts, scope: string): string {
  const label = role === "ed" ? "ED clinician" : TOUR_ROLE_LABELS[role];
  const join = role === "ed" ? "at" : role === "ward" ? "of" : "for";
  if (facts.place) return `You are signed in as ${label} ${join} ${facts.place}.`;
  return scope ? `You are signed in as ${label} ${scope}.` : `You are signed in as ${label}.`;
}

function step(
  chapter: TourChapter,
  id: string,
  target: TourTarget | undefined,
  title: string,
  body: string,
  tryIt?: string,
): TourStep {
  return tryIt ? { id, chapter, target, title, body, tryIt } : { id, chapter, target, title, body };
}

function canDoStep(role: TourRole): TourStep {
  const screensOnly = role === "bed_manager" || role === "executive" || role === "admin";
  return {
    id: "can-do",
    chapter: "What you can do",
    title: screensOnly ? "What your desk can open" : "What your desk can do",
    body:
      role === "coordinator"
        ? "The bed coordinator can take every action in BedChart. Other desks will ask you for the ones they cannot take."
        : screensOnly
          ? "Taken from the access table for your role."
          : "These come from the same rules the app checks when you act. For the rest, the list says who to ask.",
    canDo: true,
  };
}

/**
 * The access admin's own job, giving and removing roles, is on Settings, not the review screen the
 * tour walks through, so these steps show as cards in the middle of the screen (HF-05).
 */
const ACCESS_STEPS: readonly TourStep[] = [
  step(
    "Your daily work",
    "give-role",
    { sel: '[data-testid="ward-access-grant"]' },
    "Give a role",
    "In Settings, the Staff access tab has Give a role. Choose the person, the role, the place and how many days. Every role has an end date, and nobody gives themselves a role.",
    "Open Settings, then Staff access.",
  ),
  step(
    "Your daily work",
    "requests",
    { sel: '[data-testid="ward-access-requests"]' },
    "Requests and removing a role",
    `Requests for access lists people asking for a role. ${GIVE_FOR} or Decline answers each one. Everyone with a role lists who has one, and Remove ends it straight away.`,
  ),
];

const HELP_BODY = "The ? button explains the screen you are on. Learn, checklists and this tour are there too.";

function deskSteps(role: TourRole, facts: TourFacts): TourStep[] {
  const f = facts;
  const place = f.placeName;
  switch (role) {
    case "coordinator": {
      const menuFigures = [
        f.readyBeds === undefined ? "" : `Capacity has ${count(f.readyBeds, "bed", "beds")} ready now`,
        f.openMovements === undefined ? "" : `Movements has ${f.openMovements} still open`,
        f.referralsWaiting === undefined
          ? ""
          : `${count(f.referralsWaiting, "referral is", "referrals are")} waiting for a decision`,
      ].filter(Boolean);
      return [
        step(
          "Your desk",
          "welcome",
          PERSONA,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "for the whole network")} This tour shows where your work lives. You can leave at any step and pick it up again from Help.`,
        ),
        step(
          "Your desk",
          "shift",
          { sel: '[data-testid="ward-rail"] a[aria-label^="Handover"]', up: 1 },
          "Your shift",
          "Your shift and its hours show here. Handover counts down to the end of the shift and opens the sheet you pass on.",
          "Open Handover to see what goes to the next shift.",
        ),
        step(
          "Your desk",
          "menu",
          ROLE_MENU,
          "Your screens",
          `Home is where you start.${menuFigures.length ? ` ${joinAnd(menuFigures)}.` : ""} The numbers update as the network changes.`,
        ),
        step(
          "Your daily work",
          "pressure",
          HERO,
          "Your network now",
          "The title counts open movements and beds ready. In use, the share of beds in use, carries an amber dot once it passes the line, and opens Capacity. The line under it says what needs you first, and its button shows just those. The chips count the rest, such as referrals to decide, waits past target, Tier 1 patients and bed counts to check.",
        ),
        step(
          "Your daily work",
          "eds",
          ED_PRESSURE,
          "Every ED at a glance",
          `One tile per emergency department, with how many are waiting, the longest wait and whether a deadline is close.${
            f.topEd
              ? ` ${f.topEd.name} has ${f.topEd.waiting} waiting and the longest has been there ${f.topEd.longest}.`
              : ""
          }`,
        ),
        step(
          "Your daily work",
          "shortlist",
          PLACEMENT,
          "Placing a patient",
          "Choose a patient, alert or referral in Needs you and Placement opens for that person, with the checks for a bed. Nothing is chosen for you. Offer a bed once the checks you need are met.",
        ),
        step(
          "Your daily work",
          "new-referral",
          PRIMARY,
          "Start a triage or referral",
          "New, at the top, opens from any screen. Choose Triage to start a triage and risk form, or Referral to open the referral form.",
        ),
        step(
          "Finding your way",
          "search",
          { sel: '[data-testid="ward-global-search"]' },
          "Find anyone or anything",
          "Press / from anywhere to search patients by name or UMRN, and wards, EDs and pages by name.",
          "Press / and type the name of a ward.",
        ),
        step(
          "Finding your way",
          "tasks",
          { sel: '[data-testid="ward-bar-tasks-trigger"]' },
          "Alerts and tasks",
          "The bell holds the alerts and tasks addressed to your desk. Act-now items come first.",
          "Open the bell, then press Escape to close it.",
        ),
        step(
          "Finding your way",
          "tools",
          { sel: '[data-testid="ward-bar-tools-trigger"]' },
          "Tools",
          "Find a bed, the catchment lookup, on-call, form times and the bed summary for the executive on-call email.",
        ),
        step("Finding your way", "help", RAIL_HELP, "Help is always here", HELP_BODY),
      ];
    }
    case "ward": {
      const ward = f.ward;
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "")} You see your own ward's patients and the referrals sent to it.`,
        ),
        step(
          "Your desk",
          "you",
          PERSONA,
          "You and your shift",
          "Your name and role show here. Handover, at the top of the menu, counts down to the end of the shift.",
        ),
        step(
          "Your desk",
          "hero",
          UNIT_CARD,
          place ? `${place} right now` : "Your ward right now",
          ward
            ? `${count(ward.ready, "bed", "beds")} ready now and ${ward.occupied} of ${ward.beds} occupied. The card also shows what is due now and what will be ready later today.`
            : "Beds ready now, beds occupied, what is due now and what will be ready later today.",
        ),
        step(
          "Your desk",
          "checking",
          // D-276: in one column the checks card starts folded, so its title stands in for the line.
          { sel: '[data-testid="ward-checks-foot"], [data-testid="ward-desk-checks"]:not([open]) > summary' },
          "What may be out of date",
          "Checking lists what the figures cannot vouch for, such as discharges held up, people past their expected date or a roster not recorded.",
        ),
        step(
          "Your daily work",
          "confirm",
          CONFIRM,
          "Confirm your numbers",
          `Confirm numbers tells the network your bed count is current.${
            ward?.confirmedAt ? ` It was last confirmed at ${ward.confirmedAt}.` : ""
          } Confirm again after any bed change so the coordinator is not working from an old figure.`,
        ),
        step(
          "Your daily work",
          "beds",
          { sel: "#bed-capacity" },
          "Every bed",
          "One tile per bed with who is in it, the length of stay and any flag. Filter to Needs a look, Ready or No discharge due.",
          "Select a bed to record a discharge, move the date or record a held-up reason.",
        ),
        step(
          "Your daily work",
          "answer",
          // Wave 4 (D-191): the referrals wait in Coming and going, always on screen.
          { sel: "#ward-awaiting-answer" },
          "Referrals to answer",
          `Referrals sent to ${place ?? "your ward"} wait here for your answer. Accept, or decline with a reason, and the sender sees your answer straight away.`,
        ),
        step(
          "Your daily work",
          "decisions",
          { sel: "#tabBtn-return" },
          "Decisions due",
          "Decisions gathers the ward's calls for today: who is ready to leave, leave requests and patients coming in.",
          "Open Decisions, then go back to Ward home.",
        ),
        step(
          "Your daily work",
          "raise",
          // D-159: off the phone the ward top has no New referral chip; the bed's own More menu raises it.
          undefined,
          "Refer a patient on",
          `Open the patient's bed and choose More, then Raise ward referral, to send a patient from ${place ?? "your ward"} to a medical ward or a community team.`,
        ),
        step(
          "Finding your way",
          "brief",
          { sel: "[data-ward-brief-menu]" },
          "Shift brief",
          "Shift brief, under More, sums up the ward for the start of a shift. Ward handover, also under More, is the sheet you pass to the next nurse in charge.",
        ),
        step(
          "Finding your way",
          "pin",
          { sel: '[data-testid="ward-my-wards-pin"]' },
          "Keep your wards close",
          "Pin this ward to keep it under My wards. If you cover another ward, pin that one too.",
        ),
      ];
    }
    case "ed": {
      const ed = f.ed;
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "")} You see the people on your board and the referrals you have sent.`,
        ),
        step(
          "Your desk",
          "you",
          PERSONA,
          "You and your shift",
          "Your name and role show here, with the shift and Handover above.",
        ),
        step(
          "Your desk",
          "card",
          ED_CARD,
          "Your board at a glance",
          ed
            ? `${count(ed.waiting, "person is", "people are")} waiting in your ED.${
                ed.longest ? ` The longest wait is ${ed.longest} against a ${ed.targetHours} h access target.` : ""
              } The card also counts everyone on the board, who has no bed yet and who is on a form.`
            : "Who is waiting, who has no bed yet, who is on a form and the longest wait against the access target.",
        ),
        step(
          "Your daily work",
          "row",
          ED_ROW,
          "One row per person",
          "Tier, time in ED, bay, form, destination and the next step. T1 is most urgent. A red triangle marks a wait past its step target.",
          "Select a person's name to open their record.",
        ),
        step(
          "Your daily work",
          "form",
          // The Form column's chip on a desktop, which names the recorded form and opens the list to
          // change it; a tablet's rows have no Form column, so there it is the form line under the name.
          {
            sel: '[data-testid^="ward-ed-form-pick-"], [data-testid^="ward-ed-form-line-"]',
          },
          "The legal form",
          "The Form column shows the form recorded for each person. Choose it to change the form. In the row's menu, Mark Form 1A received and Record end time from the form let the receiving ward and transport see it.",
        ),
        step(
          "Your daily work",
          "next",
          { sel: '[data-testid^="ward-ed-next-"]' },
          "The next step",
          "Next names the one thing to do now, such as Record exam. The menu beside it has everything else for this person.",
        ),
        step(
          "Your daily work",
          "raise",
          PRIMARY,
          "New triage or referral",
          "New, at the top, starts a triage and risk form, or a referral for someone on your board to a ward or a community team.",
        ),
        step(
          "Finding your way",
          "find-bed",
          { sel: '[data-testid="ward-rail-bed-finder"]' },
          "Find a bed",
          "Lists the wards that meet the checks you choose, with their ready beds, A to Z by name. It is a quick filter, not a suggestion. The referral still runs its own bed checks.",
          "Open Find a bed and choose one check.",
        ),
      ];
    }
    case "community":
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "")} You see the people referred to your team and the referrals you send.`,
        ),
        step(
          "Your desk",
          "you",
          PERSONA,
          "You and your shift",
          "Your name and role show here, with the shift and Handover above.",
        ),
        step(
          "Your desk",
          "hero",
          HERO,
          "Your caseload",
          "How many people are on your team's caseload and how many are in hospital. The chips count Act now, referrals to answer and people leaving hospital in the next 7 days, and each opens its list. The tabs below split the page into Team home, Caseload, In hospital, Referrals and Clinicians.",
          "Open the In hospital tab, then go back to Team home.",
        ),
        step(
          "Your daily work",
          "actions",
          { sel: '[role="toolbar"][aria-label="Team actions"] button', text: "Record contact", up: 1 },
          "Team actions",
          "Record contact sits beside the tabs. More holds the CTO register, Print catchment counts and the samples. Refer from team is in the header.",
        ),
        step(
          "Your daily work",
          "admitted",
          { sel: '[aria-label="Team sections"] [role="tab"]', text: "In hospital" },
          "People in a bed",
          "In hospital lists everyone your team referred who is in a bed or has one pulled, with the unit, legal status and days in.",
        ),
        step(
          "Your daily work",
          "transport",
          { sel: '[data-testid^="ward-community-open-dossier-"]' },
          "Open a person's record",
          "Select a person's row to open their record. When a move needs transport, Record transport booking appears beside it.",
        ),
        step(
          "Finding your way",
          "contact",
          TEAM_CONTACT,
          "How other desks reach you",
          "Your team's phone, hours and address as other desks see them, when they are recorded. These are invented for the demo.",
        ),
        step(
          "Finding your way",
          "raise",
          PRIMARY,
          "New triage or referral",
          "New, at the top, starts a triage and risk form, or a referral to a ward, from any screen.",
        ),
        step(
          "Finding your way",
          "menu",
          ROLE_MENU,
          "Your menu",
          "My team and Referrals. More has the other screens your desk can open.",
        ),
      ];
    case "officer":
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "")} You see the transport jobs assigned to you.`,
        ),
        step(
          "Your desk",
          "you",
          PERSONA,
          "You and your shift",
          "Your name and role show here, with the shift and Handover above.",
        ),
        step(
          "Your desk",
          "summary",
          HERO,
          "Your jobs at a glance",
          `${f.activeJobs === undefined ? "" : `${count(f.activeJobs, "job is", "jobs are")} still on the road. `}The chips count jobs to accept, crews to send, crews on the way to collect, patients collected, jobs past the ward's ETA and jobs that still need forms.`,
        ),
        step(
          "Your daily work",
          "jobs",
          { sel: '[data-testid="ward-officer-joblist"]' },
          "Each job",
          "Patient, route from and to, stage and forms. Sort by next action or by longest wait, or search by name, UMRN, ED, ward or CAD number.",
          "Select a job to see its pickup, destination and booking.",
        ),
        step(
          "Your daily work",
          "next",
          { sel: '[data-testid^="ward-officer-next-"]' },
          "Record the next step",
          "Next is the one step to record now, such as On the way to collect or Check in. It is recorded with the time.",
        ),
        step(
          "Your daily work",
          "stepper",
          { sel: '[data-testid^="ward-officer-stepper-"]' },
          "How far the job has come",
          "The dots fill as the job moves from accepted to collected. The stage name sits beside them.",
        ),
        step(
          "Your daily work",
          "booking",
          { sel: '[data-testid="ward-officer-hero-log-booking"]' },
          "Record a booking",
          "When a job still needs transport booked, Record booking shows here and opens the booking for the first of them. With none waiting, there is no button and nothing to do.",
        ),
        step(
          "Your daily work",
          "history",
          { sel: "#ward-officer-jobs-tab-history" },
          "Today's closed jobs",
          "History, beside Jobs, lists this session's Refused and Cancelled jobs. A job leaves this desk once it arrives.",
          "Open History, then go back to Jobs.",
        ),
        step(
          "Finding your way",
          "copy",
          { sel: '[data-testid="ward-officer-copy-handover"]' },
          "Hand over your jobs",
          "Copy for handover copies a plain text summary of the open jobs, ready to paste for the next shift.",
        ),
        step(
          "Finding your way",
          "alerts",
          { sel: '[data-testid="ward-rail-role-menu"] a[href$="/alerts"]' },
          "Alerts",
          "Alerts, in your menu, lists what is addressed to you about your jobs.",
        ),
      ];
    case "bed_manager":
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "")} You see your site's wards, movements and waits.`,
        ),
        step(
          "Your desk",
          "menu",
          ROLE_MENU,
          "Your menu",
          `Capacity, Wards, Movements${f.openMovements === undefined ? "" : ` with ${f.openMovements} still open`}, Waiting${
            f.waitingInEd === undefined ? "" : ` with ${f.waitingInEd} waiting in ED`
          } and Referrals.`,
        ),
        step(
          "Your daily work",
          "hero",
          HERO,
          "Beds ready",
          "How many beds are ready and how full your site is, with locked beds counted within the total. The chips split ready beds into locked and open, then count beds pulled, beds freeing today, the oldest bed count, people waiting in your ED and beds ready at other sites. A figure you can select opens the list behind it.",
        ),
        step(
          "Your daily work",
          "mismatch",
          MISMATCH,
          "By bed type",
          "For each kind of bed: how many are spare, how many people are waiting and how many beds fit them.",
        ),
        step(
          "Your daily work",
          "meeting",
          { sel: '[data-testid="capacity-bed-meeting"]' },
          "The bed meeting",
          "Bed meeting sheet opens the sheet in one tap. Open on TV is in the sheet's footer, for the meeting room screen. Meeting agenda beside it, where shown, opens the running meeting.",
        ),
        step(
          "Your daily work",
          "held-up",
          { sel: '[data-testid="capacity-held-up-card"]' },
          "Held up",
          "Discharges due by tomorrow that are held up, each with its ward, what is holding it and when it was due.",
          "Choose a row to open that person's record.",
        ),
        step(
          "Finding your way",
          "map",
          { sel: "#capacity-bed-map" },
          "Bed map",
          "Every ward as a line of squares: ready, being made ready, discharge today, in use and closed. Held up shows in words under the squares.",
          "Choose a ward to open its panel.",
        ),
        step("Finding your way", "help", RAIL_HELP, "Help is always here", HELP_BODY),
      ];
    case "executive":
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "for the whole state")} You see figures as counts, never patient names.`,
        ),
        step(
          "Your desk",
          "menu",
          ROLE_MENU,
          "Your menu",
          "Statistics is your home. Capacity sits below it. Both show counts, never patient names.",
        ),
        step(
          "Your desk",
          "service",
          { sel: '[data-testid="ward-bar-service-trigger"]' },
          "Service in view",
          "Choose the whole state or one health service. It changes what the screens show, not your access.",
        ),
        step(
          "Your daily work",
          "hero",
          HERO,
          "The network today",
          `${networkToday(f)}The card also shows how full the network is and how many beds are being made ready.`,
        ),
        step(
          "Your daily work",
          "tabs",
          STATS_NAV,
          "Views",
          "Network and Weekly each answer one question about the system. The scope picker and the Browse card reach services, wards, EDs and teams. Each figure has a note on what it counts and what it leaves out.",
          "Choose Weekly, then go back to Network.",
        ),
        step(
          "Finding your way",
          "export",
          {
            sel: '[data-testid="ward-statistics-share"], [data-testid="ward-statistics-export"], [data-testid="ward-statistics-tools-menu"]',
          },
          "Take the figures with you",
          "Export, in the Share menu, saves the figures at the top of the page as a spreadsheet, for a report or briefing.",
        ),
        step(
          "Finding your way",
          "trends",
          TRENDS,
          "This session",
          "Hourly counts of referrals, decisions, arrivals and departures recorded since the demo started.",
        ),
      ];
    case "admin":
      return [
        step(
          "Your desk",
          "welcome",
          undefined,
          `Welcome, ${tourGreeting(role, facts.signedIn)}`,
          `${signedInAs(role, f, "for the whole state")} You give staff access to the right desk and place. Governance also shows overrides, refused actions and who opened which record.`,
        ),
        step(
          "Your daily work",
          "review",
          HERO,
          "What is waiting for review",
          "How many events wait for review. When there are some, the chips count overrides, steps not saved, record access, repeat break glass and follow-ups, and the ring counts how many are reviewed.",
        ),
        step(
          "Your daily work",
          "record-review",
          { sel: '[aria-label="Governance views"]' },
          "Review and Audit trail",
          "Choose an event under Review to read it. Only the bed coordinator records a review. Audit trail, beside Review, lists what this session captured.",
          "Open Audit trail, then go back to Review.",
        ),
        ...ACCESS_STEPS,
      ];
  }
}

function networkToday(f: TourFacts): string {
  const parts = [
    f.readyBeds === undefined ? "" : `${count(f.readyBeds, "bed", "beds")} ready now`,
    f.openEdJourneys === undefined ? "" : count(f.openEdJourneys, "open ED movement", "open ED movements"),
  ].filter(Boolean);
  return parts.length ? `${capitalise(joinAnd(parts))}. ` : "";
}

const PHONE_HELP = step("Finding your way", "help", RAIL_HELP, "Help is always here", HELP_BODY);

function phoneCreate(things: string): TourStep {
  return step("Your daily work", "create", PLUS, "Start something new", `The plus button opens New: ${things}.`);
}

function phoneDock(body: string): TourStep {
  return step("Finding your way", "dock", DOCK, "The tab bar", body);
}

function phoneSteps(role: TourRole, facts: TourFacts): TourStep[] {
  const f = facts;
  const place = f.placeName;
  const welcome = (extra: string, scope = "") =>
    step(
      "Your desk",
      "welcome",
      role === "coordinator" ? HERO : undefined,
      `Welcome, ${tourGreeting(role, facts.signedIn)}`,
      `${signedInAs(role, f, scope)} ${extra}`,
    );
  switch (role) {
    case "coordinator":
      return [
        welcome(
          "This short tour shows where things live on the phone. Skip at any step and pick it up again from Help.",
          "for the whole network",
        ),
        step(
          "Your desk",
          "chips",
          HERO_NEXT,
          "What needs you first",
          "This line says what needs you first, such as how many need a person now. Its button shows just those in the list below. Checking, under it, names any bed count that needs updating or ward that has not reported.",
        ),
        step(
          "Your daily work",
          "eds",
          ED_PRESSURE,
          "Every ED in one row",
          `One chip per emergency department with how many are waiting and the longest wait.${
            f.topEd ? ` ${f.topEd.name} has ${f.topEd.waiting} waiting, the longest for ${f.topEd.longest}.` : ""
          }`,
          "Swipe the row to see the other EDs.",
        ),
        step(
          "Your daily work",
          "queue",
          HOME_LISTS,
          "Your lists",
          `Needs you holds Act now, then referrals to decide and what you are waiting on others for.${
            f.referralsWaiting === undefined
              ? ""
              : ` ${count(f.referralsWaiting, "referral is", "referrals are")} waiting for a decision.`
          } Flow lists every open movement, and Later today what is planned for the rest of the shift.`,
        ),
        phoneCreate("New referral, New triage, Go to Waiting, Update a bed and Add patient"),
        phoneDock(
          `Home, Waiting, Alerts and Menu. Referrals${f.referralsWaiting === undefined ? "" : `, with ${f.referralsWaiting} awaiting a decision,`} is in the menu.`,
        ),
        step(
          "Finding your way",
          "search",
          { sel: '[data-testid="ward-global-search"]' },
          "Find anyone or anything",
          "Search finds a patient by name or UMRN, or a ward, ED or page by name.",
        ),
        step(
          "Finding your way",
          "menu",
          PHONE_MENU,
          "The menu",
          "Every other screen for your desk: Capacity, Movements, Handover, Waiting, Places and the rest, with Go to a desk and Tools.",
        ),
        PHONE_HELP,
      ];
    case "ward": {
      const ward = f.ward;
      return [
        welcome("You see your own ward's patients and the referrals sent to it."),
        step(
          "Your desk",
          "hero",
          UNIT_CARD,
          place ? `${place} right now` : "Your ward right now",
          ward
            ? `${count(ward.ready, "bed is", "beds are")} ready now. The card also counts tasks due now and beds ready later in the shift, with Confirm numbers under them.`
            : "Beds ready now, tasks due now and beds ready later in the shift, with Confirm numbers under them.",
        ),
        step(
          "Your daily work",
          "confirm",
          CONFIRM,
          "Confirm your numbers",
          "Tells the network your bed count is current. Confirm again after any bed change so the coordinator is not working from an old figure.",
        ),
        step(
          "Your daily work",
          "tabs",
          { sel: "#mainTabList" },
          "Three views",
          "Ward home is today's summary. Referrals holds the referrals sent to your ward, and Decisions the calls due today.",
          "Tap Decisions, then go back to Ward home.",
        ),
        step(
          "Your daily work",
          "answer",
          { sel: '[data-testid="ward-phone-all-clear"], #ward-awaiting-answer' },
          "Referrals to answer",
          `Referrals sent to ${place ?? "your ward"} wait here for your answer.`,
        ),
        phoneCreate("New referral, New triage, Go to Waiting, Update a bed and Add patient"),
        phoneDock(
          "My ward, Referrals, Alerts and Movements. Handover, the sheet you pass to the next nurse in charge, is in the menu.",
        ),
        step(
          "Finding your way",
          "pin",
          PHONE_MENU,
          "Keep your wards close",
          `In the menu, Pin this ward keeps ${place ?? "your ward"} under My wards. Pin any other ward you cover too.`,
        ),
        PHONE_HELP,
      ];
    }
    case "ed": {
      const ed = f.ed;
      return [
        welcome("You see the people on your board and the referrals you sent."),
        step(
          "Your desk",
          "card",
          ED_CARD,
          "Your board at a glance",
          ed
            ? `${count(ed.waiting, "person is", "people are")} waiting in your ED.${
                ed.longest ? ` The longest wait is ${ed.longest} against a ${ed.targetHours} h target.` : ""
              } The card also counts who has no bed yet and who is on a form.`
            : "Who is waiting, who has no bed yet, who is on a form and the longest wait against the target.",
        ),
        step(
          "Your daily work",
          "row",
          ED_ROW,
          "One row per person",
          "Tier, bay, time in ED and the next step.",
          "Tap a row to see that person's details.",
        ),
        phoneCreate("New referral, New triage, Go to Waiting and Add patient"),
        phoneDock("My ED, Referrals, Alerts and Find a bed."),
        step(
          "Finding your way",
          "find-bed",
          { sel: '[data-testid="ward-phone-dock-bed-finder"]' },
          "Find a bed",
          "Lists the wards that meet the checks you choose, with their ready beds, A to Z by name. It is a quick filter, not a suggestion. The referral still runs its own bed checks.",
        ),
        PHONE_HELP,
      ];
    }
    case "community":
      return [
        welcome("You see the people referred to your team and the referrals you send."),
        step(
          "Your desk",
          "hero",
          { sel: '[data-testid="ward-community-phone-hero"]' },
          "Your caseload",
          "The people on your team's caseload and the suburbs it covers. It also shows what the team has not recorded yet.",
        ),
        step(
          "Your daily work",
          "chips",
          { sel: '[aria-label="Team tools"]' },
          "Team actions",
          "How to reach, On duty, Refer from team, Record contact, the CTO register, Print catchment counts and more.",
          "Swipe the row to see the rest.",
        ),
        step(
          "Your daily work",
          "tabs",
          { sel: '[aria-label="Team lists"]' },
          "Who is where",
          "Sent, Waiting, In bed, Back and Caseload. Sent holds the referrals your team sent, Back counts the people expected back with the team, and Caseload can narrow to people on a community treatment order (CTO).",
          "Tap In bed to see who is in a bed now.",
        ),
        step(
          "Your daily work",
          "row",
          { sel: '[data-testid^="ward-community-phone-in-bed-"]' },
          "One row per person",
          "The ward, legal status and days in the bed, with how long the person was with your team before.",
        ),
        phoneCreate("New referral, New triage, Go to Waiting and Add patient"),
        phoneDock("My team, Referrals, Alerts and Movements."),
        PHONE_HELP,
      ];
    case "officer":
      return [
        welcome("You see the transport jobs assigned to you."),
        step(
          "Your desk",
          "hero",
          HERO,
          "Your jobs at a glance",
          `${f.activeJobs === undefined ? "" : `${count(f.activeJobs, "job is", "jobs are")} still on the road. `}The chips count jobs to accept, jobs past the ward's ETA and jobs that need forms. Copy for handover, under the job list, copies the list for the next shift.`,
        ),
        step(
          "Your daily work",
          "next",
          { sel: 'section[aria-label="Next action"]' },
          "The next action",
          "The job to act on now, with its route and the forms still to upload. The big button records the next step.",
        ),
        step(
          "Your daily work",
          "jobs",
          { sel: 'section[aria-label="Jobs"]' },
          "Each job",
          "Patient, route and stage. The dots fill as the job moves from accepted to collected.",
          "Tap a job to see its pickup, destination and booking.",
        ),
        phoneDock("My jobs, Alerts, On-call and Activity."),
        PHONE_HELP,
      ];
    case "bed_manager":
      return [
        welcome("You see your site's wards, movements and waits."),
        step(
          "Your desk",
          "hero",
          HERO,
          "Beds ready",
          "How many beds are ready and how many people need one, with locked beds, pulled beds and beds in use beside them.",
        ),
        step(
          "Your daily work",
          "tabs",
          { sel: '[aria-label="Capacity view"]' },
          "Overview, Wards and Planned",
          "Overview is the summary. Wards lists every ward and Planned holds booked admissions.",
          "Tap Wards, then go back to Overview.",
        ),
        step(
          "Your daily work",
          "mismatch",
          MISMATCH,
          "By bed type",
          "For each kind of bed, how many people are waiting and how many beds fit them.",
        ),
        phoneDock("Capacity, Wards, Alerts and Waiting. Handover is in the menu."),
        PHONE_HELP,
      ];
    case "executive":
      return [
        welcome("You see figures as counts, never patient names.", "for the whole state"),
        step(
          "Your daily work",
          "hero",
          HERO,
          "The network now",
          `${networkToday(f)}The card also shows how full the network is and how many beds are being made ready.`,
        ),
        step(
          "Your daily work",
          "tabs",
          STATS_NAV,
          "Views",
          "Network and Weekly each answer one question about the system. The scope picker and the Browse card reach the rest.",
          "Swipe the row to see them both.",
        ),
        step(
          "Your daily work",
          "trends",
          TRENDS,
          "This session",
          "Hourly counts of referrals, decisions, arrivals and departures recorded since the demo started.",
        ),
        phoneDock("Statistics, Capacity and Activity."),
        PHONE_HELP,
      ];
    case "admin":
      return [
        welcome(
          "You give staff access to the right desk and place. Governance also shows overrides, refused actions and who opened which record.",
          "for the whole state",
        ),
        step(
          "Your daily work",
          "review",
          HERO,
          "What is waiting",
          "Overrides, refused actions and record access checks. Open newest opens the newest item when there is one.",
        ),
        ...ACCESS_STEPS,
        phoneDock("Governance and Activity."),
        PHONE_HELP,
      ];
  }
}

/**
 * A tablet (746px to 1000px) shows the desktop's screens, but folds the side menu away: the bar's
 * Menu button, at the left of the header, opens the same menu as a sheet (`ward-rail.module.css`).
 * So a step that lights a part of the side menu lights Menu instead, and keeps its words, which say
 * what is in the menu. The steps below also say where the menu is, or swap a key press for a tap.
 */
const IN_SIDE_MENU = /ward-rail|ward-my-wards-pin/u;
const TABLET_MENU = "Menu, at the left of the header, opens the side menu";
const TABLET_SEARCH_BODY = "The magnifier finds a patient by name or UMRN, or a ward, ED or page by name.";
const TABLET_WORDS: Readonly<
  Record<string, { readonly title?: string; readonly body: string; readonly tryIt?: string }>
> = {
  shift: {
    body: `${TABLET_MENU}. Handover there opens the sheet you pass to the next shift.`,
    tryIt: "Open Menu, then Handover.",
  },
  you: { title: "Your side menu", body: `${TABLET_MENU}: your screens, and your name and role at its foot.` },
  search: { body: TABLET_SEARCH_BODY, tryIt: "Tap the magnifier and type the name of a ward." },
  "more-search": { body: `${TABLET_SEARCH_BODY} Type a question and Help's answers show too.` },
};

/** One desktop step as a tablet shows it (see `TABLET_WORDS`). */
export function forTablet(step: TourStep): TourStep {
  const { target, ...rest } = step;
  const inMenu = target !== undefined && IN_SIDE_MENU.test(target.sel);
  // A welcome that lit the person in the side menu opens in the middle instead.
  const lit = inMenu ? (step.id === "welcome" ? undefined : PHONE_MENU) : target;
  return { ...rest, ...TABLET_WORDS[step.id], ...(lit ? { target: lit } : {}) };
}

/** One desk's tour on one kind of screen, ending with what the desk can do. */
export function tourSteps(role: TourRole, device: TourDevice, facts: TourFacts): readonly TourStep[] {
  const home =
    device === "phone"
      ? phoneSteps(role, facts)
      : device === "tablet"
        ? deskSteps(role, facts).map(forTablet)
        : deskSteps(role, facts);
  const steps = [...home, canDoStep(role)];
  // The welcome says how long the tour takes, which depends on how many steps it has. The phone's
  // welcome stays short.
  const [first, ...rest] = steps;
  const length = ` This takes ${tourMinutes(steps.length, device)}.`;
  return first && first.id === "welcome" && device !== "phone"
    ? [{ ...first, body: `${first.body}${length}` }, ...rest]
    : steps;
}

export type TourCanDo = {
  readonly canTitle: string;
  readonly can: readonly string[];
  readonly ask: readonly { readonly label: string; readonly by: string }[];
};

/** Screen groups for the desks the access table limits to screens rather than actions. */
const SCREEN_GROUPS: readonly {
  label: string;
  screens: readonly WardScreenId[];
  /** The name for a desk that opens only one of the group's screens, such as the executive's Capacity. */
  alone?: Partial<Record<WardScreenId, string>>;
}[] = [
  {
    label: "Capacity, Wards and ward boards",
    screens: ["capacity", "wards", "ward", "board"],
    alone: { capacity: "Capacity" },
  },
  { label: "Movements and Waiting", screens: ["movements", "delays"] },
  { label: "Discharges and the bed meeting", screens: ["discharges", "bed-meeting"] },
  { label: "Seclusion and restraint", screens: ["seclusion"] },
  { label: "Handover and Search", screens: ["handover", "search"] },
  { label: "Statistics", screens: ["statistics"] },
  { label: "Governance: overrides, refused actions and record access", screens: ["governance"] },
  { label: "Alerts", screens: ["alerts"] },
  { label: "On-call", screens: ["on-call"] },
  { label: "Settings for your own account", screens: ["settings"] },
];

const SCREEN_ASKS: Partial<Record<TourRole, TourCanDo["ask"]>> = {
  bed_manager: [
    { label: "Referral decisions", by: "Nurse in charge or Bed coordinator" },
    { label: "Anything at another site", by: "Bed coordinator" },
  ],
  executive: [
    { label: "Any patient record or action", by: "the desk that holds the patient" },
    { label: "Network decisions", by: "Bed coordinator" },
  ],
  admin: [{ label: "Any patient record or action", by: "the desk that holds the patient" }],
};

/**
 * What the desk can do, and who to ask for the rest. A desk that acts reads `deskActions`, the same
 * `EVENT_ROLE` table the reducer enforces. The bed manager, executive and access admin take no
 * actions there, so theirs lists the screens `ROLE_SCREENS` opens for them.
 */
export function tourCanDo(role: TourRole): TourCanDo {
  if (role === "bed_manager" || role === "executive" || role === "admin") {
    const table = ROLE_SCREENS[role];
    const can = SCREEN_GROUPS.flatMap(({ label: groupLabel, screens, alone }) => {
      const granted = screens.filter((screen) => table[screen] !== undefined);
      const grants = granted.map((screen) => table[screen]);
      if (grants.length === 0) return [];
      const label = (granted.length === 1 ? alone?.[granted[0]] : undefined) ?? groupLabel;
      if (grants.includes("counts")) return [`${label}, as counts with no patient names`];
      if (role === "bed_manager" && grants.every((grant) => grant === "own") && label !== SCREEN_GROUPS.at(-1)?.label) {
        return [`${label}, your site`];
      }
      if (grants.every((grant) => grant === "all") && role === "bed_manager") return [`${label}, all services`];
      return [label];
    });
    return { canTitle: "Screens you can open", can, ask: SCREEN_ASKS[role] ?? [] };
  }
  const actions = deskActions(role satisfies DeskRole);
  return { canTitle: "You can", can: actions.can, ask: actions.cannot };
}

function joinAnd(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
