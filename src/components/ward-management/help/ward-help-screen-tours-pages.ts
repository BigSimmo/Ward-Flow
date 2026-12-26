/**
 * SHOW ME AROUND, the page walk-rounds (5 Nov 2026), with the target helpers and walk-round shape
 * that `ward-help-screen-tours.ts` shares. Kept apart so neither file passes the line limit. Only
 * the walk-round list imports this file, so Help's content stays lazy.
 */
import type { WardScreenId } from "@/components/ward-management/ward-role-access";

import type { ShowMeStep } from "./ward-help-howto";
import type { TourTarget } from "./ward-tour-steps";

export const id = (testId: string): TourTarget => ({ sel: `[data-testid="${testId}"]` });
export const starts = (testId: string): TourTarget => ({ sel: `[data-testid^="${testId}"]` });

/** The screen's hero card, as the desk tour finds it. */
export const HERO: TourTarget = { sel: "#main-content section[aria-labelledby]" };

export type Around = {
  /** The rail entry id, which is also the screen's help id (`SCREEN_HELP`). */
  readonly screen: string;
  /** The screen's name as Help's "On this screen" card shows it. */
  readonly name: string;
  readonly keywords?: string;
  /**
   * A page the rail does not list (one ward, one ED board), matched by its address in Help. Its walk
   * round plays on the page already open, so it names no `go`, and its purpose is said here for the
   * printed guide.
   */
  readonly page?: {
    readonly purpose: string;
    /** The page's own address; its walk round is offered only there. */
    readonly path: RegExp;
    /** The screen a desk must open to see the page, so another desk is never offered it. */
    readonly needs: WardScreenId;
  };
  readonly steps: readonly ShowMeStep[];
};

/** A labelled region or control, found by its accessible name. */
export const named = (label: string, element = "*"): TourTarget => ({
  sel: `#main-content ${element}[aria-label="${label}"]`,
});

/** A labelled part anywhere on the page, for a hero drawn above the main content (Ward answer). */
const labelled = (label: string, element = "*"): TourTarget => ({ sel: `${element}[aria-label="${label}"]` });

/** A part inside a test-id region, such as one control in a card. */
const inside = (testId: string, inner: string, text?: string): TourTarget => ({
  sel: `[data-testid="${testId}"] ${inner}`,
  ...(text === undefined ? {} : { text }),
});

/** A card found by the heading id it is labelled by (the Weekly report's cards). */
const card = (headingId: string): TourTarget => ({ sel: `#main-content [aria-labelledby="${headingId}"]` });

/** A button or link holding these words, inside the main content. */
const press = (words: string, element = "button"): TourTarget => ({ sel: `#main-content ${element}`, text: words });

/** The Statistics pages' shared top: the figures and the views. */
const STATISTICS_FIGURES: TourTarget = named("Figures", '[role="group"]');
const statisticsViews: ShowMeStep = {
  target: id("ward-statistics-nav"),
  title: "Statistics views",
  body: "Network and Weekly. To look at one place instead, use the scope picker beside Share, or the Browse card on Network.",
};

/**
 * Walk-rounds for detail and stand-alone pages (5 Nov 2026), extended to a full walk of each page
 * (Josh, 15 Nov 2026: "a full walkthrough of all the useful and important and relevant features").
 * Each plays only on its own page, the same as one ward and one ED board, and names the screen a
 * desk must open to see it. Where a part differs by device, the desktop control is named first and
 * the phone's after, or the step is marked for one device.
 */
