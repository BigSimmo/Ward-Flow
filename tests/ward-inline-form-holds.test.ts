import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Audit CS3-01: in shared mode an edit form must be checked against the board it opened on, so a
 * change another desk made while the person was looking is reported, not overwritten (legal status
 * decides which ward may lawfully take the person). A form is covered in one of three ways:
 *
 * - held: it calls `useHoldOpenForm` (or `holdOpenForm`) while it is open;
 * - page form: its fields and its save button sit inside one `<form>` on the page, which the shared
 *   board holds from the first touch (`sheet-focus.ts`, `holdUsedForm`);
 * - popup: it only opens inside a Sheet, Drawer, Dialog or modal, which the board already holds.
 *
 * "follow-up" marks a form whose hold waits on another piece of work in the same file; say which.
 *
 * Every file that both saves to the shared board and opens an edit form is listed below with its
 * cover. A new one fails here until someone decides which cover it has.
 */
const ROOT = path.join(process.cwd(), "src/components/ward-management");

type Cover = "held" | "page form" | "popup" | "no form" | "follow-up";
const REGISTER: Record<string, { cover: Cover; why?: string; formIn?: string }> = {
  "alerts/alerts-screen.tsx": { cover: "popup", why: "Broadcast and alert detail open in modals." },
  "board/ward-board-clinically-ready.tsx": {
    cover: "page form",
    why: "Clinically ready since and its reason sit in one form with Record ready (item 5, 9 Nov 2026).",
  },
  "board/ward-board-detail-panel.tsx": { cover: "page form" },
  "board/ward-board-ward-diagnosis.tsx": { cover: "page form" },
  "capacity/ward-closure-panel.tsx": { cover: "held", why: "Held once a reason or reopening time is chosen." },
  "board/ward-board.tsx": { cover: "popup", why: "Departure and release confirms are modal." },
  "community/community-screen.tsx": { cover: "held" },
  "community/use-community-screen-overlays.ts": { cover: "popup", why: "Transport booking is a modal sheet." },
  "coordinator/activity-panel.tsx": { cover: "popup", why: "Mark read is one tap inside the Activity drawer." },
  "coordinator/call-sheet.tsx": { cover: "held", why: "Held while a call batch save is in flight." },
  "coordinator/shortlist-panel.tsx": { cover: "held" },
  "coordinator/home-referral-decision.tsx": {
    cover: "popup",
    why: "The decision view renders only inside Home's placement drawer (item 6a).",
  },
  "delays/daily-check-line.tsx": {
    cover: "no form",
    why: "The daily check moved from the coordinator panel: a fold and a one-tap Mark checked, no fields.",
  },
  "delays/delays-screen.tsx": {
    cover: "no form",
    why: "Escalate is one tap with no fields; checkOpen only folds the daily check list.",
  },
  "delays/delays-board.tsx": {
    cover: "popup",
    why: "r10: the list holds filters and folds only; a person's edits open in the movement drawer, a Sheet the board holds.",
  },
  "discharges/discharge-back-to-expected.tsx": { cover: "held", why: "Held while the waiting on chips are open." },
  "discharges/discharge-board.tsx": {
    cover: "popup",
    why: "r10: the slipping fold and Record or release panels open only inside the discharge PanelDrawer, which the board holds.",
  },
  "discharges/discharge-care-journey.tsx": { cover: "page form" },
  "discharges/discharge-detail-panes.tsx": { cover: "page form" },
  "discharges/discharge-follow-up.tsx": { cover: "page form" },
  "discharges/use-discharge-workspace-state.tsx": {
    cover: "page form",
    formIn: "discharges/discharge-detail-panes.tsx",
  },
  "ed/ed-admission-checklist.tsx": {
    cover: "held",
    why: "The MHAS told form (item 15) calls useHoldOpenForm while it is open.",
  },
  "ed/ed-crew-times.tsx": {
    cover: "page form",
    why: "Item 9: the three crew time boxes and Save crew times sit in one form (D-93, D-141).",
  },
  "ed/ed-end-form.tsx": { cover: "popup", why: "End this form opens in its own dialog (REG-139, 26 Dec 2026)." },
  "ed/ed-screen-row-forms.tsx": { cover: "popup", why: "Row forms render in the person sheet (A2)." },
  "ed/ed-screen-person-sheet.tsx": { cover: "popup", why: "Record gender sits inside the person sheet (R-LEGAL-6)." },
  "ed/ed-screen-row-menu.tsx": { cover: "popup" },
  "ed/ed-screen.tsx": { cover: "popup", why: "The person sheet holds the row forms." },
  "ed/use-ed-screen-decline.ts": { cover: "held" },
  "ed/use-ed-screen-state.ts": { cover: "held" },
  "forecast/forecast-miss-reason-control.tsx": { cover: "held" },
  "governance-registers.tsx": { cover: "popup" },
  "governance-restrictive-register.tsx": {
    cover: "no form",
    why: "Seclusion follow-up: each Done or Not yet tap saves at once, with no fields held open.",
  },
  "carer-callback-card.tsx": {
    cover: "page form",
    why: "Batch 3 item 23: the Best after box and Save call back sit in one form; Call made is one tap with no fields.",
  },
  "handover/handover-page.tsx": { cover: "popup" },
  "legal-forms/legal-forms-screen.tsx": { cover: "popup", why: "Record a form opens in a sheet." },
  "legal-forms/legal-form-details.tsx": {
    cover: "popup",
    why: "Form details sit in the focus panel, which opens only in the form Drawer (phone: PhoneSheet).",
  },
  "legal-forms/legal-forms-panel.tsx": {
    cover: "popup",
    why: "The focus panel opens only in the form Drawer (phone: PhoneSheet), which the board already holds.",
  },
  "loop-checks/ward-closure-loop-checks.tsx": { cover: "held" },
  // movements/movement-drawer.tsx left the register (r10, 28 Nov 2026): it keeps no form or open state of
  // its own now; its edit forms live in the files below, inside the Sheet the board already holds.
  "movements/waiting-urgency-raise.tsx": {
    cover: "page form",
    why: "FE-19 (26 Dec 2026): the higher level and its reason sit in one form with Record higher urgency.",
  },
  "movements/movement-workflow-actions.tsx": { cover: "page form" },
  "movements/movement-workspace-cockpit.tsx": { cover: "held" },
  "movements/sent-journey-changes.tsx": { cover: "held" },
  "movements/support-notification-checklist.tsx": { cover: "held" },
  "ward-diversion-destination-field.tsx": {
    cover: "held",
    why: "Holds the board while the new destination of a diverted journey is being changed (FE-02).",
  },
  "officer/use-officer-diversion-save.ts": {
    cover: "held",
    why: "Holds the board while the diversion form (rendered in officer-job-detail.tsx) is open.",
  },
  "officer/officer-needs-transport.tsx": {
    cover: "held",
    why: "The booking panel holds the board while open (useHoldOpenForm).",
  },
  "out-of-area/home-service-return-panel.tsx": { cover: "page form" },
  "out-of-area/out-of-area-reason-panel.tsx": {
    cover: "page form",
    why: "R2-39-03: the reasons and Save reason sit in one form.",
  },
  "patients/add-patient.tsx": { cover: "popup" },
  "patients/patient-now-screen.tsx": { cover: "popup", why: "Clearance and transport edit in modals." },
  "patients/patient-transit-operations.tsx": { cover: "page form" },
  "referrals/arrival-time-modal.tsx": { cover: "popup" },
  "referrals/referral-ask-more-wards.tsx": { cover: "held" },
  "referrals/referral-board.tsx": { cover: "popup", why: "Phone patient and timeline open in sheets." },
  "referrals/pull-accepted-referral.tsx": {
    cover: "page form",
    why: "Stream B's pull form: fields and Pull the bed sit in one form.",
  },
  "referrals/upload-forms-modal.tsx": { cover: "popup" },
  "referrals/withdraw-referral-acceptance.tsx": {
    cover: "popup",
    why: "The reason is chosen in a dialog that opens on a tap (D-334).",
  },
  "referrals/use-referral-match-state.tsx": { cover: "held" },
  "referrals/use-referral-command-completion.ts": {
    cover: "popup",
    why: "Keeps the new-patient draft, which opens only inside the ward referral drawer.",
  },
  "referrals/use-ward-referral-drawer-state.ts": { cover: "popup" },
  "settings/settings-screen.tsx": { cover: "popup" },
  "use-hold-open-form.ts": { cover: "held", why: "The hook itself." },
  "ward-earlier-form-lines.tsx": { cover: "held", why: "Held once Record how it ended opens (sitting Q10)." },
  "ward-extend-hold.tsx": {
    cover: "no form",
    why: "Extend pull only folds open 1 h, 2 h and 4 h chips; each chip saves in one tap, with no fields held open.",
  },
  "ward-global-search.tsx": { cover: "no form", why: "Search only; it saves nothing to a record." },
  "ward-release-cancel-controls.tsx": {
    cover: "held",
    why: "Chips save in one tap with Undo (item 154); No longer coming holds while its acceptance tick is open (FE-10).",
  },
  "ward-shared-access.tsx": { cover: "no form", why: "Sign-in, not a shared board save." },
  "ward-tasks-drawer.tsx": { cover: "popup" },
  "ward/ward-accepted-referral-placement-form.tsx": { cover: "page form" },
  "ward/ward-answer-view.tsx": { cover: "held" },
  "ward/ward-arrivals-corridor.tsx": { cover: "page form" },
  "ward/ward-bed-dossier-drawer.tsx": { cover: "popup", why: "The bed drawer is modal." },
  "ward/ward-bed-board-tools.tsx": {
    cover: "popup",
    why: "U37: opens only inside the bed drawer; the fold opens the Board's own clinically ready and diagnosis forms.",
  },
  "ward/ward-bed-move-reason-form.tsx": { cover: "held" },
  "ward/ward-home-tab.tsx": {
    cover: "popup",
    why: "Arrival details are asked in the arrival identity dialog, which is modal (Desks-R3-11).",
  },
  "restrictive-practice/seclusion-forms-view.tsx": {
    cover: "popup",
    why: "Start, end, room and incident each open in their own Dialog (FS3).",
  },
  "ward/ward-discharge-criteria-card.tsx": { cover: "held" },
  "ward/ward-leave-paper-authority.tsx": { cover: "popup", why: "Opens only inside the bed drawer (WT-02)." },
  "ward/ward-drawer-discharge-date.tsx": { cover: "popup", why: "Opens only inside the bed drawer (WT-16)." },
  "ward/ward-observation-control.tsx": { cover: "held" },
  "ward/ward-screen.tsx": { cover: "held" },
  "ward/ward-referrals-tab-body.tsx": {
    cover: "no form",
    why: "No fields: acceptOpen only notes that the answer view's Accept box, a modal there, is open (R2-11-7).",
  },
  "ward/ward-under-18-notice.tsx": {
    cover: "popup",
    why: "The Chief Psychiatrist notified time renders only inside the bed drawer and phone bed sheet (item 4).",
  },
  "wards/ward-index.tsx": {
    cover: "no form",
    why: "Ask a ward to confirm its beds is one tap with no fields; the open states only fold filters and the phone rail.",
  },
};

