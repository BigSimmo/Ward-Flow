"use client";

// Forked from src/components/ward-management/settings/access-settings.tsx (role view: access admin, polish r2).

/**
 * **THE ACCESS TAB — who holds which role, and cover for a second ward or ED (role access plan,
 * later pass, Josh's go 16 Oct 2026).**
 *
 * Shown only with the `role-access` flag on. An Access admin desk sees the roles list: grant,
 * remove, the review list (ending soon, not used) and requests for
 * access. A coordinator, nurse in charge or ED clinician sees cover instead: give a colleague cover
 * of one ward or ED for one shift at most, and end it early. Every change goes behind the step-up
 * check and through the same rules the server uses (`ward-access-admin.ts`).
 *
 * The roles list ends with a link to the Access log (who opened which person's record), whose one
 * home is Governance's Audit trail (audit two #124, Josh 28 Nov 2026).
 * The local demo works on made-up staff held for this tab only. The shared workspace reads its
 * lists from the server (`access-shared-source.ts`, through `SharedAccessContext`).
 */
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { History, KeyRound, UserPlus, Users } from "lucide-react";
import Link from "next/link";

import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHead,
  Field,
  Radio,
  SearchField,
  Select,
  TextInput,
  buttonClass,
  cx,
  requestConfirm,
  type WfTone,
} from "@/components/wf";
import { noteFormSave } from "@/components/wf/sheet-leave";
import {
  ACCESS_ROLE_LABELS,
  COVER_REASONS,
  WARD_ACCESS_ROLES,
  type CoverReasonId,
  type WardAccess,
  type WardAccessRole,
  type WardAccessScope,
} from "@/components/ward-management/ward-role-access";
import {
  COVER_MAX_MINUTES,
  coverAccess,
  coverRefusal,
  daysToUnusedSwitchOff,
  managesAccess,
  membershipStatus,
  reviewNotes,
  longerLiveRoles,
  sameLiveRole,
  scopeWithinScope,
  type AccessMembership,
  type AccessPlaces,
  type AccessRequest,
  type MembershipStatus,
} from "@/components/ward-management/ward-access-admin";
import { wardAccessPlaces } from "@/components/ward-management/ward-access-places";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { UNDO_WINDOW_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import { MINUTES_PER_DAY, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Unit } from "@/components/ward-management/ward-model";
import { useUnscopedWardFlow } from "@/components/ward-management/shell/ward-access";
import {
  accessPlaceLabel,
  accessRoleLabel,
  placeOptions,
  tvPlaceOptions,
} from "@/components/ward-management/shell/ward-access-labels";
import {
  endCover,
  giveCover,
  sameDesk,
  useWardAccessSnapshot,
} from "@/components/ward-management/shell/ward-access-store";
import {
  DEMO_ADMIN_ID,
  DEMO_STAFF,
  demoStaffLabel,
  localDecide,
  localGrant,
  localReopen,
  localRevoke,
  useLocalAccessAdmin,
} from "@/components/ward-management/shell/ward-access-admin-store";
import { wardTvSignInOffered } from "@/components/ward-management/front-door/ward-tv-sign-in";
import { useStepUp, type StepUpResult } from "@/components/ward-management/shell/ward-step-up";
import { useSharedAdminSource, useSharedCoverSource } from "@/components/ward-management/settings/access-shared-source";
import { useSettingsDeskProfile } from "@/components/ward-management/settings/settings-desk-profile";
import { SiteFeaturesCard } from "@/components/ward-management/settings/site-features-card";
import { SiteAuthorisationCard } from "@/components/ward-management/settings/site-authorisation-card";
import { SharedAccessContext } from "@/components/ward-management/shell/ward-shared-access-context";

import styles from "@/components/ward-management/settings/access-settings.module.css";

/** The desks that see the Access tab. Everyone else has nothing to give. */
export function showsAccessTab(desk: WardAccess): boolean {
  return desk.role === "admin" || desk.role === "coordinator" || desk.role === "ward" || desk.role === "ed";
}

/** Where the roles list comes from: the local demo's made-up staff, or the shared server. */
type AccessAdminSource = {
  readonly memberships: readonly AccessMembership[];
  readonly requests: readonly AccessRequest[];
  /** Who can be picked to grant to: the demo staff, or the accounts the server knows (REG-286). */
  readonly people: readonly { readonly id: string; readonly label: string; readonly access?: WardAccess | null }[];
  readonly label: (actorId: string) => string;
  /** The signed-in account. An admin cannot remove their own admin role here. */
  readonly self?: string | null;
  readonly grant: (input: { actorId: string; access: WardAccess; expiresAt: Instant }) => Promise<StepUpResult>;
  readonly revoke: (id: string) => Promise<StepUpResult>;
  readonly decide: (id: string, decision: "approved" | "declined", expiresAt: Instant) => Promise<StepUpResult>;
  /**
   * Opens an answered request again, ending a role that the answer gave. Absent where the server has no
   * reopen step (the shared workspace): then the result line offers no Undo.
   */
  readonly reopen?: (id: string) => Promise<StepUpResult>;
  /** Why the lists may be out of date (the server was not reached). */
  readonly problem?: string | null;
  /** True until the first read from the server comes back. */
  readonly loading?: boolean;
};

const READING = "Reading from the server.";

const GRANT_DAYS = [30, 90, 180, 365] as const;
/** The lengths of cover on offer; Who can change what reads them too. */
export const COVER_HOURS = [4, 8, 12].filter((hours) => hours * 60 <= COVER_MAX_MINUTES);

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "in 10 days", "3 hours ago": the demo clock's minutes, in words. */
function whenText(at: Instant, now: Instant): string {
  const minutes = Math.abs(at - now);
  const amount =
    minutes >= MINUTES_PER_DAY
      ? plural(Math.round(minutes / MINUTES_PER_DAY), "day")
      : minutes >= 60
        ? plural(Math.round(minutes / 60), "hour")
        : plural(minutes, "minute");
  return at >= now ? `in ${amount}` : `${amount} ago`;
}

/** A role's name inside a sentence: "nurse in charge", but "ED clinician". */
function roleInSentence(role: WardAccessRole): string {
  const label = ACCESS_ROLE_LABELS[role];
  return role === "ed" ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

const STATUS: Record<MembershipStatus, { label: string; tone: WfTone }> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Not active yet: the server is not updated", tone: "warning" },
  unused: { label: "Switched off, not used for a long time", tone: "closed" },
  ended: { label: "Ended", tone: "neutral" },
};

function useLocalAdminSource(desk: WardAccess, now: Instant, places: AccessPlaces): AccessAdminSource {
  const { memberships, requests } = useLocalAccessAdmin(now);
  const { name, role } = useSettingsDeskProfile();
  const you = name === role ? "You" : `You, ${name}`;
  return useMemo(() => {
    const admin = { access: desk, actorId: DEMO_ADMIN_ID };
    return {
      // The demo has one signed-in person, so their own row is the desk they are working at now.
      memberships: memberships.map((m) => (m.actorId === DEMO_ADMIN_ID ? { ...m, access: desk } : m)),
      requests,
      people: DEMO_STAFF.filter((person) => person.id !== DEMO_ADMIN_ID),
      label: (id) => (id === DEMO_ADMIN_ID ? you : demoStaffLabel(id)),
      self: DEMO_ADMIN_ID,
      grant: async (input) => localGrant(admin, { ...input, now, places }),
      revoke: async (id) => localRevoke(admin, id, now, places),
      decide: async (id, decision, expiresAt) => localDecide(admin, id, decision, { expiresAt, now, places }),
      reopen: async (id) => localReopen(admin, id, { now, places }),
    };
  }, [memberships, requests, desk, now, places, you]);
}

/**
 * One line saying what the last change did, read aloud. A change that can be reversed carries an Undo
 * for 5 minutes (D-421); pressing it runs `undo` and the line then says what was undone.
 */
function useResult(): [ReactNode, (message: string | null, done: string, undo?: UndoOffer) => void] {
  const [shown, setShown] = useState<{ text: string; undo?: UndoOffer } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clearTimer, []);
  const line = shown ? (
    <p className={styles.result} role="status" data-testid="ward-access-result">
      {shown.text}
      {shown.undo ? (
        <>
          {" "}
          <Button
            size="sm"
            variant="ghost"
            data-testid="ward-access-undo"
            onClick={() => {
              const offer = shown.undo!;
              clearTimer();
              setShown({ text: shown.text });
              void offer.run().then((refusal) => setShown({ text: refusal ?? offer.done }));
            }}
          >
            {shown.undo.label ?? "Undo"}
          </Button>
        </>
      ) : null}
    </p>
  ) : null;
  return [
    line,
    (message, done, undo) => {
      clearTimer();
      if (message !== null || !undo) {
        setShown({ text: message ?? done });
        return;
      }
      setShown({ text: done, undo });
      timer.current = setTimeout(() => setShown({ text: done }), UNDO_WINDOW_TOAST_MS);
    },
  ];
}

