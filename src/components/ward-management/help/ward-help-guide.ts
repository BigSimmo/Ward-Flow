/**
 * THE DESK GUIDE IN HELP (Josh, 24 Oct 2026): one page per desk that explains the core features in
 * plain words, so a clinician can learn the app without the tour and come back to it any time.
 *
 * The words follow the one-page desk guides in `docs/ward-flow/desk-guides/`, shortened for a side
 * sheet. Button names are written as the screens show them. A bed kept for an incoming patient is
 * "pulled" with a "pull time limit"; "held" is only a patient's own bed while they are on leave or
 * away (D-81). Nothing here is clinical advice, and nothing describes ranking, scoring or computed
 * Mental Health Act times, which Ward Flow never does.
 */
import type { WardTourRole } from "./ward-help-store";
import { CLINICAL_VALUES, formatClinicalFigure } from "@/components/ward-management/ward-clinical-values";

/** The Give button's own words, from the value it grants (D-122: help never types a threshold). */
const GIVE_FOR = `Give for ${formatClinicalFigure(CLINICAL_VALUES.accessGrantDefault.value, CLINICAL_VALUES.accessGrantDefault.unit)}`;

type GuideJob = {
  /** The job in a few words, shown in bold. */
  readonly job: string;
  /** How to do it, naming the buttons the screen shows. */
  readonly how: string;
  /** Where it is done: the desk's home, or a rail entry id. Help links there when the desk can open it. */
  readonly go: string;
  /** The how-to (`ward-help-howto.ts`) whose Show me walks this job, when there is one. */
  readonly howTo?: string;
};

export type DeskGuide = {
  /** The desk's home screen, as its menu names it. */
  readonly homeName: string;
  /** One sentence: what this desk is for. */
  readonly summary: string;
  /** Where the desk starts and what its main menu holds. */
  readonly startsAt: string;
  /** The jobs the desk does most, in the order a shift meets them. */
  readonly jobs: readonly GuideJob[];
  /** What the desk cannot do, or what the app will never do for it. */
  readonly limits: readonly string[];
};

