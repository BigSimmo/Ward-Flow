# Routes, shell, navigation and shared UI

## Phone page preparation — 24 October 2026

The phone dock and the phone menu's page and outstanding-work links request full Next.js
prefetching while visible. Ward routes render dynamically, so the default prefetch prepares
the route tree and loading shell without the destination's page code. Full prefetch lets a
ready destination open without another navigation request; its figures still read the current
client store. The existing loading state remains available for an early tap or a failed prefetch.
`tests/ui-ward-chrome-header.spec.ts` checks touch navigation to Referrals and Capacity against
the production build, including navigation with destination requests blocked after preparation.
This changes background page preparation, not the screen design, access rules or script budgets.

## Shared save recovery — 23 October 2026

`ward-shared-access.tsx` publishes memory-only save recovery through
`shell/ward-shared-save-context.ts`. `ward-shared-save-status.tsx` keeps the existing status and
Retry within the top open sheet's focus trap, following `wf/sheet-focus.ts` as sheets stack or
their portal roots mount. The background controls are inert while that recovery is shown; an
already-inert inline dialog keeps the global fallback instead. No action is queued in browser
storage. `tests/ward-shared-recovery.dom.test.tsx` covers the recovery controls, retained form
state, nested and late-mounted sheets, focus and cleanup.

## Current routing reference — 21 October 2026