/** What Undo does: runs the reversal (behind the same step-up) and says what it did. */
type UndoOffer = { run: () => Promise<StepUpResult>; done: string; label?: string };

/**
 * Settings overhaul (Josh, 16 Nov 2026): a ward or ED desk asks for cover from Your desk. A desk that
 * manages roles has Staff access instead, which holds its cover with the roles and access log.
 */
export function DeskCoverSettings() {
  const { desk, previewOf } = useWardAccessSnapshot();
  if (previewOf || desk.role === "admin") return null;
  return <CoverPanel />;
}

/** Whether this desk manages roles (an access admin or a statewide coordinator): it gets Staff access. */
export function showsStaffAccess(desk: WardAccess): boolean {
  return managesAccess(desk);
}

/** The Access tab's content for the current desk. */
export function AccessSettings() {
  const { desk, previewOf } = useWardAccessSnapshot();
  if (previewOf) return <p className={styles.intro}>Preview only. Access changes are made from your own desk.</p>;
  if (desk.role === "admin") return <AccessAdminPanel />;
  // A statewide coordinator gives cover and also manages roles (managesAccess, review on PR #363).
  // Audit three review: each panel is one column that stacks on its own, so the two columns no
  // longer share grid rows and leave a hole beside the taller card.
  if (managesAccess(desk))
    return (
      <>
        <div className={styles.column}>
          <CoverPanel />
        </div>
        <div className={styles.column}>
          <AccessAdminPanel />
        </div>
      </>
    );
  return <CoverPanel />;
}

