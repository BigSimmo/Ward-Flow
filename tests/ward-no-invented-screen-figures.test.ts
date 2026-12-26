import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import todo from "./ward-invented-figures-todo.json";

/**
 * NO INVENTED FIGURES ON A WARD FLOW SCREEN (Josh, overnight plan item 2, 26 Sept 2026).
 *
 * Refuses, in every production file under `src/components/ward-management/**`:
 *   1. the word "breach" (breaches, breached, breaching) in any text a screen can show;
 *   2. a typed hour window in shown text ("24h", "4-hour", "Within 1 hour", ">24h");
 *   3. a typed percentage in shown text ("100% Rostered Capacity", "90.0% Benchmark Target");
 *   4. a typed hour or minute limit declared as a constant (`const X_MINUTES = 480`).
 *
 * Why: the 26 Sept invented-figures sweep and the classification of this guard's first run found
 * invented figures typed into screens with no named source, several called a "breach" as if
 * statutory. Legal times come from the typed form under the "Not legally checked" notice.
 *
 * HOW IT RATCHETS. `ward-invented-figures-todo.json` lists every offender still on screen, one line
 * each with its owner. A hit not on that list fails (nothing new may appear); a list entry that no
 * longer matches any hit fails too (remove the line when the figure goes), so the list only shrinks.
 * "Breach" may never be on the list: Josh ruled it comes out everywhere. The list is a to-do list,
 * not an approval: no entry is ever added to make this pass.
 *
 * WHAT IS NOT A HIT. Only patterns that are not figure claims, each described by a precise rule with
 * its reason (EXCLUSIONS below), and only what Josh ruled on (RULED_ON). Classification of every
 * first-run hit: ward-flow-logs/drafts/invented-figures-guard-classification-2026-09-26.md.
 */

const WARD_DIR = resolve(process.cwd(), "src/components/ward-management");

/**
 * The list can never grow past this. Lower it when entries go; never raise it.
 * Raised once, 9 to 12 (v10 build pass 2, 10 Oct 2026, at the build coordinator's instruction): the
 * v10 mockups introduced three invented windows (tier targets, bed-count freshness, stale downtime
 * pack) that are listed as to-do, the tier targets marked pending clinical sign-off.
 * Lowered to 9 (15 Oct 2026): the bed-count freshness and stale-pack windows moved into
 * `ward-clinical-values.ts` as synthetic values with "No decision recorded" as their source.
 */
const MAX_TODO = 9;

/** Files Josh ruled on (rule 4 only), relative to WARD_DIR, and the ruling. */
const RULED_ON: ReadonlyArray<{ file: string; name: RegExp; ruling: string }> = [
  {
    file: "ward-entered-late.ts",
    name: /^ENTERED_LATE_OFFER_MINUTES$/,
    ruling:
      "D-339 item 3 (1 Dec 2026): the optional happened-at time is offered for a day after a recorded outage; a data-entry window, not a clinical limit.",
  },
  {
    file: "use-ward-supabase-shared.ts",
    name: /^HIDDEN_TAB_ALERTS_POLL_MS$/,
    ruling: "D-300 item 15 (30 Nov 2026): desktop alerts keep checking about once a minute in a background tab.",
  },
  {
    file: "ward-model.ts",
    name: /^MORNING_ROLLUP_TIME(?:_RANGE)?_MINUTES$/,
    ruling: "D-17 (25 Sept): the 09:30 roll-up, adjustable 08:00 to 11:00, is Josh's own default.",
  },
  {
    file: "ward-model.ts",
    name: /^(?:ED_ACCESS_TARGET_MINUTES|PULL_HOLD_MINUTES|EXTRA_TRAVEL_HOLD_MINUTES|ED_MEDICAL_BED_RELEASE_THRESHOLD_HOURS)$/,
    ruling:
      "Owner-sourced, recorded in tests/ward-legal-figure-guard.test.ts MODEL_CONSTANT_PROVENANCE: ED access " +
      "target (22 Aug), pull hold (answer 35, 17 Sept), extra-travel hold (D-72, 21 Oct), ED medical " +
      "bed-release threshold (FD-19, 30 Aug).",
  },
  {
    file: "ward-operational-defaults.ts",
    name: /./,
    ruling:
      "The named-defaults module (Remove invented data, Branch B): operational times labelled on screen as " +
      "Josh's defaults, not legal limits (sweep question 1, recommended answer taken overnight 26 Sept). " +
      "Its shown text is still scanned; only its declared constants are waived.",
  },
];

