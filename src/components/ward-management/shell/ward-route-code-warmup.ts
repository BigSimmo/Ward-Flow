/**
 * SPEED-1 (item 3, 18 Dec 2026): a page's lazy code used to be found in about five dependent waves.
 * The held first load (D-137) sends no page, so the server cannot hint the page's `dynamic()` chunks.
 * The browser then met each lazy part only when React drew it, and parts that load further parts
 * waited one more wave. This starts the first-paint parts of the four busiest routes in ONE wave, as
 * soon as the shell's code runs, instead of after the first render. Each loader is the same
 * `import()` the page's own `dynamic()` uses, so webpack serves the same chunk and the page's own
 * request joins the one already in flight. Nothing is drawn here and no data is read.
 *
 * Add a route only for parts drawn on its first screen. Parts behind a tap stay with
 * `preloadWhenIdle`. A failed fetch is ignored: the page's own `dynamic()` asks again.
 */
import { shouldSkipIdlePreload } from "../preload-when-idle";

type Loader = () => Promise<unknown>;
type Route = { match: (pathname: string) => boolean; phone: Loader[]; wide: Loader[] };

const HOME: Route = {
  match: (p) => p === "/bedchart",
  phone: [
    () => import("../coordinator/planned-list"),
    () => import("../coordinator/home-since-banner"),
    () => import("../coordinator/home-outage-catch-up"),
    () => import("../quick-bar/ward-quick-bar"),
  ],
  wide: [
    () => import("../coordinator/planned-list"),
    () => import("../coordinator/home-since-banner"),
    () => import("../coordinator/home-outage-catch-up"),
    () => import("../quick-bar/ward-quick-bar"),
    () => import("../shell-next/next-rail-body"),
  ],
};
const WAITING: Route = {
  match: (p) => p === "/bedchart/waiting",
  phone: [
    () => import("../delays/daily-check-line"),
    () => import("../loop-checks/movement-loop-checks"),
    () => import("../loop-checks/ward-closure-loop-checks"),
  ],
  wide: [
    () => import("../delays/daily-check-line"),
    () => import("../loop-checks/movement-loop-checks"),
    () => import("../loop-checks/ward-closure-loop-checks"),
    () => import("../shell-next/next-rail-body"),
  ],
};
const SETTINGS: Route = {
  match: (p) => p === "/bedchart/settings",
  phone: [() => import("../help/ward-help-usage-card")],
  wide: [() => import("../help/ward-help-usage-card"), () => import("../shell-next/next-rail-body")],
};
const PATIENT_PARTS: Loader[] = [
  () => import("../patients/patient-now-ward-cards"),
  () => import("../patients/patient-care-plans-card"),
  () => import("../patients/patient-ward-change-card"),
  () => import("../patients/patient-journey-extras"),
  () => import("../triage/patient-triage-card"),
  () => import("../carer-callback-card"),
  () => import("../referrals/referral-no-reply-timers"),
];
const PATIENT: Route = {
  match: (p) => /^\/bedchart\/people\/[^/]+$/.test(p) && p !== "/bedchart/people/new",
  phone: PATIENT_PARTS,
  wide: [...PATIENT_PARTS, () => import("../shell-next/next-rail-body")],
};

export const WARD_WARMUP_ROUTES: readonly Route[] = [HOME, WAITING, SETTINGS, PATIENT];

/** The loaders to start for this address, or none. Exported for the test. */
export function warmupLoadersFor(pathname: string, phone: boolean): Loader[] {
  const route = WARD_WARMUP_ROUTES.find((r) => r.match(pathname.replace(/\/+$/, "") || "/"));
  return route ? (phone ? route.phone : route.wide) : [];
}

export function startRouteCodeWarmup(
  pathname: string,
  phone: boolean,
  connection?: { saveData?: boolean; effectiveType?: string },
): number {
  if (shouldSkipIdlePreload(connection)) return 0;
  const loaders = warmupLoadersFor(pathname, phone);
  for (const load of loaders) void load().catch(() => undefined);
  return loaders.length;
}
