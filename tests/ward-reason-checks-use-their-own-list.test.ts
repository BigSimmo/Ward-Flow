import { readFileSync } from "node:fs";

import path from "node:path";

import { describe, expect, it } from "vitest";

import { scanReducerReasonChecks } from "./helpers/ward-reducer-reason-checks";

/**
 * ═══ EVERY REASON CHECK VALIDATES AGAINST ITS OWN EVENT'S LIST ═══
 *
 * 🔴 **A CHECK AGAINST THE WRONG LIST LOOKS EXACTLY LIKE A WORKING CHECK.** It is present, it
 * refuses things, it has a message naming a real constant — and it accepts reasons the event may
 * never carry while refusing ones it must. Nothing about reading the line tells you which list it
 * should have named; you have to compare it against the event.
 *
 * ⚠️ **AND TWO EVENTS SHARING ONE LIST IS LEGITIMATE HERE, WHICH IS WHAT MAKES THE EYEBALL CHECK
 * UNRELIABLE.** `STEP_BACK_REASONS` is validated twice — by `STEP_BACK_STAGE` and by
 * `WITHDRAW_ACCEPTANCE`, which reuses it by owner ruling 1 of 2026-09-04 rather than having a list
 * of its own. So "the same constant appears on two different events" is CORRECT here and would be a
 * defect elsewhere. A reader scanning for duplicates finds a true positive that is not a bug.
 *
 * ⚠️ **THE EXPECTATION IS DERIVED FROM THE EVENT'S OWN TYPE, NEVER HAND-LISTED.** Each event
 * declares `reason: SomeReason`, and each reason type has exactly one runtime list. A sixth event
 * added tomorrow with a check against the wrong list fails here without anybody updating a table —
 * which a hand-written pairing would not do, because the person adding the event would update it.
 *
 * ⚠️ **THIS FILE READS SOURCE AS TEXT**, so `npm run test:focused` cannot select it from an import
 * graph. It runs in the full suite.
 */

const REDUCERS = [
  "src/components/ward-management/ward-flow-reducer.ts",
  // Stream D (9 Oct 2026): planned-admission events live in their own reducer module.
  "src/components/ward-management/capacity/planned-admissions-reducer.ts",
  // Stream A, 9 Oct 2026: SNOOZE_INBOX_ITEM's membership check lives in the inbox reducer it
  // delegates to, not in the main switch — scan both so a missing check cannot hide there.
  "src/components/ward-management/ward-inbox-reducer.ts",
  // Global alerts (10 Oct 2026): REPLY_BROADCAST_ALERT's check lives in the broadcast reducer.
  "src/components/ward-management/alerts/ward-broadcast-reducer.ts",
  // 15 Oct 2026: the RECORD_* and UNDO_* cases moved out of the main reducer unchanged.
  "src/components/ward-management/ward-flow-record-events.ts",
  // 23 Oct 2026: RECORD_LEGAL_FORM_EXPIRY's correction reason check lives in the legal-form record cases.
  "src/components/ward-management/ward-flow-record-legal-events.ts",
  "src/components/ward-management/ward-flow-undo-events.ts",
  // 16 Oct 2026: the referral, placement, transport and bed cases moved out the same way.
  "src/components/ward-management/ward-flow-referral-send-events.ts",
  "src/components/ward-management/ward-flow-referral-answer-events.ts",
  "src/components/ward-management/ward-flow-placement-events.ts",
  "src/components/ward-management/ward-flow-transport-events.ts",
  "src/components/ward-management/ward-flow-bed-events.ts",
  // Smart features idea 7 (19 Oct 2026): ward closure's reason check.
  "src/components/ward-management/ward-flow-ward-closure-events.ts",
  // H-0978 / WS-15 (26 Oct 2026): one exact bed's closure reason check.
  "src/components/ward-management/ward-flow-bed-closure-events.ts",
  // Smart features idea 5 (19 Oct 2026): the bed meeting action's list check.
  "src/components/ward-management/ward-flow-bed-meeting-events.ts",
] as const;
const EVENTS = "src/components/ward-management/ward-flow-events.ts";
// 27 Oct 2026: the inbox events, SNOOZE_INBOX_ITEM's reason among them, moved here (H-0283).
const INBOX_EVENTS = "src/components/ward-management/ward-inbox-events.ts";