/**
 * Item 5 (18 Dec 2026): how many access requests still wait for an answer, from the same source
 * Staff access reads (the shared list when there is one, else the demo list). A count only, for the
 * access admin's Governance home to say so; the requests themselves stay under Staff access.
 */
export function useOpenAccessRequestCount(now: Instant): number {
  const local = useLocalAccessAdmin(now);
  const shared = useSharedAdminSource(useContext(SharedAccessContext), now, true);
  const requests = shared ? shared.requests : local.requests;
  return requests.filter((request) => request.decision === null).length;
}

function AccessAdminPanel() {
  const { desk } = useWardAccessSnapshot();
  const { units, now } = useUnscopedWardFlow();
  const places = useMemo(() => wardAccessPlaces(units), [units]);
  const local = useLocalAdminSource(desk, now, places);
  const shared = useSharedAdminSource(useContext(SharedAccessContext), now, true);
  const source: AccessAdminSource = shared ?? local;
  const { guard, dialog } = useStepUp();
  const [result, say] = useResult();

  /** Runs the change, says what it did, and answers whether it was made. */
  const run = (action: () => Promise<StepUpResult>, done: string, undo?: UndoOffer) => {
    // These saves skip the board's dispatch, so the form is told here that it holds nothing unsaved.
    const saved = noteFormSave();
    return guard(action).then((r) => {
      say(r, done, undo);
      if (r === null) saved();
      return r === null;
    });
  };
  // REG-266: a role removed by mistake can be given back, unchanged, until its own end. Cover is not a
  // role, and one switched off through disuse is not brought back to life.
  const giveBack = (m: AccessMembership): UndoOffer | undefined =>
    m.kind === "role" && membershipStatus(m, now) === "active"
      ? {
          run: () => guard(() => source.grant({ actorId: m.actorId, access: m.access, expiresAt: m.expiresAt })),
          done: `Given back: ${source.label(m.actorId)}, ${describe(m.access)}.`,
          label: "Give back",
        }
      : undefined;
  const undoOf = (request: AccessRequest, undone: string): UndoOffer | undefined =>
    source.reopen ? { run: () => guard(() => source.reopen!(request.id)), done: undone } : undefined;
  // Polish r2: the place's synthetic "(placeholder)" tag is left off; the footer says every record is synthetic.
  const place = (access: WardAccess) => accessPlaceLabel(access, units).replace(/ \(placeholder\)$/, "");
  const describe = (access: WardAccess) => `${accessRoleLabel(access)}, ${place(access)}`;
  const live = source.memberships.filter((m) => membershipStatus(m, now) !== "ended");
  const [roleQuery, setRoleQuery] = useState("");
  const wanted = roleQuery.trim().toLowerCase();
  const listed = live.filter((m) =>
    [source.label(m.actorId), ACCESS_ROLE_LABELS[m.access.role], place(m.access)].some((words) =>
      words.toLowerCase().includes(wanted),
    ),
  );
  const open = source.requests.filter((r) => r.decision === null);
  // Read from the register (D-106, 9 Nov 2026); synthetic until signed.
  const defaultDays = CLINICAL_VALUES.accessGrantDefault.value;
  const defaultEnd = now + defaultDays * MINUTES_PER_DAY;

  // Batch 4 item 20 (D-142): the access admin's Features at this site card. Desktop sets it in the
  // left column under the intro, beside Requests for access; a phone shows it after the requests.
  const siteFeatures = desk.role === "admin";

  return (
    <>
      <div className={cx(styles.lead, siteFeatures && styles.leadBesideRequests)}>
        {/* Polish r2: the end date is said once, on Give a role. Audit three review: the note now sits
            inside the Give a role card. */}
        {source.problem ? (
          <p className={styles.result} role="alert">
            {source.problem}
          </p>
        ) : null}
        {result}
      </div>

      <Card data-testid="ward-access-requests" className={siteFeatures ? styles.requestsBesideFeatures : undefined}>
        <CardHead title="Requests for access" icon={UserPlus} meta={plural(open.length, "open request")} />
        <CardBody flush>
          {open.length === 0 ? (
            <p className={styles.empty} role={source.loading ? "status" : undefined}>
              {source.loading ? READING : "No requests waiting."}
            </p>
          ) : (
            <ul className={styles.list}>
              {open.map((request) => (
                <li key={request.id} className={styles.row}>
                  <span className={styles.who}>
                    <span className={styles.name}>{source.label(request.actorId)}</span>
                    <span className={styles.meta}>
                      Asked for {describe(request.access)}, {whenText(request.requestedAt, now)}
                    </span>
                  </span>
                  <span className={styles.actions}>
                    <Button
                      size="sm"
                      variant="sec"
                      onClick={() => {
                        const who = source.label(request.actorId);
                        void run(
                          () => source.decide(request.id, "approved", defaultEnd),
                          `Request from ${who} given for ${plural(defaultDays, "day")}: ${describe(request.access)}.`,
                          undoOf(request, `Undone: request from ${who} is open again, and the role is ended.`),
                        );
                      }}
                    >
                      Give for {plural(defaultDays, "day")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const who = source.label(request.actorId);
                        void run(
                          () => source.decide(request.id, "declined", defaultEnd),
                          `Request from ${who} declined.`,
                          undoOf(request, `Undone: request from ${who} is open again.`),
                        );
                      }}
                    >
                      Decline
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {siteFeatures ? (
        <div className={styles.siteFeatures}>
          <SiteFeaturesCard />
          <SiteAuthorisationCard
            units={units.filter((unit) => scopeWithinScope({ kind: "ward", unitIds: [unit.id] }, desk.scope, places))}
          />
        </div>
      ) : null}

      <GrantForm
        source={source}
        units={units}
        now={now}
        onRun={run}
        note={`${desk.role === "admin" ? "" : "As a statewide coordinator you also give and remove roles. "}Nobody grants themselves a role.`}
      />

      <Card data-testid="ward-access-roles">
        <CardHead
          title="Everyone with a role"
          icon={Users}
          meta={plural(live.length, "role")}
          action={
            <SearchField
              label="Find a person by name, role or place"
              placeholder="Name, role or place"
              value={roleQuery}
              onValueChange={setRoleQuery}
              className={styles.rolesSearch}
              data-testid="ward-access-role-search"
            />
          }
        />
        <CardBody flush>
          {source.loading ? (
            <p className={styles.empty} role="status">
              {READING}
            </p>
          ) : null}
          {wanted && listed.length === 0 ? (
            <p className={styles.empty} role="status">
              No role matches &ldquo;{roleQuery.trim()}&rdquo;
            </p>
          ) : null}
          <ul className={styles.list}>
            {listed.map((m) => {
              const status = membershipStatus(m, now);
              const notes = reviewNotes(m, now);
              const switchOffDays = daysToUnusedSwitchOff(m, now);
              const removeWords = `Remove ${roleInSentence(m.access.role)}`;
              return (
                <li key={m.id} className={styles.row} data-testid="ward-access-role-row">
                  <span className={styles.who}>
                    <span className={styles.name}>{source.label(m.actorId)}</span>
                    {/* Polish r2: the app's " · " meta line, not three sentences. */}
                    <span className={styles.meta}>
                      {accessRoleLabel(m.access)} · {place(m.access)} · ends {whenText(m.expiresAt, now)} ·{" "}
                      {m.lastUsedAt === null ? "never used" : `used ${whenText(m.lastUsedAt, now)}`}
                    </span>
                  </span>
                  {/* Polish r2: a status chip only for an exception; an active role needs no green chip. */}
                  <span className={styles.notes}>
                    {status === "active" ? null : (
                      <Badge tone={STATUS[status].tone} size="sm">
                        {STATUS[status].label}
                      </Badge>
                    )}
                    {switchOffDays === null ? null : (
                      <Badge tone="warning" size="sm">
                        Switches off in {plural(switchOffDays, "day")}, not used
                      </Badge>
                    )}
                    {notes.endingSoon ? (
                      <Badge tone="warning" size="sm">
                        Ending soon
                      </Badge>
                    ) : null}
                    {m.kind === "cover" ? <Badge size="sm">Cover</Badge> : null}
                  </span>
                  {/* WF-34 (live test, 4 Nov 2026): no Remove on the person's own row, a destructive
                    style, and a confirm before the role ends. */}
                  {m.actorId === source.self ? null : (
                    <Button
                      size="sm"
                      variant="danger"
                      data-testid="ward-access-role-remove"
                      aria-label={`${removeWords} for ${source.label(m.actorId)}`}
                      onClick={() =>
                        void requestConfirm({
                          title: "Remove this role?",
                          message: `Remove ${describe(m.access)} from ${source.label(m.actorId)}? They lose this access straight away.`,
                          confirmLabel: "Remove role",
                          cancelLabel: "Keep role",
                        }).then((confirmed) => {
                          if (confirmed)
                            void run(() => source.revoke(m.id), `Removed: ${describe(m.access)}.`, giveBack(m));
                        })
                      }
                    >
                      {removeWords}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </CardBody>
      </Card>
      {/* Audit two #124 (Josh, 28 Nov 2026): the Access log's one home is Governance, Audit trail.
          Both desks with this tab (the access admin and the statewide coordinator) open Governance. */}
      <Card id="access-log" data-testid="ward-access-log-link">
        <CardHead
          title="Access log"
          icon={History}
          meta="Who opened which record, in Governance"
          action={
            <Link href="/bedchart/governance?tab=audit" className={buttonClass({ variant: "sec", size: "sm" })}>
              Open in Governance
            </Link>
          }
        />
      </Card>
      {dialog}
    </>
  );
}

function GrantForm({
  source,
  units,
  now,
  onRun,
  note,
}: {
  source: AccessAdminSource;
  units: readonly Unit[];
  now: Instant;
  /** Answers whether the role was given. */
  onRun: (action: () => Promise<StepUpResult>, done: string) => Promise<boolean>;
  /** The panel's note, inside the card (audit three review). */
  note: string;
}) {
  // Audit (31 Oct 2026): nothing is chosen for the admin. Each field starts empty, so a role is never
  // given to whoever happened to be first in a list.
  const [person, setPerson] = useState("");
  // "tv" is not a role of its own: it is a ward role that opens one ward's TV board and nothing else (D-772).
  const [role, setRole] = useState<WardAccessRole | "tv" | "">("");
  const options = useMemo(
    () => (role === "tv" ? tvPlaceOptions(units) : role ? placeOptions(role, units) : []),
    [role, units],
  );
  const [placeKey, setPlaceKey] = useState<string>("");
  const [days, setDays] = useState<number | null>(null);
  // A role with only one place (statewide) needs no choice.
  const place = options.find((option) => option.key === placeKey) ?? (options.length === 1 ? options[0] : undefined);
  const [sending, setSending] = useState(false);
  const wanted =
    person && role && place && days !== null
      ? {
          actorId: person,
          access: { role: role === "tv" ? "ward" : role, scope: place.scope },
          expiresAt: now + days * MINUTES_PER_DAY,
        }
      : null;
  // REG-50: a shorter end replaces the longer role, or the person would keep the later end.
  const longer = wanted ? longerLiveRoles(source.memberships, wanted, now) : [];
  const held = wanted ? sameLiveRole(source.memberships, wanted, now) : undefined;
  const same = longer.length === 0 ? held : undefined;
  const missing = sending
    ? "Giving the role."
    : !person
      ? "Choose who first."
      : !role
        ? "Choose a role."
        : !place
          ? "Choose a place."
          : days === null
            ? "Choose when it ends."
            : same
              ? `Already holds this role. It ends ${whenText(same.expiresAt, now)}.`
              : undefined;

  return (
    <Card data-leave-form="" data-testid="ward-access-grant">
      <CardHead title="Give a role" icon={KeyRound} meta="Every role has an end date" />
      <div className={styles.form}>
        <p className={cx(styles.intro, styles.formNote)}>{note}</p>
        <Field label="Person">
          <Select value={person} onChange={(event) => setPerson(event.target.value)}>
            <option value="" disabled>
              {source.loading || source.people.length > 0 ? "Choose a person" : "Nobody has asked for access yet"}
            </option>
            {source.people.map((option) => (
              <option key={option.id} value={option.id}>
                {option.access
                  ? `${option.label} · ${ACCESS_ROLE_LABELS[option.access.role]}, ${accessPlaceLabel(option.access, units)}`
                  : option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Role">
          <Select
            value={role}
            onChange={(event) => {
              setRole(event.target.value as WardAccessRole | "tv");
              setPlaceKey("");
            }}
          >
            <option value="" disabled>
              Choose a role
            </option>
            {WARD_ACCESS_ROLES.map((option) => (
              <option key={option} value={option}>
                {ACCESS_ROLE_LABELS[option]}
              </option>
            ))}
            {wardTvSignInOffered() ? <option value="tv">Ward TV</option> : null}
          </Select>
        </Field>
        <Field label="Place">
          <Select value={place?.key ?? ""} onChange={(event) => setPlaceKey(event.target.value)} disabled={!role}>
            <option value="" disabled>
              {role ? "Choose a place" : "Choose a role first"}
            </option>
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ends">
          <Select value={days === null ? "" : String(days)} onChange={(event) => setDays(Number(event.target.value))}>
            <option value="" disabled>
              Choose an end
            </option>
            {GRANT_DAYS.map((option) => (
              <option key={option} value={option}>
                In {option} days
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className={styles.formFoot}>
        <Button
          variant="pri"
          size="sm"
          disabledReason={missing}
          onClick={() => {
            if (!wanted || !place || !role) return;
            setSending(true);
            void onRun(
              async () => {
                // The new end first, so a failure part way never leaves the person with no access.
                const refused = held ? null : await source.grant(wanted);
                if (refused !== null) return refused;
                for (const old of longer) {
                  if ((await source.revoke(old.id)) !== null)
                    return `The new end is saved, but the role ending ${whenText(old.expiresAt, now)} is still there. Remove it below.`;
                }
                return null;
              },
              longer.length > 0
                ? `End changed: ${source.label(person)}, ${accessRoleLabel(wanted.access)}, ${place.label}, now ends in ${days} days.`
                : `Given: ${source.label(person)}, ${accessRoleLabel(wanted.access)}, ${place.label}, for ${days} days.`,
            ).then((given) => {
              setSending(false);
              // REG-50: an empty form cannot give the same role again, nor ask before leaving the page.
              if (!given) return;
              setPerson("");
              setRole("");
              setPlaceKey("");
              setDays(null);
            });
          }}
          data-testid="ward-access-grant-submit"
        >
          Give role
        </Button>
      </div>
    </Card>
  );
}

/**
 * Cover (feature 2). The places this desk may give cover of, and the desks that may hold it: a
 * ward's cover goes to another ward's nurse in charge, an ED's to another ED's clinician.
 */
function CoverPanel() {
  const { desk, covers } = useWardAccessSnapshot();
  const { units, now } = useUnscopedWardFlow();
  const places = useMemo(() => wardAccessPlaces(units), [units]);
  const shared = useSharedCoverSource(useContext(SharedAccessContext), now, true);
  const [account, setAccount] = useState("");
  const { guard, dialog } = useStepUp();
  const [result, say] = useResult();
  const deskId = JSON.stringify(desk);

  // R2-24-18: on the signed-in site this desk's access already holds what it is covering, and cover
  // cannot be passed on, so those places are not offered. A coordinator's own place is never cover.
  const covering = useMemo(
    () =>
      desk.role === "coordinator"
        ? []
        : (shared?.covers ?? [])
            .filter((cover) => cover.actorId === shared?.self)
            .map((cover) => JSON.stringify(cover.scope)),
    [desk.role, shared],
  );
  const givable = useMemo(
    () =>
      [...placeOptions("ward", units), ...placeOptions("ed", units)].filter(
        (option) =>
          !covering.includes(JSON.stringify(option.scope)) &&
          coverRefusal({
            giver: desk,
            giverId: deskId,
            recipientId: "anyone",
            scope: option.scope,
            minutes: 60,
            places,
            // Only which places this desk may cover is asked here; the colleague is checked on giving.
            recipientRoles: ["ward", "ed"],
          }) === null,
      ),
    [desk, deskId, units, places, covering],
  );
  // Audit (31 Oct 2026): nothing is chosen for you; the place, colleague and length start empty.
  const [placeKey, setPlaceKey] = useState("");
  const place = givable.find((option) => option.key === placeKey) ?? (givable.length === 1 ? givable[0] : undefined);
  const recipients = useMemo(
    () =>
      place ? placeOptions(place.scope.kind === "ed" ? "ed" : "ward", units).filter((o) => o.key !== place.key) : [],
    [place, units],
  );
  const [recipientKey, setRecipientKey] = useState("");
  const recipient = recipients.find((option) => option.key === recipientKey);
  const [hours, setHours] = useState<number | null>(null);
  // M58 (D-129): cover asks why, from a short list like break glass, and nothing is chosen for you.
  const [reason, setReason] = useState<CoverReasonId | "">("");
  const [sending, setSending] = useState(false);
  const coverMissing = sending
    ? "Giving the cover."
    : !place
      ? "Choose the ward or ED first."
      : shared && !account
        ? "Enter the account id first."
        : !shared && !recipient
          ? "Choose who holds it."
          : hours === null
            ? "Choose how long."
            : !reason
              ? "Choose why."
              : undefined;
  // REG-118: the same person already covering the same place. Giving it again changes when it ends.
  const recipientAccess = recipient ? coverAccess(recipient.scope) : null;
  const running = !place
    ? undefined
    : shared
      ? shared.covers.find((cover) => cover.actorId === account && sameScope(cover.scope, place.scope))
      : covers.find(
          (cover) =>
            recipientAccess !== null &&
            sameDesk(cover.recipient, recipientAccess) &&
            sameScope(cover.scope, place.scope),
        );
  // A desk sees the cover it gave or holds; a coordinator also sees any cover inside its place.
  const mine = covers.filter(
    (cover) =>
      sameDesk(cover.givenBy, desk) ||
      sameDesk(cover.recipient, desk) ||
      (desk.role === "coordinator" && scopeWithinScope(cover.scope, desk.scope, places)),
  );
  const label = (access: WardAccess) => `${accessRoleLabel(access)}, ${accessPlaceLabel(access, units)}`;

  const given = (saved: () => void, refusal: string | null, done: string, change: string) => {
    setSending(false);
    say(refusal, running ? change : done);
    if (refusal !== null) return;
    saved();
    setPlaceKey("");
    setRecipientKey("");
    setAccount("");
    setHours(null);
    setReason("");
  };
  const give = () => {
    if (hours === null || !reason || sending) return;
    const saved = noteFormSave();
    const ends = formatInstantWithDay(now + hours * 60, now);
    if (shared) {
      if (!place) return;
      const actorId = account;
      setSending(true);
      void guard(async () => {
        const refusal = await shared.give({ actorId, scope: place.scope, minutes: hours * 60, reason });
        // The new cover starts before the old one ends, so the person is never left without it.
        if (refusal !== null || !running) return refusal;
        return shared.end(String(running.id));
      }).then((r) =>
        given(
          saved,
          r,
          `Cover given: ${shared.label(actorId)} holds ${place.label} for ${plural(hours, "hour")}.`,
          `Cover changed: ${shared.label(actorId)} holds ${place.label} until ${ends}.`,
        ),
      );
      return;
    }
    if (!place || !recipient) return;
    const access = coverAccess(place.scope);
    if (!access || !recipientAccess) return;
    const minutes = hours * 60;
    setSending(true);
    void guard(async () => {
      const refusal = coverRefusal({
        giver: desk,
        giverId: deskId,
        recipientId: JSON.stringify(recipientAccess),
        scope: place.scope,
        minutes,
        places,
        recipientRoles: [recipientAccess.role],
      });
      if (refusal) return refusal;
      if (!giveCover({ recipient: recipientAccess, scope: place.scope, now, until: now + minutes, reason }))
        return "Cover was not given.";
      if (running) endCover(Number(running.id));
      return null;
    }).then((r) =>
      given(
        saved,
        r,
        `Cover given: ${recipient.label} holds ${place.label} for ${plural(hours, "hour")}.`,
        `Cover changed: ${recipient.label} holds ${place.label} until ${ends}.`,
      ),
    );
  };

  return (
    <>
      {result}
      {/* D-768: the role to ring, never a phone number. A desk that removes roles itself is not told to. */}
      {managesAccess(desk) ? null : (
        <p className={styles.intro} data-testid="ward-access-end-contact">
          To end someone&apos;s access at any hour, ring the statewide bed coordinator.
        </p>
      )}
      <Card data-leave-form="" data-testid="ward-access-cover" data-setting="cover">
        <CardHead title="Give cover" icon={KeyRound} meta="One ward or one ED" />
        {givable.length === 0 ? (
          <p className={styles.empty}>This desk has no ward or ED to give cover of.</p>
        ) : (
          <>
            <div className={styles.form}>
              {/* Audit three review: the cover note sits inside its card. */}
              <p className={cx(styles.intro, styles.formNote)}>
                Cover lasts {plural(CLINICAL_VALUES.coverLength.value, "hour")} at most and ends by itself.
              </p>
              <Field label="Cover of">
                <Select
                  value={place?.key ?? ""}
                  onChange={(event) => {
                    setPlaceKey(event.target.value);
                    setRecipientKey("");
                  }}
                >
                  <option value="" disabled>
                    Choose a ward or ED
                  </option>
                  {givable.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {shared ? (
                <Field label="Held by (account id)">
                  <TextInput
                    value={account}
                    onChange={(event) => setAccount(event.target.value.trim())}
                    autoComplete="off"
                  />
                </Field>
              ) : (
                <Field label="Held by">
                  <Select
                    value={recipient?.key ?? ""}
                    onChange={(event) => setRecipientKey(event.target.value)}
                    disabled={!place}
                  >
                    <option value="" disabled>
                      {place ? "Choose a colleague" : "Choose the place first"}
                    </option>
                    {recipients.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.scope.kind === "ed" ? "ED clinician" : "Nurse in charge"}, {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field label="For">
                <Select
                  value={hours === null ? "" : String(hours)}
                  onChange={(event) => setHours(Number(event.target.value))}
                >
                  <option value="" disabled>
                    Choose how long
                  </option>
                  {COVER_HOURS.map((option) => (
                    <option key={option} value={option}>
                      {plural(option, "hour")}
                    </option>
                  ))}
                </Select>
              </Field>
              {/* Q36: a kit radio choice, never the browser's own drop-down. */}
              <fieldset className={styles.choices} data-testid="ward-access-cover-reason">
                <legend className={styles.choicesLegend}>Why</legend>
                {COVER_REASONS.map((option) => (
                  <Radio
                    key={option.id}
                    name="ward-access-cover-reason"
                    value={option.id}
                    checked={reason === option.id}
                    onChange={() => setReason(option.id)}
                    label={option.label}
                  />
                ))}
              </fieldset>
            </div>
            <div className={styles.formFoot}>
              {running ? (
                <p className={styles.intro} data-testid="ward-access-cover-running">
                  This cover is already running until {formatInstantWithDay(running.until, now)}.
                </p>
              ) : null}
              <Button
                variant="pri"
                size="sm"
                onClick={give}
                disabledReason={coverMissing}
                data-testid="ward-access-cover-submit"
              >
                {running ? "Change end time" : "Give cover"}
              </Button>
            </div>
          </>
        )}
      </Card>
      {shared ? (
        <SharedCoverList source={shared} units={units} now={now} coordinator={desk.role === "coordinator"} say={say} />
      ) : (
        <Card data-testid="ward-access-cover-list">
          <CardHead title="Cover now" icon={Users} meta={plural(mine.length, "cover")} />
          <CardBody flush>
            {mine.length === 0 ? (
              <p className={styles.empty}>No cover given or held by this desk.</p>
            ) : (
              <ul className={styles.list}>
                {mine.map((cover) => (
                  <li key={cover.id} className={styles.row}>
                    <span className={styles.who}>
                      <span className={styles.name}>
                        {accessPlaceLabel({ role: "ward", scope: cover.scope }, units)}
                      </span>
                      <span className={styles.meta}>
                        Held by {label(cover.recipient)} until {formatInstantWithDay(cover.until, now)}. Given by{" "}
                        {label(cover.givenBy)}.
                      </span>
                    </span>
                    {sameDesk(cover.givenBy, desk) || desk.role === "coordinator" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void confirmEndCover(label(cover.recipient), coverPlace(cover.scope, units)).then(
                            (confirmed) => {
                              if (!confirmed) return;
                              void guard(async () => {
                                endCover(cover.id);
                                return null;
                              }).then((r) => say(r, "Cover ended."));
                            },
                          )
                        }
                      >
                        End cover
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      )}
      {dialog}
    </>
  );
}

const sameScope = (a: WardAccessScope, b: WardAccessScope) => JSON.stringify(a) === JSON.stringify(b);

const coverPlace = (scope: WardAccessScope, units: readonly Unit[]) => accessPlaceLabel({ role: "ward", scope }, units);

/** REG-118: ending cover always asks. The identity check is skipped for a while, so it is no guard. */
function confirmEndCover(who: string, place: string): Promise<boolean> {
  return requestConfirm({
    title: "End this cover?",
    message: `${who} will lose ${place} straight away.`,
    confirmLabel: "End cover",
    cancelLabel: "Keep cover",
  });
}

/** The shared workspace's cover list: given or held by this account, or inside a coordinator's place. */
function SharedCoverList({
  source,
  units,
  now,
  coordinator,
  say,
}: {
  source: NonNullable<ReturnType<typeof useSharedCoverSource>>;
  units: readonly Unit[];
  now: Instant;
  coordinator: boolean;
  say: (message: string | null, done: string) => void;
}) {
  const { guard, dialog } = useStepUp();
  return (
    <Card data-testid="ward-access-cover-list">
      <CardHead title="Cover now" icon={Users} meta={plural(source.covers.length, "cover")} />
      <CardBody flush>
        {source.problem ? (
          <p className={styles.empty} role="alert">
            {source.problem}
          </p>
        ) : source.loading ? (
          <p className={styles.empty} role="status">
            {READING}
          </p>
        ) : source.covers.length === 0 ? (
          <p className={styles.empty}>No cover given or held by this account.</p>
        ) : (
          <ul className={styles.list}>
            {source.covers.map((cover) => (
              <li key={cover.id} className={styles.row}>
                <span className={styles.who}>
                  <span className={styles.name}>{accessPlaceLabel({ role: "ward", scope: cover.scope }, units)}</span>
                  <span className={styles.meta}>
                    Held by {source.label(cover.actorId)} until {formatInstantWithDay(cover.until, now)}. Given by{" "}
                    {source.label(cover.grantedBy)}.
                  </span>
                </span>
                {cover.grantedBy === source.self || coordinator ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void confirmEndCover(source.label(cover.actorId), coverPlace(cover.scope, units)).then(
                        (confirmed) => {
                          if (confirmed) void guard(() => source.end(cover.id)).then((r) => say(r, "Cover ended."));
                        },
                      )
                    }
                  >
                    End cover
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      {dialog}
    </Card>
  );
}
