import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readWhatsNewEntries } from "./scripts/ward-flow/whats-new-list.mjs";
import { buildSecurityHeaders, resolveRuntimeFlags } from "./src/lib/security-headers";
import { assertSharedBuildSettings } from "./src/lib/ward-shared-build-settings";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const requestedDistDir = process.env.NEXT_DIST_DIR?.trim();
if (requestedDistDir && !/^\.next-playwright\/[a-z0-9-]+\/dist$/i.test(requestedDistDir)) {
  throw new Error("NEXT_DIST_DIR must be an owned .next-playwright/<run-id>/dist directory.");
}
// CB-5: a shared build without its sign-in settings stops here with a plain message.
assertSharedBuildSettings(process.env);
const requestedTsConfigPath = process.env.NEXT_TSCONFIG_PATH?.trim();
if (requestedTsConfigPath && !/^\.next-playwright\/[a-z0-9-]+\/tsconfig\.json$/i.test(requestedTsConfigPath)) {
  throw new Error("NEXT_TSCONFIG_PATH must be an owned .next-playwright/<run-id>/tsconfig.json file.");
}

// Static (non-CSP) headers for every route. The nonce'd CSP is emitted per
// request from src/proxy.ts; both derive their runtime flags from the same helper.
const securityHeaders = buildSecurityHeaders(resolveRuntimeFlags());

// Opt-in bundle analysis (npm run build:analyze). The analyzer is a devDependency
// loaded lazily so production runtimes (pruned node_modules) never import it.
async function withOptionalBundleAnalyzer(config: NextConfig): Promise<NextConfig> {
  if (process.env.ANALYZE !== "true") return config;
  const { default: bundleAnalyzer } = await import("@next/bundle-analyzer");
  return bundleAnalyzer({ enabled: true })(config);
}

/** TE-04: the release browser error reports carry (src/instrumentation-client.ts). A plain label only. */
function wardRelease(): string {
  const release = (process.env.SENTRY_RELEASE || process.env.RAILWAY_GIT_COMMIT_SHA || "").trim().slice(0, 40);
  return /^[A-Za-z0-9_.-]+$/.test(release) ? release : "dev";
}

/**
 * The demo/seed data modules a live shared build replaces (`webpack` below).
 * Shared snapshots can carry a demonstration scenario. Its stand-in keeps ward and ED identities
 * from `ward-demo-topology`, so validation can read those places without loading fixture records.
 * Matches both `@/` alias requests (`beforeResolve`) and resolved POSIX/Windows resource paths
 * (`afterResolve`) so relative imports are stripped alongside `@/` imports.
 */
export const LIVE_BUILD_DEMO_DATA =
  /(?:^@\/|[\\/]src[\\/])components[\\/]ward-management[\\/](?:ward-movements|ward-patients-seed|ward-admissions-seed|ward-rulings-demo|ward-demo-planned-moves|ward-demo-example-lists|ward-governance-seed|ward-demo-network|community[\\/]community-demo-cohort|ward-referral-dossier-seed|patients[\\/]patient-record-extras|ward-referral-intake-seed|ward-loop-checks-demo|ward-staff-names-seed|ward-demo-waitlist|community[\\/]team-2026[\\/]midland-demo|coordinator[\\/]since-last-look-seed|ward-demo-stage-times|ward-seed-clock)(?:\.tsx?)?$/;

/**
 * D-440 (SEC-1): the redesign mock-up viewer a live shared build also swaps, for a stub that 404s. Its
 * build and review notes name sample people (tests/ward-real-data-build-sample-names.test.ts).
 */
export const LIVE_BUILD_MOCKUP_VIEWER = /[\\/]mockups[\\/]ward-flow-redesign[\\/]_preview[\\/]mockup-viewer(?:\.tsx)?$/;