/**
 * Files whose shown hour periods Josh ruled on (rule 2 only), relative to WARD_DIR. The D-29 Act
 * period demo table was removed with the demo on 20 Oct 2026 (D-70). The Midland demo team files
 * carry Q142 (1 Nov 2026).
 */
const MIDLAND_DEMO_RULING =
  "Q142 (Josh, 1 Nov 2026): the Midland demo team ported from the locked community mock-up (design/community-team-2026-11; Q126, Q132) may show its demo waits and windows. They are labelled demo data on Midland only, not legal limits.";
const RULED_ON_HOUR_PERIODS: ReadonlyArray<{ file: string; ruling: string }> = [
  { file: "community/team-2026/midland-demo.ts", ruling: MIDLAND_DEMO_RULING },
  { file: "community/team-2026/team-home.tsx", ruling: MIDLAND_DEMO_RULING },
  { file: "community/team-2026/team-referrals.tsx", ruling: MIDLAND_DEMO_RULING },
  { file: "community/team-2026/midland-phone.tsx", ruling: MIDLAND_DEMO_RULING },
];

type Exclusion = { id: string; why: string; whole?: RegExp; strip?: RegExp };

/** Legitimate labels that make no figure claim. A whole-string rule exempts the text; a strip rule
 *  removes only the matched words and re-tests the rest, so another figure in the text is still caught. */
const EXCLUSIONS: readonly Exclusion[] = [
  {
    id: "svg-path",
    why: 'SVG icon path data ("11H2" is a coordinate, not hours).',
    whole: /^[Mm][\d\s.,+eE-]*(?:[MmLlHhVvCcSsQqTtAaZz][\d\s.,+eE-]*)+$/,
  },
  { id: "format-hint", why: "Tells the user how to type a time; not a limit.", strip: /\(24-hour, HH:MM\)/g },
  {
    id: "clock-time",
    why: "A time of day written HHMM hrs, not a window.",
    strip: /\b(?:[01]\d|2[0-3])[0-5]\d hrs\b/g,
  },
  {
    id: "bare-duration",
    why: "A choice, step button, preset or axis tick; the claim would sit in the words beside it, which stay caught.",
    whole: /^(?:[+-]?\d+\s?(?:h|hours?)\+?|NOW \(\+0h\)|(?:Add|Subtract) \d+ hours?|\d+h reference)$/,
  },
  {
    id: "elapsed-band",
    why: "Histogram and filter bands that sort recorded waits; no target, breach or standard is named.",
    whole:
      /^(?:(?:Under|Over) \d+ hours?|\d+ to \d+ hours|\d+ hours or more|Past \d+ hours|Waiting > \d+ h|Sort by over \d+ hours|No open movement here has waited (?:under |over |past )?\d+(?: to \d+)? hours\.)$/,
    strip: /\$\{\w+\} past \d+ hours/g,
  },
  {
    id: "reporting-window",
    why: "The period a count or chart covers, and the code filters on that period.",
    whole:
      /^(?:(?:Discharged|Departures finalized) · 24 h|24-hour arrivals vs dispositions curve|48-Hour (?:Bed )?Movement (?:Horizon )?Timeline|48-Hour Bed Movement Horizon · Click any event bar to select in worklist|Expiring next 8h|Nothing expires in the next 8h)$/,
    strip: /\blast 24 hours\b/g,
  },
  { id: "gauge-end", why: "The two ends of a 0 to 100% scale.", whole: /^(?:0|100)%$/ },
  {
    id: "long-wait-default",
    why: 'Josh, 26 Sept (D-24): "waiting over 24 hours" is his named long-wait default (LONG_WAIT_MINUTES), shown neutral, never a breach. Worded "past 24 hours" since 9 Nov 2026 (Josh).',
    strip: /\bwaiting (?:over|past) 24 hours\b/gi,
  },
  {
    id: "psolis-referral-type",
    why: 'Josh, 7 Nov 2026 (Q393): the webPSOLIS referral type "BREACH RELEASE ORDER" names a legal referral source, not a missed target. This exact value and its label only.',
    whole: /^(?:BREACH RELEASE ORDER|Breach release order)$/,
  },
  {
    id: "internal-name",
    why:
      "A CSS class, element id, test id or state key: an identifier with a hyphen, underscore or inner capital, " +
      'or a single lower-case word (a union value such as "breached"); shown labels are capitalised or sentences.',
    whole: /^(?:(?=[A-Za-z][\w:-]*$)(?=.*(?:[-_:]|[a-z][A-Z]))[\w:-]+|[a-z]+)$/,
  },
];

