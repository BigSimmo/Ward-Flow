"use client";

/**
 * **WHO TO WORK AS, AND ASKING FOR ACCESS — the shared workspace before the board opens (role
 * access plan, later pass, Josh's go 16 Oct 2026).**
 *
 * An account with more than one role picks which one to work as for this tab (the working-as
 * picker). The choice is the membership id only, kept in this tab's session storage, and the
 * server checks it on every request. An account with no role can ask an access admin for one.
 * Nothing typed here is stored: the role and place are picked from lists.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, MapPin, Phone, RefreshCw, Shield, UserRound } from "lucide-react";

import { ACCESS_ROLE_LABELS, WARD_ACCESS_ROLES, type WardAccess, type WardAccessRole } from "./ward-role-access";
import type { SharedAccessRequest, SharedChangeResult, SharedRoleChoice } from "./ward-shared-client";
import type { SharedOwnRequestStatus } from "./ward-shared-own-request";
import { parseStoredAccess } from "./shell/ward-access-store";
import { SEED_UNITS, placeOptions, sharedDeskLabel } from "./shell/ward-access-labels";
import styles from "./ward-shared-access.module.css";
import { Arrow, DoorBanner, DoorScreen, Spinner } from "./front-door/front-door-parts";
import door from "./front-door/front-door.module.css";
import gate from "./ward-shared-role-gate.module.css";
import { ACCESS_ANSWER_POLL_MS, ACCESS_APPROVED_OPEN_MS, ACCESS_DECLINE_SHOWN_MS } from "./ward-operational-defaults";

/** #791: which account this is, so a person with several accounts can tell them apart. */
/** R2-24-5: an officer's jobs and a team's referrals to answer are waiting work, not "urgent" alerts. */
function waitingWords(role: WardAccess["role"], waiting: number): string {
  const urgent = role === "officer" || role === "community" ? "" : "urgent ";
  return waiting === 0 ? `nothing ${urgent}waiting` : `${waiting} ${urgent}waiting`;
}

function SignedInAs({ email }: { email?: string | null }) {
  return email ? <p data-testid="ward-signed-in-as">Signed in as {email}.</p> : null;
}

/** A picked list in the front door's field style: label, leading icon, the browser's own list. */
function GateSelect({
  id,
  label,
  icon,
  children,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={door.field}>
      <label htmlFor={id}>{label}</label>
      <div className={door.inwrap}>
        <span className={door.lead}>{icon}</span>
        {children}
        <ChevronDown className={gate.chevron} aria-hidden="true" />
      </div>
    </div>
  );
}

export function WardRolePicker({
  choices,
  onChoose,
  accountEmail,
  onSignOut,
}: {
  choices: readonly SharedRoleChoice[];
  onChoose: (workingAs: string) => void;
  accountEmail?: string | null;
  onSignOut: () => void;
}) {
  const named = choices
    .map((choice) => ({
      id: choice.workingAs,
      waiting: choice.waiting,
      access: parseStoredAccess(JSON.stringify({ role: choice.role, scope: choice.scope }), { shared: true }),
    }))
    .filter((choice): choice is typeof choice & { access: WardAccess } => choice.access !== null);
  return (
    <main id="main-content" className={styles.notice} aria-label="Choose a role" data-testid="ward-role-picker">
      <h1>Which role are you working as?</h1>
      <p>You can switch later.</p>
      {named.length === 0 ? (
        <p role="alert">
          None of this account&apos;s roles can be opened here. Ask your access admin or the statewide bed coordinator.
        </p>
      ) : (
        <ul className={styles.choices}>
          {named.map((choice) => (
            <li key={choice.id}>
              <button type="button" onClick={() => onChoose(choice.id)}>
                {sharedDeskLabel(choice.access)}
                {choice.waiting === undefined ? null : ` · ${waitingWords(choice.access.role, choice.waiting)}`}
              </button>
            </li>
          ))}
        </ul>
      )}
      <SignedInAs email={accountEmail} />
      <button type="button" onClick={onSignOut}>
        Sign out
      </button>
    </main>
  );
}

type RequestApi = {
  ownRequest(): Promise<SharedAccessRequest | null>;
  /** Item 90: the open request, or the newest answer when none is open. Older callers omit it. */
  ownRequestStatus?(): Promise<SharedOwnRequestStatus>;
  requestAccess(role: string, scope: unknown): Promise<SharedChangeResult>;
};

// The timings are named software settings in ward-operational-defaults.ts; re-exported for the poll test.
export { ACCESS_ANSWER_POLL_MS, ACCESS_APPROVED_OPEN_MS, ACCESS_DECLINE_SHOWN_MS };

/** True when an answer's server time is within the last 14 days. An unreadable time never is. */
export function recentlyDecided(decidedAt: string, now = Date.now()): boolean {
  const at = Date.parse(decidedAt);
  return Number.isFinite(at) && now - at <= ACCESS_DECLINE_SHOWN_MS;
}