/** The event union's source, read from both files that declare it. */
function eventsSource(): string {
  return [EVENTS, INBOX_EVENTS].map((file) => readFileSync(file, "utf8")).join("\n");
}

/**
 * The one runtime list each reason TYPE is spelled by. This is the only hand-written thing here,
 * and it is a naming fact rather than a per-event decision — the pairing that could actually drift
 * (which event checks which list) is derived below.
 */
const LIST_FOR_TYPE: Readonly<Record<string, string>> = {
  ReferralDeclineReason: "REFERRAL_DECLINE_REASONS",
  ReleasePullReason: "RELEASE_PULL_REASONS",
  CancelTransportReason: "CANCEL_TRANSPORT_REASONS",
  StepBackReason: "STEP_BACK_REASONS",
  DeclineReason: "DECLINE_REASONS",
  UrgencyChangeReason: "URGENCY_CHANGE_REASONS",
  LegalStatusChangeReason: "LEGAL_STATUS_CHANGE_REASONS",
  StopTransportReason: "STOP_TRANSPORT_REASONS",
  // Added 2026-09-17 with FLAG_MOVEMENT_URGENT's new `reason` field (item 37) — the same
  // consequential edit every other reason-carrying event required of this file.
  UrgentMarkReason: "URGENT_MARK_REASONS",
  // RA1 (item 18, 2026-09-17): WITHDRAW_WARD_REQUEST's own §2 list.
  WardRequestWithdrawalReason: "WARD_REQUEST_WITHDRAWAL_REASONS",
  // T4 (2026-09-17 build plan): CORRECT_LEGAL_FORM_RECEIPT's own fixed correction reasons.
  LegalFormReceiptCorrectionReason: "LEGAL_FORM_RECEIPT_CORRECTION_REASONS",
  // Wave 4 diversions (T4a): RECORD_DIVERSION's own fixed list.
  DiversionReason: "DIVERSION_REASONS",
  // Stream D (9 Oct 2026): planned admission book/change and cancel reasons.
  PlannedAdmissionReason: "PLANNED_ADMISSION_REASONS",
  PlannedAdmissionCancelReason: "PLANNED_ADMISSION_CANCEL_REASONS",
  // Stream A, 9 Oct 2026: SNOOZE_INBOX_ITEM's closed snooze-reason list.
  InboxSnoozeReason: "SNOOZE_REASON_IDS",
  DischargeDelayClearReason: "DISCHARGE_DELAY_CLEAR_REASONS",
  // D-339 extra (3 Dec 2026): UPDATE_EXPECTED_DISCHARGE's optional reason for moving the date.
  DelayedDischargeReason: "DELAYED_DISCHARGE_REASONS",
  // Smart features idea 7 (19 Oct 2026): CLOSE_WARD_TO_ADMISSIONS's fixed closure reasons.
  WardClosureReason: "WARD_CLOSURE_REASON_IDS",
  // RECORD_LEGAL_FORM_EXPIRY's optional `correction.reason` (23 Oct 2026): fixed paper-correction reasons.
  LegalFormExpiryCorrectionReason: "PAPER_EXPIRY_CORRECTION_REASONS",
};

/** Strips comments so prose naming a constant cannot be read as code naming it. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//gu, " ").replace(/\/\/[^\n]*/gu, " ");
}

/** Every `case "X":` in one reducer file, with the file-local line it starts on. */
function reducerCasesIn(path: string): Array<{ name: string; line: number }> {
  const lines = stripComments(readFileSync(path, "utf8")).split("\n");
  const found: Array<{ name: string; line: number }> = [];
  lines.forEach((text, index) => {
    const match = /case "([A-Z][A-Z0-9_]*)":/u.exec(text);
    if (match) found.push({ name: match[1], line: index });
  });
  return found;
}

