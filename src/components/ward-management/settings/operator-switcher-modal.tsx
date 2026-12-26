"use client";

import { useContext, useEffect, useId, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Crosshair,
  Eye,
  Globe,
  History,
  Home,
  Search,
  BedSingle,
  Siren,
  Ambulance,
  Users,
  type LucideIcon,
} from "lucide-react";

import {
  Badge,
  Checkbox,
  Drawer,
  Icon,
  Kbd,
  StatusGlyph,
  TextInput,
  buttonClass,
  cx,
  durMinutes,
  useIsPhone,
  useOptionalToast,
} from "@/components/wf";
import { edHomeSummaries } from "@/components/ward-management/ed/ed-home-derivations";
import { hubEntries } from "@/components/ward-management/hub/hub-derivations";
import { networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { agoText } from "@/components/ward-management/ward-ago-text";
import { wardChromeRole } from "@/components/ward-management/ward-chrome-role";
import { isOpen as isOpenMovement } from "@/components/ward-management/ward-derivations";
import { useWardFlowClock, useWardFlowSelect, useWardNetwork } from "@/components/ward-management/ward-flow-provider";
import { useUnscopedWardFlow } from "@/components/ward-management/shell/ward-access-context";
import {
  markDeskSwitch,
  setWardAccess,
  readWardAccessSnapshot,
  startAccessPreview,
  useEffectiveWardAccess,
  useWardAccessSnapshot,
} from "@/components/ward-management/shell/ward-access-store";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { SharedAccessContext } from "@/components/ward-management/shell/ward-shared-access-context";
import { confirmLeavingShell } from "@/components/ward-management/shell/ward-leave-guard";
import {
  ACCESS_ROLE_LABELS,
  STATEWIDE_COORDINATOR,
  accessIsWholeNetwork,
  screenDecision,
  screenForPath,
  type WardAccess,
} from "@/components/ward-management/ward-role-access";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { HEALTH_SERVICES, type HealthService } from "@/components/ward-management/ward-model";
import { movementUmrn } from "@/components/ward-management/ward-patient-resolver";
import { edById } from "@/components/ward-management/ward-sites";
import { edHref, unitHref } from "@/components/ward-management/shell/ward-facade";

import {
  currentDeskId,
  deskActions,
  COORDINATOR_DESK_ID,
  deskMatches,
  deskRoleLabel,
  recentDeskIds,
  rememberDesk,
  workstationDesks,
  type Desk,
  type DeskRole,
} from "./workstation-desks";
import { dispatchPersonaSyncForRole, usePersonaDeskId, useShellPersonaRole } from "./persona-sync";
import styles from "./workstation-switcher.module.css";
import fold from "./desk-switcher.module.css";

export interface OperatorSwitcherModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Optional callback to sync the clinical persona/role when a desk is selected. */
  readonly onSelectRole?: (role: DeskRole) => void;
}

const ROLE_ICON: Record<DeskRole, LucideIcon> = {
  coordinator: Globe,
  ward: BedSingle,
  ed: Siren,
  community: Home,
  officer: Ambulance,
};

const SERVICE_SWATCH: Record<string, string> = {
  "North Metro": "north",
  "South Metro": "south",
  "East Metro": "east",
  WACHS: "wachs",
  CAHS: "cahs",
  Private: "private",
};

/** How long the page a desk switch leaves may say the desk is opening (`markDeskSwitch`). */
export const DESK_SWITCH_WAIT_MS = 15_000;
let deskSwitchTimer: number | undefined;

/** The page left behind says the desk is opening until the new home arrives or the wait ends. */
function noteDeskSwitch(leaving: string | undefined) {
  window.clearTimeout(deskSwitchTimer);
  markDeskSwitch(leaving);
  deskSwitchTimer = window.setTimeout(() => markDeskSwitch(), DESK_SWITCH_WAIT_MS);
}

function useSafePathname(): string {
  try {
    return usePathname() ?? "";
  } catch {
    return "";
  }
}

function sameAccess(a: WardAccess, b: WardAccess): boolean {
  return a.role === b.role && JSON.stringify(a.scope) === JSON.stringify(b.scope);
}

/**
 * Go to a desk. Switch workstation, direction D (Josh, 9 Oct 2026): a site drawer with an inline preview.
 * Built from the pop-desk mock-up (31 Oct 2026): each health service folds to one summary row
 * (hospitals, people waiting in its EDs, beds ready), so the drawer opens short; the service of the
 * desk you are on opens by itself; a search opens every match; a zero is a quiet grey figure; the ED
 * figure says "waiting in ED", the rail's words for the same count; and in the shared workspace a
 * desk the signed-in role cannot open is not listed. The local demo lists every desk.
 * Search and recents on top, the desk you are on and what it can do, the statewide desks, then
 * every hospital with its ED and wards. A click expands a desk in place with its live figures and
 * what that role can do; Open desk (or a double click) navigates to that role's own home.
 */