/** Rule 4 only: constants that are not limits. */
const CONSTANT_EXCLUSIONS: ReadonlyArray<{ id: string; why: string; file?: RegExp; name?: RegExp }> = [
  {
    id: "crew-arrival-ask-gap",
    why: "R2-7-17 (26 Dec 2026): how far the crew's recorded arrival and the check-in may differ before the check-in box asks which is right. The item asked for more than a few minutes; 5 was the build's choice, for Josh to change. Decides whether a question is asked, never shown, not a limit.",
    file: /^ward-crew-arrival-time\.ts$/,
    name: /^CREW_ARRIVAL_ASK_MINUTES$/,
  },
  {
    id: "staff-request-clock-slack",
    why: "How many minutes a staff request may lag the shift start it names before the save falls back to the current shift (D-145); clock slack for a form, never shown, not a limit.",
    file: /^staffing\/staff-requests\.ts$/,
    name: /^STAFF_REQUEST_SHIFT_TOLERANCE_MINUTES$/,
  },
  {
    id: "offline-save-clock-slack",
    why: "H1 (D-210, 14 Nov 2026): how many minutes a signed-in save may take to reach the server and still count as an ordinary save, not one entered offline; clock slack, never shown, not a limit.",
    file: /^ward-offline-entry\.ts$/,
    name: /^OFFLINE_ENTRY_SLACK_MINUTES$/,
  },
  {
    id: "sign-in-ending-lead",
    why: "R-STRUCT-43 and 51 (design lane B, 14 Nov 2026): how long before the sign-in or demo code ends the warning strip shows; a notice lead time, not a clinical limit.",
    file: /^shell\/ward-sign-in-ending\.tsx$/,
    name: /^SIGN_IN_ENDING_WARNING_MS$/,
  },
  {
    id: "slow-connection-timing",
    why: "Item 60 (18 Dec 2026): how long a reply takes before it counts as slow, and how many in a row raise the slow connection note; a network timing gate, never shown as a figure, not a clinical limit.",
    file: /^ward-slow-connection\.ts$/,
    name: /^(?:SLOW_REQUEST_MS|QUICK_REQUEST_MS|SLOW_WINDOW_MS)$/,
  },
  { id: "seed-data", why: "Seed files build made-up records; their times are data, not limits.", file: /-seed\.ts$/ },
  {
    id: "chart-and-day-part",
    why: "Chart spacing, and the midday and 16:00 day-part bins the screen names in its own labels.",
    name: /^(?:CHART_\w+|MIDDAY_MINUTES|LATE_AFTERNOON_MINUTES)$/,
  },
  {
    id: "phone-alert-hold",
    why: "How long an officer or community phone alert id stays live so a failed delivery can be retried (D-80, 24 Oct 2026); never shown, not a limit.",
    file: /^ward-role-alerts\.ts$/,
    name: /^ROLE_ALERT_WINDOW_MINUTES$/,
  },
  {
    id: "save-warning-pause",
    why: "Live audit item 8 (11 Nov 2026): how long a save in flight shows the calm Saving… pill before the reload warning; screen timing, never shown, not a clinical limit.",
    file: /^ward-shared-save-status\.tsx$/,
    name: /^SAVE_WARNING_AFTER_MS$/,
  },
  {
    id: "no-phone-reread",
    why: "How often the Alerts no-phone line is read again while the screen is open; a refresh timer, never shown, not a limit.",
    file: /^alerts\/alerts-desks-no-phone\.tsx$/,
    name: /^REREAD_MS$/,
  },
  {
    id: "focus-hand-over",
    why: "How long a pressed control waits for its answer before the keyboard focus hand-over is given up (REG-160); screen timing, never shown, not a limit.",
    file: /^refocus-if-lost\.ts$/,
    name: /^GIVE_UP_MS$/,
  },
  {
    id: "typing-pause",
    why: "The referral draft's autosave pause (9 Oct 2026): how long typing rests before tab memory is updated; never shown, not a limit.",
    file: /^referrals\/referral-draft-cache\.ts$/,
    name: /^REFERRAL_DRAFT_AUTOSAVE_MS$/,
  },
  {
    id: "pull-second-tap-guard",
    why: "How long a second tap after Pull a bed is ignored, so a double tap cannot land on Release (audit 24-7, CT-22); a UI pause, not a limit.",
    file: /^ward\/ward-arrivals-corridor\.tsx$/,
    name: /^PULL_SECOND_TAP_GUARD_MS$/,
  },
  {
    id: "accept-second-tap-guard",
    why: "How long a second tap after Accept presentation, or after a decision on the referral board, is ignored, so a double tap cannot confirm it or open the next referral (audit CS3-08, STRESS-2 7 Dec 2026); a UI pause, not a limit.",
    file: /^referrals\/(use-referral-match-state\.tsx|referral-tap-guard\.ts)$/,
    name: /^ACCEPT_SECOND_TAP_GUARD_MS$/,
  },
  {
    id: "home-cards-wait",
    why: "How long Home holds its columns for its two early cards before showing anyway (item 13, 11 Nov 2026), so the page does not shift; a loading pause, never shown, not a limit.",
    file: /^coordinator\/home-cards-settled\.ts$/,
    name: /^HOME_CARDS_WAIT_MS$/,
  },
  {
    id: "recovery-verifier-lifetime",
    why: "How long this browser keeps the one-use PKCE secret for a password recovery link it asked for (SEC-2, Josh, 6 Nov 2026); a sign-in security timer, never shown, not a clinical limit.",
    file: /^ward-auth-link\.ts$/,
    name: /^WARD_RECOVERY_VERIFIER_LIFETIME_MS$/,
  },
  {
    id: "repeat-tap-window",
    why: "How long the same action asked for again gets the first one's answer, so a double tap records once (Tier 1 item 2, Josh, 4 Nov 2026); a UI pause, not a limit.",
    file: /^ward-repeat-tap-guard\.ts$/,
    name: /^REPEAT_TAP_WINDOW_MS$/,
  },
  {
    id: "loading-note-slow-pause",
    why: "How long the first load waits for the page code before the loading note offers Reload (pre-launch review E2, Q274, 2 Nov 2026); a UI pause, not a limit.",
    file: /^shell\/ward-loading-note-early\.ts$/,
    name: /^WARD_LOADING_SLOW_MS$/,
  },
  {
    id: "offline-prefetch-fresh",
    why: "How long a page the router fetched in full may open offline, kept under Next's 5-minute client cache (pre-launch review E1, Q273, 2 Nov 2026); a cache window, not a limit.",
    file: /^shell\/ward-offline-links\.tsx$/,
    name: /^OFFLINE_PREFETCH_FRESH_MS$/,
  },
  {
    id: "restore-notice-pause",
    why: "How long the routine restored-save notice stays before it hides itself (simplification A3, 19 Oct 2026); a UI pause, not a limit.",
    file: /^shell\/ward-recovery-notice\.tsx$/,
    name: /^ROUTINE_NOTICE_MS$/,
  },
  {
    id: "snapshot-feedback-pause",
    why: 'How long the downtime pack shows "Taking snapshot" before the new time (v10, 10 Oct 2026); a UI pause, not a limit.',
    file: /^reports\/downtime-pack-screen\.tsx$/,
    name: /^TAKING_MS$/,
  },
  {
    id: "stale-cycle-cap",
    why: "Engine item 9 (1 Dec 2026): the longest read cycle the Not updating cue waits two of, so a slow healthy link does not flicker and a long outage cannot hide the next; never shown, not a clinical limit.",
    file: /^ward-shared-stale-limit\.ts$/,
    name: /^MAX_OBSERVED_CYCLE_MS$/,
  },
  {
    id: "connecting-stall-pause",
    why: 'How long "Opening Ward Flow" waits before it offers Reconnect (#805, 27 Oct 2026), matching the shared client\'s 15-second request timeout; a UI pause, not a limit.',
    file: /^ward-shared-access\.tsx$/,
    name: /^CONNECTING_STALL_MS$/,
  },
  {
    id: "early-header-tap",
    why: "Early header tap replay (11 Oct 2026): how old a pre-hydration tap may be and how long React gets to replay it first; never shown, not a limit.",
    file: /^shell\/ward-early-tap\.ts$/,
    name: /^(?:EARLY_TAP_MAX_AGE_MS|SETTLE_MS)$/,
  },
  {
    id: "handover-just-held",
    why: "How long after 07:00, 15:00 and 23:00 the Handover page still opens on the handover just held (master audit M19, D-129); which page opens, never shown, not a limit.",
    file: /^handover\/handover-model\.ts$/,
    name: /^JUST_HELD_HANDOVER_MINUTES$/,
  },
  {
    id: "back-online-spread",
    why: "Back online, each desk reads again after a random part of this spread so they do not all ask at once (master audit M69, D-129); network pacing, never shown, not a limit.",
    file: /^ward-shared-pacing\.ts$/,
    name: /^ONLINE_SPREAD_MS$/,
  },
  {
    id: "limited-resend-busy-retry",
    why: "A save resend that falls due after a 429 while a read is in flight waits this long and tries again (master audit M53 review fix, D-129); network pacing, never shown, not a limit.",
    file: /^ward-shared-pacing\.ts$/,
    name: /^BUSY_RETRY_MS$/,
  },
  {
    id: "shared-full-read-pace",
    why: "Shared mode (audit F-04, 19 Oct 2026): how often a desk re-reads its whole part of the workspace between lean polls; network pacing, never shown, not a limit.",
    file: /^ward-shared-client\.ts$/,
    name: /^FULL_READ_EVERY_MS$/,
  },
  {
    id: "tour-find-wait",
    why: "The role tour (22 Oct 2026) and Help's Show me (26 Oct 2026), which share one spotlight (help/ward-spotlight.ts): how long a step waits for its control to draw before showing without it, how often the spotlight re-measures, and how long auto-start waits for the desk's access to settle; never shown, not limits.",
    file: /^help\/(?:(?:ward-tour(?:-auto-start)?|ward-show-me)\.tsx|ward-spotlight\.ts)$/,
    name: /^(?:FIND_TIMEOUT_MS|REMEASURE_MS|TOUR_SETTLE_MS)$/,
  },
  {
    id: "referral-still-open-pace",
    why: "Also open on (FR-14, 26 Dec 2026): how often an open referral tells the server it is still open; network pacing, never shown, not a limit.",
    file: /^referrals\/referral-also-open\.tsx$/,
    name: /^STILL_OPEN_MS$/,
  },
  {
    id: "governance-refusals-read-pace",
    why: "Refused saves in Governance (R2-15-04, 26 Dec 2026): how often, and how far back, the open page reads the server's audit; network pacing, never shown, not a limit.",
    file: /^use-governance-refusals\.ts$/,
    name: /^(?:READ_EVERY_MS|FIRST_READ_MS)$/,
  },
  {
    id: "governance-access-read-pace",
    why: "Governance's break glass rows (D-80 item 14, 24 Oct 2026): how often the open page reads the server's openings again; network pacing, never shown, not a limit.",
    file: /^use-governance-access-review\.ts$/,
    name: /^READ_EVERY_MS$/,
  },
  {
    id: "forecast-history-read-pace",
    why: "Shared forecast history (proposal 013, 27 Oct 2026): how often an open forecast view reads the desk's track record again, since another device's entry does not change the workspace revision; network pacing, never shown, not a limit.",
    file: /^forecast\/forecast-shared-history\.ts$/,
    name: /^READ_EVERY_MS$/,
  },
  {
    id: "desk-switch-wait",
    why: "Go to a desk (23 Oct 2026): how long the page a switch leaves says the desk is opening before the closed screen returns; a UI wait, never shown, not a limit.",
    file: /^settings\/operator-switcher-modal\.tsx$/,
    name: /^DESK_SWITCH_WAIT_MS$/,
  },
  {
    id: "activity-audit-read-pace",
    why: "The Activity feed's server audit (P056, 27 Oct 2026): how often an open shell reads the desk's audit again, so another computer's change appears; network pacing, never shown, not a limit.",
    file: /^shell\/ward-desk-audit\.ts$/,
    name: /^ACTIVITY_AUDIT_REFRESH_MS$/,
  },
  {
    id: "account-memory-save-delay",
    why: "Help account memory (#1410, 4 Nov 2026): the 1 second pause before a change is saved; save delay, not a clinical time limit.",
    file: /^help\/ward-help-account-memory\.tsx$/,
    name: /^SEND_AFTER_MS$/,
  },
  {
    id: "leave-demo-pass-deadline",
    why: "Live audit item 22 (11 Nov 2026): how long Leave the demo waits for the server to end the front door's pass before saying it could not end; network deadline, never shown, not a clinical limit.",
    file: /^front-door\/front-door-pass-client\.ts$/,
    name: /^END_PASS_DEADLINE_MS$/,
  },
  {
    id: "server-away-check-timeout",
    why: "Audit 4 A4-05 (13 Nov 2026): how long the quick server check before a full page load may take before the server counts as away and the offline note shows; network deadline, never shown, not a clinical limit.",
    file: /^shell\/ward-offline-links\.tsx$/,
    name: /^SERVER_CHECK_TIMEOUT_MS$/,
  },
  {
    id: "drawer-closing-back-timeout",
    why: "How long a bar drawer that already closed waits for its own history Back to land before it stops holding other opens (Josh, 16 Nov 2026: the close was slow to answer); a UI wait, never shown, not a clinical limit.",
    file: /^shell\/ward-bar-model\.ts$/,
    name: /^CLOSING_BACK_TIMEOUT_MS$/,
  },
  {
    id: "tv-lock-fallback-wait",
    why: "F-65 (A14-24): how long a browser locked as a TV waits for its TV view to draw its own Unlock before the stand-in Unlock shows; a UI wait, never shown, not a clinical limit.",
    file: /^bed-meeting\/tv-lock-fallback-host\.tsx$/,
    name: /^TV_LOCK_FALLBACK_WAIT_MS$/,
  },
  {
    id: "demo-planned-move-window",
    why: "Synthetic demo data (owner, 26 Sept 2026; A16-20, 13 Nov 2026): the 48-hour window the seed's sample planned move times stay inside; demo record times, like the seed files, never a limit.",
    file: /^ward-demo-planned-moves\.ts$/,
    name: /^HORIZON_MINUTES$/,
  },
  {
    id: "demo-network-pull-timing",
    why: "Synthetic demo data (A16-13, 13 Nov 2026): when the demo network's sample acceptances and pulls are timed against each journey, and how far ahead its lapsing hold's limit falls; demo record times, like the seed files, never a limit. The hold itself is read from the configuration.",
    file: /^ward-demo-network\.ts$/,
    name: /^(?:ACCEPTED_AFTER_ARRIVAL|PULLED_AFTER_ACCEPTANCE|LAPSING_HOLD_LEFT)_MINUTES$/,
  },
];