const nextConfig: NextConfig = {
  distDir: requestedDistDir || ".next",
  // WARD_GATE_BUILD=1 (Ward Flow fold gate and CI browser jobs only): skip the build's own type
  // check, because the gate or CI's static job type-checks the same commit (CI runs `next typegen`
  // first, so route types are covered). Never set for a real, deployed build.
  ...(requestedTsConfigPath || process.env.WARD_GATE_BUILD === "1"
    ? {
        typescript: {
          ...(requestedTsConfigPath ? { tsconfigPath: requestedTsConfigPath } : {}),
          ...(process.env.WARD_GATE_BUILD === "1" ? { ignoreBuildErrors: true } : {}),
        },
      }
    : {}),
  // Playwright and some local tooling hit the dev server via 127.0.0.1; without
  // this, Next blocks HMR/client hydration from that host and phone scroll-hide
  // never wires up its listeners.
  allowedDevOrigins: ["127.0.0.1"],
  devIndicators: false,
  // A15-21 (Josh, 13 Nov 2026): no `redirects()` here. Next runs them before the proxy, so their
  // answers skipped the front door and the security headers. The old /bedchart/patients and
  // /bedchart/transport addresses forward from the proxy's list (src/proxy.ts) instead.
  // Fix list 7.3: the React Compiler memoises screens on the inputs it can see. Screens take the
  // warnings and the scenario's wards as inputs (`useDueSoonThresholds()`, `useWardNetwork()`), and
  // tests/ward-compiler-inputs.test.ts stops anything reading them from module-wide values again.
  reactCompiler: true,
  // What's new: one file per change, combined here (scripts/ward-flow/whats-new-list.mjs) and read as
  // `__WARD_WHATS_NEW__` by ward-whats-new.tsx. Next writes each value as a string literal.
  compiler: {
    define: { __WARD_WHATS_NEW__: JSON.stringify(readWhatsNewEntries(projectRoot)), __WARD_RELEASE__: wardRelease() },
  },
  // Narrow the shell's server imports without changing the design-system API or other chunks.
  modularizeImports: {
    "@/components/wf": {
      transform: {
        "^OverlayScope$": "@/components/wf/overlay-root",
        "^ToastProvider$": "@/components/wf/toast-provider",
        "^WfServerPhoneProvider$": "@/components/wf/use-is-phone",
        "^guessPhoneFromRequest$": "@/components/wf/phone-guess",
        "^guessTabletFromRequest$": "@/components/wf/phone-guess",
        "^.*$": "@/components/wf",
      },
      skipDefaultConversion: true,
    },
  },
  experimental: {
    // Default 1 is the safe fallback for a Node-24 webpack WasmHash worker crash
    // seen on constrained local builds (see the webpack hashFunction override
    // below). CI runners have the cores/memory to build in parallel, so raise it
    // there via NEXT_BUILD_CPUS without changing the local default.
    cpus: process.env.NEXT_BUILD_CPUS ? Number(process.env.NEXT_BUILD_CPUS) : 1,
    optimizePackageImports: ["lucide-react"],
    // Proxy is on every API route. Bound its buffered client body. The former
    // "151mb" envelope served PsychSift's multipart document upload; Ward Flow has
    // no upload route (its only API routes are GET /api/health and
    // /api/local-project-id), so 3 October 2026 lowered it to a modest 1 MiB.
    proxyClientMaxBodySize: "1mb",
  },
  poweredByHeader: false,
  images: {
    // Explicit responsive breakpoints for next/image. Leave minimumCacheTTL at
    // Next's default (60s): a day-long floor can retain optimizer output past
    // signed-URL lifetimes if a private preview ever omits `unoptimized`.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [32, 48, 64, 96, 128, 256, 384],
    // Prefer AVIF (~20-30% smaller than WebP), falling back to WebP, for any
    // next/image output.
    formats: ["image/avif", "image/webp"],
  },
  turbopack: {
    root: projectRoot,
  },
  webpack(config, { dev, isServer, webpack }) {
    // Avoid a Next/webpack WasmHash worker crash observed on Node 24 during local production builds.
    config.output = {
      ...config.output,
      hashFunction: "sha256",
    };
    // A live shared build carries no demo records: the server owns the board, so phones skip
    // downloading the synthetic night (review item 3.5). See live-build/ward-no-demo-data.ts.
    if (process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED === "true")
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          LIVE_BUILD_DEMO_DATA,
          path.join(projectRoot, "src/components/ward-management/live-build/ward-no-demo-data.ts"),
        ),
        new webpack.NormalModuleReplacementPlugin(
          LIVE_BUILD_MOCKUP_VIEWER,
          path.join(projectRoot, "src/app/mockups/ward-flow-redesign/_preview/mockup-viewer-live.tsx"),
        ),
      );
    // A production build never serves the redesign mock-ups (their layout 404s there), yet their
    // ~170 lazy pages and popups would add their chunk names to the one webpack runtime every Ward
    // Flow page loads (about 5.6 KB gzipped). Production builds draw a stub; `next dev` and the
    // esbuild preview (scripts/ward-flow/build-redesign-preview.mjs) keep the real screens.
    if (!dev)
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /[\\/]mockups[\\/]ward-flow-redesign[\\/]_preview[\\/]preview-screen\.tsx$/,
          path.join(projectRoot, "src/app/mockups/ward-flow-redesign/_preview/preview-screen-production.tsx"),
        ),
      );
    // Phone size trim (31 Oct 2026): the kit barrel (src/components/wf/index.ts) only re-exports.
    // Marking it free of side effects lets webpack link each import straight to the kit file that
    // defines it, so a kit part used only by a lazy panel (the confirm dialog, for one) stays in
    // that panel's chunk instead of riding in the shared chunk every page downloads first.
    config.module = {
      ...config.module,
      rules: [
        ...(config.module?.rules ?? []),
        { test: /[\\/]src[\\/]components[\\/]wf[\\/]index\.ts$/, sideEffects: false },
      ],
    };
    // Phone size trim 2 (31 Oct 2026): the kit's overlay core (Sheet, its focus stack, the overlay
    // root and the modal focus helpers) is used by the root layout, the Ward Flow frame and most pages.
    // Each shared piece is under Next's 20 KB split minimum, so webpack copied it into two or three
    // first-load chunks (about 11 KB on Home and Ward). Two named chunks hold one copy each. Same
    // code, same behaviour; only where it is packed changes. The root layout needs only the first.
    const splitChunks = config.optimization?.splitChunks;
    // The Statistics layout's and page's own chunks; every other page keeps its copy where it was.
    const statisticsRouteChunk = (chunk: { name?: string | null }) =>
      /^app[\\/]bedchart[\\/]statistics[\\/]/.test(chunk.name ?? "");
    if (!dev && !isServer && splitChunks && typeof splitChunks === "object") {
      splitChunks.cacheGroups = {
        ...splitChunks.cacheGroups,
        // Both top-level error boundaries ship on the first page. Share their identical
        // clipboard diagnostics instead of including the redaction and copy code twice.
        errorDiagnostics: {
          test: /[\\/]src[\\/]lib[\\/](use-copy-diagnostics|copy-to-clipboard|privacy)\.ts$/,
          name: "wf-error-diagnostics",
          chunks: (chunk: { name?: string | null }) => /^app[\\/](global-)?error$/.test(chunk.name ?? ""),
          enforce: true,
          priority: 25,
        },
        // The root error card and the shell both draw the kit's button, tooltip and icon on first load, and
        // each is under Next's 20 KB minimum, so webpack copied them into both (27 Dec 2026). The class
        // recipes and their merger are no longer read by either, so they stay out of this chunk.
        wfControlBasics: {
          test: /[\\/]src[\\/]components[\\/]wf[\\/](button|tooltip|primitives|icon|cx|design-system-diagnostics)\.tsx?$/,
          name: "wf-control-basics",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        wfOverlayRoot: {
          test: /[\\/]src[\\/]components[\\/]wf[\\/](sheet-focus|overlay-root)\.tsx?$/,
          name: "wf-overlay-root",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        // Phone size trim 5 (18 Dec 2026): the sheet's Back handling, click swallowing and form
        // behaviours (sheet-history, swallow-click, sheet-fields) are used by Sheet and by the
        // dialog and phone sheet too, so each rode in two first-load chunks of every page. One copy
        // each, here with Sheet. Scripts only, so no stylesheet moves. Trim 6 adds focus-return and
        // focus-opener, which had a copy in the loading chunk and a lazy chunk.
        wfOverlay: {
          test: /[\\/]src[\\/]components[\\/]wf[\\/](sheet|sheet-fields|sheet-history|swallow-click|use-modal-focus|focus-targets|focus-return|focus-opener|band)\.tsx?$/,
          name: "wf-overlay",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        // Phone size trim 3 (13 Nov 2026): the same 20 KB minimum left more shared pieces copied
        // into two to four first-load chunks of one page: the desk guards (unsaved-changes guard,
        // role gate, service store, prototype footer), Next's link and lazy-load helpers, and
        // lucide's icon base. Same code, same behaviour; one copy each. Scripts only, so no
        // stylesheet moves and the cascade is unchanged.
        // Phone size trim 5 (18 Dec 2026): the staff refusal words, the undo toasts and the downtime
        // pack's print list load on every desk page and had a second copy in one page chunk each.
        // Phone size trim 6 (19 Dec 2026): the clipboard helpers and the Back rules also had a second
        // copy in the Bed meeting page chunk. The bell icon rode in two Ward chunks. One copy each.
        // Phone size trim 7 (26 Dec 2026): the settings catalogue, its model and the local settings
        // note left this chunk, because the shell now loads them only once a rule is changed. The
        // patient name, desk list, saved-state context and Hero foot slot had two copies on most
        // pages, and join it. Scripts only.
        wfDeskShared: {
          test: /[\\/]src[\\/]components[\\/](ward-management[\\/](ward-refusal-words|ward-undo-journey-toasts|ward-downtime-pack-prints|ward-clipboard|ward-patient-name|settings[\\/]workstation-desks|shell[\\/](page-settings-configuration|ward-back|ward-character-shortcuts|ward-shared-save-context|ward-skip-to-act-now)|use-dirty-state-guard|ward-role-gate|ward-role-permissions|shell[\\/](ward-bar-page-tools|ward-service-store|ward-prototype-footer))|contextual-back-link|wf[\\/]hero-foot-slot)\.tsx?$/,
          name: "wf-desk-shared",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        // Phone size trim 5 (friction fixes, 19 Dec 2026): the rest of the shell's own icons (desk menu,
        // rail and tools) sit under the same 20 KB minimum; a page past Next's first-load request cap
        // copied them into the page instead. One copy each, in the desk chunk every desk page already
        // loads. The icons the lazy parts share are in next-lazy-shared below. Scripts only.
        wfShellIcons: {
          test: /[\\/]node_modules[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](activity|arrow-left|bell|circle-question-mark|menu|monitor|plus|presentation|printer|rotate-ccw-clock|search|user-cog|wrench)\.mjs$/,
          name: "wf-desk-shared",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        // Phone size trim 4 (PR #1742, 28 Nov 2026): the kit Menu and the Statistics share menu are
        // under the same 20 KB minimum, and the Statistics layout and page each drew a copy (about
        // 14 KB on Statistics). One copy each; same code, same behaviour. Scripts only.
        wfMenu: {
          test: /[\\/]src[\\/]components[\\/]wf[\\/]menu\.tsx$/,
          name: "wf-menu",
          chunks: statisticsRouteChunk,
          enforce: true,
          priority: 25,
        },
        statisticsShared: {
          test: /[\\/]src[\\/]components[\\/]ward-management[\\/]statistics[\\/]statistics-share\.tsx$/,
          name: "statistics-shared",
          chunks: statisticsRouteChunk,
          enforce: true,
          priority: 25,
        },
        // These six icons recur in the shell and error controls. The compiler runtime also
        // appears in the loading, error and layout chunks. Keep one copy with the shared client.
        shellIconsAndCompiler: {
          test: /[\\/]node_modules[\\/](lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](check|chevron-down|chevron-right|lock|refresh-cw|triangle-exclamation-point)\.mjs|(?:next[\\/]dist[\\/]compiled[\\/])?react(?:-experimental)?[\\/](compiler-runtime|cjs[\\/]react-compiler-runtime\.production)\.js)$/,
          name: "next-client-shared",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        // Phone size trim 5 (new records, 18 Dec 2026): Next's lazy-load helpers and the twelve icons
        // the desks share sit under the same 20 KB minimum. As pages gained code, webpack copied
        // them into a second first-load chunk on Ward and Movements (about 2 KB each). One copy
        // each; same code, same behaviour. Scripts only, so no stylesheet moves.
        nextLazyShared: {
          test: /[\\/]node_modules[\\/](next[\\/]dist[\\/](api[\\/](app-dynamic|navigation)|shared[\\/]lib[\\/](app-dynamic|lazy-dynamic[\\/](dynamic-bailout-to-csr|loadable|preload-chunks|react-browser-bailout))|server[\\/]app-render[\\/](async-local-storage|work-async-storage-instance|work-async-storage\.external))|lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/](ambulance|bed-single|bell-ring|calendar-clock|circle-exclamation-point|clipboard-list|clock|pause|play|timer|user-x|x))\.m?js$/,
          name: "next-lazy-shared",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
        nextClientShared: {
          test: /[\\/]node_modules[\\/](next[\\/]dist[\\/](client[\\/](app-dir[\\/]link|use-merged-ref)|shared[\\/]lib[\\/](utils|router[\\/]utils[\\/](format-url|is-local-url)))|lucide-react[\\/]dist[\\/]esm[\\/](Icon|context|createLucideIcon|defaultAttributes|shared[\\/].+|utils[\\/].+))\.m?js$/,
          name: "next-client-shared",
          chunks: "all",
          enforce: true,
          priority: 25,
        },
      };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      // P179: patient, report and movement pages send no referrer, so a record id
      // in their address never leaves in a Referer header. Must stay after "/(.*)":
      // Next lets the later rule win for the same header.
      {
        source: "/bedchart/people/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/bedchart/reports/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/bedchart/movements/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        // Static design-review assets under public/mockups remain intentionally
        // retrievable, but must not appear in search results. Next applies
        // headers before public-file handling, so this covers nested assets as
        // well as the app-route namespace without broadening to other files.
        source: "/mockups/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // Ward Flow left /mockups on 19 October 2026 and keeps the same header there: a synthetic
        // demonstration that must never be indexed. The root layout's robots metadata says the
        // same in the page itself.
        source: "/bedchart/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/bedchart-sign-in",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/sign-in",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // The root-level design mockups in public/ (mockup.html, capacity-table-mockup.html,
        // referral-board-mockup.html) are served as static files in production too. They stay
        // retrievable for sharing but must never be indexed (12 October 2026 review, A4-7).
        source: "/:file([^/]+\\.html)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // PWA plan item 7: the service worker and the manifest are always revalidated, so a new
        // version reaches an installed app on its next load rather than after a day of HTTP cache.
        // No Service-Worker-Allowed header: the worker sits at the root, so it may already control
        // its /bedchart scope.
        source: "/ward-flow-push-sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          // A15-03: the manifest, app images and install screenshots skip the front door on purpose
          // (an installed phone fetches them), so they tell search engines to stay away instead.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/screenshots/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default async function loadNextConfig() {
  return withOptionalBundleAnalyzer(nextConfig);
}