const SAVES =
  /WardCommandDispatch|WardCommandOutcome|\b(dispatch|dispatchConfirmed|raise)\s*\(|wardRaise\(|\braise\b\s*=|\bdispatch\b[,}]/;
const OPENS = /const \[((?:open|editing)|\w*(?:[oO]pen|[oO]penFor|[eE]diting|Draft|[cC]onfirm)), set\w*\] = useState/;
const HELD = /\b(useHoldOpenForm|holdOpenForm)\(/;
const FORM = /<form\b/;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

const found = new Map<string, string>();
for (const file of sources(ROOT)) {
  const text = readFileSync(file, "utf8");
  if ((SAVES.test(text) && (OPENS.test(text) || FORM.test(text))) || HELD.test(text))
    found.set(path.relative(ROOT, file).split(path.sep).join("/"), text);
}

describe("every inline edit form is checked against the board it opened on (audit CS3-01)", () => {
  it("lists every file that saves to the shared board from an edit form", () => {
    const unlisted = [...found.keys()].filter((file) => !(file in REGISTER));
    expect(unlisted, "Add each to REGISTER with how it is held (see the comment at the top)").toEqual([]);
  });

  it("lists no file that has stopped saving from a form", () => {
    expect(Object.keys(REGISTER).filter((file) => !found.has(file))).toEqual([]);
  });

  it("holds each form listed as held, and keeps each page form inside a <form>", () => {
    for (const [file, { cover, formIn }] of Object.entries(REGISTER)) {
      if (cover === "held") expect(HELD.test(found.get(formIn ?? file) ?? ""), file).toBe(true);
      if (cover === "page form") expect(FORM.test(found.get(formIn ?? file) ?? ""), file).toBe(true);
    }
  });
});