export const MORE_PAGES: readonly Around[] = [
  {
    screen: "patient",
    name: "this patient record",
    keywords: "patient record movement person now history details documents status card",
    page: {
      purpose: "One patient's record: where they are now, their movement and the next step.",
      path: /^\/bedchart\/(?:people\/(?!new$)[^/]+|movements\/[^/]+)$/u,
      needs: "patient",
    },
    steps: [
      {
        target: [id("ward-person-identity"), named("Patient summary", "section")],
        title: "Who and where",
        body: "Name, record number and where they are now, such as In ED or Inpatient.",
      },
      {
        target: id("ward-patient-glance"),
        title: "At a glance",
        body: "Legal status, observation level, risk and alerts, as recorded. Legal opens their forms.",
      },
      {
        target: [named("Patient actions", "ul"), id("ward-patient-pin")],
        title: "Copy and Pin",
        body: "Copy for handover copies a short summary. Pin keeps the record on Home.",
      },
      {
        target: id("ward-patient-care-journey"),
        title: "Where they are up to",
        body: "Each step from the ED to the community, with the current one marked and the dates recorded.",
      },
      {
        target: { sel: '[role="tablist"][aria-label="The record"]' },
        title: "The record",
        body: "Now, History, Details and Documents (Docs on a phone). History lists each change as it was saved.",
      },
      {
        target: id("ward-patient-status-card"),
        title: "The status card",
        body: "Where they stand now. In an ED: the bed, fit to travel and transport, each with who does it. On a ward: their day of stay.",
      },
      {
        target: [id("ward-patient-destination-row"), id("ward-patient-change-card"), id("ward-patient-status-card")],
        title: "Destination or a change",
        body: "In an ED, Destination asks wards, pulls the bed or corrects it. On a ward, Record a change starts leave, Away at an ED, a discharge date or absence.",
      },
      {
        target: [id("ward-patient-legal-now"), id("ward-patient-glance-legal")],
        title: "Legal now",
        body: "The legal forms in force, as recorded. Forms or Documents lists every form.",
      },
      {
        target: [id("ward-patient-discharge-readiness"), id("ward-patient-care-journey-discharge")],
        title: "Discharge readiness",
        body: "On a ward: the discharge date, community team and next contact, as recorded. The Discharge step shows the same date.",
      },
      {
        acts: ["RECORD_TRIAGE_SIGNED"],
        target: id("patient-triage-card"),
        title: "Triage and risk",
        body: "The signed triage on record. Triage opens the triage form.",
      },
      {
        target: id("ward-carer-callback"),
        title: "Carer call back",
        body: "Records that a carer wants a call back and when, then Call made once it is done.",
      },
      {
        target: id("ward-patient-care-plan-card"),
        title: "Care and safety",
        body: "Add care plan, the tribunal hearing date, whether a carer was told and cultural support asked for.",
      },
      {
        target: id("ward-patient-who-to-call"),
        title: "Who to call",
        body: "The ED or ward caring for them now, with a number to copy. Numbers are synthetic.",
      },
    ],
  },
  {
    screen: "add-patient",
    name: "Add patient",
    keywords: "add patient new record register umrn duplicate",
    page: {
      purpose: "Adds a new invented patient record. Only the core details are needed.",
      path: /^\/bedchart\/people\/new$/u,
      needs: "patient-new",
    },
    steps: [
      {
        target: [id("ward-add-patient-phone-hero"), id("ward-add-patient-cancel")],
        title: "A draft until added",
        body: "Nothing is saved until you add the patient. Cancel goes back to patient search without adding anyone.",
      },
      {
        target: [id("ward-add-patient-form"), id("ward-add-patient-family-name")],
        title: "Core details",
        body: "Family name, given name, date of birth and UMRN. The count shows how many of the four are done.",
      },
      {
        target: id("ward-add-patient-sex"),
        title: "Sex",
        body: "Female, Male, Another term or Not recorded.",
      },
      {
        target: id("ward-add-patient-duplicate-check"),
        title: "Duplicate check",
        body: "Checks every record as you type a UMRN or a name of four letters or more, so one person does not get two records.",
      },
      {
        target: id("ward-add-patient-open-all"),
        title: "Open all",
        body: "Opens every optional section at once. Close all folds them again.",
      },
      {
        target: id("ward-add-patient-more-details"),
        title: "Optional details",
        body: "Gender, contact and address, next of kin and carer, Medicare, GP and community team, culture and language, and planning.",
      },
      {
        target: [id("ward-add-patient-unavailable"), id("ward-add-patient-reset")],
        title: "What is still needed",
        body: "Names the core details still blank. Reset clears every field, and Undo puts them back.",
      },
      {
        acts: ["ADD_PATIENT"],
        target: [id("ward-add-patient-register-and-refer"), id("ward-add-patient-register-and-triage")],
        title: "Add and start referral",
        body: "Adds the patient and goes straight to a new referral for them.",
      },
      {
        acts: ["ADD_PATIENT"],
        target: id("ward-add-patient-submit"),
        title: "Add patient",
        body: "Adds the patient and opens their new record.",
      },
      {
        device: "desk",
        target: named("Just added records", "aside"),
        title: "Just added",
        body: "Records added lately. It appears once a record has been added.",
      },
    ],
  },
  {
    screen: "board",
    name: "this bed board",
    keywords: "bed board beds place move discharge shift brief",
    page: {
      purpose: "Every bed on one ward, who is in it, who is coming in and who is going out today and tomorrow.",
      path: /^\/bedchart\/ward\/[^/]+$/u,
      needs: "board",
    },
    steps: [
      {
        target: [id("ward-board-band-stats"), HERO],
        title: "The ward now",
        body: "Ready, occupied and pulled now, as at the time shown. Press Pulled or expected to see who they are.",
      },
      {
        target: [id("ward-board-worth-a-look"), id("ward-board-band-stats")],
        title: "Worth a look",
        body: "Show on board narrows the beds to the people worth a look, such as long stays and people waiting to leave.",
      },
      {
        target: [named("Bed board actions", "ul"), id("ward-board-top-sheet-toggle")],
        title: "Shift brief and Change ward",
        body: "Shift brief opens this ward's brief, ready to print. Change ward opens another ward's board.",
      },
      {
        target: id("ward-board-triage"),
        title: "Also on this ward",
        body: "Discharges confirmed or held up, people away at an ED, on leave or here over three months, and closed beds. Press a count to see who.",
      },
      {
        target: id("ward-board-tabs"),
        title: "Ward home and Bed board",
        body: "Ward home is the ward's own page. Bed board is this one.",
      },
      {
        device: "phone",
        target: id("ward-board-squares"),
        title: "Beds as squares",
        body: "One square per bed, with how many are ready and any closed.",
      },
      {
        target: [named("Narrow Bed board", '[role="radiogroup"]'), named("Show", '[role="radiogroup"]')],
        title: "Narrow the beds",
        body: "All beds, Needs a look, Ready or No discharge due.",
      },
      {
        target: named("Sort beds"),
        title: "Sort beds",
        body: "Longest stay, Soonest to leave or Bed order.",
      },
      {
        target: id("ward-board-beds"),
        title: "Every bed",
        body: "One tile per bed, with the patient and their stay so far. Choose a bed to see who is in it and record a change.",
      },
      {
        target: [id("ward-board-stranded"), id("ward-board-beds")],
        title: "Long stays",
        body: "Long stays and people ready to leave who are still here, with what they are waiting for.",
      },
      {
        target: [id("ward-board-forecast-share"), id("ward-board-beds")],
        title: "Tomorrow's expected beds",
        body: "How many of this ward's discharges count in tomorrow's expected beds, confirmed or expected.",
      },
      {
        target: id("ward-board-work-band"),
        title: "Before handover",
        body: "What needs you before the next handover. Record discharge, Record held-up reason and Mark them back act on each row.",
      },
      {
        target: { sel: '#main-content [role="tablist"][aria-label="Which side of the ward is shown"]' },
        title: "Going out and coming in",
        body: "Going out, Coming in and Since yesterday. Going out shows confirmed discharges today and tomorrow, or switch to expected.",
      },
    ],
  },
  {
    screen: "ward-answer",
    name: "this bed request",
    keywords: "ward answer accept decline bed request gates referral",
    page: {
      purpose: "One bed request at a time, for this ward to accept or decline.",
      path: /^\/bedchart\/ward\/[^/]+\/answer$/u,
      needs: "ward",
    },
    steps: [
      {
        target: [id("wf-occupancy-ring"), labelled("Figures", '[role="group"]')],
        title: "How full the ward is",
        body: "The share of beds in use against the alert line, with the ward's occupied, ready, pulled and closed beds.",
      },
      {
        target: [labelled("Bed request position", '[role="group"]'), named("Awaiting your answer", "section")],
        title: "One request at a time",
        body: "Previous and Next step through the requests when more than one is waiting.",
      },
      {
        target: named("Awaiting your answer", "section"),
        title: "The request",
        body: "Who is asking for a bed, from which ED, with the safety tags the referral records.",
      },
      {
        target: [named("Current facts for this patient", "dl"), named("Awaiting your answer", "section")],
        title: "Current facts",
        body: "Cohort, bed needed, sex, observation level and the other facts, as the referral records them.",
      },
      {
        target: [id("ward-answer-assessment"), named("Awaiting your answer", "section")],
        title: "The referral",
        body: "What the sender wrote, set out as situation, background, assessment and request.",
      },
      {
        target: [
          named("This ward's own gates for this patient", "section"),
          id("ward-answer-fold-gates"),
          named("Awaiting your answer", "section"),
        ],
        title: "Your gates",
        body: "Each gate reads Pass or Does not pass. They inform your answer and decide nothing.",
      },
      {
        acts: ["DECLINE"],
        target: [starts("ward-decline-toggle-"), named("Awaiting your answer", "section")],
        title: "Decline",
        body: "Opens the decline reasons. Choose one, then confirm the decline.",
      },
      {
        acts: ["ACCEPT_IN_PRINCIPLE"],
        target: [starts("ward-accept-"), named("Awaiting your answer", "section")],
        title: "Accept",
        body: "Opens Accept referral to check and confirm. With a ready bed, Accept and pull bed pulls one too.",
      },
      {
        acts: ["CONFIRM_CAPACITY"],
        target: [named("Confirm your beds", "section"), id("ward-answer-fold-capacity")],
        title: "Confirm your beds",
        body: "Set Free beds and press Confirm, so the network sees this ward's figure. It changes this ward only.",
      },
      {
        target: [{ sel: '#main-content section[aria-label$=" Census"]' }, id("ward-answer-fold-census")],
        title: "Census",
        body: "One square per bed: ready, pulled, closed or occupied.",
      },
      {
        target: [named("Recent answers", "section"), id("ward-answer-fold-history")],
        title: "Recent answers",
        body: "What this ward answered lately, and when.",
      },
    ],
  },
  {
    screen: "catchments",
    name: "Catchments",
    keywords: "catchment suburb postcode community team lookup similar names",
    page: {
      purpose:
        "Which community team covers a suburb, every community team from A to Z, and Similar names, team names that look alike.",
      path: /^\/bedchart\/hub\/catchments$/u,
      needs: "community",
    },
    steps: [
      {
        target: [named("Catchment figures", '[role="group"]'), HERO],
        title: "Catchments at a glance",
        body: "How many community teams, suburbs mapped and teams with Similar names.",
      },
      {
        target: named("Suburb or postcode", "input"),
        title: "Suburb or postcode",
        body: "Type a suburb, alias or postcode. The lookup below names the team, and the A to Z narrows to match.",
      },
      {
        target: id("community-action-catchment-guide"),
        title: "Catchment guide",
        body: "Opens the guide to how catchments are set out.",
      },
      {
        target: id("community-action-shared-suburbs"),
        title: "Shared suburbs",
        body: "Shows only suburbs whose row names more than one team. Press again to show every suburb.",
      },
      {
        target: [
          { sel: 'nav[aria-label="Places views"]' },
          inside("community-index", '[aria-label="Catchment actions"] a', "Places"),
        ],
        title: "Back to Places",
        body: "Places lists every ward, ED and team. Catchments is this page.",
      },
      {
        device: "phone",
        target: named("Show", '[role="radiogroup"]'),
        title: "One list at a time",
        body: "Suburb, A to Z, Similar names or Services. Choose one to read that list.",
      },
      {
        target: id("suburb-lookup-card"),
        title: "Suburb lookup",
        body: "Names the team that covers the suburb, with Open and Show in list. The suburbs listed each name more than one team.",
      },
      {
        device: "desk",
        target: id("community-index-teams"),
        title: "A to Z",
        body: "Every community team. Narrow by health service or jump to a letter, then open a team's own page.",
      },
      {
        device: "desk",
        target: [starts("community-gateway-reads-alike"), id("community-index-teams")],
        title: "Similar names",
        body: "A team name close to another one. Press it to set them side by side and check you have the right team.",
      },
      {
        device: "desk",
        target: [id("community-gateway-family-panel"), id("community-index-side")],
        title: "Similar names",
        body: "Team names that look similar, side by side. Choose a group, then open the right team.",
      },
      {
        target: id("community-index-about-this-data"),
        title: "About this data",
        body: "Where the team names and suburbs come from, and what they cannot tell you.",
      },
    ],
  },
  {
    screen: "community-team",
    name: "this team",
    keywords: "community team caseload referrals cto in hospital",
    page: {
      purpose: "One community team's referrals and patients, from a referral sent to their return to the team.",
      path: /^\/bedchart\/community\/[^/]+$/u,
      needs: "community",
    },
    steps: [
      {
        target: [id("ward-community-hero-answer"), HERO],
        title: "The team now",
        body: "How many are on the caseload, with how many are in hospital.",
      },
      {
        target: [id("ward-community-switch-team"), id("ward-community-hero-answer")],
        title: "Switch team",
        body: "Opens another community team's page. A team's own desk sees only its team.",
      },
      {
        device: "desk",
        target: [id("community-top-act"), press("Act now")],
        title: "Act now",
        body: "Who needs someone today. Press it to open that list.",
      },
      {
        device: "phone",
        target: [id("community-top-act"), id("ward-community-phone-attention")],
        title: "Who needs someone",
        body: "Act now, or Worth attention, lists who needs someone today.",
      },
      {
        target: [{ sel: "#btnMainIntake" }, id("ward-community-phone-chip-intake"), press("Refer from team")],
        title: "Refer from team",
        body: "Starts a referral from this team for one of its patients.",
      },
      {
        target: [
          id("community-top-record-contact"),
          id("ward-community-phone-chip-contact"),
          { sel: '#main-content [role="toolbar"][aria-label="Team actions"] button', text: "Record contact" },
        ],
        title: "Record contact",
        body: "Records a contact with a patient or their carer.",
      },
      {
        device: "desk",
        target: id("ward-community-glance"),
        title: "At a glance",
        body: "The oldest referral and the next person due home, or the week's discharges, follow-ups and CTO reviews. Each opens its list.",
      },
      {
        device: "desk",
        target: [id("community-team-tabs"), { sel: '[role="tablist"][aria-label="Team sections"]' }],
        title: "Team sections",
        body: "Team home, Caseload, In hospital, Referrals and Clinicians. Where a search box shows, it finds a client or clinician.",
      },
      {
        device: "desk",
        target: [
          id("community-top-more"),
          { sel: '#main-content [role="toolbar"][aria-label="Team actions"] button', text: "More" },
        ],
        title: "More team actions",
        body: "CTO register, Catchment counts, How to reach the team and the demo samples.",
      },
      {
        device: "desk",
        // The contact card, or on a team with an at-a-glance line (Midland) its duty officer.
        target: [
          id("ward-community-contact"),
          id("community-top-duty"),
          { sel: '[data-testid="ward-community-glance"] button', text: "Duty officer" },
        ],
        title: "How to reach the team",
        body: "The team's phone and address, or today's duty officer and extension. All invented for the demo.",
      },
      {
        device: "phone",
        // The list picker, or on a team with the 2026 layout (Midland) its section picker.
        target: [
          { sel: '#main-content [role="radiogroup"][aria-label="Team lists"]' },
          { sel: '#main-content [role="radiogroup"][aria-label="Team sections"]' },
        ],
        title: "Team lists",
        body: "Choose which list or section to read.",
      },
      {
        device: "phone",
        // The tools row, or on a team with the 2026 layout (Midland) its duty officer.
        target: [
          { sel: '#main-content [role="group"][aria-label="Team tools"]' },
          id("community-top-duty"),
          { sel: '#main-content section[aria-label="Duty officer"]' },
        ],
        title: "Team tools",
        body: "How to reach the team, who is on duty today and the team's other tools.",
      },
    ],
  },
  {
    screen: "settings",
    name: "Settings",
    keywords: "settings rules display theme alerts profile preferences",
    page: {
      purpose: "The network's rules and this device's own choices, in sections.",
      path: /^\/bedchart\/settings$/u,
      needs: "settings",
    },
    steps: [
      {
        target: named("Find a setting", "input"),
        title: "Find a setting",
        body: "Type what you want to change, such as theme or alerts, and choose it to go straight there.",
      },
      {
        target: [id("ward-settings-jump-alerts"), id("ward-settings-phone-area-alerts")],
        title: "Alerts on this device",
        body: "A warning mark on the Alerts section, or Off on a phone, means alerts do not reach this device. Open Alerts to turn them on.",
      },
      {
        device: "desk",
        target: id("ward-settings-status-strip"),
        title: "Where the rules stand",
        body: "The strip shows Rules (unsaved or at default) and the last save. Rule changes wait for Save.",
      },
      {
        device: "desk",
        target: [id("ward-settings-strip-alerts"), id("ward-settings-strip-display")],
        title: "Alerts and Display cells",
        body: "Alerts says On or Off on this device. Display shows your theme and row density. Choose either to open its section.",
      },
      {
        device: "desk",
        target: id("ward-settings-section-tabs"),
        title: "Sections",
        body: "Each desk sees its own sections, such as Rules, Alerts, Display and Your desk. Choose one to open it.",
      },
      {
        device: "desk",
        target: { sel: '[data-setting="changed-only"]' },
        title: "Changed from default",
        body: "Shows only the rules that differ from the default. It appears once a rule has changed.",
      },
      {
        device: "desk",
        target: [{ sel: '[data-setting="surge"]' }, id("ward-settings-jump-rules")],
        title: "Standard or Surge",
        body: "Switches the timing set. The line under it lists each rule Surge changes.",
      },
      {
        device: "desk",
        target: [{ sel: '[data-setting="decision-targets"]' }, id("ward-settings-jump-rules")],
        title: "Rule values",
        body: "Each rule shows its range. Use minus and plus to change it.",
      },
      {
        device: "desk",
        acts: ["SET_CONFIGURATION"],
        target: id("ward-settings-save-bar"),
        title: "Save rule changes",
        body: "Rule changes wait here until you Save, and every save is recorded. Discard drops them.",
      },
      {
        device: "desk",
        target: [id("ward-settings-rules-more"), id("ward-settings-jump-rules")],
        title: "Rules file and tables",
        body: "Save or load the rules as a file, and read the published reference tables.",
      },
      {
        device: "desk",
        target: [id("ward-settings-alerts-check"), id("ward-settings-jump-alerts")],
        title: "Will alerts reach you",
        body: "Alerts lists each way an alert can reach this device and which are ready, with quiet hours and the buzz sound.",
      },
      {
        target: [
          id("ward-settings-appearance"),
          id("ward-settings-phone-area-display"),
          id("ward-settings-jump-display"),
        ],
        title: "Display",
        body: "Theme, row density and the other choices for this device. They save at once.",
      },
      {
        device: "phone",
        target: starts("ward-settings-phone-area-"),
        title: "Areas",
        body: "Each area opens in its own sheet. A count on Rules shows changes not yet saved.",
      },
      {
        device: "desk",
        target: [id("ward-settings-profile-card"), id("ward-settings-jump-you")],
        title: "Your desk",
        body: "What your screens include, the service in view and the shift you are on.",
      },
      {
        device: "desk",
        target: [id("ward-settings-demo-tools"), id("ward-settings-jump-demo")],
        title: "Demo tools",
        body: "Demo controls, Reset for this browser and Copy for diagnostics. For the demo only.",
      },
    ],
  },
  {
    screen: "downtime",
    name: "the downtime pack",
    keywords: "downtime pack outage paper snapshot print offline",
    page: {
      purpose:
        "A printable copy of the last snapshot, for when the system is down: beds by ward, the ED queue, pending moves and legal forms.",
      path: /^\/bedchart\/reports\/downtime$/u,
      needs: "downtime",
    },
    steps: [
      {
        target: [id("ward-downtime-frozen"), HERO],
        title: "When it was taken",
        body: "The pack is a copy from this time. It does not update by itself.",
      },
      {
        target: [named("Pack totals", '[role="group"]'), HERO],
        title: "Pack totals",
        body: "Beds ready, occupied and being made ready in this copy.",
      },
      {
        target: id("ward-downtime-print"),
        title: "Print or save PDF",
        body: "Prints every table in full, whichever one is open. Save the PDF to your service's approved downtime location.",
      },
      {
        target: id("ward-downtime-refresh"),
        title: "New snapshot",
        body: "The bed coordinator takes a new snapshot. Other desks see when the last one was taken.",
      },
      {
        acts: ["RECORD_OUTAGE_WINDOW"],
        target: id("ward-downtime-record-outage-chip"),
        title: "Record an outage",
        body: "Type when the system was down, from and to, then Save. Each ward then sees a catch-up card, marks each row Entered or None and confirms its beds. Other desks see the outage times for 24 hours. No bed figure changes.",
      },
      {
        target: [id("ward-downtime-old-packs"), id("ward-downtime-frozen")],
        title: "Packs not printed",
        body: "For the coordinator: each ward whose last pack was never printed or is past the age the band names, with its last print.",
      },
      {
        target: [{ sel: '#main-content [aria-label="Downtime pack section"]' }, id("ward-downtime-beds")],
        title: "Sections",
        body: "Beds by ward, ED queue, pending movements and legal forms. Choose one to read it here.",
      },
      {
        target: [id("ward-downtime-beds"), { sel: "#main-content section[aria-label] ul" }],
        title: "Beds by ward",
        body: "Each ward's beds by health service, with the ready count and totals.",
      },
    ],
  },
  {
    screen: "bed-meeting-agenda",
    name: "the agenda",
    keywords: "bed meeting agenda actions ed waits stranded",
    page: {
      purpose: "The bed meeting's agenda, built from fixed rules, and the actions agreed at earlier meetings.",
      path: /^\/bedchart\/bed-meeting\/agenda$/u,
      needs: "bed-meeting-agenda",
    },
    steps: [
      {
        target: [starts("agenda-figure-"), HERO],
        title: "The lists at a glance",
        body: "How many are on each list. Press a figure to show only that list, and again to show every list.",
      },
      {
        target: id("agenda-act"),
        title: "Earlier actions",
        body: "Actions from earlier meetings, with how many are overdue, still open and done in the last day.",
      },
      {
        target: id("agenda-find-anyone"),
        title: "Find anyone",
        body: "Opens a search to find anyone to discuss by name or UMRN.",
      },
      {
        acts: ["RECORD_BED_MEETING_ACTION"],
        target: id("bed-meeting-run-start"),
        title: "Run meeting",
        body: "Steps the meeting through each service in turn, with Next and Stop, then a summary of what was recorded.",
      },
      {
        target: id("bed-meeting-agenda-groups"),
        title: "Filter by group",
        body: "Shows only the groups you choose. Each one shows above the lists, with Clear.",
      },
      {
        target: [id("agenda-start-meeting"), id("bed-meeting-sheet-open")],
        title: "TV or printed sheet",
        body: "Open on TV shows the meeting room view. Bed meeting sheet has the printable sheet.",
      },
      {
        target: id("bed-meeting-agenda-filters"),
        title: "Service",
        body: "Statewide or one health service, so the meeting can go service by service.",
      },
      {
        target: [id("bed-meeting-action-list"), id("agenda-act")],
        title: "Actions from earlier meetings",
        body: "Each open action with its owner and due time. Mark done closes one once it is.",
      },
      {
        target: id("bed-meeting-agenda-ed-waits"),
        title: "The lists",
        body: "Longest ED waits, pulled beds soonest to expire, stranded stays, discharges today and tomorrow (with any held-up reason), out of area and closed beds past review.",
      },
      {
        acts: ["RECORD_BED_MEETING_ACTION"],
        target: id("bed-meeting-add-action"),
        title: "Add an action",
        body: "Action on a row records what was agreed for that person, with an owner and when it is due. Actions include Escalate to executive on call and Review bed closure.",
      },
      {
        target: id("bed-meeting-agenda-referrals"),
        title: "Referrals awaiting decision",
        body: "Referrals still waiting for a decision. Copy puts the list on the clipboard.",
      },
    ],
  },
  {
    screen: "chronology",
    name: "the chronology",
    keywords: "chronology pir post incident review timeline events export",
    page: {
      purpose: "One patient's events in time order, for a post-incident review, ready to print or download.",
      path: /^\/bedchart\/reports\/chronology$/u,
      needs: "chronology",
    },
    steps: [
      {
        target: [id("ward-chronology-patient"), id("ward-chronology-phone-picker")],
        title: "Find a patient",
        body: "Search by name or UMRN to build their chronology.",
      },
      {
        device: "desk",
        target: id("ward-chronology-generated"),
        title: "Generated",
        body: "When it was built. Synthetic demo data, not a clinical record.",
      },
      {
        target: [id("ward-chronology-start-count"), id("ward-chronology-start-patient")],
        title: "Patients on the board",
        body: "Everyone with a record, A to Z by surname. Show more lists more; search finds anyone else.",
      },
      {
        target: id("ward-chronology-start-patient"),
        title: "Open a chronology",
        body: "Choose a person to open their events in time order. Share holds Copy rows, Export CSV and Print.",
      },
      {
        target: [{ sel: '#main-content [aria-labelledby$="-holds"]' }, id("ward-chronology-start-patient")],
        title: "What it holds",
        body: "Records, the audit trail where your desk may see it, and this session's log. Times are as recorded, never worked out.",
      },
    ],
  },
  {
    screen: "statistics-weekly",
    name: "the weekly report",
    keywords: "weekly report operations pilot measures week print",
    page: {
      purpose: "One week's operations: the pilot measures, where the time goes and the pressure that week.",
      path: /^\/bedchart\/statistics\/weekly$/u,
      needs: "statistics",
    },
    steps: [
      {
        target: [STATISTICS_FIGURES, HERO],
        title: "The week at a glance",
        body: "New long ED waits, out of area bed days, delayed discharge days and occupied bed time that week.",
      },
      statisticsViews,
      {
        target: [id("ward-weekly-week"), named("Week", '[role="radiogroup"]')],
        title: "Choose the week",
        body: "The last full week, this week so far, or on a computer one of the weeks before it.",
      },
      {
        target: card("rd-pilot"),
        title: "Pilot measures",
        body: "The four agreed measures, such as referral to arrival. Targets are still proposals.",
      },
      {
        target: id("ward-pilot-steps"),
        title: "Where the time goes",
        body: "The typical time for each step finished that week, from referral to arrival.",
      },
      {
        target: card("rd-support"),
        title: "Supporting figures",
        body: "Figures that help read the measures. They are not agreed measures.",
      },
      {
        target: card("rd-pressure-week"),
        title: "Pressure this week",
        body: "Long ED waits, out of area days, delayed discharge days and occupied bed time that week.",
      },
      {
        target: [id("ward-weekly-delay-heatmap"), card("rd-pressure-week")],
        title: "Delayed discharge by day",
        body: "Bed days lost to delayed discharge, ward by day.",
      },
      {
        target: [id("ward-weekly-delayed-reasons"), card("rd-pressure-week")],
        title: "Delayed days by reason",
        body: "The same delayed bed days, by the reason recorded.",
      },
      {
        target: card("rd-waits"),
        title: "Long ED waits",
        body: "Each ED wait that first passed the target that week, and whether they are still waiting. Open Waiting for the list now.",
      },
      {
        target: card("rd-decisions"),
        title: "Declines and overrides",
        body: "Placement and referral decisions that week, by reason. Switch between declines and overrides.",
      },
      {
        target: id("ward-weekly-print"),
        title: "Print",
        body: "A paper copy of the week's report, with both declines and overrides.",
      },
    ],
  },
  {
    screen: "leave",
    name: "the Leave page",
    keywords: "leave on leave overdue absent without leave back on the ward due back",
    page: {
      purpose:
        "Everyone on leave across your wards: their bed, the kind of leave, when they left, when they are expected back and their status.",
      path: /^\/bedchart\/leave$/u,
      needs: "leave",
    },
    steps: [
      {
        target: [id("ward-leave-top"), id("ward-leave-hero"), HERO],
        title: "Who is on leave",
        body: "On leave, due back today, overdue or absent, and away over the hours shown. Press a figure to show only those people; press it again for everyone.",
      },
      {
        target: [{ sel: "#ward-leave-table" }, starts("ward-leave-row-")],
        title: "The list",
        body: "Each person's ward and bed, the kind of leave, when they left, when they are expected back and their status.",
      },
      {
        target: [starts("ward-leave-back-"), starts("ward-leave-row-")],
        title: "Back on the ward",
        body: "Press Back on the ward when the person is back. Only a desk that may end leave sees it.",
      },
      {
        target: id("ward-leave-print"),
        title: "Print",
        body: "Makes a paper copy of the list as it shows.",
      },
    ],
  },
];