export const DESK_GUIDES: Readonly<Record<WardTourRole, DeskGuide>> = {
  coordinator: {
    homeName: "Home",
    summary:
      "You see the whole network or your own health service, decide referrals and keep patients moving to a bed.",
    startsAt:
      "Home opens Needs you: Act now and Referrals to decide. Your menu holds Home, Capacity, Movements, Waiting, Find, Referrals and Handover. On a desktop, Open on TV in the Bed meeting sheet on Capacity puts the bed meeting figures on the meeting room screen. On Discharges, use Record discharge for a confirmed discharge. It records that the patient has left; it does not choose or approve their clinical discharge.",
    jobs: [
      {
        job: "Decide a referral",
        howTo: "decide-referral",
        how: "Press Decide, read the referral, then Accept or Decline referral. A decline needs a reason.",
        go: "referrals",
      },
      {
        job: "Ask more wards",
        howTo: "ask-more-wards",
        how: "Use Ask more wards and tick the wards. Wards stay in a fixed order; the app never ranks or suggests one.",
        go: "referrals",
      },
      {
        job: "Pull the bed",
        howTo: "pull-bed",
        how: "Open the patient from Movements. Once a ward accepts, press Pull the bed. It is kept for the patient within the pull time limit.",
        go: "movements",
      },
      {
        job: "Book transport",
        howTo: "book-transport",
        how: "Open the patient from Movements, then press Record transport booking, or record that none is needed. Cancel transport before you release a pulled bed.",
        go: "movements",
      },
      {
        job: "Record a call",
        howTo: "log-call",
        how: "On a referral, use Record a call so the next person sees who was rung.",
        go: "referrals",
      },
      {
        job: "Hand over",
        howTo: "sign-off-handover",
        how: "Open Handover for what the next shift needs, then Sign off.",
        go: "handover",
      },
    ],
    limits: [
      "A person always chooses the bed. Nothing is placed automatically.",
      "Wait lists stay in wait order. Flags highlight a row but never move it.",
    ],
  },
  ward: {
    homeName: "My ward",
    summary: "You run your own ward's beds and answer the referrals sent to it.",
    startsAt:
      "My ward is your home: the bed board, this shift's jobs and Awaiting your answer. Your menu holds Movements, Referrals and Handover. On a desktop, Open on TV under More at the top of My ward opens a read only screen for the ward's own TV.",
    jobs: [
      {
        job: "Confirm numbers",
        howTo: "confirm-numbers",
        how: "Each morning press Confirm numbers, check the figures and press Confirm beds by the morning bed numbers due time in Settings.",
        go: "home",
      },
      {
        job: "Read the referral",
        howTo: "answer-ward-referrals",
        how: "Tap the patient's name or Open referral. You see the whole referral before you answer.",
        go: "home",
      },
      {
        job: "Answer it",
        howTo: "decide-referral",
        how: "Press Accept and choose the pull time limit, or press Decline referral and pick a reason.",
        go: "home",
      },
      {
        job: "Arrivals",
        how: "Open the patient from Coming and going. When they reach the ward, press Check in.",
        go: "movements",
      },
      {
        job: "Leave, away and discharge",
        how: "On a bed, Mark at an ED or Mark them back. Their bed is held while they are away. Press Record discharge when they leave.",
        go: "home",
      },
      {
        job: "Hand over",
        howTo: "sign-off-handover",
        how: "Open Handover, check the sheet, then Sign off.",
        go: "handover",
      },
    ],
    limits: [
      "You never see which other wards the patient was referred to.",
      "You cannot change another ward's beds or answers.",
    ],
  },
  ed: {
    homeName: "My ED board",
    summary: "You look after the mental health patients waiting in your own emergency department.",
    startsAt:
      "My ED board is your home: your patients, longest wait first, and where each referral stands. Your menu holds Referrals, Find a bed and Find.",
    jobs: [
      {
        job: "New referral",
        howTo: "ed-raise",
        how: "Use New referral, from the header or on the board. Choose one or more destinations and send it.",
        go: "referral-intake",
      },
      {
        job: "Record ED steps",
        how: "On a patient, use Record examination, Record medically cleared and Mark ready to move.",
        go: "home",
      },
      {
        job: "Legal paperwork",
        how: "Use Change legal status and Mark Form 1A received. Type any end time from the paper form.",
        go: "home",
      },
      {
        job: "Transport",
        how: "Once a bed is pulled for your patient, open the row's actions and choose Record transport booking or Record no transport needed.",
        go: "home",
      },
      {
        job: "Fix a mistake",
        how: "Use Withdraw referral, Record urgency change or Correct receipt.",
        go: "referrals",
      },
    ],
    limits: [
      "The board never re-sorts the queue. It stays longest wait first.",
      "You cannot accept for a ward or place a patient.",
    ],
  },
  officer: {
    homeName: "My jobs",
    summary: "You move patients between places for your own health service.",
    startsAt:
      "My jobs is your home: the open transport jobs, with the flags recorded on each referral. Alerts is your other screen.",
    jobs: [
      {
        job: "Open a job",
        howTo: "transport-job",
        how: "Choose a job to see the booking, the forms and the arrival plan.",
        go: "home",
      },
      {
        job: "Move it along",
        how: "Press Accepted, then On the way to collect, Record collected and Check in as each step happens.",
        go: "home",
      },
      {
        job: "Undo a slip",
        how: "If you pressed the wrong step, press Undo on the message straight away.",
        go: "home",
      },
      {
        job: "Divert",
        how: "If the patient must go somewhere else, use Divert, record why, and choose the new destination when you know it.",
        go: "home",
      },
      { job: "Check the forms", how: "Use Inspect form before you leave.", go: "home" },
    ],
    limits: [
      "You see only your own service's jobs.",
      "You cannot accept a referral, pull a bed or change a ward's beds.",
      "A step can be refused, for example when a legal order changed. The message says why.",
    ],
  },
  community: {
    homeName: "My team",
    summary: "You work for one community mental health team. You send referrals and answer the ones sent to your team.",
    startsAt:
      "My team is your home: referrals waiting for your answer, people in a bed and your caseload. Your menu holds Referrals and Find. Find Movements under More on desktop or Menu on a phone.",
    jobs: [
      {
        job: "Send a referral",
        howTo: "new-referral",
        how: "Use New referral. For another team, choose the purpose and first contact time, then Review and send.",
        go: "referral-intake",
      },
      {
        job: "Check what you sent",
        how: "Under Referrals, Sent by team (Sent on a phone) shows your referrals and whether a ward accepted.",
        go: "home",
      },
      {
        job: "Answer a referral",
        howTo: "decide-referral",
        how: "Open it, then Accept or Decline referral.",
        go: "referrals",
      },
      { job: "Record contact", how: "Use Record contact after you reach the person.", go: "home" },
      {
        job: "Follow a move",
        how: "Open Movements from your menu to follow the journey. After collection, ask the bed coordinator if the journey needs to stop.",
        go: "movements",
      },
    ],
    limits: [
      "You cannot accept for a ward or place a patient.",
      "You cannot see other teams' referrals.",
      "Community journeys record your team name, never an address.",
    ],
  },
  bed_manager: {
    homeName: "Capacity",
    summary: "You look after bed flow for one hospital site: your site in detail, other sites as bed counts only.",
    startsAt: "Capacity is your home. Your menu holds Find, Movements, Waiting, Referrals and Handover.",
    jobs: [
      {
        job: "Check counts",
        how: "Check each ward's figures and who confirmed them. If one is old, open the ward and press Ask the ward.",
        go: "home",
      },
      {
        job: "Bed releases",
        how: "Open the ward from Find, then flag, confirm or block a bed that is due to come free.",
        go: "wards",
      },
      {
        job: "Discharges held up",
        how: "Record or clear what is holding up a discharge, on Discharges.",
        go: "discharges",
      },
      {
        job: "Close or reopen a ward",
        how: "Open the ward from Find, choose a reason, then close it to admissions. Reopen it when it can take patients.",
        go: "wards",
      },
      {
        job: "Bed meeting",
        how: "Use Open on TV on Capacity to show your site's beds. The coordinator runs the meeting agenda.",
        go: "home",
      },
    ],
    limits: [
      "Accepting, placing and discharging stay with the ward and the coordinator.",
      "Referrals is read only for you.",
      "Other sites show as counts, with no patient names.",
    ],
  },
  executive: {
    homeName: "Statistics",
    summary: "You see how the network or your health service is going, as numbers. You do not see patients.",
    startsAt:
      "Statistics is your home. Your menu holds Statistics and Capacity. Capacity shows bed counts; both screens are read only. Your own Settings is also available.",
    jobs: [
      { job: "See the network", how: "Statistics shows beds, occupancy and ED waits in one place.", go: "home" },
      {
        job: "Check counts",
        how: "Open Capacity for bed counts across your network or health service.",
        go: "capacity",
      },
      { job: "Compare", how: "Set two wards or departments side by side.", go: "home" },
      { job: "Look for pressure", how: "Check ED waits, blocked discharges and expected discharges.", go: "home" },
      {
        job: "Export",
        howTo: "statistics",
        how: "Use Export the figures to save the figures as a spreadsheet file, on a computer.",
        go: "home",
      },
    ],
    limits: [
      'Small counts of people read "fewer than 5", so nobody can be picked out.',
      "A figure nobody recorded says Not recorded. The app does not guess.",
      "You cannot record, change or approve anything.",
    ],
  },
  admin: {
    homeName: "Governance",
    summary: "You give staff access to the right desk and place. You never see patients.",
    startsAt:
      "Governance is your home, where overrides and refused actions wait for review. Access is managed in Settings.",
    jobs: [
      { job: "Answer a request", how: `Press ${GIVE_FOR} or Decline.`, go: "settings#access" },
      {
        job: "Give a role",
        howTo: "give-access",
        how: "Choose the person, one desk and one place, then Give role. Every grant has an end date.",
        go: "settings#access",
      },
      {
        job: "Cover",
        how: "Use Give cover only for someone who already holds a ward or ED role, and End cover when done.",
        go: "settings#access",
      },
      { job: "Remove access", how: "Press Remove when a person changes job or leaves.", go: "settings#access" },
    ],
    limits: [
      "You cannot open patient records, referrals or bed boards.",
      "You cannot record any clinical or bed flow action.",
    ],
  },
};

/**
 * When Ward Flow is down or not working (PR-20). The prototype has no support desk yet, so the line
 * names the role on shift who decides on paper, not a phone number that does not exist.
 */
export const WHEN_IT_IS_DOWN: readonly string[] = [
  "Tell the bed coordinator on shift. They decide when everyone switches to paper and pass the problem to the BedChart team.",
  "The coordinator keeps a printed Downtime pack: beds by ward, the ED queue, pending moves and legal forms, as at the last snapshot.",
  "Work from paper and the phone until the coordinator says BedChart is back, then record what happened in the meantime.",
];

/** How to tell an action was saved: the same on every desk. */
export const SAVED_OR_NOT: readonly string[] = [
  "After an action, a short message says it was recorded.",
  "A message saying an action was not recorded means nothing changed. Read the reason and try again.",
  "If the app says the connection is unavailable, stay on the page and press Retry. Do not reload.",
];