export function OperatorSwitcherModal({ isOpen, onClose, onSelectRole }: OperatorSwitcherModalProps) {
  const baseId = useId();
  const network = useWardNetwork();
  // The whole workspace, not the desk's scoped one: this drawer is the demo's way to change desk.
  const { movements, units, bedReleases, admissions, leaveBeds, referrals, focusMovementId, configuration } =
    useUnscopedWardFlow();
  // The patient in focus is named from the desk's own scoped workspace (review on PR #330), so a
  // restricted desk never sees the UMRN of someone outside its care here.
  const scoped = useWardFlowSelect("movements", "patients", "referrals");
  // Role access plan PR 1: with the flag on, opening a desk takes that desk's access.
  const accessOn = useWardFeatureFlag("role-access");
  const { access: currentAccess } = useWardAccessSnapshot();
  const effectiveAccess = useEffectiveWardAccess();
  // Signed in to the shared workspace, the role comes from the server, never from this drawer: a
  // desk here only opens its screens (a coordinator can still preview, read only).
  const shared = useContext(SharedAccessContext) !== null;
  const [previewOnly, setPreviewOnly] = useState(false);
  const now = useWardFlowClock();
  const router = useRouter();
  const toast = useOptionalToast();
  const pathname = useSafePathname();
  const searchRef = useRef<HTMLInputElement>(null);
  // A guarded desk change belongs to the drawer opening that started it. Closing or unmounting the
  // drawer while its Leave confirmation is still showing retires that change.
  const openLifetime = useRef(0);
  useEffect(
    () => () => {
      openLifetime.current += 1;
    },
    [isOpen, effectiveAccess],
  );
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [hereOpen, setHereOpen] = useState(false);
  // A desk the signed-in role cannot open says so here.
  const [previewNote, setPreviewNote] = useState<string | null>(null);

  const { statewide, sites, teams } = useMemo(
    () =>
      workstationDesks({
        hub: hubEntries({
          units,
          bedReleases,
          admissions,
          leaveBeds,
          namedHolds: networkNamedHolds(movements, referrals),
          now,
          sites: network.sites,
        }),
        eds: edHomeSummaries(movements, now, configuration.edAccessTargetMinutes),
        movements,
        ownTeam: currentAccess.scope.kind === "team" ? currentAccess.scope.teamName : undefined,
      }),
    [
      units,
      bedReleases,
      admissions,
      leaveBeds,
      movements,
      referrals,
      now,
      configuration.edAccessTargetMinutes,
      network,
      currentAccess.scope,
    ],
  );
  const allDesks = useMemo(
    () => [...statewide, ...sites.flatMap((site) => site.desks), ...teams],
    [statewide, sites, teams],
  );
  const addressDeskId = currentDeskId(pathname);
  // REG-66: "Current" is the desk in use, not the page address, so a page this desk may not open (or a
  // shared page such as Handover) never marks another desk. Only a desk with no row of its own (a
  // bed manager) reads the address, and then only for a place it may open.
  const ownDeskId =
    accessOn && currentAccess.role !== "coordinator"
      ? (allDesks.find((desk) => sameAccess(currentAccess, accessFor(desk)))?.id ??
        (addressDeskId !== COORDINATOR_DESK_ID &&
        screenDecision(currentAccess, screenForPath(pathname), wardPlaceLookup(units)).open
          ? addressDeskId
          : null))
      : undefined;
  const hereId = ownDeskId === undefined ? addressDeskId : ownDeskId;
  const here = allDesks.find((desk) => desk.id === hereId);
  const [openSites, setOpenSites] = useState<ReadonlySet<string>>(() => new Set(here?.site ? [here.site] : []));
  // each health service folds to one summary row; the service of the desk you are on opens.
  const [openServices, setOpenServices] = useState<ReadonlySet<string>>(
    () =>
      new Set(here?.site ? sites.filter((site) => site.site === here.site).map((site) => site.service ?? "Other") : []),
  );
  const isCoordinatorRoute = wardChromeRole(pathname) === "coordinator";
  // Overall review (20 Oct 2026): a desk opened by its link is viewed as the person on the rail,
  // so the row says so rather than naming the desk's own role as though it were theirs.
  const viewerRole = useShellPersonaRole();
  const viewerDeskId = usePersonaDeskId();
  const isPhone = useIsPhone();
  const searching = query.trim().length > 0;

  /** The access a desk gives. A ward's bed manager desk is the whole hospital. */
  function accessFor(desk: Desk): WardAccess {
    switch (desk.role) {
      case "coordinator":
        return STATEWIDE_COORDINATOR;
      case "ward":
        return { role: "ward", scope: { kind: "ward", unitIds: [desk.id] } };
      case "ed":
        return { role: "ed", scope: { kind: "ed", edId: desk.id } };
      case "community":
        return { role: "community", scope: { kind: "team", teamName: desk.name } };
      case "officer":
        return { role: "officer", scope: { kind: "jobs" } };
    }
  }

  const previewing = previewOnly && currentAccess.role === "coordinator";
  // In the shared workspace (not previewing) the signed-in role stays, so the rail keeps its persona
  // and a desk whose screens that role cannot open is not opened at all (review on PR #363).
  const keepsSignedInRole = accessOn && shared && !previewing;

  /** Takes the desk's access on the way to `href`, so the page left behind waits rather than closing. */
  function takeAccess(access: WardAccess, href: string, preview = previewing) {
    if (!accessOn || (shared && !preview)) return;
    if (preview) startAccessPreview(access);
    else setWardAccess(access);
    noteDeskSwitch(pathname === href ? undefined : pathname);
  }

  /** Whether the signed-in role can open this address. Always true in the local demo. */
  function canReach(href: string): boolean {
    if (!keepsSignedInRole || accessIsWholeNetwork(currentAccess)) return true;
    return screenDecision(currentAccess, screenForPath(href), wardPlaceLookup(units)).open;
  }

  /** False, with a note, when the signed-in role cannot open this address. */
  function reachable(href: string): boolean {
    if (canReach(href)) return true;
    setPreviewNote("That desk is not part of your role. To work as another of your roles, use Switch role.");
    return false;
  }

  /**
   * B6 (Josh, 19 Oct 2026): it must be obvious the switch worked. Besides the new page and the
   * person on the rail, one short message names the desk and the role. A place name only, never a
   * patient, so nothing personal is shown. In the shared workspace the signed-in role stays, so the
   * message names that role, not the desk's.
   */
  function confirmSwitch(place: string, role: string, preview = previewing) {
    toast?.push({
      tone: "success",
      title: `Now at ${place}`,
      body: preview
        ? `Previewing as ${role}.`
        : keepsSignedInRole
          ? `Still working as ${ACCESS_ROLE_LABELS[currentAccess.role]}.`
          : accessOn
            ? `Working as ${role}. The menu shows this desk's pages.`
            : `Working as ${role}.`,
    });
  }

  /** Desks the old drawer only previewed: bed manager per hospital, executive, service coordinator, admin. */
  function openAccessDesk(access: WardAccess, href: string) {
    const executivePreview = access.role === "executive" && currentAccess.role === "coordinator";
    if (executivePreview && !sameAccess(currentAccess, effectiveAccess)) return;
    const preview = previewing || executivePreview;
    if (!executivePreview && !reachable(href)) return;
    const lifetime = openLifetime.current;
    const proceed = () => {
      if (lifetime !== openLifetime.current || (!executivePreview && !reachable(href))) return;
      if (executivePreview && !sameAccess(readWardAccessSnapshot().access, currentAccess)) return;
      takeAccess(access, href, preview);
      // PR #489 review: a service coordinator is a coordinator, so the rail's person resets as it does
      // for the statewide coordinator tile, rather than keeping the last desk's persona.
      if (access.role === "coordinator" && !keepsSignedInRole) dispatchPersonaSyncForRole("coordinator");
      onClose();
      confirmSwitch(accessPlaceLabel(access, units), ACCESS_ROLE_LABELS[access.role], preview);
      router.push(href);
    };
    if (confirmLeavingShell(proceed)) proceed();
  }

  function open(desk: Desk): boolean {
    if (!reachable(desk.href)) return false;
    takeAccess(accessFor(desk), desk.href);
    rememberDesk(desk.id);
    if (!keepsSignedInRole) {
      onSelectRole?.(desk.role);
      dispatchPersonaSyncForRole(desk.role, desk.id, desk.href);
    }
    onClose();
    confirmSwitch(desk.name, deskRoleLabel(desk.role));
    return true;
  }

  /** A desk link: opens the desk, or stays put when the signed-in role cannot open it. */
  const openLink = (desk: Desk) => (event: MouseEvent) => {
    if (!open(desk)) event.preventDefault();
  };

  // "Current" follows the role (Settings is the coordinator's desk); navigation is only blocked when
  // the browser is already on that desk's own home, so the coordinator home still opens from here.
  // With role access on, the access must match too: a service coordinator shares the statewide
  // home address but can still switch back to the statewide desk (review on PR #330).
  /**
   * PR #489 review: "You are here" only for the very desk chosen, not any desk of the same role, so
   * ward B opened by its link after choosing ward A is still viewed, not "here". A role-access desk
   * is matched by its access; otherwise by the desk "Go to a desk" last chose.
   */
  const isViewersDesk = (desk: Desk) =>
    viewerRole === desk.role &&
    (accessOn && currentAccess.role !== "coordinator"
      ? sameAccess(currentAccess, accessFor(desk))
      : viewerDeskId === desk.id);

  const atHome = (desk: Desk) => pathname === desk.href && (!accessOn || sameAccess(currentAccess, accessFor(desk)));

  function go(desk: Desk) {
    if (atHome(desk)) return;
    const lifetime = openLifetime.current;
    const proceed = () => {
      if (lifetime === openLifetime.current && !atHome(desk) && open(desk)) router.push(desk.href);
    };
    if (confirmLeavingShell(proceed)) proceed();
  }

  function toggleSite(site: string) {
    setOpenSites((current) => {
      const next = new Set(current);
      if (next.has(site)) next.delete(site);
      else next.add(site);
      return next;
    });
  }

  const recents = searching
    ? []
    : recentDeskIds()
        .filter((id) => id !== hereId)
        .map((id) => allDesks.find((desk) => desk.id === id))
        .filter((desk): desk is Desk => desk !== undefined && canReach(desk.href))
        .slice(0, 3);

  // Owner answer 38: the wards a patient was referred to are named to coordinators only. Their
  // emergency department is not another ward, so that shortcut shows on every route.
  const focusMovement = focusMovementId
    ? scoped.movements.find((movement) => movement.id === focusMovementId && isOpenMovement(movement))
    : undefined;
  const focusWardIds =
    focusMovement && isCoordinatorRoute
      ? focusMovement.acceptedUnitId
        ? [focusMovement.acceptedUnitId]
        : focusMovement.referredUnitIds
      : [];
  const focusWards = focusWardIds
    .map((id) => units.find((unit) => unit.id === id))
    .filter((unit): unit is NonNullable<typeof unit> => unit !== undefined);
  const focusEd = focusMovement ? edById(focusMovement.originEdId) : undefined;

  // In the shared workspace a desk the signed-in role cannot open is not listed (31 Oct 2026); the
  // local demo lists every desk, since there any desk can be opened.
  const listed = (desk: Desk) => canReach(desk.href);
  const visibleSites = sites
    .map((site) => ({ ...site, desks: site.desks.filter((desk) => listed(desk) && deskMatches(desk, query)) }))
    .filter((site) => site.desks.length > 0);
  const visibleTeams = teams.filter((desk) => listed(desk) && deskMatches(desk, query));
  const visibleStatewide = statewide.filter((desk) => listed(desk) && deskMatches(desk, query));
  // REG-66: the two desks that are tiles only (no row below) are found by search too.
  const tileMatches = (...words: string[]) =>
    !searching || words.some((word) => word.toLowerCase().includes(query.trim().toLowerCase()));
  const showExecutive =
    accessOn && currentAccess.role === "coordinator" && tileMatches("Executive", "Preview figures", "Statistics");
  const showAdmin = accessOn && canReach(SETTINGS_HREF) && tileMatches("Access admin", "Who works where", "Settings");
  const nothing =
    searching &&
    !visibleSites.length &&
    !visibleTeams.length &&
    !visibleStatewide.length &&
    !showExecutive &&
    !showAdmin;

  const row = (desk: Desk, label?: string) => (
    <DeskRow
      key={desk.id}
      desk={desk}
      label={label}
      now={now}
      isHere={desk.id === hereId}
      isAtHome={atHome(desk)}
      isOpen={expanded === desk.id}
      onToggle={() => setExpanded((current) => (current === desk.id ? null : desk.id))}
      onGo={() => go(desk)}
      onOpen={openLink(desk)}
      accessTargetMinutes={configuration.edAccessTargetMinutes}
      compact={isPhone}
    />
  );

  const top = (
    <div className={styles.top}>
      <TextInput
        ref={searchRef}
        icon={Search}
        type="text"
        enterKeyHint="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onClear={() => setQuery("")}
        placeholder="Hospital, ward, ED or team"
        aria-label="Find a desk"
        autoComplete="off"
        boxClassName={styles.search}
      />
      {recents.length ? (
        <div className={styles.chipRow} role="group" aria-label="Recent desks">
          <span className={styles.chipLead}>
            <Icon icon={History} size={14} />
            Recent
          </span>
          {recents.map((desk) => (
            <Link key={desk.id} href={desk.href} className={styles.chip} onClick={openLink(desk)}>
              {desk.name}
            </Link>
          ))}
        </div>
      ) : null}
      {focusMovement && !searching ? (
        <div className={styles.chipRow} role="group" aria-label="Patient in focus" data-testid="workstation-focus">
          <span className={styles.chipLead}>
            <Icon icon={Crosshair} size={14} />
            Patient in focus
            <span className={styles.mono}>
              {movementUmrn(focusMovement, {
                patients: scoped.patients,
                referrals: scoped.referrals,
                movements: scoped.movements,
              })}
            </span>
          </span>
          {focusWards.map((unit) => (
            <Link
              key={unit.id}
              href={unitHref(unit.id)}
              className={styles.chip}
              onClick={openLink({ id: unit.id, role: "ward", name: unit.name, href: unitHref(unit.id) })}
            >
              <Icon icon={BedSingle} size={14} />
              {unit.name}
            </Link>
          ))}
          {focusEd ? (
            <Link
              href={edHref(focusEd.id)}
              className={styles.chip}
              onClick={openLink({ id: focusEd.id, role: "ed", name: focusEd.name, href: edHref(focusEd.id) })}
            >
              <Icon icon={Siren} size={14} />
              {focusEd.name}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <Drawer
      open={isOpen}
      onClose={onClose}
      title="Go to a desk"
      testId="ward-operator-switcher-modal"
      // Audit settings-23: no search focus on a phone, so the keyboard does not cover the list.
      initialFocusRef={isPhone ? undefined : searchRef}
      contentClassName={styles.drawer}
      bodyClassName={styles.body}
      footer={
        <p className={styles.keys} aria-hidden="true" data-kbd-hint="">
          {/* Audit four #19 (28 Nov 2026): what happens now. Rows keep their preview (A3-41 skipped). */}
          Click a card to go. A row opens its preview, then Open. <Kbd>Esc</Kbd> closes.
        </p>
      }
      footerClassName={styles.foot}
    >
      {top}
      {/* shell-14 (13 Oct 2026): a statewide desk already shows as its own tile below (marked as the
          current page), so the "You are here" row is only for a site or team desk. */}
      {here && !searching && !statewide.some((desk) => desk.id === here.id) ? (
        <section className={styles.here} aria-label="Your desk">
          <button
            type="button"
            className={styles.hereHead}
            aria-expanded={hereOpen}
            aria-controls={`${baseId}-workstation-here-can`}
            onClick={() => setHereOpen((value) => !value)}
          >
            <span className={styles.roleIcon}>
              <Icon icon={ROLE_ICON[here.role]} size={16} />
            </span>
            <span className={`${styles.who} ${fold.whoWrap}`}>
              <b>{here.name}</b>
              <span>
                {isViewersDesk(here)
                  ? `You are here, ${deskRoleLabel(here.role)}`
                  : `You are viewing this desk as ${deskRoleLabel(viewerRole)}`}
              </span>
            </span>
            <DeskFigure desk={here} now={now} accessTargetMinutes={configuration.edAccessTargetMinutes} />
            <Icon icon={ChevronDown} size={14} className={styles.chev} />
          </button>
          {hereOpen ? (
            <div id={`${baseId}-workstation-here-can`} className={styles.hereBody}>
              <p className={styles.eyebrow}>What you can do here</p>
              <CanList role={here.role} />
            </div>
          ) : null}
        </section>
      ) : null}

      {!searching || showExecutive || showAdmin ? (
        <div className={styles.stateGrid} role="group" aria-label="Statewide desks">
          {(searching ? [] : statewide.filter(listed)).map((desk) => (
            <Link
              key={desk.id}
              href={desk.href}
              className={styles.stateTile}
              aria-current={desk.id === hereId ? "page" : undefined}
              data-testid={`workstation-open-${desk.id}`}
              onClick={(event) => {
                if (atHome(desk) || !open(desk)) event.preventDefault();
              }}
            >
              <Icon icon={ROLE_ICON[desk.role]} size={16} />
              <span className={`${styles.who} ${fold.whoWrap}`}>
                <b>{deskRoleLabel(desk.role)}</b>
                {/* the current desk says so in words, so its ring never reads as keyboard focus. */}
                <span className={fold.tileLine}>
                  {desk.id === hereId ? "Current · " : null}
                  {statewideLine(desk)}
                  {desk.pastTarget ? <PastTarget count={desk.pastTarget} /> : null}
                </span>
              </span>
            </Link>
          ))}
          {accessOn ? (
            <>
              {showExecutive ? (
                <button
                  type="button"
                  className={styles.stateTile}
                  data-testid="workstation-open-executive"
                  onClick={() => openAccessDesk({ role: "executive", scope: currentAccess.scope }, STATISTICS_HREF)}
                >
                  <Icon icon={Eye} size={16} />
                  <span className={`${styles.who} ${fold.whoWrap}`}>
                    <b>Executive</b>
                    <span>Preview figures</span>
                  </span>
                </button>
              ) : null}
              {showAdmin ? (
                <button
                  type="button"
                  className={styles.stateTile}
                  aria-current={currentAccess.role === "admin" ? "true" : undefined}
                  data-testid="workstation-open-admin"
                  onClick={() =>
                    openAccessDesk(
                      { role: "admin", scope: { kind: "statewide" } },
                      canReach(ADMIN_HOME_HREF) ? ADMIN_HOME_HREF : SETTINGS_HREF,
                    )
                  }
                >
                  <Icon icon={Users} size={16} />
                  <span className={`${styles.who} ${fold.whoWrap}`}>
                    <b>Access admin</b>
                    <span>
                      {currentAccess.role === "admin" ? "Current · " : null}
                      Who works where, no patients
                    </span>
                  </span>
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {accessOn && currentAccess.role === "coordinator" && !searching ? (
        <div className={styles.previewOnly}>
          <Checkbox
            checked={previewOnly}
            onChange={(event) => setPreviewOnly(event.target.checked)}
            data-testid="workstation-preview-only"
            label="Preview only, then come back to the coordinator desk in one tap"
          />
        </div>
      ) : null}
      {accessOn && shared && !searching ? (
        <p className={styles.empty} role="note" data-testid="workstation-shared-role-note">
          Opening a desk here shows its screens only. To work as another of your roles, use Switch role.
        </p>
      ) : null}
      {previewNote && !searching ? (
        <p className={styles.empty} role="status">
          {previewNote}
        </p>
      ) : null}

      <div className={styles.list}>
        {nothing ? <p className={styles.empty}>No desk matches &ldquo;{query.trim()}&rdquo;</p> : null}
        {searching && visibleStatewide.length ? (
          <DeskGroup label="Statewide" service="statewide">
            <div className={styles.site}>{visibleStatewide.map((desk) => row(desk))}</div>
          </DeskGroup>
        ) : null}
        {groupByService(visibleSites).map(([service, group]) => {
          const serviceOpen = searching || openServices.has(service);
          const edWaiting = group.reduce(
            (sum, site) => sum + site.desks.reduce((n, desk) => n + (desk.role === "ed" ? (desk.waiting ?? 0) : 0), 0),
            0,
          );
          const wardsReady = group.reduce(
            (sum, site) => sum + site.desks.reduce((n, desk) => n + (desk.role === "ward" ? (desk.ready ?? 0) : 0), 0),
            0,
          );
          const pastTarget = group.reduce(
            (sum, site) =>
              sum + site.desks.reduce((n, desk) => n + (desk.role === "ed" ? (desk.pastTarget ?? 0) : 0), 0),
            0,
          );
          return (
            <section key={service} className={styles.group} aria-label={service}>
              <button
                type="button"
                className={fold.serviceHead}
                aria-expanded={serviceOpen}
                disabled={searching}
                onClick={() =>
                  setOpenServices((current) => {
                    const next = new Set(current);
                    if (next.has(service)) next.delete(service);
                    else next.add(service);
                    return next;
                  })
                }
              >
                <Icon icon={ChevronDown} size={14} className={styles.chev} />
                <b className={fold.serviceName}>{service}</b>
                <span className={fold.serviceMeta}>
                  {group.length} {group.length === 1 ? "hospital" : "hospitals"}
                </span>
                {/* a zero is a quiet figure, like "0 ready" beside it; past target is said in words. */}
                <span className={styles.mini}>
                  <span className={edWaiting > 0 ? undefined : fold.none}>
                    <span className={styles.mono}>{edWaiting}</span> waiting in ED
                  </span>
                  {pastTarget > 0 ? <PastTarget count={pastTarget} /> : null}
                </span>
                <span className={styles.mini}>
                  <span className={styles.mono}>{wardsReady}</span> ready
                </span>
              </button>
              {serviceOpen ? (
                <div className={fold.serviceBody}>
                  {accessOn && !searching && isHealthService(service) && canReach(COORDINATOR_HOME_HREF) ? (
                    <button
                      type="button"
                      className={buttonClass({ variant: "ghost", size: "sm" })}
                      data-testid={`workstation-open-service-${SERVICE_SWATCH[service] ?? "other"}`}
                      onClick={() =>
                        openAccessDesk(
                          { role: "coordinator", scope: { kind: "service", service } },
                          COORDINATOR_HOME_HREF,
                        )
                      }
                    >
                      {service} coordinator desk
                    </button>
                  ) : null}
                  {group.map((site) => {
                    const isSiteOpen = searching || openSites.has(site.site);
                    const ed = site.desks.find((desk) => desk.role === "ed");
                    const wards = site.desks.filter((desk) => desk.role === "ward");
                    const ready = wards.reduce((sum, desk) => sum + (desk.ready ?? 0), 0);
                    return (
                      <div key={site.site} className={styles.site}>
                        <button
                          type="button"
                          className={styles.siteHead}
                          aria-expanded={isSiteOpen}
                          onClick={() => toggleSite(site.site)}
                          disabled={searching}
                        >
                          <Icon icon={ChevronDown} size={14} className={styles.chev} />
                          <Icon icon={Building2} size={16} />
                          <b className={styles.siteName}>{site.site}</b>
                          {ed ? (
                            <span className={styles.mini}>
                              <span className={ed.waiting ? undefined : fold.none}>
                                <span className={styles.mono}>{ed.waiting ?? 0}</span> waiting in ED
                              </span>
                              {ed.pastTarget ? <PastTarget count={ed.pastTarget} /> : null}
                            </span>
                          ) : null}
                          {wards.length ? (
                            <span className={styles.mini}>
                              <span className={styles.mono}>{ready}</span> ready
                            </span>
                          ) : null}
                        </button>
                        {isSiteOpen ? (
                          <div className={styles.siteBody}>
                            {/* The hospital is already named above, so its ED row says what it is. */}
                            {site.desks.map((desk) =>
                              row(desk, desk.role === "ed" ? "Emergency department" : undefined),
                            )}
                            {accessOn && canReach(CAPACITY_HREF) ? (
                              <BedManagerDesk
                                siteCode={siteCodeOf(site.desks, units)}
                                siteName={site.site}
                                onOpen={(access) => openAccessDesk(access, CAPACITY_HREF)}
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          );
        })}
        {visibleTeams.length ? (
          <TeamGroup
            count={visibleTeams.length}
            teams={visibleTeams.reduce((sum, desk) => sum + (desk.teamPages ?? 1), 0)}
            forceOpen={searching || visibleTeams.some((desk) => desk.id === hereId)}
          >
            {visibleTeams.map((desk) => row(desk))}
          </TeamGroup>
        ) : null}
      </div>
    </Drawer>
  );
}

const COORDINATOR_HOME_HREF = "/bedchart";
const CAPACITY_HREF = "/bedchart/capacity";
const STATISTICS_HREF = "/bedchart/statistics";
const SETTINGS_HREF = "/bedchart/settings";
const ADMIN_HOME_HREF = "/bedchart/governance";

function isHealthService(value: string): value is HealthService {
  return (HEALTH_SERVICES as readonly string[]).includes(value);
}

/** The hospital's code, read from its ED or one of its wards. */
function siteCodeOf(desks: readonly Desk[], units: readonly { id: string; siteCode: string }[]): string | undefined {
  for (const desk of desks) {
    const code = desk.role === "ed" ? edById(desk.id)?.siteCode : units.find((unit) => unit.id === desk.id)?.siteCode;
    if (code) return code;
  }
  return undefined;
}

function BedManagerDesk({
  siteCode,
  siteName,
  onOpen,
}: {
  siteCode: string | undefined;
  siteName: string;
  onOpen: (access: WardAccess) => void;
}) {
  if (!siteCode) return null;
  return (
    <button
      type="button"
      className={buttonClass({ variant: "ghost", size: "sm" })}
      data-testid={`workstation-open-bed-manager-${siteCode}`}
      onClick={() => onOpen({ role: "bed_manager", scope: { kind: "site", siteCode } })}
    >
      Site bed manager desk, {siteName}
    </button>
  );
}

function groupByService(sites: { site: string; service?: string; desks: Desk[] }[]) {
  const groups = new Map<string, typeof sites>();
  for (const site of sites) {
    const key = site.service ?? "Other";
    groups.set(key, [...(groups.get(key) ?? []), site]);
  }
  return [...groups.entries()];
}

function statewideLine(desk: Desk): string {
  return desk.role === "officer" ? `${desk.activeJobs ?? 0} active jobs` : `${desk.waiting ?? 0} waiting in ED`;
}

/**
 * " · 3 past ED target" after a wait figure, the red glyph beside the words (All EDs' term).
 * The separator sits outside the unbreakable part, so it keeps its spaces and ends a wrapped line.
 */
function PastTarget({ count }: { count: number }) {
  return (
    <>
      <span aria-hidden="true"> · </span>
      <span className={fold.pastTarget}>
        <StatusGlyph tone="danger" />
        <span className={styles.mono}>{count}</span> past ED target
      </span>
    </>
  );
}

/** The ED access target as people say it: `24 h`, or `5 h 30 min` when it is not whole hours (item 47). */
function targetLabel(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} h` : durMinutes(minutes);
}

function DeskGroup({ label, children }: { label: string; service: string; children: ReactNode }) {
  return (
    <section className={styles.group} aria-label={label}>
      <p className={styles.groupHead}>{label}</p>
      {children}
    </section>
  );
}

function TeamGroup({
  count,
  teams,
  forceOpen,
  children,
}: {
  count: number;
  teams: number;
  forceOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isOpen = forceOpen || open;
  return (
    <section className={styles.group} aria-label="Community teams">
      <div className={styles.site}>
        <button
          type="button"
          className={styles.siteHead}
          aria-expanded={isOpen}
          onClick={() => setOpen((value) => !value)}
          disabled={forceOpen}
        >
          <Icon icon={ChevronDown} size={14} className={styles.chev} />
          <Icon icon={Home} size={16} />
          <b className={styles.siteName}>Community teams</b>
          {/* Q260 (pre-launch review T1, 2 Nov 2026): the team count comes from Community's own team
              pages, as the Community screen's does; the desks follow when Q202 folds spellings into one. */}
          <span className={styles.mini}>
            <span className={styles.mono}>{teams}</span>{" "}
            {count === teams ? (teams === 1 ? "team" : "teams") : teams === 1 ? "team page" : "team pages"}
            {count === teams ? null : (
              <>
                {" · "}
                <span className={styles.mono}>{count}</span> {count === 1 ? "desk" : "desks"} to choose
              </>
            )}
          </span>
        </button>
        {isOpen ? <div className={styles.siteBody}>{children}</div> : null}
      </div>
    </section>
  );
}

function DeskFigure({ desk, now, accessTargetMinutes }: { desk: Desk; now: number; accessTargetMinutes: number }) {
  if (desk.role === "ward") {
    const age = desk.confirmedAt != null ? Math.max(0, now - desk.confirmedAt) : null;
    return (
      <span className={styles.fig}>
        <b className={styles.mono}>{desk.ready ?? 0}</b>
        <span className={styles.unit}>ready</span>
        {age == null ? (
          <span className={styles.age}>Never confirmed</span>
        ) : desk.stale ? (
          <span className={cx(styles.age, styles.stale)}>
            <StatusGlyph tone="warning" size={8} />
            Stale {durMinutes(age)}
          </span>
        ) : (
          <span className={styles.age}>{agoText(age)}</span>
        )}
      </span>
    );
  }
  if (desk.role === "ed" || desk.role === "coordinator") {
    return (
      <span className={styles.fig}>
        {desk.pastTarget ? <StatusGlyph tone="danger" /> : null}
        <b className={styles.mono}>{desk.waiting ?? 0}</b>
        <span className={styles.unit}>waiting</span>
        {desk.pastTarget ? (
          // shell-13: words stay neutral; the red glyph before the figure carries the tone.
          <span className={styles.age}>
            {desk.pastTarget} over {targetLabel(accessTargetMinutes)}
          </span>
        ) : null}
      </span>
    );
  }
  if (desk.role === "officer") {
    return (
      <span className={styles.fig}>
        <b className={styles.mono}>{desk.activeJobs ?? 0}</b>
        <span className={styles.unit}>active</span>
      </span>
    );
  }
  return null;
}

function DeskRow({
  desk,
  label,
  now,
  isHere,
  isAtHome,
  isOpen,
  onToggle,
  onGo,
  onOpen,
  accessTargetMinutes,
  compact = false,
}: {
  compact?: boolean;
  desk: Desk;
  label?: string;
  now: number;
  isHere: boolean;
  isAtHome: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onGo: () => void;
  onOpen: (event: MouseEvent) => void;
  accessTargetMinutes: number;
}) {
  const previewId = `workstation-desk-${desk.id}`;
  return (
    <div className={styles.desk} data-open={isOpen ? "true" : undefined} data-here={isHere ? "true" : undefined}>
      <div className={styles.deskRow}>
        <button
          type="button"
          className={cx(styles.deskHead, styles.deskHeadGrow)}
          aria-expanded={isOpen}
          aria-controls={previewId}
          onClick={onToggle}
          onDoubleClick={onGo}
          data-testid={`workstation-desk-${desk.id}`}
        >
          <Icon icon={ROLE_ICON[desk.role]} size={14} className={styles.rowIcon} />
          <span className={styles.deskName} title={desk.name}>
            {label ?? desk.name}
          </span>
          {isHere ? (
            <Badge tone="success" size="sm">
              Current
            </Badge>
          ) : null}
          <DeskFigure desk={desk} now={now} accessTargetMinutes={accessTargetMinutes} />
          <Icon icon={ChevronDown} size={14} className={styles.chev} />
        </button>
        {!isAtHome ? (
          <Link
            href={desk.href}
            className={buttonClass({ variant: "sec", size: "sm" })}
            onClick={onOpen}
            data-testid={`workstation-quick-open-${desk.id}`}
          >
            Open →
          </Link>
        ) : null}
      </div>
      {isOpen ? (
        <div id={previewId} className={styles.preview2}>
          {/* Audit settings-23: a phone already shows the figure in the row, so it skips the fact grid
              and folds what the desk can do, keeping Open desk in view. */}
          {compact ? (
            <details className={styles.canFold}>
              <summary>
                What this desk can do
                <Icon icon={ChevronDown} size={14} className={styles.chev} />
              </summary>
              <CanList role={desk.role} short />
            </details>
          ) : (
            <>
              <DeskFacts desk={desk} now={now} accessTargetMinutes={accessTargetMinutes} />
              <CanList role={desk.role} short />
            </>
          )}
          <div className={styles.previewFoot}>
            <span className={styles.roleName}>{deskRoleLabel(desk.role)}</span>
            {isAtHome ? (
              <span className={buttonClass({ variant: "sec", size: "sm" })} aria-disabled="true">
                You are here
              </span>
            ) : (
              <Link
                href={desk.href}
                className={buttonClass({ variant: "pri", size: "sm" })}
                onClick={onOpen}
                data-testid={`workstation-open-${desk.id}`}
              >
                Open desk
                <Icon icon={ArrowRight} size={14} />
              </Link>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DeskFacts({ desk, now, accessTargetMinutes }: { desk: Desk; now: number; accessTargetMinutes: number }) {
  let facts: [string, ReactNode, string?][] = [];
  if (desk.role === "ward") {
    const age = desk.confirmedAt != null ? Math.max(0, now - desk.confirmedAt) : null;
    facts = [
      [
        "Ready",
        desk.ready ?? 0,
        // The figure stays as the ward confirmed it; the beds still being cleaned are said beside it.
        desk.pendingPreparation ? `${desk.pendingPreparation} still being made ready` : "ward confirmed",
      ],
      ["Occupied", desk.occupied ?? 0],
      ["Closed", desk.closed ?? 0, `of ${desk.beds ?? 0} beds`],
      [
        "Confirmed",
        age == null ? "Never" : <span className={desk.stale ? styles.stale : undefined}>{agoText(age)}</span>,
        desk.stale ? "Stale" : undefined,
      ],
    ];
  } else if (desk.role === "ed") {
    facts = [
      ["Waiting", desk.waiting ?? 0, "for a bed"],
      [
        "Longest",
        desk.waiting ? <span>{durMinutes(desk.longestWaitMinutes ?? 0)}</span> : "None",
        `target ${targetLabel(accessTargetMinutes)}`,
      ],
    ];
  } else if (desk.role === "community") {
    return null;
  }
  if (!facts.length) return null;
  return (
    <dl className={styles.facts}>
      {facts.map(([label, value, sub]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={styles.mono}>{value}</dd>
          {sub ? <span className={styles.sub}>{sub}</span> : null}
        </div>
      ))}
    </dl>
  );
}

function CanList({ role, short = false }: { role: DeskRole; short?: boolean }) {
  const { can, cannot } = deskActions(role);
  const shownCan = short ? can.slice(0, 3) : can;
  const shownCannot = cannot.slice(0, 2);
  return (
    <ul className={styles.can}>
      {shownCan.map((label) => (
        <li key={label}>
          <StatusGlyph tone="success" />
          <span>{label}</span>
        </li>
      ))}
      {shownCannot.map((item) => (
        <li key={item.label} className={styles.cannot}>
          <span className={styles.dash} aria-hidden="true" />
          <span>{item.label}</span>
          <span className={styles.by}>{item.by}</span>
        </li>
      ))}
    </ul>
  );
}