/** Every `case "X":` across the reducers this guard watches. */
function reducerCases(): Array<{ name: string; line: number }> {
  return REDUCERS.flatMap((path) => reducerCasesIn(path));
}

/** Every membership check on an event reason, attributed to the case it sits inside. */
function reasonChecks(): Array<{ event: string; list: string }> {
  const checks: Array<{ event: string; list: string }> = [];
  for (const path of REDUCERS) {
    const lines = stripComments(readFileSync(path, "utf8")).split("\n");
    const cases = reducerCasesIn(path);
    lines.forEach((text, index) => {
      const match = /!([A-Z][A-Z0-9_]*)\.includes\((?:event|correction)\.reason\)/u.exec(text);
      if (!match) return;
      const owning = [...cases].reverse().find((entry) => entry.line < index);
      checks.push({ event: owning?.name ?? "(no enclosing case)", list: match[1] });
    });
  }
  return checks;
}

/** The reason TYPE each event declares, read from the event union itself. */
function reasonTypeOf(eventName: string): string | undefined {
  const source = stripComments(eventsSource());
  const start = source.indexOf(`type: "${eventName}";`);
  if (start < 0) return undefined;
  /*
   * 🔴 **BOUNDED TO THIS UNION MEMBER, AND THE FIRST DRAFT WAS NOT.** It read 2000 characters
   * forward and took the first `reason:` it found — which, for a member that has none, is the NEXT
   * member's field. That reported **39 events** as declaring a reason and lacking a check, in a
   * file with five reason-carrying events. **A scan that runs past its own boundary produces
   * confident, specific, entirely wrong findings**, and the volume is what gave it away.
   *
   * The next `type: "` discriminant is where the next member begins, so it is the boundary.
   */
  const header = `type: "${eventName}";`;
  const after = source.slice(start + header.length);
  const nextMember = after.indexOf('type: "');
  const member = nextMember < 0 ? after : after.slice(0, nextMember);
  // `?` is optional: RECORD_REFERRER_WITHDRAWAL's `reason?: WardRequestWithdrawalReason` (owner
  // ruling 11, 2026-09-17) is the first OPTIONAL reason field with a runtime check behind it — the
  // field is required only when `destinationKind` is given (see that event's own doc comment).
  // Without the `?`, this scan reported it as declaring no reason field at all, which reads
  // identically to a check with nothing to validate against.
  const match = /\breason\??:\s*([A-Za-z]+)\s*;/u.exec(member);
  const type = match?.[1];
  // `reason?: string` (REFER_TO_COMMUNITY_TEAM) is free text, never a closed vocabulary — there is
  // no list for it to be checked against, and none is expected. Excluded here rather than left for
  // `LIST_FOR_TYPE` to reject, because that path is for a NAMED reason type nobody registered yet,
  // not for a field that was never meant to have one. Widening the `?` above (this round) would
  // otherwise have newly counted it as an unchecked reason-carrying event.
  return type === "string" ? undefined : type;
}