export const BREACH = /\bbreach(?:es|ed|ing)?\b/i;
export const HOUR_WINDOW = /(?:^|[^\w.-])[<>]?\s*\d+(?:\.\d+)?\s*-?\s*(?:h|hrs?|hours?)\b/i;
/** In JSX text any typed percentage; in a string only one followed by words, so CSS ("100%") is not read. */
export const PERCENT_JSX = /(?:^|[^\w.])\d{1,3}(?:\.\d+)?\s*%/;
export const PERCENT_STRING = /(?:^|[^\w.])\d{1,3}(?:\.\d+)?\s*%\s+[A-Za-z]{2,}/;
export const TIME_CONSTANT = /\b(?:const|let)\s+([A-Z][A-Z0-9_]*(?:MINUTES|HOURS|_MS)[A-Z0-9_]*)\b[^=\n]*=\s*[\d(]/;

function collect(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...collect(full));
    else if (extname(entry) === ".ts" || extname(entry) === ".tsx") out.push(full);
  }
  return out;
}

/** Strips comments; `://` inside a string is kept so a URL is not read as a comment. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

// `&gt;` and `&lt;` decode to look-alike characters so a decoded ">24h" does not end the JSX text it sits in.
const ENTITIES: Record<string, string> = {
  gt: "＞",
  lt: "＜",
  amp: "&",
  mdash: "—",
  ndash: "–",
  middot: "·",
  nbsp: " ",
};
function decodeEntities(text: string): string {
  return text.replace(/&(\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole);
}

/** Text a screen could show, read from the TypeScript syntax tree so comments, code and the quote
 *  characters inside templates can never be mistaken for text: string literals, the literal parts of
 *  template strings (expressions removed), and JSX text with HTML entities decoded. */