Start with the [current architecture orientation](../../codebase-index.md) and the
[generated screen map](../SCREEN-MAP.md). The dated updates below describe their own changes;
the [September census](#historical-census--25-september-2026) retains earlier counts and route descriptions.

Source checked at `fc30c90c9cdae9a208786ade6e885750f770a7ea`: the
[`/bedchart/transport` route](../../../src/app/bedchart/transport/page.tsx) redirects to
`/bedchart/transport/officer`. The census's `/movements` destination is historical. This source read
does not reverify the other routes or a running server.

## Header Back — 20 October 2026

`shell/ward-back.ts` decides which screens are drill-downs (patient, movement, ward answer, new
referral, add patient, statistics detail, bed meeting agenda, reports, and a ward, ED or team page
that is not the desk's own home) and the parent each falls back to. On those screens
`shell/ward-bar-controls.tsx` draws `WardBarBack`: on a phone it takes the Menu button's place
(the Menu sheet stays mounted for the dock); on tablet and desktop it leads the bar beside Menu or
the rail. Back follows the browser history only after the tab has moved between Ward Flow screens
(`noteWardRoute`, called by the bar), so a page opened from a link or new tab goes to its parent
instead of leaving the app. The in-page back links on Patient Now and the ward answer were
removed. `tests/ward-back.test.ts` and `tests/ward-header-back.dom.test.tsx` cover it.

## Smart defaults — 19 October 2026

`shell/use-device-choice.ts` remembers one page-layout choice per device (`ward_flow_choice_*` keys),
only from the page's own list of allowed values; a store that refuses writes keeps the choice for the
page only. All EDs uses it for its order and layout; it never stores a filter, a name or typed text.
`tests/ward-smart-defaults.dom.test.tsx` covers it with the desk-scoped form defaults.

## Confirmed usability fixes — 19 October 2026

`shell/ward-character-shortcuts.ts` stores the browser's single-character shortcut preference.
Settings Display and Handover share the switch; mounted screen handlers read the live choice.
Ctrl/Cmd+K and Escape remain available. Sign-in role digits operate only within the focused role
picker. `tests/ward-character-shortcuts.dom.test.tsx` covers these behaviors and storage fallback.
Dimmed active content uses readable opaque ink in the shared token sheet, preserving highlight
grouping in day and night themes.

## Scoped command completion — 18 October 2026

`shell/ward-access.tsx` returns explicit command outcomes for blocked preview/break-glass writes
and preserves permitted provider outcomes. `useWardRecordActors` binds record reads and opens to
the current permitted ward/team/coordinator actor rather than a borrowed coordinator identity.
The sign-in sibling remains a directly addressable role-preview demonstration; real shared sign-in
is handled by the shared access gate. The Settings digest reference is available only where the
mockup route is enabled, with an explanation in production.

## Placement touch targets — 17 October 2026

`wf/button.module.css` gives canonical medium Buttons marked `data-placement-action` a scoped
48px minimum via the ward tap token. This covers Accept, Pull and Decline in the ward home list,
arrivals corridor, coordinator shortlist and referral candidate/review actions without changing
other desktop button density. `disabledReason` keeps an unavailable action discoverable and
explains its actual gate. Confirmation, decline rationale and documented placement-review
handlers remain caller-owned. Focused interaction coverage is in
`tests/ward-placement-controls.dom.test.tsx` and the existing v10 primitive, gender-placement,
ward refusal and coordinator Undo suites.

## Design audit corrections — 17 October 2026

The shell now presents recovery messages through `shell/ward-recovery-notice.tsx` inside the work column, preserving provider-owned wording and save behaviour. Loading feedback remains in normal flow. Desktop footer disclosures wrap; print styles release the fixed-height shell ancestors so reports paginate. The Bright light theme (code id `glare`) bridges legacy and current token roles to opaque, readable screen surfaces while retaining forced-colours and print rules. `--wf-page-canvas` follows each actual page background so hero lips match without repainting the accepted page canvas.

The text-size guard now also inventories parsed font-size and font shorthand declarations through `scripts/ward-flow/font-size-inventory.mjs`, with an independent baseline and explicit unresolved-size reporting. Historical token-string ratchets remain in place.

Read the [implementation and evidence record](../../history/superpowers/plans/2026-10-17-design-audit-resolution.md) for per-item audit dispositions and verification limits.

## Feature flags, bed meeting TV and demo reset — 15 October 2026

Unfinished work now ships in the real screens behind a feature flag instead of on a hidden page.
`ward-feature-flags.ts` is the registry (owner, date, per-environment default, removal note);
`shell/ward-feature-flag-store.ts` resolves it in the browser (device choice or `?flags=` demo link,
then `NEXT_PUBLIC_WARD_FLAGS`, then the default for `NEXT_PUBLIC_WARD_ENVIRONMENT`; production
ignores device choices). Settings, Data and about lists every flag (`settings/feature-flags-card.tsx`).
A `WARD_NAV` item or rail entry with a `flag` is hidden while that flag is off.

- `/bed-meeting` → `BedMeetingTvScreen` (`bed-meeting/bed-meeting-tv.tsx`): read only, large type,
  full names (26 Oct 2026), figures from `bedMeetingSheet`. Desktop only (`ward-phone-desktop-only.tsx`).
  Flag `bed-meeting-tv`. Linked from the rail (Today), Tools and Capacity's "Open on TV". "Lock as TV"
  (`bed-meeting/tv-lock.tsx`, guard `bed-meeting/tv-lock-guard.tsx` mounted in the layout) keeps a browser on TV views until unlocked with the account's password (not a numeric PIN).
- `demo-reset/ward-demo-reset.tsx`: Quiet day, Winter surge and ED crisis in the Tools Demo panel (`tools/ward-demo-panel.tsx`), each one
  `SET_SCENARIO`. `ward-demo-network.ts` generates synthetic scenario records, and `ward-demo-desk-pressure-seed.ts` gives the two surge days ward requests and transport jobs. Live builds use only the site and ward geography from `ward-demo-topology.ts`. Flag `demo-reset`.

## Statistics and Tools update — 7 October 2026

The statistics layout preserves its seven modes and panel grids. The shared navigation anchors
under the measured WardBar height. Statistics alone uses clipped horizontal overflow on mobile,
so the document remains the sticky scroll container. Explanation disclosures and provenance
panels have been removed; operational breakdowns rendered directly through `StatisticsDetailPanel`,
which was removed by PR #306 on 15 Oct 2026.
The compact footer still identifies synthetic data. Bed, admission, decline and community counts
continue to use the existing derivations, including unavailable values rather than invented history.

`tools/ward-tools-sheet.tsx` is the shared Tools drawer (Tools review, 15 Oct 2026): one scrolling
sheet with Change view at the top, then Do now, Look up (All figures from `ward-tool-figures.tsx`
first, then catchment, contacts from the On-call directory, Form times), Print and share, More pages,
and one Demo panel (`ward-demo-panel.tsx`) at the foot. The Board time pill in the Tools and Activity drawer footers opens that Demo panel through
`ward-tools-open.ts`. Appearance, Settings and the Digest are not in Tools: the rail and Settings carry
them. The sheet loads on demand through the existing drawer shell. Simpler screens (Josh, 19 Oct 2026)
removed the Service now panel and `ward-service-now.tsx`: those figures repeated what each page shows.

The directory includes wards, ED teams, community, switchboards, bed flow coordinators, transport,
and executive/escalation roles. Approved community contact mappings retain their published
numbers and recording dates. At the owner's request, missing contact methods use labelled mock
numbers with an unassigned `0000` prefix and email addresses under `example.invalid`; those mock
methods have no call/email links. They are presentation fixtures, not verified service contacts.

The older prose-pinning DOM tests now check the requested visible-panel presentation. Calculation
fixtures remain covered separately, with additional tests for live deadlines, network figures,
contact filtering and mock-versus-published contact behavior.

## WA remediation update — 3 October 2026

`WardFlowProvider.recordWardDeparture` snapshots current patient identity, world generation and admission revision for protected departures; only explicitly anonymous legacy admissions use the legacy writer. Community record handles bind a validated acting team and are audited without impersonating a coordinator. Care projections are structured clones; denied care events retain no unvalidated payload. Fixed ward request presets avoid introducing free-text into synthetic persistence.

The detailed map below retains its earlier line numbers and baseline counts; this update supersedes conflicting pathway claims.

## WA pathway audit update — 3 October 2026

The dynamic ward page awaits `searchParams` and passes a fixed departure-planning boolean into `WardScreen`. Governance renders the new follow-up audit action with before/requested/after arrangement states. `discharges/discharge-follow-up.tsx` edits attributed arrangements through the protected command and shows the actual projected record or a refused-request message. “Plan departure” selects a ward and links to its real Decisions form. See the WA report (archived; see [the history index](../../history/README.md#deleted-files-kept-in-git-history)).

## Historical census — 25 September 2026

The original file inventory below is preserved for history, with later annotations already present.
It is not the current routing contract. In particular, use the [current transport destination](#current-routing-reference--21-october-2026)
instead of the old `/movements` descriptions below.

Read-only map, written 25 September 2026 against tip `ace8e9ee8d` on branch
`ward/extend-ward-flow-code-map` (`D:/Worktrees/Database/ward-code-map`). Covers every tracked file
under `src/app/bedchart/`, `src/app/bedchart-sign-in/`,
`src/app/mockups/ward-flow-digest/` and `src/app/ward-flow-shell-tokens.module.css` (§1); every file
in `src/components/ward-management/shell/` and `.../ward-table/` (§2–3); and every root-level
`.tsx`/`.module.css` file in `src/components/ward-management/` plus the seven root `.ts` files named
in this part's brief (`ward-nav.ts`, `ward-nav-counts.ts`, `ward-nav-icons.ts`,
`ward-nav-role-order.ts`, `use-ward-nav-counts.ts`, `use-printable-disclosures.ts`; the seventh,
`use-ward-sidebar-collapsed.ts`, was deleted on 15 Oct 2026, and `ward-nav-role-order.ts` was folded
into `shell/ward-rail-entries.ts` on 27 Oct 2026, H-0281) (§4). `ward-flow-provider.tsx` is out of scope here — it is covered
by [Engine](engine.md). Line counts are `wc -l`. Every importer count was measured for this map by
`grep -rlE 'from ["'"'"'][^"'"'"']*/<name>["'"'"']'` over `src/` (and, where noted, `tests/`), read from the
raw match list rather than the grep count alone — a naive path-suffix grep for `ward-bar` also
matches `shell/ward-bar`, and that collision was checked and removed by hand for every file where it
mattered. Nothing was run except reads, `grep`, `wc` and `git ls-files`. Back to
[the code map index](README.md).

---

## 1. Routes (`src/app/bedchart/`, `ward-flow-sign-in/`, `ward-flow-digest/`)

### 1.1 The layout chain

Every request under `/bedchart/**` passes through one server layout before reaching a
screen:

```
src/app/bedchart/layout.tsx  (WardFlowMockupLayout, a Server Component)
  <WardFlowProvider>                   the engine — see Engine
    <WardLiveRegion />                 the shell's one aria-live announcer
    <div className={styles.shellRow}>
      <WardRail />                     left rail
      <div className={styles.shellContent}>
        <WardBarMount />               resolves the route's primary action, then renders <WardBar>
        <WardBroadcastBanner />
        <WardGround>{children}</WardGround>   plain wrapper div; {children} is the routed page
      </div>
    </div>
  </WardFlowProvider>
```

`/bedchart-sign-in` and `/mockups/ward-flow-digest` are **siblings** of `/bedchart`,
not children — they have no `layout.tsx` of their own beneath the app root, so neither the access
gate, the provider nor any shell component wraps them. `ward-flow-sign-in/page.tsx`'s own doc
comment states this is deliberate: a person who has not signed in "has no rail to stand in and no bar
to read" (owner ruling, 10 September 2026).

### 1.2 Route table

Every `page.tsx` is a bullet in §1.4 below; this table is the URL-first view (53 `page.tsx` routes under `/bedchart/**` plus `/bedchart-sign-in`, the root `/` redirect and `/mockups/ward-flow-digest` = **56 routes** total; recounted 24 Oct 2026). Shared design-system primitives in `src/components/wf/**` (`v10-parts.tsx`, labeled `"v10 sections 8 to 14"`, alongside `bar.tsx`, `rail.tsx`, `drawer.tsx`, `modal.tsx`, `toast.tsx`, `pill.tsx`, `kbd.tsx`, `avatar.tsx`, `stat.tsx`, `table.tsx`, `filter-chip.tsx`, `segmented.tsx`, `banner.tsx`, `sparkline.tsx`) implement Sections 8–14 of `design/v9/design-system-v9.md`. "Screen" is the component the page renders; its file is named once in §1.4 rather than repeated per row.

| URL under `/bedchart`             | Screen                                                                  |
| --------------------------------- | ----------------------------------------------------------------------- |
| `/`                               | `CoordinatorScreen`                                                     |
| `/alerts`                         | `AlertsScreen`                                                          |
| `/board/[unitId]`                 | `WardBoard`                                                             |
| `/capacity`                       | `CapacityScreen`                                                        |
| `/command`                        | redirect → `/` (`/bedchart`)                                            |
| `/community`                      | `CommunityIndex`                                                        |
| `/community/[teamId]`             | `CommunityScreen`                                                       |
| `/constellation`                  | redirect → `/` (`/bedchart`)                                            |
| `/delays`                         | redirect → `/waiting` (filters and `?view=` carried across)             |
| `/discharges`                     | `DischargeBoard`                                                        |
| `/ed`                             | `EdIndex`                                                               |
| `/ed/[edId]`                      | `EdScreen`                                                              |
| `/escalation`                     | redirect → `/waiting`                                                   |
| `/exceptions`                     | redirect → `/waiting`                                                   |
| `/governance`                     | `WardModeWorkspace` mode `"governance"` → `GovernanceWorkbench`         |
| `/bed-meeting`                    | `BedMeetingTvScreen` (flag `bed-meeting-tv`)                            |
| `/bed-meeting/agenda`             | `BedMeetingAgendaScreen`                                                |
| `/handover`                       | `HandoverPage`                                                          |
| `/hub`                            | `HubScreen`                                                             |
| `/legal-forms`                    | `LegalFormsScreen`                                                      |
| `/movements`                      | `MovementsScreen`                                                       |
| `/movements/[movementId]`         | `PatientNowScreen` (or `WardMovementNotFound`)                          |
| `/network`                        | redirect → `/` (`/bedchart`)                                            |
| `/on-call`                        | `OnCallScreen`                                                          |
| `/out-of-area`                    | `OutOfAreaBoard`                                                        |
| `/people/[patientId]`             | `PatientNowScreen`, or `WardMovementNotFound`                           |
| `/people/new`                     | `AddPatientForm`                                                        |
| `/people/[patientId]/triage`      | `TriageScreen` (triage and risk form, built 7 Nov 2026)                 |
| `/queue`                          | redirect → `/waiting`                                                   |
| `/referrals`                      | `ReferralBoard`                                                         |
| `/referrals/new`                  | `ReferralBoard` with the referral slide-out open (`shell/ward-bar.tsx`) |
| `/reports/chronology`             | `PatientChronologyScreen`                                               |
| `/reports/downtime`               | `DowntimePackScreen`                                                    |
| `/search`                         | `PatientSearchPage`                                                     |
| `/seclusion`                      | `SeclusionScreen` (D-72, operational only)                              |
| `/settings`                       | `SettingsScreen`                                                        |
| `/statistics`                     | `StatisticsScreen`                                                      |
| `/statistics/community/[teamId]`  | `StatisticsCommunityScreen`                                             |
| `/statistics/compare`             | `StatisticsCompareScreen`                                               |
| `/statistics/ed/[edId]`           | `StatisticsEdScreen`                                                    |
| `/statistics/eds`                 | `StatisticsEdsIndex`                                                    |
| `/statistics/overview`            | `StatisticsOverviewScreen`                                              |
| `/statistics/service/[serviceId]` | `StatisticsServiceScreen`                                               |
| `/statistics/services`            | `StatisticsServicesIndex`                                               |
| `/statistics/teams`               | `StatisticsTeamsIndex`                                                  |
| `/statistics/ward/[unitId]`       | `StatisticsWardScreen`                                                  |
| `/statistics/wards`               | `StatisticsWardsIndex`                                                  |
| `/statistics/weekly`              | `WeeklyReportScreen`                                                    |
| `/triage/new`                     | `TriageStartScreen` (Start a triage, built 7 Nov 2026)                  |
| `/transport`                      | redirect → `/movements`                                                 |
| `/transport/officer`              | `OfficerScreen`                                                         |
| `/waiting`                        | `DelaysScreen` (the Waiting list; B4 step 3, 19 Oct 2026)               |
| `/ward/[unitId]`                  | `WardScreen`                                                            |
| `/ward/[unitId]/answer`           | `WardScreen` (`presentation="answer"`)                                  |
| `/wards`                          | `WardIndex`                                                             |

`/bedchart-sign-in`: `WardFlowSignInScreen`. `/` (`src/app/page.tsx`): redirect → `/bedchart`. `/mockups/ward-flow-digest`: not a page — a
route handler (`GET`) that streams `design/third-edition-mockups/ward-flow-digest.html` back verbatim.

**Eight redirect stubs**, all `redirect()` from a Server Component with no UI of their own:
`command`, `constellation` and `network` (Network screen retired 19 Oct 2026) → `/bedchart`; `escalation`, `exceptions`, `queue` →
`/waiting` (the old-bookmark banner was removed 22 Oct 2026); `delays` → `/waiting` with its query carried across; `transport` →
`/movements`. (`/ed` was formerly a redirect to `/ed/fremantle-ed` and now renders `EdIndex`.) `transport/officer` is a separate, nested route unaffected by the `transport` redirect.

### 1.3 Error and loading boundaries

Two `error.tsx` files, one `loading.tsx`, and no `not-found.tsx` under this tree:

- `src/app/bedchart/error.tsx` — the outer boundary. Wraps every route in the tree except
  the `statistics/**` routes (which have their own nearer boundary). It **cannot** catch a throw from `layout.tsx` itself (the provider's
  `useReducer` initialiser, or a module-scope throw in `ward-movements.ts`'s seed construction) —
  those still escape to the app-wide `src/app/error.tsx`.
- `src/app/bedchart/statistics/error.tsx` — the nearer boundary for the statistics
  routes. Exists because six of the prototype's render guards (five "section no longer defined"
  checks plus `admissionStagePosition`'s `default:` arm) live only there, so `retry()` re-renders
  just that segment and the message can name what failed.
- `src/app/bedchart/ward-flow-error-panel.tsx` — the shared recovery UI the first two
  boundaries both render (`WardFlowErrorPanel`), deliberately **not** the repository's generic
  `@/components/route-error-boundary`: `tests/ward-flow-seam.test.ts` caps Ward Flow's outward
  dependencies at seven approved shared modules, so the panel markup is duplicated here rather than
  importing an eighth.

### 1.4 Files

- **`src/app/bedchart/page.tsx`** (13 lines) — `/`. Renders `CoordinatorScreen`
  (`@/components/ward-management/coordinator/coordinator-screen`).
- **`src/app/bedchart/layout.tsx`** (120 lines) — `WardFlowMockupLayout`, the Server
  Component that mounts the whole shell (see §1.1). Its doc comment is the authoritative history of
  the second-edition-to-third-edition chrome retirement (Task 8, 2026-09-11) — most of the file's
  length is that record, not code.
- **`src/app/bedchart/ward-flow-layout.module.css`** (50 lines) — `.shellRow`/
  `.shellContent`, the flex-row ancestor `WardRail` needs to size itself against; composes
  `wardShellTokens` from `../../ward-flow-shell-tokens.module.css`. Switches to a column below
  1000px, matching `ward-rail.module.css`'s own breakpoint exactly (must stay in sync by hand).
- **`src/app/bedchart/ward-flow-error-panel.tsx`** (153 lines) — `WardFlowErrorPanel`, the
  shared error-boundary body (see §1.3). Renders the error message and, in development, the stack,
  behind a `<details>`. Imported by `error.tsx` and `statistics/error.tsx` only.
- **`src/app/bedchart/error.tsx`** (56 lines) — the outer error boundary. See §1.3.
- **`src/app/bedchart/statistics/error.tsx`** (41 lines) — the nearer statistics boundary.
  See §1.3.
- **`src/app/bedchart/alerts/page.tsx`** (13) — `/alerts` → `AlertsScreen`.
- **`src/app/bedchart/board/[unitId]/page.tsx`** (14) — `/board/[unitId]` → `WardBoard` (`@/components/ward-management/board/ward-board`).
- **`src/app/bedchart/capacity/page.tsx`** (19) — `/capacity` → `CapacityScreen`. Doc
  comment records that this screen absorbed the former bed-state view and the retired "morning" page
  (MERGE 02, then owner answer 41 retired the redirect outright).
- **`src/app/bedchart/command/page.tsx`** — `/command` → redirect to `/bedchart`.
- **`src/app/bedchart/community/page.tsx`** (32) — `/community` → `CommunityIndex`. Doc
  comment is explicit this is the parent route of `[teamId]` on purpose (deleting a team id from the
  URL should land on a list, not a 404) and that it is a real, linked nav entry, not a leftover.
- **`src/app/bedchart/community/[teamId]/page.tsx`** (22) — `/community/[teamId]` →
  `CommunityScreen`; `generateMetadata` resolves the team name via `communityTeamById`.
- **`src/app/bedchart/constellation/page.tsx`** (10) — redirect → `/bedchart`.
- **`src/app/bedchart/bed-meeting/page.tsx`** (22) — `/bed-meeting` → `BedMeetingTvScreen` (flag `bed-meeting-tv`).
- **`src/app/bedchart/bed-meeting/agenda/page.tsx`** (13) — `/bed-meeting/agenda` → `BedMeetingAgendaScreen`.
- **`src/app/bedchart/delays/page.tsx`** — redirect → `/waiting`, carrying the query (`?view=`, `?owner=`) across (Delays renamed Waiting, B4 step 3, 19 Oct 2026).
- **`src/app/bedchart/discharges/page.tsx`** (12) — `/discharges` → `DischargeBoard`.
- **`src/app/bedchart/ed/page.tsx`** — `/ed` → `EdIndex` (`@/components/ward-management/ed/ed-index`).
- **`src/app/bedchart/ed/[edId]/page.tsx`** (24) — `/ed/[edId]` → `EdScreen`;
  `generateMetadata` resolves the department name via `edById`.
- **`src/app/bedchart/escalation/page.tsx`** (13) — redirect → `/waiting`.
- **`src/app/bedchart/exceptions/page.tsx`** (13) — redirect → `/waiting`.
- **`src/app/bedchart/governance/page.tsx`** (12) — `/governance` → `WardModeWorkspace
mode="governance"`.
- **`src/app/bedchart/handover/page.tsx`** (12) — `/handover` → `HandoverPage`.
- **`src/app/bedchart/hub/page.tsx`** (13) — `/hub` → `HubScreen`.
- **`src/app/bedchart/legal-forms/page.tsx`** (13) — `/legal-forms` → `LegalFormsScreen`.
- **`src/app/bedchart/movements/page.tsx`** (12) — `/movements` → `MovementsScreen`.
- **`src/app/bedchart/movements/[movementId]/page.tsx`** (41) — `/movements/[movementId]`
  → `WardPatientWorkspace`, or `WardMovementNotFound` when the segment does not start with `WF-`.
  Doc comment records a fixed defect: the old cast happened before the `startsWith` check and let a
  bare `"WF-"` sentinel satisfy the `MovementId` template-literal type, so a wrong-shaped id like
  `PT-004` was echoed back quoted as `"WF-"` rather than as the text actually typed.
- **`src/app/bedchart/network/page.tsx`** (10) — redirect → `/bedchart` (Network screen retired
  19 Oct 2026; its road-time list moved to Capacity).
- **`src/app/bedchart/on-call/page.tsx`** (24) — `/on-call` → `OnCallScreen`. Doc comment
  warns this is unrelated to PsychSift's own `(search-app)/on-call` mode and to
  `caring-contacts/team-roster.tsx` — three unrelated "on-call" surfaces in one repository, none a
  source of staff data for the others.
- **`src/app/bedchart/out-of-area/page.tsx`** (13) — `/out-of-area` → `OutOfAreaBoard`.
- **`src/app/bedchart/people/new/page.tsx`** (12) — `/people/new` → `AddPatientForm` (`@/components/ward-management/patients/add-patient`).
- **`src/app/bedchart/people/[patientId]/page.tsx`** (62) — `/people/[patientId]`.
  → `PatientNowScreen` (the governed `?view=` dossier was retired 21 Oct 2026; a `PT-`
  prefix is passed as `patientId`, a `WF-` prefix as `movementId`); an id starting with neither →
  `WardMovementNotFound`. Doc comment: deliberately `/people/`, not `/patients/`, because the old
  `/patients/[patientId]` route actually looked a _Movement_ up by id.
- **`src/app/bedchart/people/[patientId]/triage/page.tsx`** (31) — `/people/[patientId]/triage` →
  `TriageScreen` (`@/components/ward-management/triage/triage-risk-form`), the triage and risk form
  (SMHMR900 and SMHMR905) for one person, opened blank. Josh's approved mock-up, built 7 Nov 2026. A
  `PT-` record code only; a UMRN or any other id → not found. Signing records `RECORD_TRIAGE_SIGNED`
  (codes only, `triage/triage-record.ts`).
- **`src/app/bedchart/triage/new/page.tsx`** (14) — `/triage/new` → `TriageStartScreen`, Start a
  triage: who it is for. Opened by New, then Triage, in the app bar and New triage in the phone's Create sheet.
- **`src/app/bedchart/queue/page.tsx`** (13) — redirect → `/waiting`.
- **`src/app/bedchart/referrals/page.tsx`** (13) — `/referrals` → `ReferralBoard
defaultSelectFirst` (`@/components/ward-management/referrals/referral-board`).
- **`src/app/bedchart/referrals/new/page.tsx`** (13) — `/referrals/new` →
  `ReferralBoard defaultSelectFirst`; the bar opens the referral slide-out over it on arrival.
- **`src/app/bedchart/reports/chronology/page.tsx`** — `/reports/chronology` → `PatientChronologyScreen` (`@/components/ward-management/reports/patient-chronology-screen`).
- **`src/app/bedchart/reports/downtime/page.tsx`** — `/reports/downtime` → `DowntimePackScreen` (`@/components/ward-management/reports/downtime-pack-screen`).
- **`src/app/bedchart/search/page.tsx`** (12) — `/search` → `PatientSearchPage`.
- **`src/app/bedchart/seclusion/page.tsx`** (13) — `/seclusion` → `SeclusionScreen` (D-72, operational only).
- **`src/app/bedchart/settings/page.tsx`** (13) — `/settings` → `SettingsScreen`.
- **`src/app/bedchart/statistics/page.tsx`** (25) — `/statistics` → `StatisticsScreen` (`@/components/ward-management/statistics/statistics-screen`).
  Doc comment: the screen must never be passed `admissions`/`referrals`/`bedReleases`/`movements` —
  those are test-only override props, and passing them from the route would silently pin a live
  figure to a fixture.
- **`src/app/bedchart/statistics/community/[teamId]/page.tsx`** (23) —
  `/statistics/community/[teamId]` → `StatisticsCommunityScreen`.
- **`src/app/bedchart/statistics/compare/page.tsx`** (21) — `/statistics/compare` →
  `StatisticsCompareScreen`; must never be passed `units`/`emergencyDepartments` overrides, for the
  same fixture-pinning reason as above.
- **`src/app/bedchart/statistics/ed/[edId]/page.tsx`** (23) — `/statistics/ed/[edId]` →
  `StatisticsEdScreen`.
- **`src/app/bedchart/statistics/eds/page.tsx`** — `/statistics/eds` → `StatisticsEdsIndex` (`@/components/ward-management/statistics/statistics-eds-index`).
- **`src/app/bedchart/statistics/overview/page.tsx`** (17) — `/statistics/overview` →
  `StatisticsOverviewScreen`.
- **`src/app/bedchart/statistics/service/[serviceId]/page.tsx`** (23) —
  `/statistics/service/[serviceId]` → `StatisticsServiceScreen`.
- **`src/app/bedchart/statistics/services/page.tsx`** — `/statistics/services` → `StatisticsServicesIndex` (`@/components/ward-management/statistics/statistics-services-index`).
- **`src/app/bedchart/statistics/teams/page.tsx`** — `/statistics/teams` → `StatisticsTeamsIndex` (`@/components/ward-management/statistics/statistics-teams-index`).
- **`src/app/bedchart/statistics/ward/[unitId]/page.tsx`** (24) —
  `/statistics/ward/[unitId]` → `StatisticsWardScreen`; must never be passed a `units` override.
- **`src/app/bedchart/statistics/wards/page.tsx`** — `/statistics/wards` → `StatisticsWardsIndex` (`@/components/ward-management/statistics/statistics-wards-index`).
- **`src/app/bedchart/statistics/weekly/page.tsx`** — `/statistics/weekly` → `WeeklyReportScreen` (`@/components/ward-management/reports/weekly-report-screen`).
- **`src/app/bedchart/transport/page.tsx`** (18) — redirect → `/movements`.
- **`src/app/bedchart/transport/officer/page.tsx`** (12) — `/transport/officer` →
  `OfficerScreen` (`@/components/ward-management/officer/officer-screen`).
- **`src/app/bedchart/waiting/page.tsx`** (14) — `/waiting` → `DelaysScreen` (the Waiting list; `/delays`, `/queue`, `/escalation` and `/exceptions` redirect here).
- **`src/app/bedchart/ward/[unitId]/page.tsx`** (36) — `/ward/[unitId]` → `WardScreen` (`@/components/ward-management/ward/ward-screen`).
  `generateMetadata` resolves the unit's name from the frozen `ward-sites.ts` fixture rather than
  the live provider (metadata generation runs on the server; `useWardFlow()` is client state) — the
  file's own comment says this is safe because a unit's _name_ is never reducer-written, so the two
  sources cannot disagree.
- **`src/app/bedchart/ward/[unitId]/answer/page.tsx`** (17) — `/ward/[unitId]/answer` →
  `WardScreen unitId presentation="answer"` (`@/components/ward-management/ward/ward-screen`).
- **`src/app/bedchart/wards/page.tsx`** (13) — `/wards` → `WardIndex`.
- **`src/app/bedchart-sign-in/page.tsx`** (21) — `/bedchart-sign-in`, a sibling
  route with no shell (§1.1). Renders `WardFlowSignInScreen`
  (`@/components/ward-flow-sign-in/ward-flow-sign-in-screen`, outside this part's scope).
- **`src/app/mockups/ward-flow-digest/route.ts`** (11) — `GET /mockups/ward-flow-digest`, a route
  handler (not a page) that reads and streams back `design/third-edition-mockups/ward-flow-digest.html`
  verbatim, "without a second, drifting copy."
- **`src/app/ward-flow-shell-tokens.module.css`** (456 lines) — the third-edition token layer:
  every CSS custom property the sixteen third-edition screens and the shell components paint with,
  copied verbatim from the approved drawing's own `:root` block. Lives under `src/app/`, **not**
  under `src/components/ward-management/`, originally so the raw-colour scan of the latter (retired 18 October 2026) did not have to
  make an exception for it — this file's whole job is to declare that raw colour once. Composed
  directly by ~39 files (`grep`, this map): every third-edition screen module, plus
  `shell/ward-bar.module.css`, `shell/ward-rail.module.css`,
  `shell/ward-reconciliation-line.module.css`, `shell/ward-service-scope-bar.module.css` and
  `ward-flow-layout.module.css`. A few names it declares (`--surface`, `--danger`) collide in NAME
  only with `globals.css`/`ckb-v2-tokens.css` — harmless, because every rule here is scoped under
  `.wardShellTokens`, which only that element and its descendants ever resolve against.

---

## 2. Shell (`src/components/ward-management/shell/`)

The "third-edition" chrome, mounted once by `layout.tsx` (§1.1) — see §5, "How a screen gets its chrome," below
for the exact mount order. 23 tracked files (11 `.tsx`/`.ts` component/logic pairs plus their CSS
modules, plus five logic-only `.ts` files and one CSS-only stub).

- **`shell/ward-bar.tsx`** (1,584 lines) — the top bar: place/route title, the Service selector
  (scopes lists to one `HealthService`, `sessionStorage`-backed via `ward-service-store.ts`), search
  (reuses `WardGlobalSearch`), three `<Sheet>` drawers (Activity — a derived event feed and page
  tally; Tasks — `WardTasksDrawer` fed by `buildActionInbox`; Tools — demonstration controls, role
  switcher, ward/ED contact tables), and the bar's one primary action
  (`resolveWardPrimaryAction`/`WARD_PRIMARY_ACTIONS` from `ward-nav.ts`). Key exports: `WardBar`,
  `WardBarMount` (the route-aware wrapper `layout.tsx` actually mounts —
  see §5), `useAppearanceStore`/`applyAppearance` (the one light/dark/auto preference writer,
  `localStorage` key kept private so a second writer cannot exist by construction). Owns the
  Escape-key order standard §7.3/§7.6 describes: an open drawer/popover closes first; then search;
  the chosen **service is never cleared by Escape**, only announced. 6 importers.
  October 2026 drawer workspace update: Figures is inside Tools, with Overview / Figures /
  Utilities / Directory / Demo sections; directory groups are searchable. Activity combines
  text search with category filtering and offers an explicit unread-notices toggle. Tasks uses
  text/severity/acknowledgement filters and acknowledges only visible unacknowledged facts in its
  bulk action. Acknowledged facts stay visible in the default view, and commitment completion
  remains separate. The three drawers share the responsive visual treatment and Sheet lifecycle.
  The owner's compact-style refinement uses floating curved panels, a full-height desktop Tools
  overview with modular columns, a navy Figures feature, pill navigation and restrained surface
  depth. Tasks keeps its fixed controls and independently scrolling cards; Activity uses compact
  timeline cards. Both themes retain the same hierarchy, and interactive controls keep a 48px tap area (since 31 October 2026 phone buttons are drawn at 40px with an invisible cover; HOW-WE-WORK section 6).
  The further compact pass reduces header, summary and swatch spacing. Activity categories scroll
  horizontally on narrow screens. Tools → Raise a referral now opens the matching Referrals drawer;
  the New referral source menu remains available. Patient / Referral / Clinical / Placement panels
  stay mounted to retain draft values. A missing diagnosis remains explicitly unselected. Referral
  focus returns to the actual launcher; sending keeps the existing unwired demo behaviour.
- **`shell/ward-bar.module.css`** (2,180 lines) — `WardBar`'s styles; composes
  `wardShellTokens` from `../../../app/ward-flow-shell-tokens.module.css`.
  The October 2026 header reference update uses larger outline action icons, a clipboard-check
  Tasks icon and unboxed header actions. New referral also stays unboxed, with a divider and
  right chevron, following the owner's clarification.
  The full referral label appears on desktop; the existing compact phone target, source menu,
  drawers, header layout and surrounding app styling are preserved.
  The owner's subsequent header refinement removes the clocks beside the title and Activity;
  recorded event times and freshness information remain in the Activity drawer.
  The final polish centres the Tasks badge, evens icon spacing and label weight, keeps status
  dots steady, and adds colour-only hover feedback and inset keyboard focus. The referral
  chevron turns down while its menu is open; reduced-motion preferences suppress transitions.
  Contextual decision, contact and export actions use the same unboxed label, divider and chevron;
  their route-specific labels and existing popover behaviour remain intact.
- **`shell/ward-rail.tsx`** (1,358 lines) — the left rail: the desk's own short menu from
  `shell/ward-rail-entries.ts` (B1; the bed coordinator's reads My list, Capacity,
  Movements, Referrals, Handover), with every other page under More in `RAIL_GROUPS` order, the
  role's `moreFirst` ids first. That one per-role definition also drives the phone menu (H-0281). Above 1200px the open rail's handover countdown card
  stands in for the menu's Handover item, which CSS hides there (A5); the Menu sheet leaves it out
  under its own countdown. The policy version is in Settings, Data and about (A7). Open/closed state (`localStorage`, open by default —
  the opposite default from the deleted `use-ward-sidebar-collapsed.ts`), the appearance toggle, and
  a service dot beside the current health service (a dot next to a _word_, never a bare colour bar —
  owner ruling Q-11 forbids the drawing's own brass "you are here" edge bar and its `.svcStripe`
  service-tint bar). Key exports: `WardRail`, `useRailOpenStore`/`setRailOpenPreference`,
  `computeShiftProgress`/`ShiftProgress`. Re-exports `ServiceBedAlert` from
  `ward-service-bed-alerts.ts`. 1 importer (`layout.tsx`).
- **`shell/ward-rail.module.css`** (2,827 lines) — the largest stylesheet in this part; must keep
  its `max-width: 1000px` breakpoint exactly matched to `ward-flow-layout.module.css`'s own.
- **`shell/ward-broadcast-banner.tsx`** (223 lines) — `WardBroadcastBanner`: renders the single
  active WA-wide broadcast alert (`getActiveBroadcastAlert`, `alerts/ward-broadcast-model.ts`) with
  a severity badge, time-remaining, acknowledgement count and an "Acknowledge" button that dispatches
  `ACKNOWLEDGE_BROADCAST_ALERT`; renders nothing when there is no active alert. 1 importer
  (`layout.tsx`). Its body (answers, counts, actions) lives in
  `shell/ward-broadcast-banner-body.tsx` (399 lines), a server-rendered `next/dynamic` chunk preloaded
  when idle, so the shared shell's first load does not carry it.
- **`shell/ward-broadcast-banner.module.css`** (193 lines) — its styles.
- **`shell/ward-live-region.tsx`** (105 lines) — the shell's one polite `aria-live` region.
  `announceToWardShell(text)` is the module-level store every announcement in the shell goes
  through; a repeated sentence gets a trailing zero-width space (escaped, never a raw invisible
  byte) so a screen reader re-announces it. Key exports: `WardLiveRegion`, `announceToWardShell`,
  `useWardLiveRegionText`, `resetWardLiveRegionForTests`. Doc comment corrects an earlier version of
  itself that cited the wrong standard section for the rule it implements. 1 importer (`layout.tsx`)
  for the component; `announceToWardShell` itself is called from several shell and screen files.
- **`shell/ward-checks.ts`** (139 lines) — **O-9**: the module store a ward screen uses to publish
  its own reconciliation checks up to the rail/bar, which are its siblings in `layout.tsx` and so
  cannot receive a prop. `WardChecksPublication` is a discriminated union
  (`{published:false}` vs `{published:true, checks}`), not an array — the whole point is that
  `??`/`|| []` cannot silently collapse "no screen has published" into "a screen published zero
  checks" (owner ruling D-40). Key exports: `useWardChecks`, `useWardChecksPublisher`,
  `resetWardChecksForTests`, `WardChecksPublication`. 2 importers (`shell/ward-bar.tsx`,
  `shell/ward-rail.tsx` via `ward-reconciliation-line.tsx`).
- **`shell/ward-command-activity.ts`** (201 lines) — `deriveCommandActivity`: projects reducer
  state (movement opens, urgency changes, legal-deadline breaches, declines, escalations,
  overrides, stage changes, referral raises/triage, rejections, capacity-refresh requests) into a
  synthetic Activity-drawer feed and four summary tiles, because Command has no real append-only
  event log. 1 importer (`shell/ward-bar.tsx`).
- **`shell/ward-drawer-bus.ts`** (38 lines) — a bare `window` `CustomEvent` bus so a screen can open
  or close one of the bar's drawers (Activity/Tasks/Tools/Referral/Service) without a prop path
  through the layout. Key exports: `openWardDrawer`, `closeWardDrawer`, `subscribeWardDrawer`,
  `subscribeWardDrawerClose`. 1 importer (`shell/ward-bar.tsx`).
- **`shell/ward-facade.ts`** (433 lines) — the one place every Ward Flow URL is built:
  `patientHref`, `unitHref`, `wardBoardHref`, `teamHref`, `communityTeamHref`, `edHref`,
  `movementHref`, `handoverHref`, `settingsHref`, `officerHref`, `onCallHref`, `digestHref`,
  `signInHref`, `wardStatisticsHref` and siblings, plus `shellFigures`/`SHELL_FIGURE_IDS` (the fixed
  set of top-line figures the shell may show) and re-exports of `ward-eligibility.ts`'s gate types.
  9 importers.
- **`shell/ward-live-region.tsx`**, **`shell/ward-prototype-footer.tsx`** (32 lines) —
  `WardPrototypeFooter`: the "Demonstration records only — Not a medical device" footer strip, a
  reusable primitive with a default note and an overridable one. 4 importers.
- **`shell/ward-prototype-footer.module.css`** (32 lines) — its styles.
- **`shell/ward-reconciliation-line.tsx`** (145 lines) — the ONE place the fixed reconciliation
  sentence is composed ("Invented figures, reconciled with each other" / "…, N figures do not
  reconcile" / the unpublished/nothing-to-reconcile variants — owner ruling 2026-09-10 §7), reading
  a `WardChecksPublication` from `ward-checks.ts`. Mounted as a sibling of `.railFoot` in
  `ward-rail.tsx`, not inside it. Key exports: `WardReconciliationLine`, `reconciliationSentence`,
  `reconciliationProblems`, `NO_RECONCILIATION_CLAUSE`, `NOTHING_TO_RECONCILE_SENTENCE`. 1 importer
  (`shell/ward-rail.tsx`).
- **`shell/ward-reconciliation-line.module.css`** (90 lines) — its styles.
- **`shell/ward-service-bed-alerts.ts`** (200 lines) — `deriveServiceBedAlerts`: groups live wards
  by health service and reports free/occupied beds, occupancy colour band (`occupancyTone`), and
  compound escalation, built on top of `capacity/service-capacity-tracker.ts`'s
  `trackServiceBedCapacity`. Key exports: `deriveServiceBedAlerts`, `occupancyTone`,
  `ServiceBedAlert`, `ServiceBedAlertsSummary`. 1 importer within this scope (`shell/ward-rail.tsx`
  re-exports its types); also used by capacity screens outside this part's scope.
- **`shell/ward-service-scope-bar.tsx`** (97 lines) — `WardServiceScopeBar`: the one control a
  scoped screen mounts to say "narrowed to one service" plus what was left out (no-recorded-service
  count, urgent-movements-outside-service count); owns the "Show all services" clear action so seven
  screens do not each reimplement it slightly differently. 1 importer within this scope's grep, plus
  several capacity/delays/movements screens outside it.
- **`shell/ward-service-scope-bar.module.css`** (70 lines) — its styles.
- **`shell/ward-my-wards-store.ts`** — My wards: the ward ids one person pins on this device
  (`MY_WARDS_STORAGE_KEY = "ward-flow-my-wards"`, localStorage, at most `MY_WARDS_LIMIT`). Ids only,
  checked on every read, and cleared at sign-out. Key exports: `useMyWards`, `toggleMyWard`,
  `parseMyWards`, `resetMyWardsForTests`.
- **`shell/ward-my-wards.tsx`** (+ `.module.css`) — `WardMyWards`, the My wards section in the open
  rail and the phone menu: links to pinned wards in today's network that the desk may open, a
  remove button each, and "Pin this ward" on a ward page. Renders nothing otherwise.
- **`help/`** (fix plan item 12, 21 Oct 2026; role tour 22 Oct 2026) — in-app help and each desk's
  tour. `ward-help-content.ts` holds `SCREEN_HELP` (keyed by rail entry id) and `GLOSSARY` (Ward Flow
  terms plus site codes). `ward-tour-steps.ts` holds each desk's tour for desktop and phone: steps
  with a selector for the real control, words built from `TourFacts`, and `tourCanDo` (from
  `deskActions`, or `ROLE_SCREENS` for the bed manager, executive and access admin).
  `ward-tour-facts.ts` reads the desk's place, home address and figures. `ward-tour.tsx` is the
  player (spotlight, card, Back, Skip, Close, resume). `ward-tour-auto-start.tsx` starts it once on a
  signed-in desk's home (role access on). `ward-help-store.ts` keeps which desks have seen their tour
  (`ward_flow_choice_tour_seen`) and where each was left (`ward_flow_choice_tour_step`), role ids and
  step numbers only, kept at sign-out. `ward-help-events.ts` sends and hears the open-help event,
  apart from the store so the header loads only it. `ward-help-host.tsx` lazy-loads the sheet, the
  tour and the auto-start. `ward-help-link.tsx` is the rail and phone menu row, marked New until
  Help is first opened (`ward-help-opened.ts`) or the tour is seen. The rail's demo people live in `shell/ward-desk-personas.ts`.
  Help search uses `correctedQuestionWords` from `ward-help-howto.ts` to correct spelling before
  stemming, including transposed letters. The clinical-question guard checks the original question;
  questions stay in component state and never become stored values or navigation parameters.
  Search consumes Escape before closing its modal layer, so the same key cannot close the Help
  sheet underneath; focus returns to that sheet's search field. Internal destinations use the client
  router, preserving memory-only workspace text while opening the result. Another tab on the current Settings
  page uses its native hash-change path. Transfer-safety decisions receive the existing clinical
  reply instead of transport how-tos.
  The index also covers Roles, colour meanings and shapes, saved-state guidance and downtime
  guidance, reusing their approved source content. Exact indexed words survive typo correction.
  `ward-help-screen-tours.ts` (2 Nov 2026) adds a Show me walk round for 15 main screens, offered
  from the "On this screen" card and search only, never as marks on the screens. Walk-rounds are
  how-tos with `around` set, kept out of the desk's job list and closest suggestions, and ranked after
  a job sharing their words. A Show me step may carry `device` ("desk" or "phone"); `showMeSteps`
  skips the other device's steps in the player, the step lists and the step count.
  Also from 2 Nov 2026: `#help=<id>` (fixed how-to id, `helpLinkTask` in `ward-help-events.ts`)
  opens Help at that job and is then removed from the address; each open answer has Copy link
  (through `ward-clipboard.ts`) and Was this helpful? (`ward-help-feedback.ts`, ids and counts only
  in `ward_flow_choice_help_helpful`, shown and cleared with the usage card). Questions to try put
  the desk's most-used jobs and the screen's walk round first. Shortcuts show on a phone-sized
  screen with a fine pointer; keyboard hints hide on touch-only screens. Help links the desk's A4
  guide (Your desk) and the screen's A4 guide (`public/help/screens/`, built by
  `scripts/build-help-cheat-sheets.mjs` from `printScreenGuides`).
  The Help sheet's search (`ward-help-find.tsx`) applies the clinical-question guard and fixed reply,
  suppressing ordinary results for those questions. With no matching answer, glossary term or setting,
  it offers the closest how-tos; another desk's topics keep their read-only presentation. Results,
  fallback suggestions and the clinical reply share a polite live region. The stand-alone Ask box
  (`ward-help-ask.tsx`) and the variant-A search box (`ward-help-search.tsx`) were retired on
  2 Nov 2026, unused since the 1 Nov redesign; `ward-help-task-list.ts` keeps only `showMeAvailable`
  and `tasksForDesk`.
  `help-content/` supplies the compact Reference group, accessible grouped glossary and quiet
  first-visit hints. Definitions remain in the existing Help sources; related-term links and group
  filters never save typed words. Hints are lazy, wait for the tour and other overlays, and retain
  only whitelisted role/topic ids in `ward_flow_choice_help_hints_seen`. The shared print-data
  adapter feeds `scripts/build-help-cheat-sheets.mjs`; `public/help/` holds nine generated A4 guides.
  Regeneration is checked in `ward-help-cheat-sheets.test.ts`. Executive Help retains its separate
  aggregate-host glossary and never obtains site terms through the operational network hook.
- **`shell/ward-service-store.ts`** (113 lines) — the one `sessionStorage`-backed module store for
  the chosen `HealthService | null` (`SERVICE_SCOPE_STORAGE_KEY = "ward-flow-service"`), read by
  `WardBar`'s Service selector, `WardRail`'s dot, and any scoped screen. `sessionStorage`, never
  `localStorage` — the choice does not outlive the tab and is not part of the persisted demo state.
  Anything that is not exactly one of `HEALTH_SERVICES` (unset key, typo, stale name) reads as
  `null`. Key exports: `useServiceScope`, `setServiceScope`, `resetServiceScopeForTests`,
  `SERVICE_SCOPE_STORAGE_KEY`. 2 importers within this scope (`shell/ward-bar.tsx`,
  `shell/ward-rail.tsx`), plus scoped screens outside it.
- **`shell/ward-shell-tokens.module.css`** (20 lines) — **superseded stub**, content moved to
  `src/app/ward-flow-shell-tokens.module.css`; left on disk only because deleting anything under
  `ward-management/` needs the owner's go-ahead. Composes/`@import`s nothing itself; nothing under
  `src/` composes from it any more.
- **`shell/ward-shell-types.ts`** (106 lines) — shared shell types with no React dependency:
  `WardReconciliationCheck`, `WardActivityTile`, `WardActivityCategory`, `WardActivityChange`,
  `WardActivityContent`, `WardAppearance`; re-exports `WardPrimaryAction` from `ward-nav.ts` rather
  than defining a second, incompatible version of it (D-16 closed that two-types-one-name trap by
  deletion, not translation). 3 importers.
- **`shell/ward-sound-store.ts`** (137 lines) — offline Web Audio synthetic two-tone chime for
  urgent buzz alerts, with `localStorage`-backed audio/visual-pulse preferences. Key exports:
  `playSyntheticUrgentChime`, `triggerUrgentBuzzAlert`, `getAudioBuzzPreference`/
  `setAudioBuzzPreference`, `getVisualPulsePreference`/`setVisualPulsePreference`. 2 importers
  outside this scope's own directory: `settings/settings-screen.tsx` (the preference toggles) and
  `ward/ward-notification-center.tsx` (the actual alert trigger) — both outside this part's file
  list, so not detailed further here.

---

## 3. Ward table (`src/components/ward-management/ward-table/`)

- **`ward-table/ward-table.tsx`** (99 lines) — `WardTable`: the shared horizontal-scroll wrapper
  plus `<table>`, extracted from eleven independently-declared `.table` blocks across five screens.
  Deliberately minimal — callers still write their own `<thead>`/`<tbody>`. `hasScrollThreshold`
  renders a fixed "scrolls sideways" sentence and a visible wrapper border, driven by the caller's
  own `--ward-table-min-width`; `overflowing` stamps `data-overflowing="true"` from a caller's own
  measured `scrollWidth` check (this is a Server Component with no access to that measurement
  itself). 15 importers.
- **`ward-table/ward-table.module.css`** (289 lines) — the canonical `.table` block;
  other stylesheets under `ward-management/` compose it rather than re-declaring it. `ed`, `ward-management-modes` and `ward-management-network` are deliberately NOT
  migrated onto it — their tables use different token layers, border modes and sticky headers by
  design, not by drift.

---

## 4. Root-level files (`src/components/ward-management/*`)

### 4.1 Classification

25 root `.tsx` files (excluding `ward-flow-provider.tsx`, covered in [Engine](engine.md)) fall into
four groups. Importer counts are `grep`-measured across `src/` only, deduplicated for the
`ward-bar`/`ward-demo-controls`/`ward-role-switcher`/`ward-chip` path-suffix collision noted in this
file's scope note.

**Mounted chrome** — rendered as part of the persistent shell or a route the shell always wraps:

- `ward-role-switcher.tsx` — mounted once, in the Tools sheet (`tools/ward-tools-sheet.tsx`), its
  only importer since the old sidebar was removed on 15 Oct 2026.
- `ward-demo-controls.tsx` — now only `WardDemoClockPopover`, the Board time pill in the
  Activity and Tools drawer footers (no header pill since D-258, 16 Nov 2026), which opens the Tools Demo panel
  (`tools/ward-demo-panel.tsx`). The old `WardDemoControls` menu was removed on 15 Oct 2026.
- `ward-global-search.tsx` — mounted once, inside `shell/ward-bar.tsx`, as the shell's one search
  box (`WardGlobalSearch`). 1 importer.
- `ward-shell.tsx` (`WardGround` export only) — mounted once, in `layout.tsx`, as the ground every
  route's content sits inside. 1 importer. (The file's other export, `WardShellHeader`, is retired
  — see §4.4.)
- `ward-tasks-drawer.tsx` — the drawer body `shell/ward-bar.tsx`'s Tasks drawer renders
  (`WardTasksDrawer`). 2 importers; `ward-chrome-header.tsx` is itself not mounted (§4.4), so only
  the `shell/ward-bar.tsx` path is live.

**Shared primitives** — presentational building blocks used across many screens, not part of the
shell itself:

- `ward-bar.tsx` (the small stacked-bar chart — **not** `shell/ward-bar.tsx`, a same-named,
  unrelated component) — 3 importers (`capacity-screen.tsx`, `delays-derivations.ts` type-only,
  `movements-screen.tsx`).
- `ward-chip.tsx` — the six-state coloured/worded chip; throws if rendered with no text. 9
  importers.
- `ward-controls.tsx` — `WardFilters`/`WardSegmented`. 2 importers.
- `ward-figure.tsx` — `WardFigure`/`WardFigureStrip`, a labelled value pair. 6 importers.
- `ward-freshness.tsx` — the one "As at …" / "Confirmed … · Ward X" / "Never confirmed" freshness
  stamp every board renders. 4 importers.
- `ward-panel.tsx` — `WardPanel`, the bordered section-with-heading primitive. 24 importers, by far
  the most-reused root file in this scope.
- `ward-record-row.tsx` — `WardRecordRow`/`WardGroupHeading`/`WardRecordList`, the one record row
  shared by Delays, Capacity and Movements. 4 importers.
- `decline-register.tsx` — `DeclineRegister`, the read-only accountability list for
  `Movement.declines`; takes an already-scoped list, performs no derivation itself. 1 importer
  (`coordinator/exception-drawer.tsx`).
- `override-register.tsx` — `OverrideRegister`, the equivalent read-only list for
  `Movement.overrides` (owner decision OD-3: visible to the party overridden). 3 importers
  (`coordinator/exception-drawer.tsx`, `governance-registers.tsx`, `ward/ward-screen.tsx`).

**Root-level screens** — rendered directly (or one hop away) by a route:

- `ward-management-console.tsx` (3,287 lines) — `WardPatientWorkspace` and
  `WardMovementNotFound`, mounted by `movements/[movementId]/page.tsx` (the movement workspace
  route) and by `people/[patientId]/page.tsx` (the not-found branch). 2 importers.
- `governance-registers.tsx` (1,928 lines) — `GovernanceWorkbench` (plus
  `GovernanceOverridesRegisterPanel`, `GovernanceAccessRecordPanel`), mounted by
  `ward-management-modes.tsx` for the `/governance` route. 1 importer.
- `ward-management-modes.tsx` (535 lines) — `WardModeWorkspace`, the mode dispatcher mounted
  directly by `governance/page.tsx`; also defines `GovernanceView`,
  `NotAMedicalDeviceStatement`, `WARD_WORKSPACE_MODES`. 2 importers.

**Retired / not mounted** — verified by `grep` for every importer under `src/` (not just this
scope's own directory):

- `ward-chrome-header.tsx` (193 lines) — `WardChromeHeader`, the second-edition top chrome
  `shell/ward-bar.tsx` replaced (Task 8, 2026-09-11). 0 `src` importers; 2 test files still render
  it directly, both named in `tests/ward-component-reachability.test.ts`'s
  `DECLARED_UNREACHABLE` list.
- `ward-chrome-search.tsx` (675 lines) — `WardChromeSearch`, reached only from
  `ward-chrome-header.tsx` above. 1 `src` importer, which is itself unmounted; 0 test files render
  it directly (it is declared unreachable anyway, as a pin against anything ever mounting it again).
- `ward-standing-strip.tsx` (380 lines) — `WardStandingStrip`/`WardStatsToggle`/`WardStatsPanel`,
  the figures panel `WardChromeHeader` used to toggle open; reached only from it. 1 `src` importer
  (unmounted); 1 test file renders it directly (declared unreachable).
- `ward-management-navigation.tsx` (`WardModeNavigation`), `ward-tasks-panel.tsx` (`WardTasksPanel`)
  and `use-ward-sidebar-collapsed.ts` were deleted on 15 Oct 2026, unmounted and unimported.
  `ward-management-modes.tsx` now takes its `WardMode` type straight from `ward-nav.ts`.
- `ward-flow-command-overview.tsx` (5 lines) — a bare re-export of `CoordinatorScreen` as
  `WardFlowCommandOverview`/`default`. 0 importers anywhere (`src` or `tests`) — a fully orphaned
  file.

### 4.2 Navigation `.ts` files

- **`ward-nav.ts`** (746 lines) — the single source of every Ward Flow destination. Key exports:
  `WARD_MODES`/`WardMode` (the runtime-derived 7-id list — `command` excluded from the map but
  still live, `transport` retained-but-unlisted, both explained in-file), `WARD_VIEWS` (the six
  coordinator-level views), `WARD_NAV` (the 17 further destinations), `WARD_HOME_HREF`,
  `WARD_NAV_INTENTIONALLY_UNLISTED` (every static route deliberately absent, with a reason),
  `WARD_NEW_REFERRAL_MENU`, `WARD_PRIMARY_ACTIONS`/`WardPrimaryAction`/`resolveWardPrimaryAction`
  (the bar's one primary-action lookup), `resolveWardScreenTitle`. 15 `src` importers, 13 test
  files. See §5 below for the two-way test this file's own header describes.
- **`ward-nav-counts.ts`** (116 lines) — `wardNavCounts`: the handful of nav badge figures
  (capacity beds-ready, movements open, delays severe-cause count, discharges blocked-today,
  referrals awaiting-decision) — deliberately most destinations get **no** badge rather than an
  invented zero. `wardNavCountLabel` composes the accessible name ("Delays, 2 needing attention
  now"), never a bare digit for a screen reader. 5 `src` importers.
- **`ward-nav-icons.ts`** (104 lines) — `WARD_VIEW_ICONS`/`WARD_NAV_ICONS`, one Lucide icon per
  destination id, kept out of `ward-nav.ts` so that file stays a plain-data module runnable in a
  Node test context with no React dependency. Both maps are `Record<..., LucideIcon>` over the
  exact id union, so an id with no icon (or an icon for a retired id) is a compile error. 3
  importers.
- **`ward-nav-role-order.ts`** — removed 27 Oct 2026 (H-0281). Its per-role More order is now the
  `moreFirst` list in `shell/ward-rail-entries.ts`, which still only reorders, never adds or removes
  (owner ruling, 2026-09-06, "reorder real screens only"). An id a role's list does not mention keeps
  its source position, last, rather than vanishing.
- **`use-ward-nav-counts.ts`** (44 lines) — `useWardNavCounts()`: the one hook both the rail and
  the bar call for `{role, counts, placeId}`, all derived from `usePathname()` so the two chrome
  trees cannot disagree about which route they are on. Its own doc comment still says `ClinicalRail`
  "is mounted 35 times across 27 files" — stale since Task 8 retired every one of those mounts (see
  the Pitfalls section below). 4 importers.
- **`use-printable-disclosures.ts`** (49 lines) — `usePrintableDisclosures()`: on `beforeprint`,
  force-opens every `<details class="source-print">` (removing its `name` attribute so an
  accordion group does not fight the forced-open state) and restores each one's exact prior
  open/closed state and `name` on `afterprint`. 11 importers — the widest-used of the seven `.ts`
  files in this section, used by screens that print (handover, board, discharges, etc.) outside this
  part's own scope.

### 4.3 Root `.module.css` files

One line each: which component(s) compose/import it, and whether anything does.

- **`decline-register.module.css`** (101) — `decline-register.tsx` only.
- **`governance-third-edition.module.css`** (1,633) — `governance-registers.tsx`,
  `ward-management-modes.tsx`.
- **`override-register.module.css`** (107) — `override-register.tsx` only.
- **`ward-bar.module.css`** (224) — `ward-bar.tsx` (the root stacked-bar chart) only; unrelated to
  `shell/ward-bar.module.css`, which is a different, much larger file for a different component.
- **`ward-chip.module.css`** (87) — `ward-chip.tsx` only.
- **`ward-chrome-header.module.css`** (232) — `ward-chrome-header.tsx` only; that component is
  itself unmounted (§4.1), so this stylesheet ships but paints no live route.
- **`ward-controls.module.css`** (90) — `ward-controls.tsx` only.
- **`ward-figure.module.css`** (211) — `ward-figure.tsx` only.
- **`ward-freshness.module.css`** (103) — `ward-freshness.tsx` only.
- **`ward-global-search.module.css`** (706) — `ward-global-search.tsx` only.
- **`ward-management-modes.module.css`** (1,513) — `ward-management-modes.tsx` only.
- **`ward-management.module.css`** (1,413) — `ward-management-console.tsx`.
- **`ward-modes-second-edition.module.css`** (586) — not imported by any `.tsx`/`.ts` file. Only
  comments in three other stylesheets name it. `governance-registers.tsx` and
  `ward-management-modes.tsx` import `governance-third-edition.module.css` instead.
- **`ward-panel.module.css`** (175) — `ward-panel.tsx` only.
- **`ward-record-row.module.css`** (191) — `ward-record-row.tsx` only.
- **`ward-reduced-motion.module.css`** (32) — not imported from any `.tsx`/`.ts` file; **composed
  from** by ten other CSS modules' own classes (`coordinator/coordinator.module.css`,
  `coordinator/home.module.css`, `referrals/ward-referral-drawer.module.css`,
  `ward-management-modes.module.css`,
  `ward-management.module.css`, `ward-role-switcher.module.css`, `ward-sidebar.module.css`,
  `ward-tasks-drawer.module.css`) — a shared `prefers-reduced-motion` kill-switch, not a
  standalone stylesheet.
- **`ward-role-switcher.module.css`** (303) — `ward-role-switcher.tsx` only.
- **`ward-shared.module.css`** (87) — no TSX importer since `patients/person-screen.tsx` was retired (21 Oct 2026) within this map's grep,
  despite its own header comment describing seven classes "every Ward Flow screen independently
  invented" — worth re-checking with a wider search if this file's adoption matters to a future
  task.
- **`ward-shell.module.css`** (115) — `ward-shell.tsx` only.
- **`ward-sidebar.module.css`** (558) — imported by nothing since `ClinicalRail` and
  `ward-sidebar-content.tsx` were removed on 15 Oct 2026. Several contract tests still read it, so
  it stays until they are repointed.
- **`ward-standing-strip.module.css`** (199) — `ward-standing-strip.tsx` only; unmounted (§4.1).
- **`ward-tasks-drawer.module.css`** (576) — `ward-tasks-drawer.tsx` only.
- **`ward-tokens.module.css`** (416) — not imported from any `.tsx`/`.ts` file directly; **composed
  from** by 60 other CSS modules under `ward-management/`. This is the second-edition alias layer
  (`--ward-*` names bridging onto this app's existing v2 palette) — distinct from, and much more
  widely used than, the third-edition's `ward-flow-shell-tokens.module.css` (§1.4).

---

## 5. How a screen gets its chrome

For every route under `/bedchart/**` except the sign-in and digest siblings (§1.1), in
mount order:

1. **`src/app/bedchart/layout.tsx`** (§1.4) — the one Server Component ancestor of every
   route.
2. **Access gate** — none. `WardFlowAccessGate` was removed 28 September 2026 at Josh's request; Ward Flow now opens with no developer key.
3. **Provider** — `WardFlowProvider` (`ward-flow-provider.tsx`, [Engine](engine.md)): seeds the
   world, holds the reducer state, ticks the clock.
4. **Rail / bar / banner / live region**, all siblings of the routed page inside the provider, in
   this exact JSX order: `<WardLiveRegion />`, then a flex row containing `<WardRail />` and a
   column containing `<WardBarMount />`, `<WardBroadcastBanner />`. `WardBarMount`
   (`shell/ward-bar.tsx`) is a thin Client Component wrapper whose only job is to call
   `usePathname()` and resolve `resolveWardPrimaryAction(pathname)` before handing the result to
   `WardBar` as a prop — `layout.tsx` itself cannot call that hook, because it renders the
   Server-Component-only access gate directly and so can never become a Client Component itself.
5. **Ground** — `<WardGround>{children}</WardGround>` (`ward-shell.tsx`), a plain wrapper `<div>`
   with no `<h1>`/`<main>` of its own, so it can be a real ancestor of every route's own landmarks
   without adding a second one.
6. **The page** — one `page.tsx` from §1.2/§1.4, rendering one screen component (covered in
   [Screens A](screens-a.md) / [Screens B](screens-b.md)).

A screen that wants to publish reconciliation checks to the rail/bar cannot pass them as a prop
(the screen is layout.tsx's grandchild via `WardGround`, not an ancestor of the rail or bar, which
are its siblings) — it calls `useWardChecksPublisher` (`shell/ward-checks.ts`) in an effect instead,
and the store clears on unmount so a stale claim never survives a route change.

---

## 6. Navigation source of truth

`ward-nav.ts` (§4.2) is the single list every rail, panel, drawer and redirect reads. Before it
existed, the rail's destinations were hand-pasted link blocks with nothing checking the two lists
(nav entries, real routes) against each other — which is how three routes (`/handover`,
`/escalation`, `/search`) shipped with no rail entry at all and nothing noticed.

`tests/ward-nav.test.ts` enforces the two-way property that closed that gap, both directions:

- every `href` in `WARD_VIEWS`/`WARD_NAV` must resolve to a real `page.tsx` under
  `src/app/bedchart/`, **and**
- every static route under that tree must appear in one of those two lists or in
  `WARD_NAV_INTENTIONALLY_UNLISTED` with a stated reason.

The same file also renders each real route's screen component through `renderToStaticMarkup` (an
SSR-string render, not jsdom — mocking `next/link` and `next/navigation`'s router/search-params
hooks) to catch a route whose page throws before any browser test would.

`shell/ward-rail-entries.ts` holds each role's menu and More order (it reorders, never adds or
removes, what `ward-nav.ts` lists, per `WardChromeRole`); `ward-nav-icons.ts` supplies one icon per id, checked at compile time by `Record`
totality over the exact id unions; `ward-nav-counts.ts`/`use-ward-nav-counts.ts` supply the small
set of badge figures. Together these five files are read by `shell/ward-rail.tsx`, `shell/ward-bar.tsx`
and `shell/ward-phone-menu.tsx` (the phone dock and the menu's model; its Menu and Create sheets are
`shell/ward-phone-menu-sheet.tsx`, a client-only `next/dynamic` chunk preloaded when idle) — the single-source design is
what let the second-edition-to-third-edition chrome swap (Task 8) happen without re-deriving any of
the destination list itself.

---

## Pitfalls in this area

- **Do not trust a component's own "where I'm mounted" comment in this tree without a `grep`.**
  Several comments still name `ClinicalRail`, which no route has mounted since Task 8 (2026-09-11)
  and which was deleted on 15 Oct 2026.
- **`ward-bar.tsx` is two unrelated components with the same base name.** The root file (a small
  stacked-bar chart, 171 lines) and `shell/ward-bar.tsx` (the top bar, 1,584 lines) are different
  components with different CSS modules; a path-suffix `grep` for `ward-bar` silently merges their
  importer counts unless the `shell/` matches are filtered out by hand (done for this map — see the
  scope note).
- **Two token layers, and which one applies depends on where a class sits in the tree, not on
  which folder a file is in.** `ward-tokens.module.css` (60 composers, the v2-alias layer used by
  most second-edition screens) and `ward-flow-shell-tokens.module.css` (~39 composers, the
  third-edition's own closed palette) declare some of the same custom-property _names_ with
  _different values_. Both resolve correctly wherever they are the nearest ancestor class — but a
  component nested inside a third-edition `.bar`/`.rail` inherits the third-edition values even if
  it never composes that class itself (documented explicitly in
  `ward-flow-shell-tokens.module.css`'s own header, for `WardGlobalSearch` rendered inside
  `shell/ward-bar.tsx`'s `<header>`).
- **`ward-nav.ts`'s own runtime-derived `WARD_MODES` list has a deliberately excluded id
  (`command`) and a deliberately retained-but-unlisted one (`transport`).** Both are still live
  (`command` is the most-used mode id in the app), so "not in `WARD_MODES`" must not be read as
  "dead" — see `WARD_MODES_NOT_LISTED` and the file's own header for why each is excluded from the
  rail's map without being unreachable.
- **`ward-shell-tokens.module.css` under `shell/` is a dead stub, not a live token file** — its
  content moved to `src/app/ward-flow-shell-tokens.module.css` and nothing composes from the stub
  any more, but it is still on disk (protected-path deletion rule) and its filename is one character
  away from the real, still-used `ward-flow-shell-tokens.module.css`.
- **`ward-flow-command-overview.tsx` is fully dead** (0 importers
  anywhere, including tests) but is not declared in `tests/ward-component-reachability.test.ts`'s
  `DECLARED_UNREACHABLE` list, because that guard only declares components a **test still renders**
  — an orphan nothing renders at all is invisible to it by design (see that file's own comment on
  why it narrows to `.tsx` and to tested modules).
- **`WardBarMount` exists only because `layout.tsx` cannot call `usePathname()`.** A future edit
  that tries to fold `WardBarMount`'s one line of logic back into `layout.tsx` "to simplify it" would
  break: `layout.tsx` is a Server Component, and turning it into a Client Component would make
  every route beneath it client-rendered from the root down.

## Not checked

No test, lint, typecheck or browser render was run for this map. Screen files themselves (what each
`page.tsx` target component actually does) are covered in Screens A/B, not here. Every importer
count is a static `grep` over import specifiers, not a bundler or type-checker's resolution — a
dynamic `import()` with a computed path, or a re-export chain more than one hop deep, could in
principle be missed, though none was found while assembling this map. `ward-shared.module.css`'s
narrower-than-expected one-file footprint (§4.3) was checked only against `src/`; docs/scripts
referencing it by name were not searched, and its own header comment's claim about "every Ward Flow
screen" is unverified beyond that one importer. Whether `shell/ward-bar.tsx`'s
Escape-order and drawer-history behaviour actually works in a browser was not verified here — only
read from source and the doc comments' own citations of `tests/ward-shell-third-edition.dom.test.tsx`.

The statistics polish also removes the remaining comparison provenance panel, empty scope panel, long unavailable-measure explanations, and community figure-definition column. Historical measures retain compact “Not recorded” labels; recorded numbers and error states remain visible. The shared seven-mode presentation check rejects these explanation panels and placeholder paragraphs.

The statistics navigation now includes a persisted "Show example history" switch (`statistics-samples.ts`, was "Samples"): on by default in the demo build (`wardEnvironment()` is `demo` and the build is not shared), off in production, the signed-in shared site and local builds, and the device's own choice wins (3 Nov 2026). On a phone the section track becomes the kit `Menu`, not a native select. The Summary's Bed board, Journey and Map switch sits in the head of each view's first card (`statistics-view-switch-slot.tsx`). The shared statistics layout adds `statistics-sample-figures.tsx` only when enabled; its context-specific 30-day previews render through the branded `DemonstrationChart` and remain explicitly labelled Sample/Invented data. Recorded current-state figures are unaffected. Empty history, community identity/follow-up, and unavailable ward averages are omitted; the ward location is a compact label instead of an empty identity card. The third-edition header no longer contains the Synthetic prototype explanation block.

Statistics table scroll containers now keep their headings and first identifying column pinned, scoped through `statistics-polish.module.css` to all seven modes. Long tables scroll within a bounded area; printing removes the bounds and pinning. `statistics-nav.tsx` measures the main header and its own wrapped height for section-link offsets. The mobile mode selector and Samples switch share a compact row. All cards remain expanded; charts with no recorded measures are omitted while true zero counts and filter-empty states stay available. The ward roster leads with the admission identifier and omits the permanently unrecorded assigned-bed column. Remaining duplicate scope, bed-definition and roster explanations are removed.

The empty Demo navigation entry reintroduced by the shell integration is removed. Scenario controls now live in the one Demo panel at the foot of the Tools sheet, and Change view sits at its top (Tools review, 15 Oct 2026).