const accessOf = (role: string, scope: unknown) => parseStoredAccess(JSON.stringify({ role, scope }), { shared: true });

/** Roles a person may ask for. The access admin and coordinator roles are given, not asked for. */
const ASKABLE: readonly WardAccessRole[] = WARD_ACCESS_ROLES.filter(
  (role) => role !== "admin" && role !== "coordinator",
);

/** The server's reason for a role it will not open: an officer role naming no health service. */
export const ROLE_NEEDS_SERVICE = "role-needs-service";
/** D-688: the server's reason for an account that held a role and no longer does. */
const ROLE_ENDED = "no-role-ended";

export function WardAskForAccess({
  canRequest,
  api,
  reason,
  onRetry,
  accountEmail,
  onSignOut,
}: {
  canRequest: boolean;
  api: RequestApi | null;
  /** The server's refusal code: `role-needs-service` says what to ask for, `no-role-ended` that a role was lost. */
  reason?: string | null;
  onRetry: () => void;
  accountEmail?: string | null;
  onSignOut: () => void;
}) {
  const live = canRequest && api !== null;
  const [asked, setAsked] = useState<{ access: WardAccess | null } | null>(null);
  const [role, setRole] = useState<WardAccessRole>(ASKABLE[0] ?? "ward");
  const options = useMemo(() => placeOptions(role, SEED_UNITS), [role]);
  const [placeKey, setPlaceKey] = useState("");
  const place = options.find((option) => option.key === placeKey) ?? options[0];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  /**
   * Item 90 (18 Dec 2026): what the access admin said. "approved" only after this screen saw the
   * request waiting, so an old answer never claims a role the account no longer holds; "declined"
   * when it is the newest answer and nothing is waiting, and this screen saw the request waiting or
   * it was decided within the last 14 days (review fix), until the person asks again. `stuck` marks
   * an approval whose board did not open: the form comes back with a plain line.
   */
  const [answer, setAnswer] = useState<{
    decision: "approved" | "declined";
    access: WardAccess | null;
    stuck?: boolean;
  } | null>(null);
  const sawWaiting = useRef(false);
  const retry = useRef(onRetry);
  useEffect(() => {
    retry.current = onRetry;
  }, [onRetry]);

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Set once an approval is seen: polling stops for good on this screen.
    let done = false;
    const read = (): Promise<SharedOwnRequestStatus> =>
      api.ownRequestStatus ? api.ownRequestStatus() : api.ownRequest().then((request) => ({ request }));
    const check = () => {
      clearTimeout(timer);
      if (done) return;
      read().then(
        ({ request, answered }) => {
          if (cancelled || done) return;
          if (request) {
            sawWaiting.current = true;
            setAnswer(null);
            setAsked({ access: accessOf(request.role, request.scope) });
          } else if (answered?.decision === "declined" && (sawWaiting.current || recentlyDecided(answered.decidedAt))) {
            sawWaiting.current = false;
            setAsked(null);
            setAnswer({ decision: "declined", access: accessOf(answered.role, answered.scope) });
          } else if (answered?.decision === "approved" && sawWaiting.current) {
            setAsked(null);
            const access = accessOf(answered.role, answered.scope);
            setAnswer({ decision: "approved", access });
            // The role is given: stop checking and read the account again, so the board opens with
            // it. If this screen is still here after the wait, the board did not open: show the form.
            done = true;
            sawWaiting.current = false;
            retry.current();
            timer = setTimeout(() => {
              if (!cancelled) setAnswer({ decision: "approved", access, stuck: true });
            }, ACCESS_APPROVED_OPEN_MS);
            return;
          }
          schedule();
        },
        () => {
          if (!cancelled && !done) schedule();
        },
      );
    };
    // Checks quietly while the tab is visible, and not at all while it is hidden.
    const schedule = () => {
      clearTimeout(timer);
      if (done) return;
      if (typeof document === "undefined" || document.visibilityState !== "hidden")
        timer = setTimeout(check, ACCESS_ANSWER_POLL_MS);
    };
    const onVisible = () => {
      if (done) return;
      if (document.visibilityState === "hidden") clearTimeout(timer);
      else check();
    };
    check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, api]);

  const roleId = useId();
  const placeId = useId();
  const banner = asked !== null || message !== null || answer !== null;
  const answerPlace = answer?.access ? sharedDeskLabel(answer.access) : "a role";

  // Gate restyle (Josh's card, 13 Dec 2026): the same navy entrance, brand band and card as the
  // sign-in page, so a person with no role yet stays at the front door rather than a bare page.
  return (
    <DoorScreen label="Ask for access" note={banner}>
      <div className={door.card} data-testid="ward-ask-for-access">
        <div className={door.stack}>
          <header className={door.cardHead}>
            {reason === ROLE_NEEDS_SERVICE ? (
              <>
                <h1>Your role needs a health service</h1>
                <p>
                  Your transport officer role names no health service. Ask your access admin or the statewide bed
                  coordinator to give it again with one.
                </p>
              </>
            ) : (
              <>
                {reason === ROLE_ENDED ? (
                  <>
                    <h1>Your BedChart role has ended.</h1>
                    <p>Unsaved work was not kept.</p>
                  </>
                ) : (
                  <h1>No BedChart role yet</h1>
                )}
                {/* Third visual review (13 Dec 2026): who gives roles is said once, here, and the form
                    below has no heading of its own, so "Ask for access" names only the button. */}
                <p>
                  An access admin or the statewide bed coordinator gives roles.
                  {live && !asked ? " Bed coordinator and Access admin are given, not asked for." : null}
                </p>
              </>
            )}
          </header>
          {answer?.decision === "approved" && !answer.stuck ? (
            <DoorBanner
              tone="success"
              icon="check"
              title={`Your request for ${answerPlace} was approved.`}
              body=" Opening BedChart."
            />
          ) : asked ? (
            <DoorBanner
              tone="info"
              icon="clock"
              title={`You have asked for ${asked.access ? sharedDeskLabel(asked.access) : "a role"}.`}
              body=" An access admin or the statewide bed coordinator will answer it. This page checks for the answer every 30 seconds."
            />
          ) : live ? (
            <>
              {answer?.stuck ? (
                <p className={gate.direct} role="status" data-testid="ward-access-approved-not-opened">
                  <span>
                    Your request for {answerPlace} was approved, but BedChart did not open. Choose Check again, or ask
                    your access admin or the statewide bed coordinator.
                  </span>
                </p>
              ) : null}
              {answer?.decision === "declined" ? (
                <DoorBanner
                  tone="warning"
                  icon="warning"
                  title={`Your request for ${answerPlace} was declined.`}
                  body=" You can ask again below, or ask your access admin or the statewide bed coordinator."
                />
              ) : null}
              <form
                data-leave-free=""
                className={`${door.form} ${gate.ask}`}
                aria-busy={busy || undefined}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!place || busy) return;
                  const access: WardAccess = { role, scope: place.scope };
                  setBusy(true);
                  setMessage(null);
                  api.requestAccess(role, place.scope).then(
                    (refusal) => {
                      setBusy(false);
                      if (refusal === null) {
                        sawWaiting.current = true;
                        setAnswer(null);
                        setAsked({ access });
                      } else setMessage(refusal);
                    },
                    () => {
                      setBusy(false);
                      setMessage("The request could not be confirmed. Reload to check its status before trying again.");
                    },
                  );
                }}
              >
                <GateSelect id={roleId} label="Role" icon={<Shield aria-hidden="true" />}>
                  <select
                    id={roleId}
                    className={gate.select}
                    value={role}
                    onChange={(event) => {
                      setRole(event.target.value as WardAccessRole);
                      setPlaceKey("");
                    }}
                    disabled={busy}
                  >
                    {ASKABLE.map((option) => (
                      <option key={option} value={option}>
                        {ACCESS_ROLE_LABELS[option]}
                      </option>
                    ))}
                  </select>
                </GateSelect>
                <GateSelect id={placeId} label="Place" icon={<MapPin aria-hidden="true" />}>
                  <select
                    id={placeId}
                    className={gate.select}
                    value={place?.key ?? ""}
                    onChange={(event) => setPlaceKey(event.target.value)}
                    disabled={busy}
                  >
                    {options.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </GateSelect>
                {message && <DoorBanner tone="danger" icon="alert" title={message} />}
                <button type="submit" className={`${door.btn} ${door.btnPrimary}`} disabled={busy || !place}>
                  {busy ? (
                    <>
                      <Spinner />
                      Please wait…
                    </>
                  ) : (
                    <>
                      Ask for access
                      <Arrow />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <p className={gate.direct}>
              <UserRound aria-hidden="true" />
              <span>Ask your access admin directly.</span>
            </p>
          )}
          {/* D-768: who to ring out of hours. The role only, never a phone number. */}
          {answer?.decision === "approved" && !answer.stuck ? null : (
            <p className={door.hint} data-testid="ward-access-night-contact">
              <Phone aria-hidden="true" />
              <span>Need access now? Ring the statewide bed coordinator, at any hour.</span>
            </p>
          )}
          <button
            type="button"
            className={`${door.btn} ${live && !asked ? door.btnSecondary : door.btnPrimary}`}
            onClick={onRetry}
          >
            <RefreshCw aria-hidden="true" />
            Check again
          </button>
          <div className={`${door.cardFoot} ${gate.foot}`}>
            <SignedInAs email={accountEmail} />
            <button type="button" className={door.link} onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    </DoorScreen>
  );
}