function shownText(file: string, source: string): { strings: string[]; jsxText: string[] } {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, kind);
  const strings: string[] = [];
  const jsxText: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) strings.push(node.text);
    else if (ts.isTemplateExpression(node))
      strings.push([node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" "));
    else if (ts.isJsxText(node) && /[A-Za-z%]/.test(node.text)) jsxText.push(decodeEntities(node.text));
    else if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer))
      strings.push(decodeEntities(node.initializer.text));
    if (!(ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)))
      ts.forEachChild(node, visit);
  };
  visit(root);
  return { strings, jsxText };
}

function afterExclusions(text: string): string {
  let rest = text.trim();
  for (const rule of EXCLUSIONS) {
    if (rule.whole?.test(rest)) return "";
    if (rule.strip) rest = rest.replace(rule.strip, "").trim();
  }
  return rest;
}

export type Offence = { file: string; rule: string; text: string };
const clip = (text: string) => text.trim().replace(/\s+/g, " ").slice(0, 80);

export function offencesIn(file: string, source: string): Offence[] {
  const out: Offence[] = [];
  const { strings, jsxText } = shownText(file, source);
  for (const raw of [...strings, ...jsxText]) {
    const text = afterExclusions(raw);
    if (!text) continue;
    if (BREACH.test(text)) out.push({ file, rule: "breach", text: clip(raw) });
    if (HOUR_WINDOW.test(text) && !RULED_ON_HOUR_PERIODS.some((entry) => entry.file === file))
      out.push({ file, rule: "hour window", text: clip(raw) });
  }
  for (const raw of strings) {
    const text = afterExclusions(raw);
    if (text && PERCENT_STRING.test(text)) out.push({ file, rule: "typed percentage", text: clip(raw) });
  }
  for (const raw of jsxText) {
    const text = afterExclusions(raw);
    if (text && PERCENT_JSX.test(text)) out.push({ file, rule: "typed percentage", text: clip(raw) });
  }
  for (const line of withoutComments(source).split("\n")) {
    const name = TIME_CONSTANT.exec(line)?.[1];
    if (!name) continue;
    if (RULED_ON.some((entry) => entry.file === file && entry.name.test(name))) continue;
    // A rule with both a file and a name applies only to that name in that file.
    if (
      CONSTANT_EXCLUSIONS.some(
        (rule) =>
          (rule.file !== undefined || rule.name !== undefined) &&
          (rule.file === undefined || rule.file.test(file)) &&
          (rule.name === undefined || rule.name.test(name)),
      )
    )
      continue;
    out.push({ file, rule: "time constant", text: clip(line) });
  }
  return out;
}