describe("reason membership checks", () => {
  it("covers every runtime-imported reducer module the scanner finds a reason check in", () => {
    /*
     * The REDUCERS list above is hand-kept. If a reason-validating handler moves into another
     * runtime-imported reducer, the scanner follows the import while the list does not, so the
     * scanner's own checks are held to the same event-derived lists here.
     */
    const scanned = scanReducerReasonChecks(REDUCERS[0]);
    expect(scanned.checks.length, "the scanner found no reason checks").toBeGreaterThanOrEqual(5);
    const wrong: string[] = [];
    for (const check of scanned.checks) {
      const type = reasonTypeOf(check.event);
      const expectedList = type === undefined ? undefined : LIST_FOR_TYPE[type];
      if (check.list !== expectedList)
        wrong.push(`${check.event}: validates against ${check.list}, expected ${expectedList ?? "(no reason type)"}`);
    }
    expect(wrong).toEqual([]);
    const listed = new Set(REDUCERS.map((file) => path.normalize(file)));
    const unlisted = scanned.sources.filter(
      (file) => !listed.has(file) && /\.includes\(\s*event\.reason/u.test(stripComments(readFileSync(file, "utf8"))),
    );
    expect(unlisted, "a runtime-imported reducer validates reasons but is missing from REDUCERS").toEqual([]);
  });

  it("walks a real reducer, so the checks below are not ranging over nothing", () => {
    /*
     * ⚠️ Floors on the POPULATION. If the scan's pattern stops matching — a reformat putting the
     * check on two lines, a rename of `event.reason` — every assertion below passes over an empty
     * list, which reads exactly like a codebase with no mistakes in it.
     */
    const cases = reducerCases();
    expect(cases.length, "no reducer cases parsed").toBeGreaterThan(40);
    expect(
      reasonChecks().length,
      "no reason checks parsed; the scan pattern has stopped matching",
    ).toBeGreaterThanOrEqual(5);
  });

  it("🔴 checks each event's reason against the list that event's own type names", () => {
    const wrong: string[] = [];
    for (const check of reasonChecks()) {
      const type = reasonTypeOf(check.event);
      if (type === undefined) {
        wrong.push(`${check.event}: a reason check exists but the event declares no reason field`);
        continue;
      }
      const expectedList = LIST_FOR_TYPE[type];
      if (expectedList === undefined) {
        wrong.push(`${check.event}: reason type ${type} has no known runtime list — add it to LIST_FOR_TYPE`);
        continue;
      }
      if (check.list !== expectedList) {
        wrong.push(`${check.event}: declares ${type} but validates against ${check.list}, expected ${expectedList}`);
      }
    }
    expect(
      wrong,
      "a reason check names a list its event does not use. A check against the wrong list refuses " +
        "valid reasons and accepts invalid ones while looking exactly like a working check.",
    ).toEqual([]);
  });

  it("⚠️ leaves no reason-carrying event without a check at all", () => {
    /*
     * 🔴 **THE OTHER DIRECTION, AND THE ONE THAT WAS ACTUALLY BROKEN.** `RELEASE_PULL` had no
     * runtime check until 2026-09-06 — the only one of five without — and accepted a reason that is
     * not a member, silently, with every test green because `vitest run` involves no `tsc`. The
     * test above cannot see that: an absent check has no wrong list to report.
     *
     * Derived from the events file, so a sixth reason-carrying event ships red until it has one.
     */
    const source = stripComments(eventsSource());
    const carryReason = [...source.matchAll(/type: "([A-Z][A-Z0-9_]*)";/gu)]
      .map((match) => match[1])
      .filter((name) => reasonTypeOf(name) !== undefined);
    const checked = new Set(reasonChecks().map((check) => check.event));

    expect(carryReason.length, "no reason-carrying events found, so this checked nothing").toBeGreaterThanOrEqual(5);
    expect(
      carryReason.filter((name) => !checked.has(name)),
      "these events declare a reason and the reducer never checks it is a member of anything. A " +
        "type-only requirement passes `vitest run` with no `tsc` involved.",
    ).toEqual([]);
  });

  it("control: the scan can tell a right pairing from a wrong one", () => {
    /*
     * ⚠️ **WITHOUT THIS, BOTH ASSERTIONS ABOVE PASS AGAINST A SCAN THAT MATCHES NOTHING OR
     * ATTRIBUTES EVERYTHING TO ONE CASE.** Checks the two properties the attribution rests on:
     * every check lands inside a named case, and the checks are spread across several events rather
     * than collapsing onto whichever case happens to be first.
     */
    const checks = reasonChecks();
    expect(checks.every((check) => /^[A-Z][A-Z0-9_]*$/u.test(check.event))).toBe(true);
    expect(new Set(checks.map((check) => check.event)).size, "every check was attributed to one case").toBeGreaterThan(
      3,
    );
    // And a comment naming a constant must not be counted as a check.
    expect(reasonChecks().length).toBe(
      REDUCERS.flatMap((path) =>
        readFileSync(path, "utf8")
          .split("\n")
          .filter(
            (line) =>
              !line.trim().startsWith("*") &&
              /!([A-Z][A-Z0-9_]*)\.includes\((?:event|correction)\.reason\)/u.test(line),
          ),
      ).length,
    );
  });
});
