"use client";

import { ArrowRightLeft, ClipboardList, Clock, Fingerprint, History, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useContext, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";

import { OverrideRegister } from "@/components/ward-management/override-register";
import { seededOverrideEntries } from "@/components/ward-management/ward-governance-seed";
import { allOverrides } from "@/components/ward-management/ward-derivations";
import { allReferralOverrides } from "@/components/ward-management/ward-referral-overrides";
import {
  formatInstant,
  formatInstantWithDay,
  formatSheetMoment,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { usePatientNameDisplay } from "@/components/ward-management/ward-discreet-names";
import { ListShareMenu } from "@/components/ward-management/ward-list-share-menu";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { WardFlowContext, useOptionalWardFlowSelect } from "./ward-flow-provider";
import { auditEventByLabel, auditEventInRange, auditExportLines } from "./governance-audit-filter";
import { useEffectiveWardAccess } from "./shell/ward-access-store";
import eventList from "./governance-event-list.module.css";
import type { WardCommandOutcome } from "./ward-shared-client";
import type { AuditCategory, AuditEvent, AuditReview } from "./ward-audit";
import { reviewHistoryLookup } from "./governance-review-history";
import { UNDO_TOAST_MS } from "./ward-operational-defaults";
import { PATIENT_CHRONOLOGY_HREF } from "./reports/report-routes";
import {
  BarList,
  Button,
  Card,
  CardBody,
  CardFoot,
  CardHead,
  Count,
  DateField,
  Field,
  FolderTabs,
  Hero,
  HeroAct,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  ListPicker,
  LiveChip,
  Segmented,
  folderTabClasses,
  Select,
  Sheet,
  StatusGlyph,
  TextInput,
  Textarea,
  buttonClass,
  cx,
  tableClasses,
  useIsPhone,
  useOptionalToast,
  useIsTabletPortrait,
} from "@/components/wf";

import { GovernanceRestrictiveRegister } from "./governance-restrictive-register";
import thirdEdition from "./governance-third-edition.module.css";
import pageTop from "./page-top-title.module.css";
import { EventDetail, EventTable } from "./governance-event-detail";
import { GovernancePhone } from "./governance-phone";
import { EverythingTodayGroup } from "./review/todays-review-screen";
import {
  REVIEWING_ROLES,
  accessRequestsWaitingText,
  actionLabels,
  actor,
  categoryLabels,
  isReviewableEvent,
  outcomeLabels,
  readGovernanceEvents,
  reviewLabels,
  isRecordedOverride,
  sessionOverrideSentence,
  subjectLabel,
  subjectPerson,
  type GovernanceTab,
  type ReviewChip,
  type WorkbenchProps,
} from "./governance-shared";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import { GAP_KEYS, GAP_LABEL, GapPill, cellTone, siteGaps } from "./governance-site-gaps";
import { coverEvents, isPattern, openingEvents, viewsOfRecord } from "./governance-access-review";
import { WhoOpenedList } from "./governance-record-views";
import { AccessLog } from "./settings/access-log";
import { RoleChangeLog } from "./settings/role-change-log";
import { deskHidesPart } from "./desk-inapplicable-parts";
import { useOpenAccessRequestCount } from "./settings/access-settings";
import { useGovernanceRefusals } from "./use-governance-refusals";
import { useGovernanceAccessReview } from "./use-governance-access-review";

export { EventFacts } from "./governance-event-facts";

/**
 * TWO NEW GOVERNANCE PANELS — built to sit inside `GovernanceView`
 * (`ward-management-modes.tsx:264-455`), but not wired in from this file. `ward-management-modes.tsx`
 * is a shared file (it also carries `QueueView` and `ExceptionsView`), and this task's brief
 * forbids editing a shared file directly — the exact two-JSX-block, one-import wiring edit is
 * handed back in the build report rather than applied here.
 *
 * Both panels answer the drawing's `governance-third-edition.html` two-tab register concept
 * (`renderRegister`/`renderAccess`, `:5739-5815`) using only data this codebase actually has —
 * see each panel's own comment for exactly what was left out and why.
 */

/**
 * "OVERRIDES REGISTER" — the honest half of the drawing's "Overrides for review" tab.
 *
 * The drawing's tab claims a `reviewed`/`unreviewed` split and a "Gate overridden" field
 * (`governance-third-edition.html:5745,5762-5764`). Neither exists on `Override`
 * (`ward-model.ts:508-517`): it carries `at`, `by` (a role), `reason` (one of the fixed
 * `OVERRIDE_REASONS`) and `unitIds`, and nothing marks one override as reviewed. So this panel
 * does NOT claim to be a review queue — it is titled "Overrides register" and shows every
 * override ever recorded, network-wide, using the exact same unrestricted read
 * (`allOverrides`, `ward-derivations.ts:1174`) and the exact same read-only render component
 * (`OverrideRegister`, `override-register.tsx`) the coordinator's exception drawer already uses.
 * Nothing here is invented: on the seeded fixture (48 movements, every `overrides: []`) this
 * panel renders `OverrideRegister`'s own true empty state, and it starts showing real rows the
 * moment a coordinator screen dispatches `REFER_TO_UNITS` with an `overrideReason` — the same
 * live path `tests/ward-override-register-render.dom.test.tsx` exercises.
 */
export function GovernanceOverridesRegisterPanel({
  movements,
  referrals = [],
  units,
  now,
  sessionCount,
  seeded = [],
}: {
  /** NEW-42: the sample overrides Review shows, listed here as well. */
  seeded?: ReturnType<typeof seededOverrideEntries>;
  movements: Movement[];
  /** R2-15-06: overrides used to accept a referral join the register. */
  referrals?: readonly Referral[];
  units: Unit[];
  now: Instant;
  /** The override events this session's Review holds: the same figure as the hero's Overrides. */
  sessionCount?: number;
}) {
  const entries = [...allOverrides(movements), ...allReferralOverrides(referrals), ...seeded];
  return (
    <Card data-testid="ward-governance-overrides-register">
      <header className={thirdEdition.panelHead}>
        <div>
          <h2>Overrides register</h2>
          {/* Deliberately NOT "for review" and NOT "oldest first": neither a reviewed/unreviewed
              split nor a queue order exists in this model (see file comment above). This is every
              override this system has ever recorded, across the network — `OverrideRegister`
              itself renders them newest first. */}
          <p>Every override this system has recorded, across the network</p>
        </div>
      </header>
      <CardBody>
        {/* Audit four #105: with nothing saved on a referral the card is one line; the card stays. */}
        {sessionCount !== undefined ? (
          // Gate r10 look upgrade 3: the Access record's one-line notice, with its own quiet glyph,
          // so the two one-line cards read as a pair.
          <p className={thirdEdition.notice} data-testid="ward-governance-overrides-session">
            <ArrowRightLeft aria-hidden="true" size={16} />
            <span>
              {sessionOverrideSentence(sessionCount)}
              {entries.length === 0
                ? " None saved on a referral."
                : " This register lists overrides saved on a referral."}
            </span>
          </p>
        ) : null}
        {sessionCount !== undefined && entries.length === 0 ? null : (
          <OverrideRegister entries={entries} units={units} now={now} />
        )}
      </CardBody>
    </Card>
  );
}

/**
 * "ACCESS RECORD" — the panel this task exists to stop from overstating itself.
 *
 * The drawing's own tab claims, unqualified, *"Every time somebody opened a person's record,
 * most recent first, across the whole network"* and renders a `who` per row
 * (`governance-third-edition.html:5790,5799-5807`). **That is false on this codebase.** The only
 * access log anywhere under `src/` is `search/access-record.ts`: it is held in one page's
 * `useState`, is never persisted, never leaves that page, and — per a standing ruling recorded in
 * that file — carries no `who` at all, because there is no signed-in user and "the role IS the
 * route you are on." Building a network-wide "who opened what" register would mean inventing a
 * persistence layer and an identity model neither of which this prototype has, which the build
 * brief for this screen explicitly forbids.
 *
 * So this panel makes no claim beyond what is true today: it states plainly, in the governance
 * screen's own voice, what the real access record is, where it lives, and what it cannot tell a
 * reader. `tests/ward-no-screen-claims-a-durable-access-record.test.ts` is the standing guard for
 * this exact shape of over-claim; this panel is written to pass it by being true, not by working
 * around it.
 */
export function GovernanceAccessRecordPanel({ sessionCount }: { sessionCount?: number } = {}) {
  return (
    <Card as="div" role="complementary" data-testid="ward-governance-access-record">
      <header className={thirdEdition.panelHead}>
        <div>
          <h2>Access record</h2>
          <p>This session only</p>
        </div>
      </header>
      <CardBody className={thirdEdition.noticeStack}>
        {/* Audit four #105: the session count and the two caveats are one line; the card stays. */}
        <p className={thirdEdition.notice} data-testid="ward-governance-access-record-scope">
          <Fingerprint aria-hidden="true" size={16} />
          {/* Gate r10 (call 105): one text run, so the two sentences part by a single space. */}
          <span>
            <span data-testid="ward-governance-access-session">
              {sessionCount === undefined
                ? ""
                : sessionCount === 0
                  ? "No record opening from this session waits in Review."
                  : `${sessionCount} record ${sessionCount === 1 ? "opening" : "openings"} from this session ${sessionCount === 1 ? "waits" : "wait"} in Review.`}
            </span>
            {sessionCount === undefined ? "" : " "}
            Kept for this session only, and none is sent anywhere. No row names who looked.
          </span>
        </p>
      </CardBody>
    </Card>
  );
}

export function GovernanceWorkbench(props: WorkbenchProps) {
  // Role (access admin): this desk sees no patients and no clinical content, and comes to review who
  // opened which record. Gaps by site, Registers (seclusion, restraint, incidents) and Reports (a
  // patient's chronology, the downtime board) are not its to open, so it has Review and the Audit
  // trail only, and always opens on Review, where record access is.
  const access = useEffectiveWardAccess();
  const adminDesk = access.role === "admin";
  // The open tab survives a demo reset; everything else in the session starts again. It opens on
  // Review when something waits (v10 mockup), and on Gaps by site when the session holds nothing.
  // GV1: Forms' seclusion view links here with `?tab=registers`.
  const askedTab = useSearchParams()?.get("tab");
  const [tab, setTab] = useState<GovernanceTab>(() => {
    // Audit two #124 (Josh, 28 Nov 2026): the Access log's one home is the Audit trail, and Staff
    // access and Help link here with `?tab=audit`. Both desks that read the log open Governance.
    if (askedTab === "audit") return "audit";
    if (adminDesk) return "review";
    if (askedTab === "registers") return "registers";
    // Batch 3 (one Handover): /bedchart/review redirects here, to Review's "Everything today".
    if (askedTab === "review") return "review";
    const read = readGovernanceEvents(props.api);
    const waiting = read?.status === "allowed" && read.value.some(isReviewableEvent);
    return waiting ? "review" : "gaps";
  });
  const shownTab = adminDesk && tab !== "review" && tab !== "audit" ? "review" : tab;
  return (
    <GovernanceSession
      key={props.api?.worldGeneration ?? "unavailable"}
      {...props}
      tab={shownTab}
      setTab={setTab}
      adminDesk={adminDesk}
    />
  );
}

function GovernanceSession({
  movements,
  units,
  now,
  api,
  tab,
  setTab,
  adminDesk,
}: WorkbenchProps & { tab: GovernanceTab; setTab: (tab: GovernanceTab) => void; adminDesk: boolean }) {
  const flow = useContext(WardFlowContext);
  const resolvePatient = usePatientOf();
  // An admission subject names only its id: resolve through the stay itself, so a bed record shows
  // its person and UMRN rather than an internal id.
  const patientOf: typeof resolvePatient = (subject) => {
    const id = subject && "id" in subject && !("movementId" in subject) ? subject.id : undefined;
    const stay = id ? flow?.admissions.find((admission) => admission.id === id) : undefined;
    const info = resolvePatient(stay ?? subject);
    // Every row, pane and phone line names the person surname first (D-83).
    return { ...info, displayName: info.formalName };
  };
  const [category, setCategory] = useState<"all" | AuditCategory>("all");
  const [outcome, setOutcome] = useState<"all" | AuditEvent["outcome"]>("all");
  const [reviewFilter, setReviewFilter] = useState<"all" | "unreviewed" | AuditReview["decision"]>("all");
  // D-331: day range (YYYY-MM-DD, "" for open) and who (the desk or role the event records).
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [byFilter, setByFilter] = useState("all");
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const exportAccess = useEffectiveWardAccess();
  // `undefined` until someone chooses, so the pane opens on the newest event waiting; `null` once
  // they close it, so it stays closed.
  const [selection, setSelection] = useState<AuditEvent | null | undefined>(undefined);
  // True while the selection is the one the desktop pane opened on by itself, not one the user chose.
  const [autoOpened, setAutoOpened] = useState(false);
  // Drawer review (6 Nov 2026): the event opens in the kit drawer only when someone chooses it. On a
  // wide screen the newest waiting event is still pinned on arrival (row marked, Record review ready).
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    command: number;
    status: "pending" | WardCommandOutcome["status"];
    eventId: string;
    generation: number;
    count: number;
    sequence: number;
    at: Instant;
    decision: AuditReview["decision"];
  } | null>(null);
  const [endorseOpen, setEndorseOpen] = useState(false);
  const [endorseVerdict, setEndorseVerdict] = useState<"" | AuditReview["decision"]>("");
  const [endorseRole, setEndorseRole] = useState<string>("");
  const [endorseNotes, setEndorseNotes] = useState<string>("");
  const endorseSessionRef = useRef(0);
  const reviewCommandRef = useRef(0);
  const [announcement, setAnnouncement] = useState<string>("");
  const [chip, setChip] = useState<ReviewChip | null>(null);
  const [phoneSheet, setPhoneSheet] = useState(false);
  // Audit settings-4: after a phone review is confirmed, the sheet moves on to the next waiting event.
  const [phoneAdvance, setPhoneAdvance] = useState(false);
  // GV1: the Forms link (`?tab=registers`) opens the Registers sheet on a phone too.
  const askedRegisters = useSearchParams()?.get("tab") === "registers";
  const [phoneMore, setPhoneMore] = useState<"registers" | "reports" | null>(askedRegisters ? "registers" : null);
  const isPhone = useIsPhone();
  // Discreet names on phone (audit settings-9): initials plus UMRN in the phone rows and sheet.
  const nameFor = usePatientNameDisplay();
  const phoneSubjectLabel = (event: AuditEvent) => {
    const person = subjectPerson(event, patientOf);
    if (!person) return subjectLabel(event, patientOf);
    // Audit settings-5: the UMRN rides with the name, as on desktop.
    const shown = nameFor(person.name, person.umrn);
    return shown.includes(person.umrn) ? shown : `${shown} · ${person.umrn}`;
  };
  const isTabletPortrait = useIsTabletPortrait();
  const gate = useRoleGate();
  const reviewGate = gate("REVIEW_AUDIT_EVENT");

  const eventRead = readGovernanceEvents(api);
  const reviewRead = api?.readAuditReviews(actor);
  const allowed = eventRead?.status === "allowed" && reviewRead?.status === "allowed";
  const events = eventRead?.status === "allowed" ? eventRead.value : [];
  const reviews = reviewRead?.status === "allowed" ? reviewRead.value : [];
  // D-80 item 14: each break glass opening joins the list, from the server or the demo, in time order,
  // and each cover given beside them (M58, D-129).
  const accessReview = useGovernanceAccessReview(events, now);
  // R2-15-04: the saves the app refused, listed for the coordinator only.
  const refusals = useGovernanceRefusals(events);
  const rows = allowed
    ? [
        ...events,
        ...refusals.lines.filter((line) => line.generation === (api?.worldGeneration ?? line.generation)),
        ...openingEvents(accessReview.openings, api?.worldGeneration ?? 0),
        ...coverEvents(accessReview.covers, api?.worldGeneration ?? 0),
      ].sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER))
    : events;
  const historyFor = reviewHistoryLookup(reviews);
  const reviewState = (event: AuditEvent) => historyFor(event).at(-1)?.decision ?? "unreviewed";
  const reviewable = rows.filter(isReviewableEvent);
  const toReview = reviewable.filter((event) => reviewState(event) !== "reviewed").reverse();
  const reviewedCount = reviewable.filter((event) => reviewState(event) === "reviewed").length;
  const followUp = reviewable.filter((event) => reviewState(event) === "follow-up-required").length;
  const unreviewed = reviewable.filter((event) => reviewState(event) === "unreviewed").length;
  const visible = [...rows]
    .filter(
      (event) =>
        (category === "all" || event.category === category) &&
        (outcome === "all" || event.outcome === outcome) &&
        (reviewFilter === "all" || (isReviewableEvent(event) && reviewState(event) === reviewFilter)) &&
        (byFilter === "all" || auditEventByLabel(event) === byFilter) &&
        auditEventInRange(event, fromDay, toDay, dayZero),
    )
    .reverse();
  const byOptions = [...new Set(rows.map(auditEventByLabel))].sort();
  const dateFiltered = fromDay !== "" || toDay !== "";
  // D-331: the filtered list as a spreadsheet, for the governance (record-access) role only. Fixed
  // labels only; the download is logged by `downloadBlob` (item 39).
  const exportEvents = async () => {
    const { downloadCsv } = await import("@/components/ward-management/ward-csv");
    const filtered =
      category !== "all" || outcome !== "all" || reviewFilter !== "all" || byFilter !== "all" || dateFiltered;
    downloadCsv(
      "audit-events.csv",
      auditExportLines(visible, {
        when: (at) =>
          at === null
            ? "Time unavailable"
            : dayZero
              ? formatSheetMoment(at, dayZero, { includeYearAndZone: true })
              : formatInstantWithDay(at, now),
        what: (event) => actionLabels[event.action],
        category: (event) => categoryLabels[event.category],
        outcome: (event) => outcomeLabels[event.outcome],
        review: (event) =>
          isReviewableEvent(event)
            ? reviewState(event) === "unreviewed"
              ? "Unreviewed"
              : reviewLabels[reviewState(event) as AuditReview["decision"]]
            : "Not reviewable",
      }),
      {
        asAt: formatSheetMoment(now, dayZero ?? new Date(0), { includeYearAndZone: true }),
        scope: filtered
          ? `Audit events; the ${visible.length} of ${rows.length} the current filters show`
          : "Audit events; everything captured this session, no filter applied",
      },
    );
  };
  // On a phone or a portrait tablet the event opens over the list, so nothing opens unasked there.
  const opening = selection === undefined && !isPhone && !isTabletPortrait ? (toReview[0] ?? visible[0]) : selection;
  const selected =
    allowed && opening && rows.some((event) => event.id === opening.id && event.generation === opening.generation)
      ? opening
      : null;
  // A chosen event that has left the register (a reset) closes its drawer.
  if (drawerOpen && !selected) setDrawerOpen(false);
  // Pin the event the page opened on (its row marked, Record review ready), so a newer event
  // arriving cannot retarget a review in progress. The drawer stays shut until someone chooses.
  if (selection === undefined && opening) {
    setSelection(opening);
    setAutoOpened(true);
  }
  // Review 5 Nov 2026: a desktop browser at tablet width first renders with the server's "not a
  // tablet" answer, so the pane auto-opened an event and the tablet then slid it over the page
  // unasked. Once the layout is known to be phone or portrait tablet, an auto-opened event closes.
  if (autoOpened && (isPhone || isTabletPortrait)) {
    setAutoOpened(false);
    setSelection(undefined);
  }
  const history = selected ? [...historyFor(selected)] : [];
  const reviewAttempt = pending
    ? [...events]
        .reverse()
        .find(
          (event) =>
            event.category === "review" &&
            event.sequence > pending.sequence &&
            event.generation === pending.generation &&
            event.at === pending.at &&
            event.subject.kind === "audit-event" &&
            event.subject.eventId === pending.eventId &&
            event.details.decision === pending.decision,
        )
    : undefined;
  // Read from the reviewed event itself, not the selection, so a phone sheet that has moved on to
  // the next event still confirms (and toasts) the review it just recorded (audit settings-4).
  const savedReview = pending
    ? reviews.filter((review) => review.eventId === pending.eventId && review.generation === pending.generation)[
        pending.count
      ]
    : undefined;
  const confirmed =
    pending?.status === "accepted" &&
    reviewAttempt?.outcome === "accepted" &&
    savedReview?.decision === pending?.decision &&
    savedReview?.at === pending?.at;
  const reviewSettled =
    pending !== null && pending.status !== "pending" && (pending.status !== "accepted" || reviewAttempt !== undefined);
  const reviewPending = pending !== null && !reviewSettled;
  const canReview = allowed && selected !== null && isReviewableEvent(selected) && !reviewPending;

  // Undo (pass 2 engine): once a review is confirmed, a toast offers Undo for a few seconds.
  // Undo dispatches `UNDO_AUDIT_REVIEW` with the new review's id; a refusal shows its reason.
  const toast = useOptionalToast();
  const toastedReviewRef = useRef<string | null>(null);
  const undoWatchRef = useRef<{ rejections: number; reviewId: string } | null>(null);
  const undoGate = gate("UNDO_AUDIT_REVIEW");
  const undoGateReason = undoGate.allowed ? undefined : undoGate.reason;
  const rejectionCount = api?.rejections?.length ?? 0;
  const newestRejection = api?.rejections?.at(-1);
  const reviewIds = reviews.map((review) => review.id).join(" ");
  const savedReviewId = confirmed ? (savedReview?.id ?? null) : null;
  const savedDecision = pending?.decision;
  useEffect(() => {
    if (!toast || !api || savedReviewId === null || toastedReviewRef.current === savedReviewId) return;
    toastedReviewRef.current = savedReviewId;
    const generation = api.worldGeneration;
    toast.push({
      tone: "success",
      title: `${savedDecision ? reviewLabels[savedDecision] : "Review"} recorded`,
      body: undoGateReason,
      undo: undoGateReason
        ? undefined
        : {
            durationMs: UNDO_TOAST_MS,
            onUndo: () => {
              undoWatchRef.current = { rejections: rejectionCount, reviewId: savedReviewId };
              api.dispatch({
                type: "UNDO_AUDIT_REVIEW",
                role: "coordinator",
                now,
                reviewId: savedReviewId,
                expectedGeneration: generation,
              });
              setPending(null);
            },
          },
    });
  }, [api, now, rejectionCount, savedDecision, savedReviewId, toast, undoGateReason]);
  useEffect(() => {
    const watch = undoWatchRef.current;
    if (!watch) return;
    if (rejectionCount > watch.rejections) {
      undoWatchRef.current = null;
      const reason = newestRejection?.reason ?? "The record changed.";
      setAnnouncement(`Review not undone. ${reason}`);
      toast?.push({ tone: "warning", title: "Review not undone", body: reason });
    } else if (!reviewIds.split(" ").includes(watch.reviewId)) {
      undoWatchRef.current = null;
      setAnnouncement("Review undone.");
    }
  }, [newestRejection, rejectionCount, reviewIds, toast]);

  // The supplied snapshot, so every tab reads the same movements and units.
  const sites = siteGaps(flow ? { ...flow, movements, units } : null, now);
  const totalGaps = sites.reduce((sum, entry) => sum + entry.gaps, 0);
  const site = sites.find((entry) => entry.id === siteId) ?? null;
  const overrideCount = toReview.filter(isRecordedOverride).length;
  const refusedCount = toReview.filter((event) => event.outcome === "denied" || event.outcome === "stale").length;
  const accessCount = toReview.filter((event) => event.category === "record-access").length;
  const patternCount = toReview.filter(isPattern).length;

  const chipMatches = (event: AuditEvent): boolean =>
    chip === null
      ? true
      : chip === "override"
        ? isRecordedOverride(event)
        : chip === "refused"
          ? event.outcome === "denied" || event.outcome === "stale"
          : chip === "access"
            ? event.category === "record-access"
            : chip === "pattern"
              ? isPattern(event)
              : reviewState(event) === "follow-up-required";
  const chipCount = toReview.filter((event) => chip !== null && chipMatches(event)).length;
  const toggleChip = (next: ReviewChip) => {
    setChip((current) => (current === next ? null : next));
    if (tab !== "review") setTab("review");
  };

  /** The record a row is about, by its person, and its journey when it names one. */
  function recordOf(event: AuditEvent): string[] | null {
    if (event.action === "BREAK_GLASS") return event.details.record === null ? null : [event.details.record];
    const subject = event.subject;
    const info =
      subject.kind === "movement"
        ? patientOf({ movementId: subject.movementId })
        : subject.kind === "referral"
          ? patientOf({ referralId: subject.referralId })
          : subject.kind === "admission"
            ? patientOf({ id: subject.admissionId })
            : null;
    const person = info?.patient?.id;
    if (!person) return null;
    return subject.kind === "movement" ? [person, subject.movementId] : [person];
  }

  // Arrow keys move the choice without opening the drawer, so focus stays in the list (CodeRabbit, #1497).
  const choose = (event: AuditEvent | null, open = event !== null) => {
    reviewCommandRef.current += 1;
    setAutoOpened(false);
    setSelection(event);
    setDrawerOpen(open);
    setPending(null);
    if (event) setAnnouncement(`Selected ${actionLabels[event.action]}.`);
  };

  // Audit settings-4: once the phone review is settled, the sheet loads the next event still
  // waiting, or closes when none is left. Audit three #11: the desktop drawer's Reviewed uses the
  // same step, so the drawer moves to the next waiting event too. A refused review stays put. Adjusted while rendering
  // (React's pattern for state that follows other state), so no effect sets state.
  if (phoneAdvance && reviewSettled) {
    setPhoneAdvance(false);
    const nextWaiting = toReview.find(
      (event) => reviewState(event) === "unreviewed" && !(selected && event.id === selected.id),
    );
    if (confirmed && nextWaiting) setSelection(nextWaiting);
    else if (confirmed) setPhoneSheet(false);
    // Announce only the settled outcome, never before the review is confirmed.
    setAnnouncement(
      confirmed && pending
        ? `${reviewLabels[pending.decision]} recorded.`
        : "Review not confirmed. The record may have changed; select it again.",
    );
  }

  function changeTab(next: GovernanceTab) {
    setTab(next);
    setAnnouncement(`${TAB_LABEL[next]} shown.`);
  }

  function rowKey(event: ReactKeyboardEvent<HTMLDivElement>, list: AuditEvent[]) {
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-audit-row]"));
    const index = rows.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const next =
      event.key === "ArrowDown"
        ? Math.min(index + 1, rows.length - 1)
        : event.key === "ArrowUp"
          ? Math.max(index - 1, 0)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? rows.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    rows[next]?.focus();
    choose(list[next] ?? null, false);
  }

  function recordReview(
    decision: AuditReview["decision"],
    onSettled?: (accepted: boolean) => void,
    /** Runs just before dispatch, so a pending notice never follows a synchronous outcome. */
    onStart?: () => void,
  ): boolean {
    if (!api || !canReview || !selected || selected.generation !== api.worldGeneration) return false;
    const command = ++reviewCommandRef.current;
    const count = history.length;
    setPending({
      command,
      status: "pending",
      eventId: selected.id,
      generation: selected.generation,
      count,
      sequence: events.at(-1)?.sequence ?? 0,
      at: now,
      decision,
    });
    const record = () =>
      api.dispatch({
        type: "REVIEW_AUDIT_EVENT",
        role: "coordinator",
        now,
        eventId: selected.id,
        expectedGeneration: selected.generation,
        expectedReviewCount: count,
        decision,
      });
    const settle = (outcome: WardCommandOutcome | void) => {
      if (reviewCommandRef.current !== command) return;
      const status = outcome?.isCurrent?.() === false ? "cancelled" : (outcome?.status ?? "failed");
      setPending((current) => (current?.command === command ? { ...current, status } : current));
      onSettled?.(status === "accepted");
    };
    const fail = () => settle(undefined);
    try {
      onStart?.();
      const completion = record();
      if (completion && "then" in completion) void completion.then(settle, fail);
      else settle(completion);
    } catch {
      fail();
      return false;
    }
    return true;
  }

  function closeEndorse() {
    endorseSessionRef.current += 1;
    setEndorseOpen(false);
    setEndorseVerdict("");
    setEndorseRole("");
    setEndorseNotes("");
  }

  const TAB_LABEL: Record<GovernanceTab, string> = {
    review: "Review",
    gaps: "Forms to chase by site",
    audit: "Audit trail",
    registers: "Registers",
    reports: "Reports",
  };
  // Role (access admin): with nothing to review, the counts, filters and review controls have nothing
  // to act on, so the page shows the title, the tabs and one empty state with its Access log link.
  const adminEmpty = adminDesk && toReview.length === 0;
  // Item 5 (18 Dec 2026): the access admin's real work is access requests, so when some wait the page
  // says how many (a count only) in place of "Nothing waiting for review". They are answered under Staff access.
  const accessRequestsOpen = useOpenAccessRequestCount(now);
  const adminRequestsWaiting = adminDesk ? accessRequestsOpen : 0;
  const deskRole = useEffectiveWardAccess().role;
  const hideCaptured = !allowed && deskHidesPart(deskRole, "capturedEvents");
  // Page tops (Josh, 9 Nov 2026): the newest event still waiting, named in the act row, opens with one tap.
  const newest = toReview.find((event) => reviewState(event) === "unreviewed") ?? toReview[0] ?? null;
  const newestTitle = newest
    ? `Newest ${newest.at === null ? "time unavailable" : formatInstantWithDay(newest.at, now)} · ${actionLabels[newest.action]}`
    : adminRequestsWaiting > 0
      ? accessRequestsWaitingText(adminRequestsWaiting)
      : "Nothing waiting for review";
  // Page tops QA (10 Nov 2026): patterns are not repeated under the act row; the Pattern chip counts them.
  const newestSub = followUp > 0 ? `${followUp} follow-up required` : undefined;
  const reviewedOf = reviewable.length;

  // D-80 item 14: who opened the chosen row's record, when the row has one.
  const record = selected ? recordOf(selected) : null;
  const placedDetail =
    selected && drawerOpen ? (
      <EventDetail
        // Closing keeps the row chosen, so Record review in the header still works (#1497).
        onClose={() => setDrawerOpen(false)}
        recordViews={
          record ? <WhoOpenedList views={viewsOfRecord(accessReview.views, record, now)} now={now} /> : undefined
        }
        selected={selected}
        units={units}
        movements={movements}
        api={api}
        events={events}
        history={history}
        now={now}
        patientOf={patientOf}
        reviewState={reviewState}
        canReview={canReview}
        // Audit three #11: Reviewed records (the toast offers Undo) and opens the next event still
        // waiting, as the phone sheet does; Follow-up stays on the event.
        onReview={(decision) => {
          if (recordReview(decision)) {
            if (decision === "reviewed") setPhoneAdvance(true);
          } else if (canReview) {
            // A record that changed since it was opened is refused before dispatch: say so, never silently.
            setAnnouncement("Review not confirmed. The record may have changed; select it again.");
          }
        }}
        onChoose={choose}
        // Audit three #34: previous and next through the list the event was opened from.
        pager={(() => {
          const list = tab === "audit" ? visible : toReview;
          const index = list.findIndex((event) => event.id === selected.id);
          return {
            index,
            total: list.length,
            noun: "event",
            onStep: (delta: -1 | 1) => {
              const next = list[(Math.max(index, 0) + delta + list.length) % list.length];
              // eslint-disable-next-line react-hooks/refs -- onStep runs on a press, never in render; `choose` only bumps a command counter ref
              if (next) choose(next);
            },
          };
        })()}
        roleReason={reviewGate.allowed ? undefined : reviewGate.reason}
        feedback={
          pending
            ? confirmed
              ? `${reviewLabels[pending.decision]} recorded.`
              : reviewSettled
                ? "Review not confirmed. The record may have changed; select it again."
                : "Recording review…"
            : ""
        }
      />
    ) : null;

  const phoneTree = (
    <GovernancePhone
      referrals={flow?.referrals ?? []}
      accessCount={accessCount}
      adminDesk={adminDesk}
      adminRequestsWaiting={adminRequestsWaiting}
      allowed={allowed}
      announcement={announcement}
      canReview={canReview}
      changeTab={changeTab}
      chipMatches={chipMatches}
      choose={choose}
      followUp={followUp}
      history={history}
      movements={movements}
      nameFor={nameFor}
      now={now}
      overrideCount={overrideCount}
      seededOverrideCount={seededOverrideEntries(events, movements).length}
      phoneMore={phoneMore}
      phoneSheet={phoneSheet}
      phoneSubjectLabel={phoneSubjectLabel}
      recordReview={recordReview}
      recordViews={
        record ? <WhoOpenedList views={viewsOfRecord(accessReview.views, record, now)} now={now} /> : undefined
      }
      refusedCount={refusedCount}
      reviewGate={reviewGate}
      chip={chip}
      toggleChip={toggleChip}
      reviewState={reviewState}
      reviewable={reviewable}
      reviewedCount={reviewedCount}
      selected={selected}
      setAnnouncement={setAnnouncement}
      setPhoneAdvance={setPhoneAdvance}
      setPhoneMore={setPhoneMore}
      setPhoneSheet={setPhoneSheet}
      setSiteId={setSiteId}
      site={site}
      sites={sites}
      tab={tab}
      toReview={toReview}
      totalGaps={totalGaps}
      units={units}
    />
  );
  if (isPhone) return phoneTree;

  return (
    <div className={thirdEdition.governanceWorkspace} data-testid="ward-governance-workbench" data-ward-design="v8">
      <Hero
        level={2}
        className={cx(pageTop.hero, folderTabClasses.hero)}
        title={
          <>
            Review <span className={pageTop.soft}>this session</span>
          </>
        }
        aside={<LiveChip state="live" onHero age={formatInstant(now)} />}
      >
        {/* Item 20: the access admin with nothing to review has no figures, step or chips, so no empty band. */}
        {adminEmpty ? null : (
          <HeroTop
            figures={
              adminEmpty ? undefined : (
                <HeroFigures
                  items={[
                    // Each figure highlights its events in the review list; tap again to clear.
                    {
                      id: "override",
                      value: overrideCount,
                      label: "overrides",
                      testId: "ward-governance-figure-override",
                      onClick: () => toggleChip("override"),
                      pressed: chip === "override",
                    },
                    {
                      id: "refused",
                      value: refusedCount,
                      label: "steps not saved",
                      onClick: () => toggleChip("refused"),
                      pressed: chip === "refused",
                    },
                    {
                      id: "access",
                      value: accessCount,
                      label: "record access",
                      onClick: () => toggleChip("access"),
                      pressed: chip === "access",
                    },
                    {
                      id: "reviewed",
                      value: reviewedCount,
                      label: `of ${reviewedOf} reviewed`,
                      testId: "ward-governance-figure-reviewed",
                    },
                  ]}
                />
              )
            }
            act={
              adminEmpty ? undefined : (
                <HeroAct
                  tone="calm"
                  title={newestTitle}
                  sub={newestSub}
                  testId="ward-governance-act"
                  action={
                    newest
                      ? {
                          label: "Open newest",
                          phoneLabel: "Open",
                          testId: "ward-governance-review-next",
                          onClick: () => choose(newest),
                        }
                      : undefined
                  }
                />
              )
            }
            chips={
              <HeroQuickChips
                label="Governance actions"
                items={[
                  // Role (access admin): a patient's chronology is not this desk's to open.
                  ...(adminDesk
                    ? []
                    : [
                        {
                          id: "pir",
                          label: "PIR chronology",
                          icon: <Clock strokeWidth={1.75} aria-hidden="true" />,
                          href: PATIENT_CHRONOLOGY_HREF,
                        },
                      ]),
                  // The two highlights the list's own filter does not offer, shown only while any wait.
                  ...(patternCount > 0
                    ? [
                        {
                          id: "pattern",
                          label: "Repeat break glass",
                          count: patternCount,
                          pressed: chip === "pattern",
                          onClick: () => toggleChip("pattern"),
                        },
                      ]
                    : []),
                  ...(followUp > 0
                    ? [
                        {
                          id: "follow-up",
                          label: adminDesk ? "For follow-up" : "Follow-up",
                          count: followUp,
                          pressed: chip === "follow-up",
                          onClick: () => toggleChip("follow-up"),
                        },
                      ]
                    : []),
                ]}
              />
            }
          />
        )}
      </Hero>
      <FolderTabs label="Governance views" value={tab} testId="ward-governance-tabs">
        <Segmented<GovernanceTab>
          className={folderTabClasses.switch}
          label="Governance views"
          value={tab}
          onChange={changeTab}
          items={
            adminDesk
              ? [
                  { id: "review", label: "Review", count: toReview.length + adminRequestsWaiting },
                  { id: "audit", label: "Audit trail" },
                ]
              : [
                  { id: "review", label: "Review", count: toReview.length },
                  { id: "gaps", label: "Forms to chase", count: totalGaps },
                  { id: "audit", label: "Audit trail" },
                  { id: "registers", label: "Registers" },
                ]
          }
        />
      </FolderTabs>

      {tab === "review" ? (
        <div className={thirdEdition.stackGap}>
          <Card
            className={cx(thirdEdition.registerCard, adminEmpty && eventList.fullWidth)}
            aria-labelledby="governance-review-title"
          >
            {adminEmpty ? (
              <h2 id="governance-review-title" className="sr-only">
                Waiting for review
              </h2>
            ) : (
              <CardHead
                id="governance-review-title"
                title="Waiting for review"
                aside={
                  <span className={thirdEdition.quietText}>
                    {/* A notice, not a button: plain text (device audit 11 Oct 2026). Newest first is the act row's. */}
                    {chip
                      ? `${chipCount} of ${toReview.length} highlighted, all rows stay`
                      : "Safety incidents are not recorded here"}
                  </span>
                }
              />
            )}
            {adminEmpty || !accessReview.problem ? null : (
              <div className={cx(thirdEdition.filterRow, thirdEdition.reviewFilter)}>
                <span className={thirdEdition.quietText} data-testid="ward-governance-break-glass-source">
                  Break glass could not be read from the server
                </span>
              </div>
            )}
            {adminEmpty || !refusals.problem ? null : (
              <div className={cx(thirdEdition.filterRow, thirdEdition.reviewFilter)}>
                <span className={thirdEdition.quietText} data-testid="ward-governance-refusals-source">
                  Refused saves could not be read from the server
                </span>
              </div>
            )}
            {adminEmpty ? (
              <div className={thirdEdition.emptyBlock}>
                <ClipboardList aria-hidden="true" size={16} />
                <h3 data-testid="ward-governance-empty-title">
                  {adminRequestsWaiting > 0
                    ? accessRequestsWaitingText(adminRequestsWaiting)
                    : "Nothing waiting for review"}
                </h3>
                <p>
                  {reviewable.length > 0
                    ? "Every recorded event has been reviewed."
                    : "No override, refused action or record access this session."}{" "}
                  {/* Audit two #124: who opened which record is the Audit trail's Access log. */}
                  <button type="button" className={eventList.accessLink} onClick={() => changeTab("audit")}>
                    Open the Access log
                  </button>
                </p>
                {/* Mock-up U18 (30 Nov 2026): the admin's real work, access requests, is named here. */}
                <p data-testid="ward-governance-access-requests-link">
                  Requests for access wait under Staff access.{" "}
                  <Link className={eventList.accessLink} href="/bedchart/settings#access">
                    Open Staff access
                  </Link>
                </p>
              </div>
            ) : (
              <EventTable
                label="Events waiting for review"
                hideReview
                isDim={(event) => !chipMatches(event)}
                rows={toReview}
                selected={selected}
                now={now}
                patientOf={patientOf}
                reviewState={reviewState}
                onChoose={choose}
                onKey={(event) => rowKey(event, toReview)}
                empty={
                  <div className={thirdEdition.emptyBlock}>
                    <ClipboardList aria-hidden="true" size={16} />
                    <h3>Nothing waiting for review</h3>
                    <p>
                      {reviewable.length > 0
                        ? "Every recorded event has been reviewed."
                        : "No override audit is recorded in this session."}
                    </p>
                  </div>
                }
              />
            )}
            {/* Batch 3 (one Handover): Today's review's "Everything today", the second group here.
                Not on the access admin's desk, which sees no patients. */}
            {adminDesk ? null : <EverythingTodayGroup />}
          </Card>
          {/* Role (access admin): with nothing waiting, the review panel has nothing to act on. */}
          {adminEmpty ? null : placedDetail}
        </div>
      ) : null}

      {tab === "gaps" ? (
        <div className={thirdEdition.govLayout}>
          <div className={thirdEdition.stackGap}>
            <Card className={thirdEdition.registerCard} aria-labelledby="governance-gaps-title">
              <CardHead
                id="governance-gaps-title"
                title="Sites and requirements"
                aside={<span className={thirdEdition.quietText}>Done / due</span>}
              />
              {sites.length === 0 ? (
                <p className={thirdEdition.emptyCell}>No open form or recent move to check.</p>
              ) : (
                <div className={thirdEdition.tableScroll} role="region" aria-label="Gaps by site" tabIndex={0}>
                  <table className={cx(tableClasses.table, thirdEdition.gapTable)}>
                    <thead>
                      <tr>
                        <th scope="col">Site</th>
                        {GAP_KEYS.map((key) => (
                          <th key={key} scope="col">
                            <SpelledCodes text={GAP_LABEL[key]} />
                          </th>
                        ))}
                        <th scope="col">Gaps</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sites.map((entry) => (
                        <tr key={entry.id} className={cx(entry.id === siteId && tableClasses.selected)}>
                          <td>
                            <button
                              type="button"
                              className={thirdEdition.rowButton}
                              aria-pressed={entry.id === siteId}
                              onClick={() => setSiteId(entry.id === siteId ? null : entry.id)}
                            >
                              <span className={thirdEdition.stack}>
                                <strong className={thirdEdition.clip}>{entry.name}</strong>
                                <span className={thirdEdition.quietText}>
                                  {entry.kind === "ed"
                                    ? "Emergency department"
                                    : entry.kind === "community"
                                      ? "Community team"
                                      : "Ward"}
                                </span>
                              </span>
                            </button>
                          </td>
                          {GAP_KEYS.map((key) => (
                            <td key={key}>
                              <GapPill cell={entry.cells[key]} label={GAP_LABEL[key]} />
                            </td>
                          ))}
                          <td>
                            <Count n={entry.gaps} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card aria-labelledby="governance-gap-kinds">
              <CardHead
                id="governance-gap-kinds"
                title="Gaps by requirement"
                aside={<span className={thirdEdition.quietText}>All sites</span>}
              />
              <CardBody>
                <BarList
                  label="Gaps by requirement"
                  labelWidth="8rem"
                  rows={GAP_KEYS.map((key) => {
                    const missing = sites.reduce(
                      (sum, entry) => sum + entry.cells[key].total - entry.cells[key].done,
                      0,
                    );
                    return { id: key, label: GAP_LABEL[key], value: missing };
                  })}
                />
              </CardBody>
            </Card>
          </div>
          <Card className={thirdEdition.detailCard} aria-label={site ? site.name : "All sites"} data-wf-rail>
            <CardHead
              title={site ? site.name : "All sites"}
              level={2}
              meta={<Count n={site ? site.gaps : totalGaps} />}
              action={
                site ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    icon={X}
                    aria-label="Show all sites"
                    onClick={() => setSiteId(null)}
                  />
                ) : undefined
              }
            />
            <CardBody className={thirdEdition.stackGap}>
              <div className={thirdEdition.tileGrid}>
                {GAP_KEYS.map((key) => {
                  const cell = site
                    ? site.cells[key]
                    : sites.reduce(
                        (sum, entry) => ({
                          done: sum.done + entry.cells[key].done,
                          total: sum.total + entry.cells[key].total,
                        }),
                        { done: 0, total: 0 },
                      );
                  const tone = cellTone(cell);
                  return (
                    <div key={key} className={thirdEdition.tile} data-tone={tone ?? "none"}>
                      <span className={thirdEdition.tileLabel}>
                        {tone ? <StatusGlyph tone={tone} size={9} /> : null}
                        <SpelledCodes text={GAP_LABEL[key]} />
                      </span>
                      <strong className={thirdEdition.gapValue}>
                        {cell.total === 0 ? "–" : `${cell.done}/${cell.total}`}
                      </strong>
                    </div>
                  );
                })}
              </div>
              {site ? (
                <>
                  <h3 className={thirdEdition.eyebrow}>Patients with a gap</h3>
                  {site.people.length > 0 ? (
                    <ul className={thirdEdition.gapPeople}>
                      {site.people.map((person) => (
                        <li key={person.key}>
                          <span className={thirdEdition.stack}>
                            <strong className={thirdEdition.clip}>{person.name}</strong>
                            <span className={cx(thirdEdition.quietText, thirdEdition.clip)}>
                              {person.umrn} · {person.detail} · {person.missing.join(", ")}
                            </span>
                          </span>
                          <Link href={person.href} className={buttonClass({ variant: "sec", size: "sm" })}>
                            Open
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={thirdEdition.quiet}>Everything that applies here is recorded.</p>
                  )}
                </>
              ) : (
                <p className={thirdEdition.quiet}>Choose a site to see who has a gap.</p>
              )}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === "audit" ? (
        <div className={thirdEdition.stackGap}>
          {/* Item 21: the access admin cannot read captured events, so it sees the Access log only. */}
          {hideCaptured ? null : (
            <Card className={thirdEdition.registerCard} aria-labelledby="governance-captured-title">
              <CardHead
                id="governance-captured-title"
                icon={History}
                title="Captured this session"
                meta={
                  <span className={thirdEdition.metaRow}>
                    <Count n={allowed ? rows.length : "–"} />
                    <span>resets with demo</span>
                  </span>
                }
              />
              <div className={thirdEdition.filterRow}>
                <Select
                  id="governance-filter-category"
                  name="governanceFilterCategory"
                  aria-label="Filter event category"
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value as typeof category);
                    choose(null);
                  }}
                >
                  <option value="all">All categories</option>
                  {Object.entries(categoryLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
                <Select
                  id="governance-filter-outcome"
                  name="governanceFilterOutcome"
                  aria-label="Filter event outcome"
                  value={outcome}
                  onChange={(event) => {
                    setOutcome(event.target.value as typeof outcome);
                    choose(null);
                  }}
                >
                  <option value="all">All outcomes</option>
                  {Object.entries(outcomeLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
                <Select
                  id="governance-filter-review"
                  name="governanceFilterReview"
                  aria-label="Filter review state"
                  value={reviewFilter}
                  onChange={(event) => {
                    setReviewFilter(event.target.value as typeof reviewFilter);
                    choose(null);
                  }}
                >
                  <option value="all">All review states</option>
                  <option value="unreviewed">Unreviewed</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="follow-up-required">Follow-up required</option>
                </Select>
                <ListPicker
                  id="governance-filter-by"
                  name="governanceFilterBy"
                  testId="governance-filter-by"
                  label="By whom"
                  placeholder="By anyone"
                  value={byFilter === "all" ? null : byFilter}
                  options={byOptions.map((label) => ({ value: label, label }))}
                  onChange={(next) => {
                    setByFilter(next ?? "all");
                    choose(null);
                  }}
                />
                <DateField
                  id="governance-filter-from"
                  name="governanceFilterFrom"
                  aria-label="From date"
                  placeholder="From DD/MM/YYYY"
                  value={fromDay}
                  onValueChange={(day) => {
                    setFromDay(day);
                    choose(null);
                  }}
                />
                <DateField
                  id="governance-filter-to"
                  name="governanceFilterTo"
                  aria-label="To date"
                  placeholder="To DD/MM/YYYY"
                  value={toDay}
                  onValueChange={(day) => {
                    setToDay(day);
                    choose(null);
                  }}
                />
                {allowed && exportAccess.role !== "admin" ? (
                  <ListShareMenu load={exportEvents} disabled={visible.length === 0} testId="governance-audit-share" />
                ) : null}
              </div>
              <EventTable
                label="Captured events"
                rows={visible}
                selected={selected}
                now={now}
                patientOf={patientOf}
                reviewState={reviewState}
                onChoose={choose}
                onKey={(event) => rowKey(event, visible)}
                empty={
                  <div className={thirdEdition.emptyBlock}>
                    <ClipboardList aria-hidden="true" size={16} />
                    <h3>{rows.length ? "No matching events" : "No events captured yet"}</h3>
                    {rows.length ? <p>Change the filters to see other captured events.</p> : null}
                    {rows.length > 0 &&
                    (category !== "all" ||
                      outcome !== "all" ||
                      reviewFilter !== "all" ||
                      byFilter !== "all" ||
                      dateFiltered) ? (
                      <button
                        type="button"
                        className={buttonClass({ variant: "sec", size: "sm" })}
                        onClick={() => {
                          setCategory("all");
                          setOutcome("all");
                          setReviewFilter("all");
                          setByFilter("all");
                          setFromDay("");
                          setToDay("");
                          choose(null);
                        }}
                      >
                        Clear filters
                      </button>
                    ) : null}
                  </div>
                }
                allowed={allowed}
              />
              <CardFoot
                meta={
                  allowed
                    ? `${reviewedCount} reviewed · ${followUp} follow-up · ${unreviewed} unreviewed`
                    : "Record access unavailable"
                }
              />
            </Card>
          )}
          {hideCaptured ? null : placedDetail}
          {/* Audit two #124 (Josh, 28 Nov 2026): the Access log's one home. The card and the log it
              reads are unchanged; it replaces the Record views filter and the Staff access card. */}
          <AccessLog />
          <RoleChangeLog />
        </div>
      ) : null}

      {tab === "registers" ? (
        <div className={thirdEdition.stackGap}>
          {/* GV1 (Josh, 3 Nov 2026): the after-the-fact record. Live episodes are in Forms. */}
          <GovernanceRestrictiveRegister units={units} now={now} />
          {/* Audit two B23: Overrides take the full width; the Access record sits under them, not beside. */}
          <GovernanceOverridesRegisterPanel
            referrals={flow?.referrals}
            movements={movements}
            units={units}
            now={now}
            sessionCount={overrideCount}
            seeded={seededOverrideEntries(events, movements)}
          />
          <GovernanceAccessRecordPanel sessionCount={accessCount} />
        </div>
      ) : null}

      <Sheet
        open={endorseOpen}
        onClose={closeEndorse}
        title="Record a review"
        description="The decision is saved. The reviewing role and note stay on this screen only."
        portal={false}
        testId="ward-governance-endorse"
        footer={
          <div className={thirdEdition.formActions}>
            <Button onClick={closeEndorse}>Cancel</Button>
            <span className={thirdEdition.grow} />
            <Button
              variant="pri"
              disabledReason={
                !canReview
                  ? "Select an event in Review first"
                  : endorseVerdict === ""
                    ? "Choose a decision"
                    : endorseRole === ""
                      ? "Choose a reviewing role"
                      : undefined
              }
              reasonDisplay="tooltip"
              onClick={() => {
                if (endorseVerdict === "" || endorseRole === "") return;
                const session = endorseSessionRef.current;
                const notConfirmed = "Review not confirmed. Review the event before trying again.";
                let started = false;
                const sent = recordReview(
                  endorseVerdict,
                  (accepted) => {
                    if (endorseSessionRef.current !== session) return;
                    setAnnouncement(accepted ? "Review recorded." : notConfirmed);
                    if (accepted) closeEndorse();
                  },
                  () => {
                    started = true;
                    setAnnouncement("Recording review…");
                  },
                );
                // Refused before dispatch (stale selection or no workspace): say so, never "Recording".
                if (!sent && !started) setAnnouncement(notConfirmed);
              }}
            >
              Record finding
            </Button>
          </div>
        }
      >
        <div className={thirdEdition.stackGap}>
          <Field label="Under review" id="endorseSubj">
            <TextInput
              value={
                selected
                  ? `${actionLabels[selected.action]} (${subjectLabel(selected, patientOf)})`
                  : "No event selected"
              }
              readOnly
            />
          </Field>
          <Field label="Decision" id="endorseVerdict">
            <Select
              value={endorseVerdict}
              onChange={(event) => setEndorseVerdict(event.target.value as typeof endorseVerdict)}
            >
              <option value="">Choose a decision</option>
              <option value="reviewed">{reviewLabels.reviewed}</option>
              <option value="follow-up-required">{reviewLabels["follow-up-required"]}</option>
            </Select>
          </Field>
          <Field label="Reviewing role" id="endorseRole">
            <Select value={endorseRole} onChange={(event) => setEndorseRole(event.target.value)}>
              <option value="">Choose a reviewing role</option>
              {REVIEWING_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note for the register" id="endorseNotes">
            <Textarea
              rows={3}
              maxLength={280}
              value={endorseNotes}
              onChange={(event) => setEndorseNotes(event.target.value)}
              data-gramm="false"
              data-enable-grammarly="false"
              spellCheck={false}
              autoComplete="off"
            />
          </Field>
        </div>
      </Sheet>

      <p className={thirdEdition.srOnly} id="screenAnnouncer" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </div>
  );
}