const key = (o: Offence) => `${o.file} | ${o.rule} | ${o.text}`;

describe("no invented figures on a Ward Flow screen", () => {
  it("each detector catches the sweep's own examples, including through entities (anti-vacuity)", () => {
    const planted = [
      'export const A = () => <p title="Access Target Breach">24h</p>;',
      "export const B = () => <span>Breaching (&gt;24h)</span>;",
      'export const C = { label: "90.0% Benchmark Target" };',
      "export const D = () => <p>100% Rostered Capacity {x}</p>;",
      "const WA_ED_EXTENDED_WAIT_MINUTES = 480;",
    ].join("\n");
    // A's bare "24h" is an excluded axis-style duration; its title's "Breach" is not.
    expect(
      offencesIn("planted.tsx", planted)
        .map((o) => o.rule)
        .sort(),
    ).toEqual(["breach", "breach", "hour window", "time constant", "typed percentage", "typed percentage"]);
  });

  it("does not read comments, identifiers, CSS or the excluded labels", () => {
    const clean = [
      "// a breach at 24h",
      "const isBreachLike = breachCount;",
      'const style = { width: "100%" };',
      'const cls = "ward-breach-badge";',
      "export const E = () => <p>Estimated time (24-hour, HH:MM)</p>;",
      'const bands = ["Under 4 hours", "12 to 24 hours"];',
    ].join("\n");
    expect(offencesIn("clean.tsx", clean)).toEqual([]);
  });

  it("excludes only the relocated technical autosave timer, not clinical constants or shown claims", () => {
    const file = "referrals/referral-draft-cache.ts";
    const timer = "export const REFERRAL_DRAFT_AUTOSAVE_MS = 500;";
    expect(offencesIn(file, timer)).toEqual([]);
    expect(offencesIn("referrals/referral-draft-store.ts", timer).map((hit) => hit.rule)).toEqual(["time constant"]);
    expect(offencesIn(file, "const CLINICAL_WAIT_MINUTES = 480;").map((hit) => hit.rule)).toEqual(["time constant"]);
    expect(offencesIn(file, 'export const claim = "Target within 24 hours";').map((hit) => hit.rule)).toEqual([
      "hour window",
    ]);
  });

  it("keeps the to-do list honest: no breach entries, and it never grows", () => {
    expect(todo.filter((entry) => entry.rule === "breach")).toEqual([]);
    expect(todo.length).toBeLessThanOrEqual(MAX_TODO);
    for (const entry of todo) expect(entry.owner, key(entry)).toBeTruthy();
  });

  it("finds no invented figure that is not already on the to-do list, and no stale to-do line", () => {
    const found = collect(WARD_DIR).flatMap((full) =>
      offencesIn(relative(WARD_DIR, full).replaceAll("\\", "/"), readFileSync(full, "utf8")),
    );
    const listed = new Set(todo.map(key));
    const foundKeys = new Set(found.map(key));
    expect(
      [...foundKeys].filter((k) => !listed.has(k)).sort(),
      "A new invented figure is on a Ward Flow screen. Remove it or derive it from the record; never add it to the to-do list.",
    ).toEqual([]);
    expect(
      [...listed].filter((k) => !foundKeys.has(k)).sort(),
      "A to-do line no longer matches any hit: the figure has gone, so delete the line (the list only shrinks).",
    ).toEqual([]);
    // Parses every ward screen with the TypeScript compiler: about 7 s locally, but it passed 30 s on a busy CI shard.
  }, 120_000);
});
